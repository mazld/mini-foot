import { describe, expect, it } from "vitest";
import { TEAMS } from "../data/teams";
import {
  freeBall,
  inPhase,
  keeperOf,
  outfieldOf,
  parkEveryone,
  place,
  testMatch,
} from "../test/helpers";
import { bestPass, passSafety } from "./actions";
import { F, toWorld } from "./field";
import { control } from "./physics";
import {
  counterChance,
  newPlan,
  patienceOf,
  planLabel,
  updatePlan,
} from "./strategy";
import type { MatchState, Side, Tactic } from "./types";

const DT = 1 / 60;
const tacticNamed = (label: string): Tactic =>
  TEAMS.find((t) => t.tactic.label === label)!.tactic;

/** Le joueur p de l'équipe t prend le ballon à la position relative (fx, fy). */
function giveBall(S: MatchState, t: Side, i: number, fx: number, fy = 0.5) {
  const w = toWorld(t, fx, fy);
  const p = place(outfieldOf(S, t)[i]!, w.x, w.y);
  freeBall(S, w.x, w.y);
  control(S, p);
  return p;
}

/** Équipe adverse bien en place, entre le ballon et son but. */
function oppsOrganised(S: MatchState, t: Side) {
  outfieldOf(S, t === 0 ? 1 : 0).forEach((o, i) =>
    place(
      o,
      toWorld(t, 0.75, 0.2 + i * 0.15).x,
      toWorld(t, 0.75, 0.2 + i * 0.15).y
    )
  );
}

describe("plan de jeu", () => {
  it("une équipe de possession veut plus de passes qu’une équipe directe avant d’avancer", () => {
    const S = testMatch();
    S.teams[0].tactic = tacticNamed("Possession");
    S.teams[1].tactic = tacticNamed("Jeu direct");
    let a = 0;
    let b = 0;
    for (let i = 0; i < 200; i++) {
      a += patienceOf(S, 0);
      b += patienceOf(S, 1);
    }
    expect(a).toBeGreaterThan(b * 1.8);
  });

  it("une nouvelle possession face à un bloc en place commence en conservation", () => {
    const S = testMatch();
    parkEveryone(S);
    oppsOrganised(S, 0);
    S.plan = newPlan();
    giveBall(S, 0, 0, 0.3);
    updatePlan(S, DT);
    expect(S.plan.team).toBe(0);
    expect(S.plan.phase).toBe("conservation");
    expect(planLabel(S, 0)).toBe("Conservation");
    expect(["Pressing", "Repli en bloc"]).toContain(planLabel(S, 1));
  });

  it("les passes réussies sont comptées, puis l’équipe passe à la progression", () => {
    const S = testMatch();
    parkEveryone(S);
    oppsOrganised(S, 0);
    S.plan = newPlan();
    giveBall(S, 0, 0, 0.3);
    updatePlan(S, DT);
    S.plan.patience = 2;
    giveBall(S, 0, 1, 0.32, 0.3);
    updatePlan(S, DT);
    giveBall(S, 0, 2, 0.34, 0.7);
    for (let i = 0; i < 90; i++) updatePlan(S, DT);
    expect(S.plan.phase).toBe("progression");
    expect(planLabel(S, 0)).toMatch(/^Progression par /);
  });

  it("dans le dernier tiers on attaque ; si le ballon ressort, on reconstruit", () => {
    const S = testMatch();
    parkEveryone(S);
    S.plan = newPlan();
    giveBall(S, 0, 0, 0.4);
    updatePlan(S, DT);
    inPhase(S, 0, "progression");
    giveBall(S, 0, 0, 0.75);
    updatePlan(S, DT);
    expect(S.plan.phase).toBe("attaque");
    giveBall(S, 0, 1, 0.35);
    updatePlan(S, DT);
    expect(S.plan.phase).toBe("conservation");
    expect(S.plan.patience).toBeGreaterThanOrEqual(1);
  });

  it("ballon récupéré face à une équipe découverte : contre-attaque possible", () => {
    const S = testMatch();
    parkEveryone(S);
    S.teams[0].tactic = tacticNamed("Contre-attaque");
    // Les adversaires sont tous montés : personne entre le ballon et leur but
    outfieldOf(S, 1).forEach((o, i) =>
      place(
        o,
        toWorld(0, 0.25, 0.2 + i * 0.2).x,
        toWorld(0, 0.25, 0.2 + i * 0.2).y
      )
    );
    const p = giveBall(S, 0, 0, 0.4);
    expect(counterChance(S, p)).toBeGreaterThan(0.5);
    // Face à un bloc en place, pas de contre
    oppsOrganised(S, 0);
    expect(counterChance(S, p)).toBe(0);
  });
});

describe("passes", () => {
  it("une passe qui traverse un adversaire est jugée risquée, une passe dégagée est sûre", () => {
    const S = testMatch();
    parkEveryone(S);
    const p = place(outfieldOf(S, 0)[0]!, 300, 300);
    place(outfieldOf(S, 1)[0]!, 400, 300);
    expect(passSafety(S, p, 500, 300, false)).toBeLessThan(0);
    expect(passSafety(S, p, 300, 450, false)).toBeGreaterThan(0.1);
  });

  it("en conservation, on joue en retrait plutôt que de forcer une passe interceptable", () => {
    const S = testMatch();
    parkEveryone(S);
    const p = giveBall(S, 0, 0, 0.45);
    inPhase(S, 0, "conservation");
    const ahead = place(outfieldOf(S, 0)[1]!, p.x + 160, p.y);
    place(outfieldOf(S, 1)[0]!, p.x + 80, p.y); // coupe la passe vers l'avant
    place(outfieldOf(S, 1)[1]!, p.x + 175, p.y + 10); // et marque le receveur
    const back = place(outfieldOf(S, 0)[2]!, p.x - 100, p.y + 90);
    const q = bestPass(S, p);
    expect(q?.p).toBe(back);
    expect(q?.p).not.toBe(ahead);
  });

  it("pas de passe en retrait au gardien depuis le bord de sa surface", () => {
    const S = testMatch();
    parkEveryone(S);
    const gk = keeperOf(S, 0);
    place(gk, F.l + 20, F.cy);
    const p = giveBall(S, 0, 0, 0.15, 0.4);
    for (let i = 0; i < 20; i++) expect(bestPass(S, p)?.p).not.toBe(gk);
  });
});
