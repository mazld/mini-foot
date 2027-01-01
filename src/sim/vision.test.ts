import { beforeEach, describe, expect, it } from "vitest";
import {
  freeBall,
  outfieldOf,
  parkEveryone,
  place,
  testMatch,
} from "../test/helpers";
import { movePlayer } from "./physics";
import type { MatchState, Player } from "./types";
import {
  SCAN_AFTER,
  hiddenByPlayer,
  inFieldOfView,
  perceivedBall,
  seesBall,
  updateVision,
} from "./vision";

const DT = 1 / 60;
let S: MatchState;
let p: Player;

beforeEach(() => {
  S = testMatch();
  parkEveryone(S);
  p = outfieldOf(S, 0)[0]!;
  place(p, 400, 300);
  p.face = 0; // regarde vers la droite
});

describe("champ de vision", () => {
  it("voit le ballon devant lui, pas derrière", () => {
    expect(inFieldOfView(p, 500, 320)).toBe(true);
    expect(inFieldOfView(p, 410, 200)).toBe(true); // sur le côté, à la limite
    expect(inFieldOfView(p, 300, 300)).toBe(false);
    expect(inFieldOfView(p, 330, 340)).toBe(false);
  });

  it("sent le ballon collé à lui, même derrière", () => {
    expect(inFieldOfView(p, 390, 300)).toBe(true);
  });

  it("ne voit pas un ballon au sol caché par un autre joueur, mais le voit en l’air", () => {
    const o = outfieldOf(S, 1)[0]!;
    place(o, 450, 300);
    freeBall(S, 520, 300);
    expect(hiddenByPlayer(S, p, S.ball)).toBe(true);
    expect(seesBall(S, p)).toBe(false);
    S.ball.z = 20;
    expect(seesBall(S, p)).toBe(true);
  });

  it("un ballon en l’air derrière lui reste invisible", () => {
    freeBall(S, 250, 300);
    S.ball.z = 30;
    expect(seesBall(S, p)).toBe(false);
  });
});

describe("mémoire du ballon", () => {
  it("se souvient du ballon vu et imagine sa trajectoire quand il ne le voit plus", () => {
    freeBall(S, 500, 300, 200, 0);
    updateVision(S, DT);
    expect(p.mem.unseen).toBe(0);
    expect(p.mem.x).toBe(500);
    // Le joueur se retourne : il ne voit plus le ballon, il prolonge la dernière trajectoire
    p.face = Math.PI;
    S.ball.x = 700;
    S.ball.vx = 0;
    updateVision(S, DT);
    expect(p.mem.unseen).toBeGreaterThan(0);
    expect(p.mem.x).toBeGreaterThan(500);
    expect(p.mem.x).toBeLessThan(510);
    const seen = perceivedBall(S, p, { ...S.ball });
    expect(seen.x).toBe(p.mem.x);
    expect(S.ball.x).toBe(700); // le vrai ballon n'a pas bougé
  });

  it("le destinataire d’une passe est prévenu par l’appel de son coéquipier", () => {
    p.face = Math.PI;
    freeBall(S, 600, 280, -300, 0);
    S.ball.target = p;
    updateVision(S, DT);
    expect(p.mem.unseen).toBeGreaterThan(0);
    expect(p.mem.x).toBe(600);
  });

  it("au bout d’un moment sans le voir, il tourne la tête pour le chercher, même en courant", () => {
    freeBall(S, 250, 300);
    p.face = 0;
    p.spd = 1;
    Object.assign(p, { tx: 700, ty: 300, vx: 200 });
    p.mem.x = 250;
    p.mem.y = 300;
    movePlayer(p, DT, S.pr, p.mem, false);
    expect(Math.abs(p.face)).toBeLessThan(0.2);
    for (let i = 0; i < 30; i++) movePlayer(p, DT, S.pr, p.mem, SCAN_AFTER < 1);
    expect(Math.abs(p.face)).toBeGreaterThan(2.5);
  });
});
