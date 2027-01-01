import { type Rng, mulberry32, randomSeed } from "../core/random";
import { awayKit } from "../data/teams";
import { type Lineup, pickLineup, squadOf } from "../data/squads";
import { SCAN_AFTER, perceivedBall, revealBall, updateVision } from "./vision";
import { computeRoles, think } from "./ai";
import { extraMinute, log, minute, pauseFor, realMinute } from "./clock";
import { F, dirOf, fracOf, other, toWorld } from "./field";
import { type Slot, makeFormation, playerRadius } from "./formation";
import {
  type Foul,
  movePlayer,
  separate,
  tackles,
  updateBall,
} from "./physics";
import {
  inPenaltyArea,
  restartForFoul,
  restartForOffside,
  restartForOut,
  restartStep,
} from "./restarts";
import { makePlayer } from "./roster";
import { newPlan, updatePlan } from "./strategy";
import { addedMinutes, book, judgeFoul } from "./rules";
import {
  beginShootout,
  setupShootoutKick,
  shootoutScore,
  shootoutStep,
} from "./shootout";
import type { Ball, Kit, MatchState, Player, Side, TeamDef } from "./types";
import { boost, calmDown, teamBoost, tire } from "./attributes";

export {
  GAME_MINUTES,
  extraMinute,
  gameSeconds,
  log,
  minute,
  minuteLabel,
  playedSeconds,
} from "./clock";

/** Durée réelle d'un match à vitesse ×1 (secondes) : 90 minutes de jeu en 3 minutes. */
export const MATCH_DURATION = 180;

export const GOAL_PAUSE = 2.2;
export const HALFTIME_PAUSE = 2.5;
/** Durée d'affichage d'une petite annonce (« Avantage ! »). */
export const FLASH_TIME = 1.4;
/** Chance que l'arbitre laisse l'avantage sur une faute dans le dernier tiers. */
export const ADVANTAGE_CHANCE = 0.4;

export interface MatchOptions {
  teamA: TeamDef;
  teamB: TeamDef;
  /** Durée réelle du match en secondes (à vitesse ×1) : MATCH_DURATION par défaut, plus court dans les tests. */
  duration?: number;
  playersPerTeam: number;
  /** Graine du hasard : même graine → même match. */
  seed?: number;
  rng?: Rng;
  /** Équipe qui reçoit (garde son maillot domicile) : 0 par défaut. */
  home?: Side;
  /** Graine des compositions : la même graine redonne les mêmes titulaires (celles de l'aperçu). */
  lineupSeed?: number;
  /** Le nul est accepté (championnat) : pas de tirs au but en cas d'égalité. */
  allowDraw?: boolean;
  /** Composition imposée de l'équipe A (mon club) : remplace le tirage, qui a lieu quand même. */
  lineupA?: Lineup;
  /** Formation imposée de l'équipe A (autant de postes que de joueurs). */
  formA?: readonly Slot[];
  /** Maillot imposé de l'équipe A. */
  kitA?: Kit;
  /** Les mêmes, pour l'équipe B (défi entre deux clubs). */
  lineupB?: Lineup;
  formB?: readonly Slot[];
  kitB?: Kit;
}

/** Titulaires et remplaçants des deux équipes, tirés avec le hasard donné. */
export function pickLineups(
  teamA: TeamDef,
  teamB: TeamDef,
  playersPerTeam: number,
  rng: Rng
): [Lineup, Lineup] {
  const roles = makeFormation(playersPerTeam).map((s) => s.role);
  const taken = new Set<string>();
  return [
    pickLineup(squadOf(teamA.id), roles, rng, 7, taken),
    pickLineup(squadOf(teamB.id), roles, rng, 7, taken),
  ];
}

export function createMatch(o: MatchOptions): MatchState {
  const duration = o.duration ?? MATCH_DURATION;
  if (!(duration > 0)) throw new RangeError(`Durée invalide : ${duration}`);
  const form = makeFormation(o.playersPerTeam);
  const rng = o.rng ?? mulberry32(o.seed ?? randomSeed());
  const home: Side = o.home ?? 0;
  const lineups = pickLineups(
    o.teamA,
    o.teamB,
    o.playersPerTeam,
    o.lineupSeed === undefined ? rng : mulberry32(o.lineupSeed)
  );
  if (o.lineupA) lineups[0] = o.lineupA;
  if (o.lineupB) lineups[1] = o.lineupB;

  for (const f of [o.formA, o.formB])
    if (f && f.length !== o.playersPerTeam)
      throw new RangeError(
        `Formation à ${f.length} joueurs pour ${o.playersPerTeam}`
      );

  const S: MatchState = {
    rng,
    tick: 0,
    teams:
      home === 0
        ? [
            { ...o.teamA, k: o.teamA.kit },
            { ...o.teamB, k: awayKit(o.teamA, o.teamB) },
          ]
        : [
            { ...o.teamA, k: awayKit(o.teamB, o.teamA) },
            { ...o.teamB, k: o.teamB.kit },
          ],
    home,
    players: [],
    ball: {
      x: F.cx,
      y: F.cy,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      owner: null,
      last: null,
      kind: null,
      target: null,
      forced: null,
      diveY: null,
      offside: null,
    },
    pr: playerRadius(o.playersPerTeam),
    score: [0, 0],
    time: 0,
    dur: duration,
    half: 1,
    stoppage: 0,
    added: null,
    extra: 0,
    perTeam: o.playersPerTeam,
    freeze: 0,
    pending: null,
    banner: null,
    notice: null,
    flash: null,
    flashT: 0,
    restart: null,
    shootout: null,
    allowDraw: o.allowDraw ?? false,
    over: false,
    shots: [0, 0],
    onTarget: [0, 0],
    passes: [0, 0],
    saves: [0, 0],
    tackles: [0, 0],
    corners: [0, 0],
    fouls: [0, 0],
    yellows: [0, 0],
    reds: [0, 0],
    offsides: [0, 0],
    sentOff: [],
    bench: [lineups[0]!.bench, lineups[1]!.bench],
    offsideCall: null,
    goals: [],
    poss: [0, 0],
    chaser: [null, null],
    cover: [null, null],
    markOf: new Map(),
    plan: newPlan(),
    events: [],
  };

  if (o.kitA) S.teams[0].k = o.kitA;
  if (o.kitB) S.teams[1].k = o.kitB;

  for (const t of [0, 1] as const) {
    ((t === 0 ? o.formA : o.formB) ?? form).forEach((slot, i) => {
      S.players.push(
        makePlayer(
          rng,
          t,
          S.teams[t].st,
          slot.role,
          [slot.fx, slot.fy],
          lineups[t]!.starters[i]!
        )
      );
    });
  }

  kickoff(S, 0);
  log(
    S,
    `Coup d'envoi ! ${S.teams[0].name} contre ${S.teams[1].name}`,
    null,
    "whistle"
  );
  return S;
}

/** Joueur qui donne le coup d'envoi : le joueur de champ le plus avancé et le plus central. */
export function kickoffTaker(S: MatchState, t: Side): Player {
  const team = S.players.filter((p) => p.team === t);
  const field = team.filter((p) => p.role !== "GK");
  const taker = (field.length > 0 ? field : team).sort(
    (a, c) =>
      c.base[0] - a.base[0] ||
      Math.abs(a.base[1] - 0.5) - Math.abs(c.base[1] - 0.5)
  )[0];
  if (!taker) throw new Error(`Aucun joueur dans l'équipe ${t}`);
  return taker;
}

/** Replace tout le monde dans son camp et donne le ballon à l'équipe t au rond central. */
export function kickoff(S: MatchState, t: Side): void {
  const b = S.ball;
  Object.assign(b, {
    x: F.cx,
    y: F.cy,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    owner: null,
    kind: null,
    target: null,
    forced: null,
    diveY: null,
    offside: null,
  });
  S.restart = null;
  S.notice = null;
  S.plan = newPlan();
  revealBall(S);
  for (const p of S.players) {
    const w = toWorld(p.team, Math.min(p.base[0], 0.4), p.base[1]);
    Object.assign(p, {
      x: w.x,
      y: w.y,
      vx: 0,
      vy: 0,
      cool: 0,
      tcd: 0,
      hold: 0,
      face: p.team === 0 ? 0 : Math.PI,
    });
  }
  const taker = kickoffTaker(S, t);
  taker.x = F.cx - dirOf(t) * 16;
  taker.y = F.cy;
  b.owner = taker;
  b.last = taker;
  taker.decide = 0.5;
}

/** Fin d'une pause de jeu : on enchaîne sur l'action prévue. */
function resume(S: MatchState): void {
  S.banner = null;
  const next = S.pending;
  S.pending = null;
  if (!next) return;
  if (next.type === "kickoff") kickoff(S, next.team);
  else if (next.type === "shootoutKick") setupShootoutKick(S);
  else endMatch(S);
}

/** Petite annonce temporaire en haut du terrain. */
function flash(S: MatchState, text: string): void {
  S.flash = text;
  S.flashT = FLASH_TIME;
}

/** Fait avancer l'horloge ; renvoie true si la mi-temps (ou le match) vient de se terminer. */
function tickClock(S: MatchState, dt: number): boolean {
  const end = S.half === 1 ? S.dur / 2 : S.dur;
  if (S.added === null) {
    S.time = Math.min(end, S.time + dt);
    if (S.time >= end) {
      S.added = addedMinutes(S);
      log(
        S,
        `Temps additionnel : ${S.added} minute${S.added > 1 ? "s" : ""}`,
        null,
        "info"
      );
      flash(S, `+${S.added}`);
    }
    return false;
  }
  S.extra += dt;
  // L'arbitre laisse un penalty aller à son terme
  const busy = S.restart?.kind === "penalty" || S.ball.forced !== null;
  if (S.extra < S.added * realMinute(S) || busy) return false;
  endPeriod(S);
  return true;
}

function endPeriod(S: MatchState): void {
  if (S.half === 1) {
    log(S, `Mi-temps : ${S.score[0]} – ${S.score[1]}`, null, "whistle");
    Object.assign(S, {
      half: 2,
      time: S.dur / 2,
      added: null,
      extra: 0,
      stoppage: 0,
      restart: null,
      notice: null,
    });
    // La pause fait du bien aux jambes
    for (const p of S.players) p.fatigue *= 0.7;
    pauseFor(S, "MI-TEMPS", HALFTIME_PAUSE, { type: "kickoff", team: 1 });
    return;
  }
  if (S.score[0] === S.score[1] && !S.allowDraw) beginShootout(S);
  else endMatch(S);
}

/** Avance la simulation d'un pas de temps dt (en secondes réelles). */
export function step(S: MatchState, dt: number): void {
  if (S.over) return;
  S.tick++;

  if (S.freeze > 0) {
    S.freeze -= dt;
    if (S.freeze <= 0) resume(S);
    return;
  }

  if (S.shootout) return shootoutStep(S, dt);

  if (S.flashT > 0) {
    S.flashT -= dt;
    if (S.flashT <= 0) S.flash = null;
  }
  if (tickClock(S, dt)) return;

  for (const p of S.players) {
    p.cool = Math.max(0, p.cool - dt);
    p.tcd = Math.max(0, p.tcd - dt);
  }

  // Remise en jeu en cours : le chrono tourne, les joueurs se placent
  if (S.restart) {
    revealBall(S);
    return restartStep(S, dt);
  }

  // Chacun décide d'après ce qu'il voit (ou se rappelle) du ballon, pas d'après sa vraie position
  updateVision(S, dt);
  updatePlan(S, dt);
  computeRoles(S);
  const real = S.ball;
  for (const p of S.players) {
    if (real.owner === p) {
      think(S, p, dt);
      continue;
    }
    S.ball = perceivedBall(S, p, seen);
    think(S, p, dt);
    S.ball = real;
  }
  for (const p of S.players) {
    movePlayer(p, dt, S.pr, p.mem, p.mem.unseen > SCAN_AFTER);
    tire(S, p, dt);
    calmDown(S, p, dt);
  }
  separate(S.players, S.pr);

  const foul = tackles(S);
  if (foul) {
    onFoul(S, foul);
    return;
  }

  const ev = updateBall(S, dt);
  const off = S.offsideCall;
  if (off) {
    S.offsideCall = null;
    S.offsides[off.p.team]++;
    log(
      S,
      `Hors-jeu de ${off.p.name} (${S.teams[off.p.team].name})`,
      off.p.team,
      "offside"
    );
    restartForOffside(S, off);
    return;
  }
  if (ev?.type === "goal") onGoal(S, ev.team);
  else if (ev?.type === "out") {
    const r = restartForOut(S, ev);
    if (r.kind === "corner")
      log(S, `Corner pour ${S.teams[r.team].name}`, r.team, "corner");
  } else if (S.ball.owner) S.poss[S.ball.owner.team] += dt;
}

/** Ballon « perçu », réutilisé à chaque pas pour ne pas allouer d'objet par joueur. */
const seen = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  z: 0,
  vz: 0,
  owner: null,
  last: null,
  kind: null,
  target: null,
  forced: null,
  diveY: null,
  offside: null,
} as Ball;

/** Faute : carton éventuel, avantage, coup franc ou penalty. */
function onFoul(S: MatchState, foul: Foul): void {
  const { by, on } = foul;
  const inBox = inPenaltyArea(by.team, on.x, on.y);
  const sanction = judgeFoul(S, by, on, inBox);
  // Avantage : l'équipe qui a subi la faute garde le ballon dans le dernier tiers
  const advantage =
    !inBox &&
    S.ball.owner === on &&
    fracOf(on.team, on.x) > 0.66 &&
    S.rng() < ADVANTAGE_CHANCE;

  if (inBox) {
    S.stoppage += 40;
    log(
      S,
      `Penalty pour ${S.teams[on.team].name} ! Faute de ${by.name} sur ${on.name}`,
      on.team,
      "penalty"
    );
  } else if (advantage) {
    log(
      S,
      `Faute de ${by.name} sur ${on.name}, l'arbitre laisse l'avantage`,
      on.team,
      "info"
    );
    flash(S, "Avantage !");
  }
  if (sanction.card) book(S, by, sanction.card, sanction.reason);
  if (!advantage) restartForFoul(S, foul);
}

function onGoal(S: MatchState, t: Side): void {
  const b = S.ball;
  const sc = b.last;
  const penalty = b.forced !== null;
  S.score[t]++;
  S.stoppage += 30;
  // Le but fait gonfler le moral de l'équipe (et du buteur), l'autre accuse le coup
  teamBoost(S, t, 0.25);
  teamBoost(S, other(t), -0.2);
  if (sc && sc.team === t) boost(sc, 0.3);
  b.vx *= 0.15;
  b.vy *= 0.15;
  b.forced = null;
  b.diveY = null;
  b.offside = null;
  let who: string;
  if (sc && sc.team === t) {
    sc.goals++;
    who = `${sc.name} (n°${sc.num})${penalty ? " sur penalty" : ""}`;
  } else {
    who = sc
      ? `contre son camp ${/^[aeiouyàâéèêîïôûhAEIOUYÀÂÉÈÊÎÏÔÛH]/.test(sc.name) ? "d’" : "de "}${sc.name}`
      : "contre son camp";
  }
  S.goals.push({
    team: t,
    name: sc ? sc.name : "?",
    minute: minute(S),
    extra: extraMinute(S),
    penalty,
    ownGoal: !(sc && sc.team === t),
  });
  log(
    S,
    `BUT pour ${S.teams[t].name} ! ${who}  [${S.score[0]}–${S.score[1]}]`,
    t,
    "goal"
  );
  pauseFor(S, "BUT !", GOAL_PAUSE, { type: "kickoff", team: other(t) });
}

/** Vainqueur du match, tirs au but compris (null en cas d'égalité). */
export function winner(S: MatchState): Side | null {
  if (S.shootout && S.shootout.winner !== null) return S.shootout.winner;
  const [a, b] = S.score;
  return a === b ? null : a > b ? 0 : 1;
}

/** Meilleur buteur (null si aucun but marqué par un joueur dans le bon camp). */
export function topScorer(S: MatchState): Player | null {
  return (
    [...S.players, ...S.sentOff]
      .filter((p) => p.goals > 0)
      .sort((x, y) => y.goals - x.goals)[0] ?? null
  );
}

function endMatch(S: MatchState): void {
  S.over = true;
  S.banner = "FIN DU MATCH";
  S.notice = null;
  S.flash = null;
  S.restart = null;
  const [a, b] = S.score;
  const w = winner(S);
  let res: string;
  if (w === null) res = `Match nul ${a}–${b}`;
  else if (S.shootout) {
    const [ta, tb] = shootoutScore(S.shootout);
    res = `${a}–${b}, victoire de ${S.teams[w].name} aux tirs au but (${Math.max(ta, tb)}–${Math.min(ta, tb)})`;
  } else
    res = `Victoire de ${S.teams[w].name} ${Math.max(a, b)}–${Math.min(a, b)}`;
  log(S, `Coup de sifflet final. ${res}`, w, "whistle");
  const top = topScorer(S);
  if (top)
    log(
      S,
      `Meilleur buteur : ${top.name} (${S.teams[top.team].name}) – ${top.goals} but${top.goals > 1 ? "s" : ""}`,
      top.team,
      "goal"
    );
}

/** Joue le match jusqu'au bout d'un coup (utile pour les tests et les simulations rapides). */
export function runToEnd(
  S: MatchState,
  dt = 1 / 60,
  maxSteps = 1_000_000
): MatchState {
  for (let i = 0; i < maxSteps && !S.over; i++) step(S, dt);
  return S;
}
