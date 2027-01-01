import { clamp, hyp } from "../core/math";
import { log } from "./clock";
import { F, fracOf, ownGoalX } from "./field";
import type { MatchState, OffsideMark, Player, Side } from "./types";

/* ------------------------------------------------------------------ */
/* Hors-jeu                                                            */
/* ------------------------------------------------------------------ */

/** Tolérance : un joueur à la même hauteur que l'avant-dernier défenseur n'est pas hors-jeu. */
const LEVEL = 3;

/** Hauteur (fraction vers le but adverse) de l'avant-dernier adversaire, gardien compris. */
export function secondLastDefender(S: MatchState, t: Side): number {
  // Les deux plus avancés, en un seul passage (appelé très souvent)
  let first = -Infinity;
  let second = -Infinity;
  for (const o of S.players) {
    if (o.team === t) continue;
    const f = fracOf(t, o.x);
    if (f > first) {
      second = first;
      first = f;
    } else if (f > second) second = f;
  }
  return second === -Infinity ? 0.5 : second;
}

/**
 * Est-ce que p est en position de hors-jeu ? Dans le camp adverse, devant le ballon
 * et devant l'avant-dernier adversaire.
 */
export function isOffsidePosition(S: MatchState, p: Player): boolean {
  const tol = LEVEL / F.w;
  const f = fracOf(p.team, p.x);
  return (
    f > 0.5 &&
    f > fracOf(p.team, S.ball.x) + tol &&
    f > secondLastDefender(S, p.team) + tol
  );
}

/** Note, au moment d'une frappe, les partenaires en position de hors-jeu. */
export function offsideMark(S: MatchState, kicker: Player): OffsideMark | null {
  const players = new Map<Player, { x: number; y: number }>();
  for (const q of S.players) {
    if (
      q.team === kicker.team &&
      q !== kicker &&
      q.role !== "GK" &&
      isOffsidePosition(S, q)
    )
      players.set(q, { x: q.x, y: q.y });
  }
  return players.size > 0 ? { team: kicker.team, players } : null;
}

/** Faute de hors-jeu à siffler (le joueur fautif et l'endroit où il était). */
export type OffsideCall = NonNullable<MatchState["offsideCall"]>;

/**
 * Un joueur touche le ballon : hors-jeu s'il était signalé à la dernière frappe.
 * Une parade du gardien ne remet pas le compteur à zéro ; un vrai jeu du ballon, si.
 */
export function touchBall(
  S: MatchState,
  p: Player,
  save = false
): OffsideCall | null {
  const m = S.ball.offside;
  if (!m) return null;
  const at = m.players.get(p);
  if (at) {
    S.ball.offside = null;
    return { p, ...at };
  }
  if (!(save && p.team !== m.team)) S.ball.offside = null;
  return null;
}

/* ------------------------------------------------------------------ */
/* Cartons                                                             */
/* ------------------------------------------------------------------ */

export type Card = "yellow" | "red";
export interface Sanction {
  card: Card | null;
  reason: string;
}

/** Chance de carton jaune / rouge direct sur une faute ordinaire. */
export const YELLOW_CHANCE = 0.55;
export const STRAIGHT_RED_CHANCE = 0.012;

/**
 * Annulation d'une occasion de but manifeste : l'attaquant fauché filait vers le but
 * et plus aucun défenseur de champ ne se trouvait entre lui et le but.
 */
export function deniesGoalChance(
  S: MatchState,
  by: Player,
  on: Player
): boolean {
  const gx = ownGoalX(by.team);
  const dist = hyp(on.x - gx, on.y - F.cy);
  if (fracOf(on.team, on.x) < 0.6 || dist > 330) return false;
  return !S.players.some(
    (d) =>
      d.team === by.team &&
      d !== by &&
      d.role !== "GK" &&
      hyp(d.x - gx, d.y - F.cy) < dist - 5
  );
}

/**
 * Une équipe garde toujours au moins ce nombre de joueurs (un gardien et un joueur de champ) :
 * il n'y a pas de remplaçant pour un expulsé, alors l'arbitre n'exclut pas les derniers.
 */
export const MIN_ON_PITCH = 2;

/** Décision de l'arbitre sur une faute. */
export function judgeFoul(
  S: MatchState,
  by: Player,
  on: Player,
  inBox: boolean
): Sanction {
  const s = refereeCall(S, by, on, inBox);
  // Équipe déjà réduite au minimum : pas d'expulsion possible, l'arbitre se contente d'un avertissement
  if (
    s.card &&
    S.players.filter((q) => q.team === by.team).length <= MIN_ON_PITCH
  ) {
    return by.yellow > 0
      ? { card: null, reason: "" }
      : { card: "yellow", reason: s.reason };
  }
  return s;
}

function refereeCall(
  S: MatchState,
  by: Player,
  on: Player,
  inBox: boolean
): Sanction {
  if (deniesGoalChance(S, by, on)) {
    // Depuis 2016, dans la surface, le penalty suffit : jaune seulement
    return inBox
      ? { card: "yellow", reason: "occasion de but annulée" }
      : { card: "red", reason: "dernier défenseur" };
  }
  const r = S.rng();
  if (r < STRAIGHT_RED_CHANCE)
    return { card: "red", reason: "faute grossière" };
  if (r < STRAIGHT_RED_CHANCE + YELLOW_CHANCE)
    return { card: "yellow", reason: "jeu dangereux" };
  return { card: null, reason: "" };
}

/** Inscrit un carton ; renvoie true si le joueur est expulsé. */
export function book(
  S: MatchState,
  p: Player,
  card: Card,
  reason: string
): boolean {
  const team = S.teams[p.team].name;
  if (card === "yellow" && p.yellow === 0) {
    p.yellow = 1;
    S.yellows[p.team]++;
    S.stoppage += 20;
    log(
      S,
      `Carton jaune pour ${p.name} (${team}) — ${reason}`,
      p.team,
      "yellow"
    );
    S.flash = `🟨 Carton jaune : ${p.name}`;
    S.flashT = 1.8;
    return false;
  }
  const second = card === "yellow";
  if (second) {
    p.yellow = 2;
    S.yellows[p.team]++;
  }
  log(
    S,
    `Carton rouge pour ${p.name} (${team})${second ? " — deuxième jaune" : ` — ${reason}`}`,
    p.team,
    "red"
  );
  S.flash = `🟥 Carton rouge : ${p.name}`;
  S.flashT = 2.2;
  sendOff(S, p);
  return true;
}

/**
 * Fait sortir un joueur expulsé : il n'est pas remplacé, son équipe joue à un de moins.
 * Si c'est le gardien, un joueur de champ prend sa place dans les buts.
 */
export function sendOff(S: MatchState, p: Player): void {
  p.red = true;
  S.reds[p.team]++;
  S.stoppage += 40;
  S.players.splice(S.players.indexOf(p), 1);
  S.sentOff.push(p);
  const b = S.ball;
  if (b.owner === p) b.owner = null;
  if (b.target === p) b.target = null;
  b.offside?.players.delete(p);
  S.markOf.delete(p);
  for (const [d, a] of S.markOf) if (a === p) S.markOf.delete(d);

  const mates = S.players.filter((q) => q.team === p.team);
  if (p.role === "GK") {
    const stand = mates
      .filter((q) => q.role !== "GK")
      .sort((a, c) => a.base[0] - c.base[0])[0];
    if (stand) {
      stand.role = "GK";
      stand.base = p.base;
      stand.trait = "gardien";
      stand.st = { ...stand.st, gk: Math.max(2, stand.st.gk - 3) };
      log(S, `${stand.name} file dans les buts`, p.team, "info");
    }
  }
}

/* ------------------------------------------------------------------ */
/* Temps additionnel                                                   */
/* ------------------------------------------------------------------ */

/** Minutes de temps additionnel annoncées à la fin d'une mi-temps, selon les arrêts de jeu. */
export function addedMinutes(S: MatchState): number {
  const base = S.half === 1 ? 1 : 2;
  return clamp(Math.round(base + S.stoppage / 90 + S.rng()), 1, 8);
}
