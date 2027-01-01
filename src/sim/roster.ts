import { clamp } from "../core/math";
import { type Rng, range } from "../core/random";
import { pickTrait, randomSkin } from "../data/people";
import { makeAttributes } from "./attributes";
import type { BenchPlayer, Player, Role, Side, Stats } from "./types";

/**
 * Crée un joueur : notes de l'équipe à ±1 près (ou ses notes propres, exactes, s'il en a),
 * couleur de peau et profil tirés au hasard.
 */
export function makePlayer(
  rng: Rng,
  team: Side,
  teamStats: Stats,
  role: Role,
  base: [number, number],
  who: BenchPlayer
): Player {
  const st = { ...teamStats };
  for (const k of Object.keys(st) as (keyof Stats)[])
    st[k] = clamp(teamStats[k] + Math.round(range(rng, -1, 1)), 1, 10);
  // Le tirage a lieu quand même : le hasard du match reste le même qu'avant
  if (who.st) Object.assign(st, who.st);
  return {
    team,
    role,
    base,
    num: who.num,
    name: who.name,
    st,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    tx: 0,
    ty: 0,
    spd: 0.7,
    cool: 0,
    tcd: 0,
    decide: 0,
    hold: 0,
    phase: range(rng, 0, Math.PI * 2),
    goals: 0,
    face: team === 0 ? 0 : Math.PI,
    stride: range(rng, 0, Math.PI * 2),
    skin: randomSkin(rng),
    trait: pickTrait(rng, role, base[1]),
    attr: makeAttributes(who.name, role, who.st ?? teamStats),
    fatigue: 0,
    morale: 0,
    yellow: 0,
    red: false,
    nat: who.nat,
    mem: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, unseen: 0 },
  };
}
