import { beforeEach, describe, expect, it } from "vitest";
import {
  freeBall,
  keeperOf,
  outfieldOf,
  parkEveryone,
  place,
  testMatch,
} from "../test/helpers";
import {
  bestPass,
  clearBall,
  clearance,
  cornerKick,
  freeKick,
  lob,
  lobChance,
  pass,
  penaltyKick,
  penaltyOdds,
  shoot,
  throwIn,
} from "./actions";
import { F } from "./field";
import { control, landingPoint } from "./physics";
import type { MatchState, Player } from "./types";

let S: MatchState;
let carrier: Player;

beforeEach(() => {
  S = testMatch(4); // gardien + 2 défenseurs + 1 attaquant
  parkEveryone(S);
  carrier = place(outfieldOf(S, 0)[0]!, 300, 280);
  freeBall(S, 300, 280);
  control(S, carrier);
});

describe("bestPass", () => {
  it("choisit le coéquipier démarqué plutôt que celui dont la ligne de passe est coupée", () => {
    const [, blocked, open] = outfieldOf(S, 0);
    place(blocked!, 450, 420);
    place(open!, 450, 150);
    place(keeperOf(S, 0), 60, 280);
    const [o1, o2] = outfieldOf(S, 1);
    place(o1!, 375, 350); // sur la ligne de passe vers `blocked`
    place(o2!, 800, 500);
    place(outfieldOf(S, 1)[2]!, 820, 80);
    place(keeperOf(S, 1), 840, 280);
    expect(bestPass(S, carrier)?.p).toBe(open);
  });

  it("ne propose rien si aucun coéquipier n’est à bonne distance", () => {
    for (const q of S.players)
      if (q.team === 0 && q !== carrier) place(q, 300 + 20, 280 + 20);
    expect(bestPass(S, carrier)).toBeNull();
  });
});

describe("frappes", () => {
  it("une passe libère le ballon vers le coéquipier visé", () => {
    const q = place(outfieldOf(S, 0)[2]!, 500, 280);
    pass(S, carrier, q);
    expect(S.ball.owner).toBeNull();
    expect(S.ball.kind).toBe("pass");
    expect(S.ball.target).toBe(q);
    expect(S.ball.last).toBe(carrier);
    expect(S.ball.vx).toBeGreaterThan(0);
    expect(S.passes[0]).toBe(1);
    expect(carrier.cool).toBeGreaterThan(0);
  });

  it("un tir part vers le but adverse et compte dans les statistiques", () => {
    shoot(S, carrier);
    expect(S.ball.kind).toBe("shot");
    expect(S.ball.vx).toBeGreaterThan(0);
    expect(S.shots[0]).toBe(1);
  });

  it("l’équipe de droite tire vers la gauche", () => {
    const p = place(outfieldOf(S, 1)[0]!, 300, 280);
    freeBall(S, 300, 280);
    control(S, p);
    shoot(S, p);
    expect(S.ball.vx).toBeLessThan(0);
    expect(S.shots[1]).toBe(1);
  });

  it("un tir parfaitement centré est cadré", () => {
    S.rng = () => 0.5; // ni décalage ni erreur
    carrier.st.tir = 10;
    shoot(S, carrier);
    expect(S.onTarget[0]).toBe(1);
    expect(Math.abs(S.ball.vy)).toBeLessThan(1);
  });

  it("le dégagement du gardien part vers l’avant", () => {
    const gk = place(keeperOf(S, 0), F.l + 20, F.cy);
    freeBall(S, F.l + 30, F.cy);
    control(S, gk);
    clearBall(S, gk);
    expect(S.ball.owner).toBeNull();
    expect(S.ball.vx).toBeGreaterThan(0);
  });
});

describe("remises en jeu", () => {
  it("une touche est lancée doucement vers un coéquipier", () => {
    const q = place(outfieldOf(S, 0)[2]!, 420, 200);
    place(carrier, 300, F.t + 12);
    freeBall(S, 300, F.t + 5);
    throwIn(S, carrier);
    expect(S.ball.target).toBe(q);
    expect(Math.hypot(S.ball.vx, S.ball.vy)).toBeLessThanOrEqual(380);
    expect(S.ball.vy).toBeGreaterThan(0); // vers l'intérieur du terrain
  });

  it("un corner est centré vers un coéquipier dans la surface", () => {
    const target = place(outfieldOf(S, 0)[2]!, F.r - 70, F.cy + 10);
    place(carrier, F.r - 8, F.t + 12);
    freeBall(S, F.r - 5, F.t + 5);
    cornerKick(S, carrier);
    expect(S.ball.target).toBe(target);
    expect(S.ball.vx).toBeLessThan(0);
    expect(S.ball.vy).toBeGreaterThan(0);
  });

  it("un coup franc près du but est tiré directement", () => {
    place(carrier, F.r - 150, F.cy);
    freeBall(S, F.r - 140, F.cy);
    freeKick(S, carrier);
    expect(S.ball.kind).toBe("shot");
  });

  it("un dégagement part loin vers l’avant", () => {
    clearance(S, carrier);
    expect(S.ball.owner).toBeNull();
    expect(S.ball.vx).toBeGreaterThan(0);
    // Dégagement aérien : il monte haut et retombe loin devant
    expect(S.ball.vz).toBeGreaterThan(150);
    expect(landingPoint(S.ball).x).toBeGreaterThan(F.l + F.w * 0.4);
  });
});

describe("ballon aérien", () => {
  it("une passe longue part en l’air et retombe près du coéquipier", () => {
    const mate = outfieldOf(S, 0).find((p) => p !== carrier)!;
    place(carrier, F.l + 100, F.cy);
    place(mate, F.l + 450, F.cy + 40);
    freeBall(S, carrier.x + 8, carrier.y);
    control(S, carrier);
    pass(S, carrier, mate);
    expect(S.ball.vz).toBeGreaterThan(0);
    const land = landingPoint(S.ball);
    expect(Math.hypot(land.x - mate.x, land.y - mate.y)).toBeLessThan(70);
  });

  it("une passe courte reste à ras de terre", () => {
    const mate = outfieldOf(S, 0).find((p) => p !== carrier)!;
    parkEveryone(S);
    place(carrier, F.cx, F.cy);
    place(mate, F.cx + 120, F.cy);
    freeBall(S, carrier.x + 8, carrier.y);
    control(S, carrier);
    pass(S, carrier, mate);
    expect(S.ball.vz).toBe(0);
  });

  it("un centre est aérien", () => {
    place(carrier, F.r - 60, F.t + 30);
    freeBall(S, carrier.x, carrier.y);
    control(S, carrier);
    cornerKick(S, carrier);
    expect(S.ball.vz).toBeGreaterThan(100);
  });

  it("le lob passe au-dessus du gardien avancé", () => {
    const gk = keeperOf(S, 1);
    place(carrier, F.r - 250, F.cy);
    place(gk, F.r - 120, F.cy);
    freeBall(S, carrier.x + 8, carrier.y);
    control(S, carrier);
    expect(lobChance(S, carrier)).toBe(true);
    lob(S, carrier);
    expect(S.ball.kind).toBe("shot");
    const land = landingPoint(S.ball);
    expect(land.x).toBeGreaterThan(F.r - 30);
  });
});

describe("penalty", () => {
  it("meilleur tireur et gardien faible → plus de chances de marquer", () => {
    const strong = { ...carrier, st: { ...carrier.st, tir: 10 } };
    const weak = { ...carrier, st: { ...carrier.st, tir: 2 } };
    const gk = keeperOf(S, 1);
    expect(penaltyOdds(strong, gk).goal).toBeGreaterThan(
      penaltyOdds(weak, gk).goal
    );
    const good = { ...gk, st: { ...gk.st, gk: 10 } };
    expect(penaltyOdds(strong, good).goal).toBeLessThan(
      penaltyOdds(strong, gk).goal
    );
  });

  it("un penalty marqué : le gardien plonge du mauvais côté", () => {
    S.rng = (() => {
      const seq = [0.5, 0.9, 0.9];
      return () => seq.shift() ?? 0.5;
    })(); // but, côté +1
    penaltyKick(S, carrier);
    expect(S.ball.forced).toBe("goal");
    expect(Math.sign(S.ball.diveY! - F.cy)).toBe(-Math.sign(S.ball.vy));
  });

  it("un penalty arrêté : le gardien plonge du bon côté", () => {
    S.rng = (() => {
      const seq = [0.99, 0.9, 0.9];
      return () => seq.shift() ?? 0.5;
    })(); // arrêt, côté +1
    penaltyKick(S, carrier);
    expect(S.ball.forced).toBe("save");
    expect(Math.sign(S.ball.diveY! - F.cy)).toBe(Math.sign(S.ball.vy));
  });

  it("un penalty raté part à côté ou par-dessus, jamais dans le cadre", () => {
    // raté, côté +1, puis à côté (0.9) ou au-dessus (0.1)
    S.rng = (() => {
      const seq = [0.001, 0.9, 0.9, 0.9];
      return () => seq.shift() ?? 0.5;
    })();
    penaltyKick(S, carrier);
    expect(S.ball.forced).toBe("miss");
    expect(S.ball.vz).toBe(0);
    S.rng = (() => {
      const seq = [0.001, 0.9, 0.9, 0.1];
      return () => seq.shift() ?? 0.5;
    })();
    penaltyKick(S, carrier);
    expect(S.ball.forced).toBe("miss");
    expect(S.ball.vz).toBeGreaterThan(0);
  });
});
