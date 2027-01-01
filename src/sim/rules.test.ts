import { describe, expect, it } from "vitest";
import {
  freeBall,
  keeperOf,
  outfieldOf,
  parkEveryone,
  place,
  teamOf,
  testMatch,
} from "../test/helpers";
import { kick, pass } from "./actions";
import { F } from "./field";
import { step } from "./match";
import { control, deflect } from "./physics";
import {
  MIN_ON_PITCH,
  addedMinutes,
  book,
  deniesGoalChance,
  isOffsidePosition,
  judgeFoul,
  secondLastDefender,
  sendOff,
  touchBall,
} from "./rules";
import { beginShootout } from "./shootout";

const DT = 1 / 60;

describe("hors-jeu", () => {
  it("position de hors-jeu : camp adverse, devant le ballon et l’avant-dernier défenseur", () => {
    const S = testMatch();
    parkEveryone(S);
    const [d1, d2] = outfieldOf(S, 1);
    place(keeperOf(S, 1), F.r - 10, F.cy);
    place(d1!, F.r - 200, F.cy);
    place(d2!, F.r - 300, F.cy);
    freeBall(S, F.cx, F.cy);
    const att = outfieldOf(S, 0)[3]!;
    expect(isOffsidePosition(S, place(att, F.r - 150, F.cy))).toBe(true); // derrière la ligne défensive
    expect(isOffsidePosition(S, place(att, F.r - 201, F.cy))).toBe(false); // à la hauteur du défenseur
    expect(isOffsidePosition(S, place(att, F.r - 250, F.cy))).toBe(false); // devant lui
    // Jamais hors-jeu dans son propre camp
    place(d1!, F.cx - 100, F.cy);
    place(d2!, F.cx - 120, F.cy);
    freeBall(S, F.cx - 200, F.cy);
    expect(isOffsidePosition(S, place(att, F.cx - 50, F.cy))).toBe(false);
  });

  it("l’avant-dernier défenseur compte le gardien", () => {
    const S = testMatch();
    parkEveryone(S);
    place(keeperOf(S, 1), F.r - 10, F.cy);
    place(outfieldOf(S, 1)[0]!, F.r - 100, F.cy);
    expect(secondLastDefender(S, 0)).toBeCloseTo((F.r - 100 - F.l) / F.w, 2);
  });

  it("un joueur servi en position de hors-jeu est sanctionné d’un coup franc indirect", () => {
    const S = testMatch();
    parkEveryone(S);
    const passer = place(outfieldOf(S, 0)[0]!, F.cx + 20, F.cy);
    const att = place(outfieldOf(S, 0)[3]!, F.r - 120, F.cy + 40);
    freeBall(S, passer.x, passer.y);
    control(S, passer);
    pass(S, passer, att);
    expect(S.ball.offside?.players.has(att)).toBe(true);
    for (let i = 0; i < 120 && !S.restart; i++) step(S, DT);
    expect(S.offsides[0]).toBe(1);
    expect(S.restart?.kind).toBe("freekick");
    expect(S.restart?.indirect).toBe(true);
    expect(S.restart?.team).toBe(1);
    expect(S.events.at(-1)!.kind).toBe("offside");
  });

  it("un défenseur qui joue le ballon annule le hors-jeu, une parade du gardien non", () => {
    const S = testMatch();
    parkEveryone(S);
    const shooter = place(outfieldOf(S, 0)[0]!, F.cx + 20, F.cy);
    const att = place(outfieldOf(S, 0)[3]!, F.r - 120, F.cy);
    freeBall(S, shooter.x, shooter.y);
    kick(S, shooter, F.r, F.cy, 500, "shot");
    expect(S.ball.offside).not.toBeNull();
    deflect(S, keeperOf(S, 1), 0.5, true);
    expect(S.ball.offside).not.toBeNull();
    expect(touchBall(S, outfieldOf(S, 1)[0]!)).toBeNull();
    expect(S.ball.offside).toBeNull();
    expect(touchBall(S, att)).toBeNull();
  });

  it("pas de hors-jeu sur une touche", () => {
    const S = testMatch();
    parkEveryone(S);
    const taker = place(outfieldOf(S, 0)[0]!, F.cx + 100, F.t + 5);
    place(outfieldOf(S, 0)[3]!, F.r - 120, F.cy);
    S.restart = {
      kind: "throw",
      team: 0,
      x: taker.x,
      y: F.t + 5,
      taker,
      t: 10,
      slots: new Map(),
    };
    freeBall(S, taker.x, F.t + 5);
    step(S, DT);
    expect(S.restart).toBeNull();
    expect(S.ball.offside).toBeNull();
  });
});

describe("cartons", () => {
  it("dernier défenseur hors de la surface : rouge ; dans la surface : penalty et jaune", () => {
    const S = testMatch();
    parkEveryone(S);
    const by = place(outfieldOf(S, 1)[0]!, F.r - 230, F.cy);
    const on = place(outfieldOf(S, 0)[3]!, F.r - 220, F.cy);
    expect(deniesGoalChance(S, by, on)).toBe(true);
    expect(judgeFoul(S, by, on, false).card).toBe("red");
    place(on, F.r - 90, F.cy);
    expect(judgeFoul(S, by, on, true).card).toBe("yellow");
    // Un autre défenseur couvre : pas d'occasion manifeste
    place(on, F.r - 220, F.cy);
    place(outfieldOf(S, 1)[1]!, F.r - 120, F.cy);
    expect(deniesGoalChance(S, by, on)).toBe(false);
  });

  it("deux jaunes valent un rouge : le joueur quitte le terrain", () => {
    const S = testMatch(11);
    const p = outfieldOf(S, 1)[2]!;
    expect(book(S, p, "yellow", "test")).toBe(false);
    expect(p.yellow).toBe(1);
    expect(book(S, p, "yellow", "test")).toBe(true);
    expect(p.red).toBe(true);
    expect(S.players).not.toContain(p);
    expect(S.sentOff).toContain(p);
    expect(teamOf(S, 1)).toHaveLength(10);
    expect(S.yellows[1]).toBe(2);
    expect(S.reds[1]).toBe(1);
    expect(S.events.at(-1)!.kind).toBe("red");
  });

  it("un gardien expulsé est remplacé dans les buts par un joueur de champ", () => {
    const S = testMatch(11);
    const gk = keeperOf(S, 0);
    sendOff(S, gk);
    const newGk = teamOf(S, 0).filter((p) => p.role === "GK");
    expect(newGk).toHaveLength(1);
    expect(newGk[0]).not.toBe(gk);
    expect(newGk[0]!.base).toEqual(gk.base);
  });

  it("un expulsé n’est jamais remplacé, même à 5 contre 5", () => {
    const S = testMatch(5);
    const p = outfieldOf(S, 0)[1]!;
    sendOff(S, p);
    expect(teamOf(S, 0)).toHaveLength(4);
    for (let i = 0; i < 60 * 60 && !S.over; i++) step(S, DT);
    expect(teamOf(S, 0).length).toBeLessThanOrEqual(4);
    expect(S.events.some((e) => e.kind === "sub")).toBe(false);
  });

  it("une équipe réduite au minimum ne peut plus perdre de joueur : l’arbitre avertit seulement", () => {
    const S = testMatch(3);
    sendOff(S, outfieldOf(S, 0)[0]!);
    expect(teamOf(S, 0)).toHaveLength(MIN_ON_PITCH);
    const by = outfieldOf(S, 0)[0]!;
    const on = outfieldOf(S, 1)[0]!;
    // Dernier défenseur qui fauche : normalement rouge, ici jaune
    parkEveryone(S);
    place(on, F.l + 150, F.cy);
    place(by, F.l + 160, F.cy + 10);
    expect(deniesGoalChance(S, by, on)).toBe(true);
    expect(judgeFoul(S, by, on, false).card).toBe("yellow");
    by.yellow = 1;
    expect(judgeFoul(S, by, on, false).card).toBeNull();
  });
});

describe("temps additionnel", () => {
  it("augmente avec les arrêts de jeu", () => {
    const S = testMatch();
    S.rng = () => 0;
    expect(addedMinutes(S)).toBe(1);
    S.stoppage = 270;
    expect(addedMinutes(S)).toBe(4);
    S.stoppage = 5000;
    expect(addedMinutes(S)).toBe(8);
  });
});

describe("tirs au but avec un expulsé", () => {
  it("chaque équipe a autant de tireurs", () => {
    const S = testMatch(5);
    sendOff(S, outfieldOf(S, 0)[0]!);
    beginShootout(S);
    expect(S.shootout!.order[0].length).toBe(S.shootout!.order[1].length);
    expect(S.shootout!.order[0].length).toBe(4);
  });
});
