import { keeper } from "./ai";
import { pauseFor, log } from "./clock";
import { CENTER_R, F, other } from "./field";
import { movePlayer, updateBall } from "./physics";
import { penaltySpot, restartStep, startRestart } from "./restarts";
import type { MatchState, Player, Shootout, Side } from "./types";

/** Nombre de tirs par équipe avant la mort subite. */
export const SHOOTOUT_ROUNDS = 5;
export const SHOOTOUT_PAUSE = 1.4;

/**
 * Vainqueur de la séance, ou null si elle doit continuer.
 * Pendant les 5 premiers tirs, on s'arrête dès qu'une équipe ne peut plus être rattrapée ;
 * ensuite (mort subite), on compare après chaque paire de tirs.
 */
export function shootoutWinner(
  kicks: [boolean[], boolean[]],
  rounds = SHOOTOUT_ROUNDS
): Side | null {
  const [k0, k1] = kicks;
  const g0 = k0.filter(Boolean).length;
  const g1 = k1.filter(Boolean).length;
  if (k0.length <= rounds && k1.length <= rounds) {
    const left0 = rounds - k0.length;
    const left1 = rounds - k1.length;
    if (g0 > g1 + left1) return 0;
    if (g1 > g0 + left0) return 1;
    return null;
  }
  if (k0.length === k1.length && g0 !== g1) return g0 > g1 ? 0 : 1;
  return null;
}

/** Ordre des tireurs : les meilleurs tireurs d'abord, le gardien en dernier. */
export function shootoutOrder(S: MatchState, t: Side): Player[] {
  const team = S.players.filter((p) => p.team === t);
  return [
    ...team.filter((p) => p.role !== "GK").sort((a, c) => c.st.tir - a.st.tir),
    ...team.filter((p) => p.role === "GK"),
  ];
}

export const shootoutScore = (so: Shootout): [number, number] => [
  so.kicks[0].filter(Boolean).length,
  so.kicks[1].filter(Boolean).length,
];

/** Égalité à la fin du temps réglementaire : on passe aux tirs au but. */
export function beginShootout(S: MatchState): void {
  // Autant de tireurs de chaque côté : l'équipe la plus nombreuse retire ses joueurs en trop
  const orders = [shootoutOrder(S, 0), shootoutOrder(S, 1)];
  const n = Math.min(orders[0]!.length, orders[1]!.length);
  S.shootout = {
    kicks: [[], []],
    current: 0,
    order: [orders[0]!.slice(0, n), orders[1]!.slice(0, n)],
    inFlight: false,
    winner: null,
    taker: null,
  };
  S.restart = null;
  S.notice = null;
  log(
    S,
    `Égalité ${S.score[0]}–${S.score[1]} : place aux tirs au but !`,
    null,
    "whistle"
  );
  pauseFor(S, "TIRS AU BUT", 2.2, { type: "shootoutKick" });
}

/** Prépare le tir suivant : les joueurs au rond central, le tireur face au gardien. */
export function setupShootoutKick(S: MatchState): void {
  const so = S.shootout!;
  const t = so.current;
  const order = so.order[t];
  const taker = order[so.kicks[t].length % order.length]!;
  // Tout le monde attend au milieu, sauf le gardien qui défend et le tireur
  const waiting = S.players.filter(
    (p) => p !== taker && !(p.role === "GK" && p.team !== t)
  );
  waiting.forEach((p, i) => {
    const side = p.team === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    Object.assign(p, {
      x: F.cx + side * (12 + (row % 3) * 22),
      y: F.cy - CENTER_R + 10 + Math.floor(row / 3) * 22,
      vx: 0,
      vy: 0,
    });
  });
  // Chaque tir repart de zéro : personne ne garde le délai de son dernier contact
  // (sinon un gardien qui vient de tirer ou de repousser ne pourrait plus rien arrêter)
  for (const p of S.players) Object.assign(p, { cool: 0, tcd: 0 });
  const spot = penaltySpot(t);
  Object.assign(taker, {
    x: spot.x - (t === 0 ? 1 : -1) * 40,
    y: F.cy,
    vx: 0,
    vy: 0,
  });
  startRestart(S, "penalty", t, spot.x, spot.y, taker);
  S.restart!.slots = new Map(waiting.map((p) => [p, { x: p.x, y: p.y }]));
  const gk = S.players.find((p) => p.role === "GK" && p.team !== t);
  if (gk) {
    Object.assign(gk, {
      x: t === 0 ? F.r - 8 : F.l + 8,
      y: F.cy,
      vx: 0,
      vy: 0,
    });
    S.restart!.slots.set(gk, { x: gk.x, y: gk.y });
  }
  S.notice = `Tirs au but — ${S.teams[t].name} : ${taker.name} (n°${taker.num})`;
  so.taker = taker;
  so.inFlight = false;
}

/** Enregistre le résultat d'un tir et décide de la suite. */
export function recordKick(S: MatchState, scored: boolean): void {
  const so = S.shootout!;
  const t = so.current;
  so.kicks[t].push(scored);
  so.inFlight = false;
  const taker = so.taker;
  const [a, b] = shootoutScore(so);
  log(
    S,
    `Tir au but : ${taker ? taker.name : "?"} ${scored ? "marque" : "rate"} (${a}–${b})`,
    t,
    "shootout"
  );
  so.winner = shootoutWinner(so.kicks);
  if (so.winner !== null) {
    pauseFor(S, scored ? "BUT !" : "RATÉ !", SHOOTOUT_PAUSE, { type: "end" });
  } else {
    so.current = other(t);
    pauseFor(S, scored ? "BUT !" : "RATÉ !", SHOOTOUT_PAUSE, {
      type: "shootoutKick",
    });
  }
}

/** Un pas de temps pendant la séance de tirs au but (le chrono est arrêté). */
export function shootoutStep(S: MatchState, dt: number): void {
  const so = S.shootout!;
  if (S.restart) {
    restartStep(S, dt);
    if (!S.restart) so.inFlight = true;
    return;
  }
  if (!so.inFlight) return;
  for (const p of S.players) {
    p.cool = Math.max(0, p.cool - dt);
    if (p.role === "GK" && p.team !== so.current) keeper(S, p);
    else {
      p.tx = p.x;
      p.ty = p.y;
    }
    movePlayer(p, dt, S.pr, S.ball);
  }
  const ev = updateBall(S, dt);
  if (ev?.type === "goal") return recordKick(S, ev.team === so.current);
  if (ev?.type === "out" || S.ball.kind === null) return recordKick(S, false);
}
