import { describe, expect, it } from "vitest";
import { hyp } from "../core/math";
import { teamById } from "../data/teams";
import {
  freeBall,
  inPhase,
  keeperOf,
  outfieldOf,
  parkEveryone,
  place,
  testMatch,
} from "../test/helpers";
import {
  KEEPER_ROOM,
  closeSupport,
  computeRoles,
  contain,
  formTarget,
  keeper,
  lastDefenderFrac,
  nearestOpp,
  shouldPress,
  support,
  think,
} from "./ai";
import { AREA_R, F, GB, GT, fracOf, goalX } from "./field";
import { createMatch } from "./match";
import { control } from "./physics";

describe("computeRoles", () => {
  it("le joueur de champ le plus proche va au ballon libre", () => {
    const S = testMatch();
    parkEveryone(S);
    freeBall(S, 500, 300);
    const near = place(outfieldOf(S, 0)[1]!, 520, 300);
    computeRoles(S);
    expect(S.chaser[0]).toBe(near);
  });

  it("le destinataire d’une passe va chercher le ballon", () => {
    const S = testMatch();
    parkEveryone(S);
    const target = place(outfieldOf(S, 0)[3]!, 700, 300);
    place(outfieldOf(S, 0)[0]!, 505, 300);
    freeBall(S, 500, 300, 300, 0);
    S.ball.target = target;
    computeRoles(S);
    expect(S.chaser[0]).toBe(target);
  });

  it("chaque défenseur marque un adversaire différent", () => {
    const S = testMatch(11);
    // L'équipe de gauche a le ballon dans le camp adverse, tout le monde est regroupé
    S.players.forEach((p, i) =>
      Object.assign(p, {
        x: F.cx + ((i % 6) - 3) * 30,
        y: F.t + 40 + (i % 11) * 38,
      })
    );
    S.ball.owner!.x = F.cx;
    computeRoles(S);
    const marked = [...S.markOf.values()];
    expect(marked.length).toBeGreaterThan(3);
    expect(new Set(marked).size).toBe(marked.length);
    for (const [def, att] of S.markOf) {
      expect(def.team).toBe(1);
      expect(att.team).toBe(0);
      expect(att.role).not.toBe("GK");
    }
  });

  it("pas de marquage quand le ballon est libre", () => {
    const S = testMatch(11);
    freeBall(S, 450, 280);
    computeRoles(S);
    expect(S.markOf.size).toBe(0);
  });
});

describe("placement", () => {
  it("l’équipe qui attaque se place plus haut que celle qui défend", () => {
    const S = testMatch();
    inPhase(S, 0, "progression");
    const p = outfieldOf(S, 0)[0]!;
    expect(fracOf(0, formTarget(S, p, true).x)).toBeGreaterThan(
      fracOf(0, formTarget(S, p, false).x)
    );
  });

  it("nearestOpp trouve l’adversaire le plus proche", () => {
    const S = testMatch();
    parkEveryone(S);
    const me = place(outfieldOf(S, 0)[0]!, 400, 300);
    const opp = place(outfieldOf(S, 1)[0]!, 430, 300);
    const res = nearestOpp(S, me);
    expect(res.p).toBe(opp);
    expect(res.d).toBeCloseTo(30);
  });
});

describe("gardien", () => {
  it("quand le gardien adverse a le ballon en main, personne ne le presse : on sort de la surface", () => {
    const S = testMatch(11);
    parkEveryone(S);
    const gk = place(keeperOf(S, 1), F.r - 20, F.cy);
    freeBall(S, gk.x, gk.y);
    control(S, gk);
    // Deux attaquants juste devant lui
    const near = outfieldOf(S, 0).slice(0, 2);
    place(near[0]!, F.r - 50, F.cy);
    place(near[1]!, F.r - 70, F.cy + 40);
    computeRoles(S);
    for (const p of near) {
      think(S, p, 1 / 60);
      expect(Math.hypot(p.tx - goalX(0), p.ty - F.cy)).toBeGreaterThanOrEqual(
        KEEPER_ROOM - 1e-6
      );
      expect(KEEPER_ROOM).toBeGreaterThan(AREA_R);
    }
  });

  it("reste devant son but quelle que soit la position du ballon", () => {
    const S = testMatch();
    const gk = keeperOf(S, 0);
    for (const [x, y] of [
      [F.cx, F.t + 10],
      [F.cx, F.b - 10],
      [F.r - 50, F.cy],
      [F.l + 200, F.t + 20],
    ] as const) {
      freeBall(S, x, y);
      keeper(S, gk);
      expect(gk.ty).toBeGreaterThanOrEqual(GT - 12);
      expect(gk.ty).toBeLessThanOrEqual(GB + 12);
      expect(gk.tx).toBeLessThan(F.l + 60);
    }
  });

  it("se place sur la trajectoire d’un tir", () => {
    const S = testMatch();
    const gk = keeperOf(S, 0);
    const shooter = outfieldOf(S, 1)[0]!;
    freeBall(S, F.l + 200, F.cy, -600, -150); // tir vers le haut du but
    Object.assign(S.ball, { kind: "shot", last: shooter });
    keeper(S, gk);
    expect(gk.ty).toBeLessThan(F.cy);
    expect(gk.spd).toBeGreaterThan(1);
  });

  it("relance le ballon après l’avoir gardé un instant", () => {
    const S = testMatch();
    const gk = keeperOf(S, 0);
    freeBall(S, gk.x, gk.y);
    control(S, gk);
    for (let i = 0; i < 12; i++) think(S, gk, 0.1);
    expect(S.ball.owner).toBeNull();
    expect(S.ball.last).toBe(gk);
  });
});

describe("porteur du ballon", () => {
  it("tire quand il est seul face au but", () => {
    const S = testMatch();
    parkEveryone(S);
    S.rng = () => 0;
    const p = place(outfieldOf(S, 0)[3]!, F.r - 100, F.cy);
    freeBall(S, p.x, p.y);
    control(S, p);
    p.decide = 0;
    think(S, p, 1 / 60);
    expect(S.ball.kind).toBe("shot");
    expect(S.shots[0]).toBe(1);
  });

  it("dribble vers l’avant quand rien ne se présente", () => {
    const S = testMatch();
    parkEveryone(S);
    const p = place(outfieldOf(S, 0)[0]!, 300, F.cy);
    freeBall(S, p.x, p.y);
    control(S, p);
    inPhase(S, 0, "progression");
    p.decide = 10; // pas de décision à ce pas
    think(S, p, 1 / 60);
    expect(p.tx).toBeGreaterThan(p.x);
    expect(hyp(p.tx - p.x, p.ty - p.y)).toBeGreaterThan(50);
  });
});

describe("tactiques et profils", () => {
  it("une équipe qui presse va chercher le porteur loin ; un bloc bas l’attend", () => {
    const S = testMatch(5, 1, 0, 7); // PSG (pressing haut) contre Nice (bloc bas)
    parkEveryone(S);
    // Ballon au milieu de terrain, côté PSG (gauche) : Nice est loin de son but
    const psgPlayer = outfieldOf(S, 0)[0]!;
    const nicePlayer = outfieldOf(S, 1)[0]!;
    freeBall(S, F.l + 150, F.cy);
    expect(shouldPress(S, nicePlayer)).toBe(false);
    // Ballon dans le camp de Nice, près de son but : tout le monde presse
    freeBall(S, F.r - 120, F.cy);
    expect(shouldPress(S, nicePlayer)).toBe(true);
    // Le PSG presse même haut dans le camp adverse
    freeBall(S, F.r - 150, F.cy);
    expect(shouldPress(S, psgPlayer)).toBe(true);
  });

  it("sans presser, le défenseur se place entre le ballon et son but", () => {
    const S = testMatch();
    const p = outfieldOf(S, 1)[0]!;
    freeBall(S, F.cx, F.cy);
    contain(S, p);
    expect(p.tx).toBeGreaterThan(F.cx); // l'équipe de droite défend le but de droite
    expect(p.tx - F.cx).toBeLessThanOrEqual(70);
  });

  it("en attaque, un ailier reste près de la ligne de touche", () => {
    const S = testMatch(11);
    const wing = outfieldOf(S, 0).find((p) => p.base[1] < 0.3)!;
    wing.trait = "ailier";
    const carrier = outfieldOf(S, 0).find((p) => p !== wing)!;
    freeBall(S, F.cx, F.cy);
    control(S, carrier);
    inPhase(S, 0, "attaque");
    support(S, wing);
    expect(wing.ty).toBeLessThan(F.t + F.h * 0.2);
  });

  it("un buteur se cale sur le dernier défenseur adverse", () => {
    const S = testMatch();
    parkEveryone(S);
    const striker = place(outfieldOf(S, 0)[3]!, 500, 280);
    striker.trait = "buteur";
    striker.phase = -Math.PI / 2; // pas d'appel en profondeur à cet instant
    const carrier = place(outfieldOf(S, 0)[0]!, 400, 280);
    for (const [i, o] of outfieldOf(S, 1).entries())
      place(o, F.r - 160 - i * 5, 150 + i * 60);
    freeBall(S, 400, 280);
    control(S, carrier);
    inPhase(S, 0, "attaque");
    support(S, striker);
    const last = lastDefenderFrac(S, 0);
    expect(Math.abs(fracOf(0, striker.tx) - (last - 0.01))).toBeLessThan(0.02);
  });

  it("le bloc défensif se resserre côté ballon", () => {
    const S = testMatch(11);
    const wideDef = outfieldOf(S, 1).find((p) => p.base[1] > 0.7)!;
    freeBall(S, F.cx, F.t + 30); // ballon tout en haut
    const defending = formTarget(S, wideDef, false);
    const attacking = formTarget(S, wideDef, true);
    expect(defending.y).toBeLessThan(attacking.y);
  });
});

describe("soutien au coup d’envoi, en petit effectif", () => {
  it("deux défenseurs à égale distance : celui du bas va en bas, il ne traverse pas le terrain", () => {
    const S = createMatch({
      teamA: teamById("psg"),
      teamB: teamById("om"),
      playersPerTeam: 5,
      seed: 1,
    });
    const c = S.ball.owner!;
    const backs = S.players.filter((p) => p.team === c.team && p.role === "D");
    expect(backs[0]!.y + backs[1]!.y).toBeCloseTo(2 * F.cy);
    expect(closeSupport(S, c)[1]).toBe(
      backs.reduce((a, b) => (a.y > b.y ? a : b))
    );
  });
});
