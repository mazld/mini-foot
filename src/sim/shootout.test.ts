import { describe, expect, it } from "vitest";
import { TEAMS } from "../data/teams";
import { GB, GT } from "./field";
import { BAR_Z } from "./physics";
import { testMatch } from "../test/helpers";
import { createMatch, runToEnd, step, winner } from "./match";
import { penaltySpot } from "./restarts";
import {
  beginShootout,
  recordKick,
  shootoutOrder,
  shootoutWinner,
} from "./shootout";

const T = true;
const F_ = false;

describe("shootoutWinner", () => {
  it("continue tant que tout est possible", () => {
    expect(
      shootoutWinner([
        [T, T],
        [T, F_],
      ])
    ).toBeNull();
    expect(shootoutWinner([[], []])).toBeNull();
  });

  it("s’arrête dès qu’une équipe ne peut plus être rattrapée", () => {
    // 3–0 après 3 tirs chacun : l'équipe de droite ne peut faire que 2 de plus
    expect(
      shootoutWinner([
        [T, T, T],
        [F_, F_, F_],
      ])
    ).toBe(0);
    // 3–1 après 4 et 3 tirs : il reste 2 tirs à droite, 1 à gauche → encore possible
    expect(
      shootoutWinner([
        [T, T, F_, T],
        [T, F_, F_],
      ])
    ).toBeNull();
    // 0–3 après 3 et 4 tirs : la gauche peut au mieux faire 2
    expect(
      shootoutWinner([
        [F_, F_, F_],
        [T, T, T, F_],
      ])
    ).toBe(1);
  });

  it("après 5 tirs chacun, le meilleur gagne", () => {
    expect(
      shootoutWinner([
        [T, T, T, T, F_],
        [T, T, T, F_, F_],
      ])
    ).toBe(0);
    expect(
      shootoutWinner([
        [T, T, T, T, F_],
        [T, T, T, T, F_],
      ])
    ).toBeNull();
  });

  it("mort subite : on attend que les deux équipes aient tiré", () => {
    const five = [T, T, T, T, T];
    expect(shootoutWinner([[...five, T], [...five]])).toBeNull();
    expect(
      shootoutWinner([
        [...five, T],
        [...five, F_],
      ])
    ).toBe(0);
    expect(
      shootoutWinner([
        [...five, F_],
        [...five, T],
      ])
    ).toBe(1);
    expect(
      shootoutWinner([
        [...five, T],
        [...five, T],
      ])
    ).toBeNull();
  });
});

describe("séance de tirs au but", () => {
  it("les meilleurs tireurs passent en premier, le gardien en dernier", () => {
    const S = testMatch();
    const order = shootoutOrder(S, 0);
    expect(order).toHaveLength(5);
    expect(order.at(-1)!.role).toBe("GK");
    for (let i = 1; i < order.length - 1; i++)
      expect(order[i - 1]!.st.tir).toBeGreaterThanOrEqual(order[i]!.st.tir);
  });

  it("les équipes tirent chacune leur tour et le match se termine avec un vainqueur", () => {
    const S = testMatch();
    S.time = S.dur;
    beginShootout(S);
    expect(S.banner).toBe("TIRS AU BUT");
    runToEnd(S);
    const so = S.shootout!;
    expect(S.over).toBe(true);
    expect(so.winner).not.toBeNull();
    expect(winner(S)).toBe(so.winner);
    expect(
      Math.abs(so.kicks[0].length - so.kicks[1].length)
    ).toBeLessThanOrEqual(1);
    expect(so.kicks[0].length).toBeGreaterThanOrEqual(3);
    expect(S.score).toEqual([0, 0]); // les tirs au but ne changent pas le score du match
    expect(S.events.at(-1)!.text + S.events.at(-2)!.text).toContain(
      "tirs au but"
    );
  });

  it("chaque tir est annoncé et compté", () => {
    const S = testMatch();
    beginShootout(S);
    S.shootout!.taker = S.players[3]!;
    recordKick(S, true);
    expect(S.shootout!.kicks[0]).toEqual([true]);
    expect(S.shootout!.current).toBe(1);
    expect(S.events.at(-1)!.text).toContain("marque");
  });

  it("le chrono reste arrêté pendant la séance", () => {
    const S = testMatch();
    S.time = S.dur;
    beginShootout(S);
    for (let i = 0; i < 600; i++) step(S, 1 / 60);
    expect(S.time).toBe(S.dur);
  });

  it("chaque tir finit comme le tirage l’a décidé, même après de longues séances", () => {
    // Régression : le délai de contact du gardien n'était jamais décompté pendant la séance,
    // si bien qu'après un arrêt (ou son propre tir) il ne pouvait plus rien toucher et tout rentrait.
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const S = createMatch({
        teamA: TEAMS[seed % TEAMS.length]!,
        teamB: TEAMS[(seed * 7 + 3) % TEAMS.length]!,
        duration: 180,
        playersPerTeam: 5,
        seed,
      });
      S.time = S.dur;
      beginShootout(S);
      const so = S.shootout!;
      let forced: string | null = null;
      let done = 0;
      while (!S.over) {
        if (so.inFlight && S.ball.kind === "shot" && S.ball.forced && !forced)
          forced = S.ball.forced;
        step(S, 1 / 60);
        const n = so.kicks[0].length + so.kicks[1].length;
        if (n === done) continue;
        done = n;
        const scored = (n % 2 ? so.kicks[0] : so.kicks[1]).at(-1);
        if (forced) {
          expect(scored).toBe(forced === "goal");
          // Le ballon quitte vraiment le pied du tireur : un arrêt se fait près de la ligne de but
          const spot = penaltySpot(n % 2 ? 0 : 1);
          if (forced === "save")
            expect(Math.abs(S.ball.x - spot.x)).toBeGreaterThan(35);
          // Un raté finit hors du terrain, à côté ou au-dessus
          if (forced === "miss")
            expect(S.ball.y < GT || S.ball.y > GB || S.ball.z > BAR_Z).toBe(
              true
            );
          checked++;
        }
        forced = null;
      }
    }
    expect(checked).toBeGreaterThan(300);
  });
});
