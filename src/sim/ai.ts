import { atan2, clamp, cos, hyp, sin } from "../core/math";
import { range } from "../core/random";
import { TRAIT_MODS } from "../data/people";
import { daring } from "./attributes";
import {
  AREA_R,
  F,
  GB,
  GT,
  dirOf,
  fracOf,
  goalX,
  other,
  ownGoalX,
  toWorld,
} from "./field";
import {
  type PassOption,
  bestPass,
  clearBall,
  clearance,
  cross,
  lob,
  lobChance,
  pass,
  shoot,
} from "./actions";
import { AIR_Z, landingPoint } from "./physics";
import { secondLastDefender } from "./rules";
import { phaseOf } from "./strategy";
import type { MatchState, Phase, Player, Side } from "./types";

export interface Nearest {
  p: Player | null;
  d: number;
}

/** Adversaire le plus proche du joueur. */
export function nearestOpp(S: MatchState, p: Player): Nearest {
  let best: Player | null = null;
  let bd = Infinity;
  for (const o of S.players) {
    if (o.team === p.team) continue;
    const d = hyp(o.x - p.x, o.y - p.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return { p: best, d: bd };
}

const tacticOf = (S: MatchState, t: Side) => S.teams[t].tactic;

/**
 * Répartit les rôles du moment pour chaque équipe :
 * qui va au ballon (chaser), qui couvre (cover), et le marquage individuel de l'équipe qui défend.
 */
export function computeRoles(S: MatchState): void {
  const b = S.ball;
  // Ballon en l'air : on se répartit selon l'endroit où il va retomber
  const land = b.z > 0 || b.vz > 0 ? landingPoint(b) : null;
  const px = land ? land.x : b.x + b.vx * 0.3;
  const py = land ? land.y : b.y + b.vy * 0.3;
  for (const t of [0, 1] as const) {
    const outs = S.players
      .filter((p) => p.team === t && p.role !== "GK" && p !== b.owner)
      .sort((a, c) => hyp(a.x - px, a.y - py) - hyp(c.x - px, c.y - py));
    S.chaser[t] =
      !b.owner && b.target && b.target.team === t
        ? b.target
        : (outs[0] ?? null);
    S.cover[t] = outs.find((p) => p !== S.chaser[t]) ?? null;
  }

  // Marquage : chaque défenseur prend un adversaire différent, le plus proche de son poste
  S.markOf = new Map();
  if (!b.owner) return;
  const dt = other(b.owner.team);
  const markers = S.players.filter(
    (p) =>
      p.team === dt &&
      p.role !== "GK" &&
      p !== S.chaser[dt] &&
      p !== S.cover[dt]
  );
  const free = new Set(
    S.players.filter((o) => o.team !== dt && o.role !== "GK" && o !== b.owner)
  );
  const pairs: [number, Player, Player][] = [];
  for (const p of markers) {
    const f = formTarget(S, p, false);
    for (const o of free) {
      const d = hyp(o.x - f.x, o.y - f.y);
      if (d < 150) pairs.push([d, p, o]);
    }
  }
  pairs.sort((x, y) => x[0] - y[0]);
  for (const [, p, o] of pairs) {
    if (!S.markOf.has(p) && free.has(o)) {
      S.markOf.set(p, o);
      free.delete(o);
    }
  }
}

/**
 * Position « dans le bloc » : le poste de base, décalé selon le ballon, la tactique et le profil.
 * En attaque l'équipe s'étire (largeur, profondeur) ; en défense elle se resserre côté ballon.
 */
export function formTarget(
  S: MatchState,
  p: Player,
  attacking: boolean
): { x: number; y: number } {
  const b = S.ball;
  const tac = tacticOf(S, p.team);
  const mods = TRAIT_MODS[p.trait];
  const bf = fracOf(p.team, b.x);
  const ballFy = (b.y - F.t) / F.h;

  const phase = attacking ? phaseOf(S, p.team) : null;
  // Profondeur : le bloc suit le ballon, plus ou moins haut selon la ligne défensive et la phase de jeu
  let fx =
    p.base[0] +
    (bf - 0.45) * 0.55 +
    (attacking ? 0.1 : -0.06) +
    (tac.line - 0.5) * 0.16 +
    mods.depth * (attacking ? 1 : 0.4);
  if (phase) fx += PHASE_DEPTH[phase] * (p.role === "D" ? 0.5 : 1);
  // Peu discipliné : il rechigne à redescendre (sauf les défenseurs, tenus par la ligne)
  const lax = (6 - p.attr.discipline) / 5;
  if (!attacking && p.role !== "D" && lax > 0) fx += lax * 0.07;
  // La défense ne recule pas trop loin derrière le ballon : elle garde une ligne (et peut piéger un attaquant hors-jeu)
  if (p.role === "D")
    fx = clamp(
      attacking ? fx : Math.max(fx, bf - 0.24 + tac.line * 0.06),
      0.08,
      0.45 + tac.line * 0.2
    );
  else if (p.role === "M") fx = clamp(fx, 0.14, 0.8);
  // Les attaquants ne redescendent pas tous : ils restent à l'affût sur l'épaule du dernier défenseur
  else
    fx = clamp(
      attacking
        ? fx
        : Math.max(fx, Math.min(0.8, lastDefenderFrac(S, p.team) - 0.02)),
      0.22,
      0.9
    );

  // Largeur : on écarte en attaque, on se resserre côté ballon en défense
  let fy: number;
  if (attacking) {
    const stretch = 0.95 + tac.width * 0.35;
    fy = 0.5 + (p.base[1] - 0.5) * stretch;
    if (mods.wide) fy = p.base[1] < 0.5 ? 0.07 : 0.93;
    fy = fy * 0.85 + ballFy * 0.15;
    // … et quitte son couloir pour se balader
    if (lax > 0) fy += sin(S.time * 0.45 + p.phase) * lax * 0.12;
    // Progression et attaque : le bloc glisse vers le couloir choisi
    if ((phase === "progression" || phase === "attaque") && !mods.wide)
      fy += (S.plan.side - 0.5) * 0.22;
  } else {
    fy = 0.5 + (p.base[1] - 0.5) * 0.62 + (ballFy - 0.5) * 0.38;
  }
  return toWorld(p.team, fx, clamp(fy, 0.05, 0.95));
}

/** Décalage de profondeur du bloc selon la phase : on se pose en conservation, on monte en attaque. */
const PHASE_DEPTH: Record<Phase, number> = {
  conservation: -0.07,
  progression: 0,
  attaque: 0.06,
  contre: 0.08,
};

/**
 * L'équipe qui défend va-t-elle presser le porteur ? Ça dépend de son pressing
 * et de la zone du ballon (on presse toujours près de son propre but).
 */
export function shouldPress(S: MatchState, p: Player): boolean {
  const ballFromOwnGoal = fracOf(p.team, S.ball.x);
  const zone =
    (0.35 + tacticOf(S, p.team).press * 0.65) *
    TRAIT_MODS[p.trait].press *
    (0.85 + p.attr.aggression * 0.03);
  return ballFromOwnGoal < zone;
}

/** Décide où va chaque joueur à ce pas de temps (remplit tx, ty, spd). */
export function think(S: MatchState, p: Player, dt: number): void {
  const b = S.ball;
  const t = p.team;
  p.spd = 0.75;
  if (b.owner === p) return carrier(S, p, dt);
  if (p.role === "GK") return keeper(S, p);
  const poss: Side | null = b.owner ? b.owner.team : null;
  if (poss === t) return support(S, p);
  if (poss === null) {
    if (S.chaser[t] === p) return chase(S, p);
    const f = formTarget(S, p, b.last !== null && b.last.team === t);
    p.tx = f.x;
    p.ty = f.y;
    return;
  }
  // Le gardien adverse a le ballon en main : interdit de le charger, on sort de sa surface
  if (b.owner!.role === "GK") return leaveKeeper(S, p);
  // On défend (au sprint si l'adversaire part en contre)
  const counter = S.plan.team === poss && S.plan.phase === "contre";
  if (S.chaser[t] === p) return shouldPress(S, p) ? chase(S, p) : contain(S, p);
  if (S.cover[t] === p) {
    const og = ownGoalX(t);
    p.tx = b.x + (og - b.x) * 0.35;
    p.ty = b.y + (F.cy - b.y) * 0.35;
    p.spd = 0.9;
    return;
  }
  mark(S, p);
  if (counter && fracOf(t, b.x) < 0.6) p.spd = 1;
}

/** Quand le gardien adverse a le ballon, on reste au moins à cette distance de son but (hors de la surface). */
export const KEEPER_ROOM = AREA_R + 25;

/**
 * Gardien adverse ballon en main : personne ne le presse. Chacun garde son marquage,
 * mais à l'extérieur de la surface, le temps qu'il relance.
 */
export function leaveKeeper(S: MatchState, p: Player): void {
  mark(S, p);
  const gx = goalX(p.team);
  let dx = p.tx - gx;
  let dy = p.ty - F.cy;
  let d = hyp(dx, dy);
  if (d < 1) {
    dx = -dirOf(p.team);
    dy = 0;
    d = 1;
  }
  if (d < KEEPER_ROOM) {
    p.tx = gx + (dx / d) * KEEPER_ROOM;
    p.ty = clamp(F.cy + (dy / d) * KEEPER_ROOM, F.t + 10, F.b - 10);
  }
  // Encore dans la surface : on en sort sans traîner
  p.spd = hyp(p.x - gx, p.y - F.cy) < KEEPER_ROOM ? 1 : 0.8;
}

/** Course vers le ballon, en anticipant sa trajectoire. */
export function chase(S: MatchState, p: Player): void {
  const b = S.ball;
  p.spd = 1;
  if (b.z > 0 || b.vz > 0) {
    // Ballon aérien : on court vers son point de chute
    const land = landingPoint(b);
    p.tx = land.x;
    p.ty = land.y;
    return;
  }
  const T = Math.min(0.8, hyp(b.x - p.x, b.y - p.y) / 180);
  p.tx = b.x + b.vx * T * 0.7;
  p.ty = b.y + b.vy * T * 0.7;
}

/** Sans presser : rester entre le porteur et son but, à distance, pour fermer l'axe. */
export function contain(S: MatchState, p: Player): void {
  const b = S.ball;
  const og = ownGoalX(p.team);
  const dx = og - b.x;
  const dy = F.cy - b.y;
  const d = hyp(dx, dy) || 1;
  const gap = Math.min(70, d * 0.5);
  p.tx = b.x + (dx / d) * gap;
  p.ty = b.y + (dy / d) * gap;
  p.spd = 0.8;
}

/** Abscisse (en fraction depuis son but) du dernier défenseur adverse, hors gardien. */
export function lastDefenderFrac(S: MatchState, t: Side): number {
  let max = 0.5;
  for (const o of S.players)
    if (o.team !== t && o.role !== "GK") max = Math.max(max, fracOf(t, o.x));
  return max;
}

/**
 * Les coéquipiers les plus proches du porteur (hors gardien) : en conservation et en progression,
 * ils lui offrent des solutions courtes. Les attaquants restent devant (sauf en petit effectif).
 */
export function closeSupport(S: MatchState, c: Player): Player[] {
  // Calculé une fois par pas de jeu (tous les coéquipiers le demandent)
  if (
    supportCache.S === S &&
    supportCache.time === S.time &&
    supportCache.c === c
  )
    return supportCache.list;
  supportCache.S = S;
  supportCache.time = S.time;
  supportCache.c = c;
  const gap = (a: Player, b: Player): number =>
    hyp(a.x - c.x, a.y - c.y) - hyp(b.x - c.x, b.y - c.y);
  // À 5 ou moins, au coup d'envoi, les deux défenseurs sont à égale distance, à un arrondi près. Le second soutien
  // se place en bas : à égalité, on prend celui du bas, pour qu'il n'ait pas à traverser le terrain.
  // (Pas au-delà de 5 : cela changerait le score des matchs déjà joués dans les compétitions enregistrées.)
  const order =
    S.perTeam <= 5
      ? (a: Player, b: Player) => Math.round(gap(a, b) * 1e6) || b.y - a.y
      : gap;
  return (supportCache.list = S.players
    .filter(
      (q) =>
        q.team === c.team &&
        q !== c &&
        q.role !== "GK" &&
        (q.role !== "A" || S.perTeam <= 5)
    )
    .sort(order)
    .slice(0, 2));
}
const supportCache: {
  S: MatchState | null;
  time: number;
  c: Player | null;
  list: Player[];
} = { S: null, time: -1, c: null, list: [] };

/** Sans ballon, dans l'équipe qui attaque : chacun joue son rôle dans le plan de jeu. */
export function support(S: MatchState, p: Player): void {
  const b = S.ball;
  const c = b.owner!;
  const d = dirOf(p.team);
  const phase = phaseOf(S, p.team);
  const f = formTarget(S, p, true);
  const cf = fracOf(p.team, c.x);
  p.spd = phase === "contre" ? 0.95 : 0.82;
  let run = false;

  const close =
    phase === "conservation" || phase === "progression"
      ? closeSupport(S, c)
      : [];
  const rank = close.indexOf(p);
  if (rank >= 0) {
    // Triangle autour du porteur : une solution à côté, une autre en soutien
    // (en retrait pour faire tourner, en diagonale vers l'avant quand on progresse)
    const away = F.b - c.y > c.y - F.t ? 1 : -1;
    const side = rank === 0 ? away : -away;
    const gap = S.perTeam <= 5 ? 125 : 105;
    const ahead =
      phase === "progression" ? (rank === 0 ? 40 : 75) : rank === 0 ? 0 : -65;
    f.x = c.x + d * ahead;
    f.y = c.y + side * gap * (rank === 0 ? 1 : 0.75);
  } else {
    switch (p.trait) {
      case "buteur": {
        // Sur la ligne du dernier défenseur ; appel en profondeur quand l'équipe avance
        const last = lastDefenderFrac(S, p.team);
        run =
          phase === "contre" ||
          (phase !== "conservation" &&
            sin(S.time * 0.9 + p.phase) > 0.35 &&
            cf > 0.3);
        const fx = clamp(run ? last + 0.1 : last - 0.01, 0.45, 0.96);
        f.x = toWorld(p.team, fx, 0.5).x;
        f.y += cos(S.time * 0.7 + p.phase) * 30;
        if (run) p.spd = 1;
        break;
      }
      case "meneur":
        // Décroche pour offrir une solution au porteur
        f.x = c.x - d * (phase === "attaque" ? 20 : 45);
        f.y = c.y + (p.y > c.y ? 1 : -1) * 85;
        break;
      case "ailier":
        if (phase === "conservation") break; // reste large, à mi-hauteur : il étire le bloc adverse
        f.x = toWorld(p.team, clamp(cf + 0.12, 0.3, 0.9), 0.5).x;
        // Ballon de l'autre côté dans le dernier tiers : il attaque le second poteau
        if (
          phase === "attaque" &&
          Math.abs(c.y - F.cy) > 90 &&
          (p.y - F.cy) * (c.y - F.cy) < 0
        ) {
          f.x = toWorld(p.team, 0.9, 0.5).x;
          f.y = F.cy - Math.sign(c.y - F.cy) * 45;
          p.spd = 0.95;
        }
        if (phase === "contre") p.spd = 1;
        break;
      case "defenseur":
        // Reste derrière pour couvrir une perte de balle
        f.x = toWorld(p.team, Math.min(fracOf(p.team, f.x), 0.42), 0.5).x;
        break;
      default:
        if (p.role === "A") {
          // Attaquant : sur la ligne de la défense, il fixe les défenseurs ; il prend la profondeur quand on avance
          const last = lastDefenderFrac(S, p.team);
          run =
            phase === "contre" ||
            (phase !== "conservation" &&
              sin(S.time * 1.1 + p.phase) > 0.55 &&
              cf > 0.35);
          let fx = run
            ? last + 0.1
            : Math.max(fracOf(p.team, f.x), last - 0.02);
          // Attaque placée, ballon sur un côté : il va dans la surface
          if (phase === "attaque" && Math.abs(c.y - F.cy) > 90)
            fx = Math.max(fx, 0.87);
          f.x = toWorld(p.team, clamp(fx, 0.4, 0.96), 0.5).x;
          f.y += cos(S.time * 0.9 + p.phase) * 40;
          p.spd = run ? 1 : 0.92;
        } else if (phase === "attaque" && p.role === "M") {
          // Les milieux viennent à l'entrée de la surface pour les ballons en retrait
          f.x = toWorld(p.team, Math.max(fracOf(p.team, f.x), 0.68), 0.5).x;
        }
    }
  }

  // Rester en jeu : pas plus loin que l'avant-dernier défenseur (sauf pendant un appel) ;
  // un joueur peu discipliné laisse traîner un pied devant la ligne
  const line =
    secondLastDefender(S, p.team) + Math.max(0, 6 - p.attr.discipline) * 0.006;
  if (!run && fracOf(p.team, f.x) > line)
    f.x = toWorld(p.team, Math.max(0.5, line - 0.005), 0.5).x;

  // Se démarquer : s'écarter de l'adversaire le plus proche
  const o = nearestOpp(S, p);
  if (o.p && o.d < 55) {
    f.x += (p.x - o.p.x) * 0.9;
    f.y += (p.y - o.p.y) * 0.9;
  }
  p.tx = clamp(f.x, F.l + 10, F.r - 10);
  p.ty = clamp(f.y, F.t + 10, F.b - 10);
}

/** Marquage : se placer entre son adversaire et son propre but ; sinon tenir sa zone. */
export function mark(S: MatchState, p: Player): void {
  const target = S.markOf.get(p);
  if (target) {
    const a = atan2(F.cy - target.y, ownGoalX(p.team) - target.x);
    const gap = p.trait === "recuperateur" ? 18 : 26;
    p.tx = target.x + cos(a) * gap;
    p.ty = target.y + sin(a) * gap;
    // On tient la ligne au lieu de suivre un appel en profondeur : l'attaquant peut se retrouver hors-jeu
    const fb = fracOf(p.team, S.ball.x);
    if (fb > 0.35) {
      const line = clamp(
        fb - 0.28,
        0.08 + S.teams[p.team].tactic.line * 0.15,
        0.6
      );
      if (fracOf(p.team, p.tx) < line) p.tx = toWorld(p.team, line, 0.5).x;
    }
  } else {
    const f = formTarget(S, p, false);
    p.tx = f.x;
    p.ty = f.y;
  }
  // Repli : les disciplinés se donnent, les autres trottinent
  p.spd = 0.85 * (0.85 + p.attr.discipline * 0.025);
}

/** Gardien : suit le ballon sur sa ligne, plonge sur les tirs, sort sur les ballons dans sa surface. */
export function keeper(S: MatchState, p: Player): void {
  const b = S.ball;
  const t = p.team;
  const og = ownGoalX(t);
  const d = dirOf(t);
  let ty = clamp(F.cy + (b.y - F.cy) * 0.45, GT + 8, GB - 8);
  let tx = og + d * 18;
  const bd = hyp(b.x - og, b.y - F.cy);
  if (bd < 300) tx = og + d * (18 + (300 - bd) * 0.08);
  p.spd = 0.9;

  if (!b.owner && b.target === p) {
    // Passe en retrait d'un partenaire : il va au-devant du ballon
    const T = Math.min(0.5, hyp(b.x - p.x, b.y - p.y) / 300);
    tx = b.x + b.vx * T;
    ty = b.y + b.vy * T;
    p.spd = 1;
  } else if (!b.owner && b.kind === "shot" && b.last && b.last.team !== t) {
    if (b.diveY !== null) {
      ty = b.diveY; // penalty : le gardien a choisi son côté
    } else if (Math.abs(b.vx) > 1) {
      const T = (og + d * 14 - b.x) / b.vx;
      if (T > 0) ty = clamp(b.y + b.vy * T, GT - 12, GB + 12);
    }
    tx = og + d * 14;
    p.spd = 1.6; // plongeon
  } else if (!b.owner && b.z > AIR_Z && b.last && b.last.team !== t) {
    // Centre ou ballon aérien adverse qui retombe dans la surface : le gardien sort le capter
    const land = landingPoint(b);
    if (hyp(land.x - og, land.y - F.cy) < AREA_R * 0.75) {
      tx = land.x;
      ty = land.y;
      p.spd = 1.1;
    }
  } else if (!b.owner && bd < AREA_R) {
    const myD = hyp(b.x - p.x, b.y - p.y);
    const oppCloser = S.players.some(
      (o) => o.team !== t && hyp(b.x - o.x, b.y - o.y) < myD
    );
    if (!oppCloser || bd < 60) {
      tx = b.x;
      ty = b.y;
      p.spd = 1.1;
    }
  }
  p.tx = tx;
  p.ty = ty;
}

/** Allure du porteur selon la phase : il temporise en conservation, il file en contre. */
const CARRY_SPEED: Record<Phase, number> = {
  conservation: 0.68,
  progression: 0.82,
  attaque: 0.88,
  contre: 1,
};
/** Portée de tir selon la phase : pas de frappe lointaine pendant qu'on construit. */
const SHOT_REACH: Record<Phase, number> = {
  conservation: 0.55,
  progression: 0.8,
  attaque: 1,
  contre: 1,
};

/** Envie de jouer la passe proposée, selon la phase, la pression et le risque. */
export function passWant(
  q: PassOption,
  phase: Phase,
  pressed: boolean
): number {
  // Passe interceptable : seulement en dernier recours
  if (q.safe < 0.02) return pressed ? 0.2 : 0.02;
  switch (phase) {
    case "conservation":
      return pressed ? 0.9 : q.safe < 0.1 ? 0.1 : q.s > 0 ? 0.45 : 0.22;
    case "progression":
      return pressed ? 0.85 : q.prog > 40 ? 0.5 : q.s > 20 ? 0.22 : 0.06;
    case "attaque":
      return pressed ? 0.75 : q.s > 40 ? 0.45 : 0.14;
    case "contre":
      return q.prog > 60 ? 0.55 : pressed ? 0.6 : 0.05;
  }
}

/** Porteur du ballon : tirer, centrer, passer, garder ou dribbler, selon le plan de jeu, son profil et la tactique. */
export function carrier(S: MatchState, p: Player, dt: number): void {
  const t = p.team;
  const d = dirOf(t);
  const gx = goalX(t);
  const mods = TRAIT_MODS[p.trait];
  const tac = tacticOf(S, t);
  const phase = phaseOf(S, t);
  p.spd = CARRY_SPEED[phase];

  if (p.role === "GK") {
    p.hold += dt;
    p.tx = p.x;
    p.ty = p.y;
    p.decide -= dt;
    if (p.hold > 0.9 && p.decide <= 0) {
      p.decide = 0.15;
      // Relance courte vers un partenaire libre ; les équipes directes (ou faute de solution) dégagent loin
      const q = bestPass(S, p);
      if (q && q.safe > 0.05 && q.s > -60) pass(S, p, q.p);
      else if (p.hold > 2.2 || S.rng() < tac.directness * tac.directness * 0.1)
        clearBall(S, p);
    }
    return;
  }

  p.decide -= dt;
  const opp = nearestOpp(S, p);
  const pressed = opp.d < 45 + S.pr * 2;
  const dGoal = hyp(gx - p.x, F.cy - p.y);
  const bf = fracOf(t, p.x);
  // Un adversaire arrive sur lui : il réagit tout de suite (plus vite s'il est bon passeur)
  // (« hold » retient qu’il est déjà sous pression : il ne réagit qu’une fois)
  if (pressed && p.hold === 0)
    p.decide = Math.min(p.decide, 0.02 + (11 - p.st.passe) * 0.012);
  p.hold = pressed ? 1 : 0;
  if (p.decide <= 0) {
    // Fatigué, il met plus de temps à se décider
    p.decide = range(S.rng, 0.18, 0.36) * (1 + 0.4 * p.fatigue);
    const dare = daring(p);
    const shotRange =
      (150 + p.st.tir * 12 + mods.shootRange + (dare - 5) * 6) *
      SHOT_REACH[phase];
    if (dGoal < shotRange && Math.abs(p.y - F.cy) < dGoal * 0.85 + 20) {
      const prob =
        0.06 +
        (1 - dGoal / shotRange) * 0.5 +
        (pressed ? 0.1 : 0) +
        mods.shootBias +
        (dare - 5) * 0.015;
      if (S.rng() < prob)
        return lobChance(S, p) && S.rng() < 0.5 + p.st.tir * 0.03
          ? lob(S, p)
          : shoot(S, p);
    }
    // Arrivé près de la ligne de but adverse, sur le côté : on centre
    if (
      (phase === "attaque" || phase === "contre") &&
      bf > 0.76 &&
      Math.abs(p.y - F.cy) > 110 &&
      S.rng() < (mods.wide ? 0.6 : 0.25)
    )
      return cross(S, p);

    const q = bestPass(S, p);
    // Celui qui ose garde plus volontiers le ballon pour dribbler
    if (
      q &&
      S.rng() <
        Math.min(
          0.95,
          passWant(q, phase, pressed) *
            mods.passWant *
            tac.passing *
            (1.25 - dare * 0.05)
        )
    )
      return pass(S, p, q.p);
    // Pressé près de son but sans solution sûre : on dégage (surtout les défenseurs rugueux)
    if (
      p.role !== "A" &&
      bf < 0.32 &&
      pressed &&
      (!q || q.safe < 0) &&
      S.rng() < 0.5 * mods.clear
    )
      return clearance(S, p);
  }

  let tx: number;
  let ty: number;
  if (phase === "conservation") {
    // On garde le ballon : on avance doucement et on protège le ballon dos à l'adversaire
    tx = p.x + d * 35;
    ty = p.y + (F.cy - p.y) * 0.1;
    if (opp.p && opp.d < 100) {
      const k = 70 / Math.max(opp.d, 20);
      tx = p.x + (p.x - opp.p.x) * k + d * 15;
      ty = p.y + (p.y - opp.p.y) * k;
      // Pas de recul dans sa propre surface
      if (bf < 0.15 && (tx - p.x) * d < 0) tx = p.x + d * 10;
    }
  } else {
    // Vers l'avant : par le couloir choisi en progression, vers le but en attaque et en contre
    tx = p.x + d * (phase === "contre" ? 120 : 90);
    const laneY = F.t + S.plan.side * F.h;
    ty =
      phase === "progression"
        ? p.y + (laneY - p.y) * 0.3
        : mods.wide && bf < 0.78
          ? p.y
          : p.y + (F.cy - p.y) * 0.25;
    if (opp.p && opp.d < 90 && (opp.p.x - p.x) * d > -10)
      ty += (p.y > opp.p.y ? 1 : -1) * (mods.dribble > 0 ? 75 : 60);
  }
  p.tx = clamp(tx, F.l + 15, F.r - 15);
  p.ty = clamp(ty, F.t + 15, F.b - 15);
}
