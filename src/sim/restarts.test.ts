import { beforeEach, describe, expect, it } from "vitest";
import { hyp } from "../core/math";
import {
  keeperOf,
  outfieldOf,
  parkEveryone,
  place,
  testMatch,
} from "../test/helpers";
import { AREA_R, BR, F, PENALTY_SPOT } from "./field";
import { step } from "./match";
import {
  RESTART_DELAY,
  RESTART_TIMEOUT,
  bestShooter,
  executeRestart,
  inPenaltyArea,
  penaltySpot,
  restartForFoul,
  restartForOut,
  restartStep,
  startRestart,
} from "./restarts";
import type { MatchState } from "./types";

const DT = 1 / 60;
let S: MatchState;

beforeEach(() => {
  S = testMatch(5, 11);
  parkEveryone(S);
});

/** Joue la remise en jeu jusqu'à ce que le ballon reparte. */
function playRestart(S: MatchState): void {
  for (let i = 0; i < 600 && S.restart; i++) restartStep(S, DT);
}

describe("sorties du terrain", () => {
  it("touche pour l’équipe qui n’a pas touché le ballon en dernier", () => {
    S.ball.last = outfieldOf(S, 0)[0]!;
    const r = restartForOut(S, {
      type: "out",
      side: "top",
      x: 300,
      y: F.t - 10,
    });
    expect(r.kind).toBe("throw");
    expect(r.team).toBe(1);
    expect(S.ball.y).toBe(F.t + BR); // ballon posé sur la ligne
    expect(S.ball.x).toBe(300);
    expect(r.taker.team).toBe(1);
  });

  it("corner quand un défenseur sort le ballon derrière sa ligne", () => {
    S.ball.last = outfieldOf(S, 1)[0]!; // l'équipe de droite défend le but de droite
    const r = restartForOut(S, {
      type: "out",
      side: "right",
      x: F.r + 10,
      y: F.b - 30,
    });
    expect(r.kind).toBe("corner");
    expect(r.team).toBe(0);
    expect(S.ball.x).toBe(F.r - BR);
    expect(S.ball.y).toBe(F.b - BR); // le coin le plus proche
    expect(S.corners[0]).toBe(1);
  });

  it("sortie de but quand un attaquant sort le ballon derrière la ligne adverse", () => {
    S.ball.last = outfieldOf(S, 0)[0]!;
    const r = restartForOut(S, {
      type: "out",
      side: "right",
      x: F.r + 10,
      y: F.t + 30,
    });
    expect(r.kind).toBe("goalkick");
    expect(r.team).toBe(1);
    expect(r.taker).toBe(keeperOf(S, 1));
  });

  it("affiche une annonce pendant la remise en jeu", () => {
    S.ball.last = outfieldOf(S, 0)[0]!;
    restartForOut(S, { type: "out", side: "bottom", x: 500, y: F.b + 10 });
    expect(S.notice).toContain("Touche");
  });
});

describe("déroulement d’une remise en jeu", () => {
  it("le tireur va au ballon et joue après le délai", () => {
    const r = startRestart(S, "throw", 0, 400, F.t + BR);
    place(outfieldOf(S, 0)[1]!, 450, 200); // un coéquipier à qui passer
    restartStep(S, DT);
    expect(S.restart).not.toBeNull(); // pas tout de suite
    playRestart(S);
    expect(S.restart).toBeNull();
    expect(S.notice).toBeNull();
    expect(S.ball.last).toBe(r.taker);
    expect(r.t).toBeGreaterThanOrEqual(RESTART_DELAY.throw);
    expect(S.ball.y).toBeGreaterThan(F.t); // le ballon revient dans le terrain
  });

  it("les adversaires reculent pendant une sortie de but", () => {
    startRestart(S, "goalkick", 0, F.l + 45, F.cy);
    const opp = place(outfieldOf(S, 1)[0]!, F.l + 60, F.cy + 20);
    for (let i = 0; i < 60; i++) restartStep(S, DT);
    expect(hyp(opp.x - (F.l + 45), opp.y - F.cy)).toBeGreaterThan(100);
  });

  it("la sortie de but donne le ballon au gardien", () => {
    const r = startRestart(S, "goalkick", 0, F.l + 45, F.cy);
    playRestart(S);
    expect(S.ball.owner).toBe(r.taker);
  });

  it("le tireur est replacé s’il met trop de temps", () => {
    const r = startRestart(S, "throw", 0, 400, F.t + BR);
    r.taker.spd = 0;
    r.t = RESTART_TIMEOUT + 0.1;
    restartStep(S, DT);
    expect(S.restart).toBeNull();
  });

  it("sur corner, des attaquants sont placés dans la surface et le centre part vers le but", () => {
    const S = testMatch(5, 11); // positions du coup d'envoi
    const r = startRestart(S, "corner", 0, F.r - BR, F.t + BR);
    const attackers = outfieldOf(S, 0).filter((p) => p !== r.taker);
    for (const p of attackers) {
      const slot = r.slots.get(p)!;
      expect(hyp(slot.x - F.r, slot.y - F.cy)).toBeLessThan(AREA_R);
    }
    // chaque attaquant dans la surface a un défenseur collé à lui
    expect(
      [...r.slots.keys()].filter((p) => p.team === 1 && p.role !== "GK")
    ).toHaveLength(attackers.length);
    playRestart(S);
    expect(S.ball.vx).toBeLessThan(0); // vers l'intérieur du terrain
    expect(S.ball.vy).toBeGreaterThan(0); // vers le but
  });

  it("pendant une remise en jeu le chrono tourne mais la balle ne bouge pas", () => {
    startRestart(S, "throw", 1, 500, F.b - BR);
    const t = S.time;
    step(S, DT);
    expect(S.time).toBeGreaterThan(t);
    expect(S.ball.x).toBe(500);
  });
});

describe("fautes et penaltys", () => {
  it("faute dans la surface : penalty tiré par le meilleur tireur", () => {
    const victim = place(outfieldOf(S, 0)[3]!, F.r - 60, F.cy);
    const by = place(outfieldOf(S, 1)[0]!, F.r - 50, F.cy);
    expect(inPenaltyArea(1, victim.x, victim.y)).toBe(true);
    const r = restartForFoul(S, { by, on: victim });
    expect(r.kind).toBe("penalty");
    expect(r.team).toBe(0);
    expect(r.taker).toBe(bestShooter(S, 0));
    expect(S.ball.x).toBe(F.r - PENALTY_SPOT);
    expect(S.ball.y).toBe(F.cy);
  });

  it("faute hors de la surface : coup franc tiré par la victime", () => {
    const victim = place(outfieldOf(S, 0)[0]!, 400, 200);
    const by = place(outfieldOf(S, 1)[0]!, 410, 200);
    const r = restartForFoul(S, { by, on: victim });
    expect(r.kind).toBe("freekick");
    expect(r.taker).toBe(victim);
  });

  it("pendant le penalty, tout le monde sort de la surface sauf le tireur et le gardien", () => {
    const S = testMatch(5, 11); // positions du coup d'envoi
    const spot = penaltySpot(0);
    const r = startRestart(S, "penalty", 0, spot.x, spot.y);
    for (let i = 0; i < 90; i++) restartStep(S, DT);
    for (const p of S.players) {
      if (p === r.taker || p.role === "GK") continue;
      expect(hyp(p.x - F.r, p.y - F.cy)).toBeGreaterThan(AREA_R);
    }
    expect(keeperOf(S, 1).x).toBeGreaterThan(F.r - 25);
  });

  it("le penalty part vers le but avec une issue décidée", () => {
    const spot = penaltySpot(0);
    startRestart(S, "penalty", 0, spot.x, spot.y);
    S.restart!.taker.x = spot.x - 10;
    S.restart!.taker.y = spot.y;
    S.restart!.t = 5;
    executeRestart(S);
    expect(S.ball.kind).toBe("shot");
    expect(S.ball.vx).toBeGreaterThan(0);
    expect(["goal", "save", "miss"]).toContain(S.ball.forced);
    expect(S.shots[0]).toBe(1);
  });
});
