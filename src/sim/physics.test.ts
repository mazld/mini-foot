import { beforeEach, describe, expect, it } from "vitest";
import { hyp } from "../core/math";
import {
  freeBall,
  keeperOf,
  outfieldOf,
  parkEveryone,
  place,
  testMatch,
} from "../test/helpers";
import { BR, F, GT } from "./field";
import {
  BAR_Z,
  HEAD_Z,
  capture,
  control,
  deflect,
  flightTime,
  landingPoint,
  movePlayer,
  reach,
  separate,
  tackles,
  turnTowards,
  updateBall,
} from "./physics";
import type { MatchState } from "./types";

const DT = 1 / 60;
let S: MatchState;

beforeEach(() => {
  S = testMatch();
  parkEveryone(S);
});

describe("ballon en l’air", () => {
  it("monte, retombe à l’endroit prévu et rebondit", () => {
    freeBall(S, 200, 300, 300, 0);
    S.ball.vz = 210;
    const land = landingPoint(S.ball);
    let maxZ = 0;
    let t = 0;
    while (t < 3 && !(S.ball.z === 0 && S.ball.vz === 0 && t > 0.2)) {
      const wasUp = S.ball.z > 0 || S.ball.vz > 0;
      updateBall(S, DT);
      t += DT;
      maxZ = Math.max(maxZ, S.ball.z);
      if (wasUp && S.ball.z === 0 && Math.abs(t - land.t) < 0.05)
        expect(Math.abs(S.ball.x - land.x)).toBeLessThan(6);
    }
    expect(flightTime(0, 210)).toBeCloseTo(1, 1);
    expect(maxZ).toBeGreaterThan(45);
    expect(S.ball.z).toBe(0);
  });

  it("passe au-dessus des joueurs de champ, pas du gardien", () => {
    const p = outfieldOf(S, 0)[0]!;
    place(p, 400, 300);
    freeBall(S, 403, 300, 100, 0);
    S.ball.z = HEAD_Z + 5;
    capture(S);
    expect(S.ball.owner).toBeNull();
    const gk = keeperOf(S, 1);
    place(gk, 400, 300);
    capture(S);
    expect(S.ball.owner).toBe(gk);
  });

  it("passe au-dessus de la barre : pas de but", () => {
    freeBall(S, F.r + BR - 1, F.cy, 400, 0);
    S.ball.z = BAR_Z + 10;
    expect(updateBall(S, DT)).toMatchObject({ type: "out", side: "right" });
  });

  it("le porteur garde le ballon au sol", () => {
    const p = outfieldOf(S, 0)[0]!;
    place(p, 400, 300);
    freeBall(S, 403, 300);
    S.ball.z = 10;
    control(S, p);
    expect(S.ball.z).toBe(0);
  });
});

describe("ballon", () => {
  it("sort en touche quand il franchit la ligne de côté", () => {
    freeBall(S, 400, F.t - BR + 1, 0, -300);
    expect(updateBall(S, DT)).toMatchObject({ type: "out", side: "top" });
    freeBall(S, 400, F.b + BR - 1, 0, 300);
    expect(updateBall(S, DT)).toMatchObject({ type: "out", side: "bottom" });
  });

  it("reste en jeu tant qu’il n’a pas entièrement franchi la ligne", () => {
    freeBall(S, 400, F.t + 1, 0, -30);
    expect(updateBall(S, DT)).toBeNull();
  });

  it("ralentit avec les frottements", () => {
    freeBall(S, 400, 300, 300, 0);
    updateBall(S, DT);
    expect(S.ball.vx).toBeLessThan(300);
    expect(S.ball.vx).toBeGreaterThan(290);
  });

  it("but pour l’équipe de gauche quand il entre dans le but de droite", () => {
    freeBall(S, F.r + BR, F.cy, 400, 0);
    expect(updateBall(S, DT)).toEqual({ type: "goal", team: 0 });
  });

  it("but pour l’équipe de droite quand il entre dans le but de gauche", () => {
    freeBall(S, F.l - BR, F.cy, -400, 0);
    expect(updateBall(S, DT)).toEqual({ type: "goal", team: 1 });
  });

  it("sort derrière la ligne de but à côté des poteaux", () => {
    freeBall(S, F.r + BR, GT - 30, 400, 0);
    expect(updateBall(S, DT)).toMatchObject({ type: "out", side: "right" });
  });

  it("suit son porteur", () => {
    const p = place(outfieldOf(S, 0)[0]!, 400, 300);
    control(S, p);
    for (let i = 0; i < 30; i++) updateBall(S, DT);
    expect(hyp(S.ball.x - p.x, S.ball.y - p.y)).toBeCloseTo(S.pr + BR, 0);
  });
});

describe("contrôle du ballon", () => {
  it("un joueur au contact d’un ballon lent le contrôle", () => {
    const p = place(outfieldOf(S, 0)[0]!, 400 + S.pr + BR, 300);
    freeBall(S, 400, 300, 20, 0);
    capture(S);
    expect(S.ball.owner).toBe(p);
    expect(S.ball.last).toBe(p);
  });

  it("un joueur qui vient de frapper ne peut pas reprendre le ballon tout de suite", () => {
    const p = place(outfieldOf(S, 0)[0]!, 400 + S.pr + BR, 300);
    p.cool = 0.3;
    freeBall(S, 400, 300);
    capture(S);
    expect(S.ball.owner).toBeNull();
  });

  it("le gardien a plus d’allonge sur un tir adverse", () => {
    const shooter = outfieldOf(S, 1)[0]!;
    const gk = keeperOf(S, 0);
    const def = outfieldOf(S, 0)[0]!;
    Object.assign(S.ball, { owner: null, kind: "shot", last: shooter });
    expect(reach(S, gk)).toBeGreaterThan(reach(S, def));
    S.ball.kind = "pass";
    expect(reach(S, gk)).toBe(reach(S, def));
  });
});

describe("tacles", () => {
  it("un défenseur collé au porteur peut lui prendre le ballon", () => {
    S.rng = () => 0; // le tacle réussit toujours
    const carrier = place(outfieldOf(S, 0)[0]!, 400, 300);
    const def = place(outfieldOf(S, 1)[0]!, 400 + S.pr * 2, 300);
    control(S, carrier);
    tackles(S);
    expect(S.ball.owner).toBe(def);
    expect(S.tackles[1]).toBe(1);
    expect(carrier.cool).toBeGreaterThan(0);
  });

  it("un tacle raté peut être une faute", () => {
    const carrier = place(outfieldOf(S, 0)[0]!, 400, 300);
    const def = place(outfieldOf(S, 1)[0]!, 400 + S.pr * 2, 300);
    control(S, carrier);
    const seq = [0.99, 0]; // le tacle rate, puis faute
    S.rng = () => seq.shift() ?? 0.5;
    expect(tackles(S)).toEqual({ by: def, on: carrier });
    expect(S.fouls[1]).toBe(1);
    expect(S.ball.owner).toBe(carrier);
  });

  it("on ne tacle pas le gardien qui a le ballon", () => {
    S.rng = () => 0;
    const gk = place(keeperOf(S, 0), 100, 300);
    place(outfieldOf(S, 1)[0]!, 100 + S.pr * 2, 300);
    control(S, gk);
    tackles(S);
    expect(S.ball.owner).toBe(gk);
  });
});

describe("parade du gardien", () => {
  it("détourne le tir sur le côté et compte comme dernière touche", () => {
    const gk = place(keeperOf(S, 0), F.l + 20, F.cy);
    freeBall(S, F.l + 30, F.cy, -500, 0);
    deflect(S, gk, 0.5, true);
    expect(Math.abs(S.ball.vy)).toBeGreaterThan(100); // part sur le côté
    expect(S.ball.last).toBe(gk);
    expect(S.ball.kind).toBeNull();
  });

  it("repousse toujours le ballon loin de son but, jamais dedans", () => {
    for (const t of [0, 1] as const) {
      const gk = keeperOf(S, t);
      const line = t === 0 ? F.l : F.r;
      const dir = t === 0 ? 1 : -1;
      for (let i = 0; i < 40; i++) {
        place(gk, line + dir * 15, F.cy + (i % 5) * 10 - 20);
        freeBall(S, gk.x + dir * 8, gk.y, -dir * 600, (i % 7) * 60 - 180);
        deflect(S, gk, 0.55, true);
        expect(S.ball.vx * dir).toBeGreaterThan(0);
      }
    }
  });

  it("un défenseur contrôle la relance puissante de son gardien au lieu de la dévier vers son but", () => {
    const gk = keeperOf(S, 0);
    const d = place(outfieldOf(S, 0)[0]!, 200, 300);
    for (let i = 0; i < 20; i++) {
      freeBall(S, 195, 300, 550, 0);
      Object.assign(S.ball, { last: gk, kind: "pass" });
      d.cool = 0;
      capture(S);
      expect(S.ball.owner).toBe(d);
      S.ball.owner = null;
    }
  });

  it("sur un penalty, le gardien ne touche le ballon que si l’arrêt est prévu", () => {
    const shooter = outfieldOf(S, 1)[0]!;
    const gk = place(keeperOf(S, 0), F.l + 20, F.cy);
    for (const forced of ["goal", "save"] as const) {
      freeBall(S, gk.x + 5, gk.y, -600, 0);
      Object.assign(S.ball, { kind: "shot", last: shooter, forced });
      gk.cool = 0;
      capture(S);
      if (forced === "goal") expect(S.ball.forced).toBe("goal");
      else expect(S.ball.forced).toBeNull();
    }
  });
});

describe("joueurs", () => {
  it("regardent dans le sens où ils courent", () => {
    const p = place(outfieldOf(S, 0)[0]!, 400, 300);
    Object.assign(p, { tx: 400, ty: 500, spd: 1, face: 0 });
    for (let i = 0; i < 60; i++) movePlayer(p, DT, S.pr);
    expect(p.face).toBeCloseTo(Math.PI / 2, 1);
  });

  it("à l’arrêt, se tournent vers le ballon", () => {
    const p = place(outfieldOf(S, 0)[0]!, 400, 300);
    Object.assign(p, { tx: 400, ty: 300, face: 0 });
    for (let i = 0; i < 120; i++) movePlayer(p, DT, S.pr, { x: 300, y: 300 });
    expect(Math.abs(Math.cos(p.face) + 1)).toBeLessThan(0.05); // regarde vers la gauche
  });

  it("turnTowards passe par le plus court chemin", () => {
    expect(turnTowards(3, -3, 1)).toBeCloseTo(-3 + Math.PI * 2);
    expect(turnTowards(0, 1, 0.5)).toBeCloseTo(0.5);
  });

  it("avancent vers leur cible et restent sur le terrain", () => {
    const p = place(outfieldOf(S, 0)[0]!, 400, 300);
    Object.assign(p, { tx: 9999, ty: -9999, spd: 1 });
    const before = p.x;
    for (let i = 0; i < 600; i++) movePlayer(p, DT, S.pr);
    expect(p.x).toBeGreaterThan(before);
    expect(p.x).toBeLessThanOrEqual(F.r);
    expect(p.y).toBeGreaterThanOrEqual(F.t);
  });

  it("ne se chevauchent pas", () => {
    const a = place(outfieldOf(S, 0)[0]!, 400, 300);
    const b = place(outfieldOf(S, 1)[0]!, 403, 300);
    separate([a, b], S.pr);
    expect(hyp(a.x - b.x, a.y - b.y)).toBeCloseTo(S.pr * 2);
  });
});
