import { clamp, hyp } from "../core/math";
import { mulberry32 } from "../core/random";
import type { Attributes, MatchState, Player, Role, Stats } from "./types";

/**
 * Caractéristiques individuelles des joueurs : physique (taille, poids, accélération, endurance)
 * et mental (sang-froid, agressivité, discipline tactique, goût du risque),
 * plus deux états qui évoluent pendant le match : la fatigue et le moral.
 *
 * On ne connaît pas les vraies mensurations des joueurs : les valeurs sont inventées,
 * mais plausibles (selon le poste et le niveau de l'équipe) et toujours les mêmes pour un même joueur.
 */

/** Graine tirée du nom (FNV-1a) : un joueur garde ses caractéristiques d'un match à l'autre. */
export function nameSeed(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Taille moyenne selon le poste (cm). */
const HEIGHT: Record<Role, number> = { GK: 189, D: 184, M: 178, A: 180 };

const note = (v: number): number => clamp(Math.round(v), 1, 10);

/** Caractéristiques d'un joueur, à partir de son nom, de son poste et des notes de son équipe. */
export function makeAttributes(
  name: string,
  role: Role,
  st: Stats
): Attributes {
  const rng = mulberry32(nameSeed(name));
  // Loi « en cloche » simple : moyenne 0, écart type ≈ 1
  const g = (): number => (rng() + rng() + rng() - 1.5) * 2;
  const level = (st.vit + st.passe + st.tir + st.def + st.gk) / 5;
  const height = Math.round(clamp(HEIGHT[role] + g() * 6, 163, 203));
  const bmi = clamp(23 + g() * 1.3 + (role === "D" ? 0.4 : 0), 19.5, 27.5);
  const weight = Math.round((bmi * height * height) / 10_000);
  return {
    height,
    weight,
    // Les petits gabarits démarrent plus vite
    acc: note(
      (role === "GK" ? 5 : st.vit) + g() * 1.5 - (height - HEIGHT[role]) * 0.07
    ),
    endurance: note(
      4.5 +
        level * 0.25 +
        (role === "M" ? 0.8 : role === "GK" ? -0.5 : 0) +
        g() * 1.6
    ),
    composure: note(
      5 + (level - 6) * 0.45 + (role === "GK" ? 0.5 : 0) + g() * 1.8
    ),
    aggression: note(
      5 + (role === "D" ? 1 : role === "A" ? -0.7 : 0.3) + g() * 2
    ),
    discipline: note(
      5 +
        (role === "D" ? 1 : role === "A" ? -0.8 : 0) +
        (level - 6) * 0.3 +
        g() * 1.8
    ),
    risk: note(5 + (role === "A" ? 1.2 : role === "D" ? -1.2 : 0) + g() * 1.8),
  };
}

/** Indice de masse corporelle. */
export const bmiOf = (a: Attributes): number =>
  (a.weight * 10_000) / (a.height * a.height);

/** Corpulence en libellé, pour la fiche du joueur. */
export function buildLabel(a: Attributes): string {
  const bmi = bmiOf(a);
  if (bmi < 21) return "Fin";
  if (bmi < 23) return "Élancé";
  if (bmi < 24.8) return "Athlétique";
  return "Costaud";
}

/** Puissance dans les duels : environ -1,5 (poids plume) à +2 (colosse). */
export const powerOf = (a: Attributes): number =>
  clamp((a.weight - 76) / 9, -1.5, 2);

/** Hauteur de tête (px) : les grands vont chercher le ballon plus haut. */
export const headHeight = (p: Player, base: number): number =>
  base + (p.attr.height - 180) * 0.14;

/** Vivacité : vitesse à laquelle le joueur atteint l'allure voulue (moins vif s'il est lourd ou fatigué). */
export const accelRate = (p: Player): number =>
  (4.3 + p.attr.acc * 0.55) *
  (1 - powerOf(p.attr) * 0.05) *
  (1 - 0.3 * p.fatigue);

/** Perte de vitesse due à la fatigue (×0,8 au bout du rouleau). */
export const legs = (p: Player): number => 1 - 0.2 * p.fatigue;

/** Sang-froid du moment : un joueur en confiance garde ses moyens. */
export const nerve = (p: Player): number =>
  clamp(p.attr.composure + p.morale * 2, 1, 10);

/** Goût du risque du moment : la confiance donne des ailes. */
export const daring = (p: Player): number =>
  clamp(p.attr.risk + p.morale * 1.5, 1, 10);

/** Fin de match serrée : la pression monte (0 à 1). */
export function stakes(S: MatchState): number {
  const left = 1 - S.time / S.dur;
  if (left > 0.2 || Math.abs(S.score[0] - S.score[1]) > 1) return 0;
  return 1 - left / 0.2;
}

/**
 * Multiplicateur d'erreur d'un geste (passe, tir) : la pression d'un adversaire proche
 * et l'enjeu font trembler les joueurs sans sang-froid ; la fatigue ôte de la lucidité.
 */
export function shakiness(S: MatchState, p: Player): number {
  let near = Infinity;
  for (const o of S.players)
    if (o.team !== p.team) near = Math.min(near, hyp(o.x - p.x, o.y - p.y));
  const pressure = clamp(1 - (near - S.pr * 2) / 50, 0, 1) + stakes(S) * 0.6;
  return (1 + pressure * (10 - nerve(p)) * 0.07) * (1 + 0.5 * p.fatigue);
}

/**
 * Fatigue : elle monte avec l'effort (surtout les sprints) et redescend un peu quand le joueur souffle.
 * Réglée sur la durée du match : un joueur de champ finit en moyenne autour de 0,4 (0,7 pour les moins endurants).
 */
export function tire(S: MatchState, p: Player, dt: number): void {
  const top = 95 + (p.role === "GK" ? p.st.gk : p.st.vit) * 9;
  const effort = clamp(hyp(p.vx, p.vy) / top, 0, 1.2);
  const stamina = 1.45 - p.attr.endurance * 0.09;
  const k = dt / S.dur;
  p.fatigue = clamp(
    p.fatigue +
      k * (effort * effort * 2 * stamina - (effort < 0.55 ? 0.35 : 0)),
    0,
    1
  );
}

/** Moral (-1 à 1) : un coup de pouce ou un coup dur ; il revient doucement vers 0. */
export function boost(p: Player, d: number): void {
  p.morale = clamp(p.morale + d, -1, 1);
}

export function calmDown(S: MatchState, p: Player, dt: number): void {
  p.morale -= p.morale * Math.min(1, (dt / S.dur) * 2.5);
}

/** Toute l'équipe réagit (but marqué, but encaissé). */
export function teamBoost(S: MatchState, t: 0 | 1, d: number): void {
  for (const p of S.players) if (p.team === t) boost(p, d);
}
