import { describe, expect, it } from "vitest";
import { TEAMS, teamById } from "../data/teams";
import { createMatch, runToEnd } from "./match";
import {
  type Competition,
  champion,
  createCompetition,
  fixtures,
  playFixture,
  recordResult,
  roundRobin,
  runCompetition,
  standings,
  topScorers,
  totalMatches,
} from "./competition";

const ids = (n: number, from = 0): string[] =>
  TEAMS.slice(from, from + n).map((t) => t.id);
const fast = { playersPerTeam: 3, duration: 20 };

describe("calendrier de championnat", () => {
  it.each([4, 5, 18, 20])(
    "%i clubs : chacun rencontre chaque autre une fois, un match par journée",
    (n) => {
      const teams = ids(n);
      const days = roundRobin(teams, 1);
      expect(days).toHaveLength(n % 2 === 0 ? n - 1 : n);
      const pairs = new Set<string>();
      for (const day of days) {
        const seen = day.flat();
        expect(new Set(seen).size).toBe(seen.length);
        for (const [h, a] of day) pairs.add([h, a].sort().join("-"));
      }
      expect(pairs.size).toBe((n * (n - 1)) / 2);
    }
  );

  it("aller-retour : chaque club reçoit chaque adversaire une fois", () => {
    const teams = ids(6);
    const days = roundRobin(teams, 2);
    const home = new Set(days.flat().map(([h, a]) => `${h}>${a}`));
    expect(home.size).toBe(30);
  });

  it("domicile et extérieur sont équilibrés", () => {
    const days = roundRobin(ids(18), 1);
    const homes = new Map<string, number>();
    for (const [h] of days.flat()) homes.set(h, (homes.get(h) ?? 0) + 1);
    for (const n of homes.values())
      expect(Math.abs(n - 8.5)).toBeLessThanOrEqual(1.5);
  });
});

describe("coupe", () => {
  it("avec un nombre de clubs qui n’est pas une puissance de 2, un tour préliminaire et des exemptés", () => {
    const c = createCompetition({
      teams: ids(6),
      format: "cup",
      seed: 3,
      ...fast,
    });
    expect(c.rounds[0]!.name).toBe("Tour préliminaire");
    expect(c.rounds[0]!.fixtures).toHaveLength(2);
    expect(c.rounds[0]!.byes).toHaveLength(2);
    expect(totalMatches(c.config)).toBe(5);
  });

  it("le tour suivant est tiré quand le précédent est fini, jusqu’à la finale", () => {
    const c = createCompetition({
      teams: ids(4),
      format: "cup",
      seed: 1,
      ...fast,
    });
    const win = (id: number, w: 0 | 1): void => {
      const f = fixtures(c).find((x) => x.id === id)!;
      recordResult(c, id, {
        score: w === 0 ? [1, 0] : [0, 1],
        pens: null,
        winner: w === 0 ? f.home : f.away,
        goals: [],
        shots: [1, 1],
        poss: [50, 50],
      });
    };
    expect(c.rounds[0]!.name).toBe("Demi-finales");
    win(0, 0);
    expect(c.rounds).toHaveLength(1);
    win(1, 1);
    expect(c.rounds).toHaveLength(2);
    const final = c.rounds[1]!.fixtures[0]!;
    expect(c.rounds[1]!.name).toBe("Finale");
    expect([final.home, final.away]).toEqual([
      c.rounds[0]!.fixtures[0]!.home,
      c.rounds[0]!.fixtures[1]!.away,
    ]);
    win(final.id, 0);
    expect(c.done).toBe(true);
    expect(champion(c)).toBe(final.home);
  });
});

describe("simulation sans affichage", () => {
  it("un match de championnat peut finir sur un nul, un match de coupe a toujours un vainqueur", () => {
    let draw = false;
    for (let seed = 1; seed <= 12 && !draw; seed++) {
      const r = playFixture(
        { id: 0, round: 0, home: "psg", away: "om", seed },
        { format: "league", ...fast }
      );
      if (r.score[0] === r.score[1]) {
        draw = true;
        expect(r.winner).toBeNull();
        expect(r.pens).toBeNull();
      }
    }
    expect(draw).toBe(true);
    for (let seed = 1; seed <= 6; seed++) {
      const r = playFixture(
        { id: 0, round: 0, home: "psg", away: "om", seed },
        { format: "cup", ...fast }
      );
      expect(["psg", "om"]).toContain(r.winner);
      if (r.score[0] === r.score[1]) expect(r.pens).not.toBeNull();
    }
  });

  it("même graine, même résultat", () => {
    const f = { id: 3, round: 0, home: "ol", away: "losc", seed: 77 };
    expect(playFixture(f, { format: "league", ...fast })).toEqual(
      playFixture(f, { format: "league", ...fast })
    );
  });

  it("revoir un match à l’écran redonne exactement le même match", () => {
    const f = { id: 5, round: 0, home: "rma", away: "bar", seed: 1234 };
    const r = playFixture(f, { format: "league", ...fast });
    const S = runToEnd(
      createMatch({
        teamA: teamById("rma"),
        teamB: teamById("bar"),
        home: 0,
        seed: 1234,
        allowDraw: true,
        ...fast,
      })
    );
    expect([S.score[0], S.score[1]]).toEqual(r.score);
    expect(S.goals.map((g) => g.name)).toEqual(r.goals.map((g) => g.name));
  });

  it("un mini-championnat va au bout : classement cohérent, champion, buteurs", () => {
    const c: Competition = runCompetition(
      createCompetition({ teams: ids(4), format: "league2", seed: 9, ...fast })
    );
    expect(c.done).toBe(true);
    const table = standings(c);
    expect(table.map((r) => r.played)).toEqual([6, 6, 6, 6]);
    const goals = Object.values(c.results).reduce(
      (n, r) => n + r.score[0] + r.score[1],
      0
    );
    expect(table.reduce((n, r) => n + r.gf, 0)).toBe(goals);
    expect(table.reduce((n, r) => n + r.points, 0)).toBe(
      table.reduce((n, r) => n + r.won * 3 + r.drawn, 0)
    );
    for (let i = 1; i < table.length; i++)
      expect(table[i - 1]!.points).toBeGreaterThanOrEqual(table[i]!.points);
    expect(champion(c)).toBe(table[0]!.team);
    const scored = topScorers(c, 100).reduce((n, s) => n + s.goals, 0);
    const own = Object.values(c.results)
      .flatMap((r) => r.goals)
      .filter((g) => g.ownGoal).length;
    expect(scored + own).toBe(goals);
  }, 30000);

  it("une coupe va au bout avec un seul vainqueur", () => {
    const c = runCompetition(
      createCompetition({ teams: ids(5), format: "cup", seed: 4, ...fast })
    );
    expect(c.done).toBe(true);
    expect(Object.keys(c.results)).toHaveLength(4);
    expect(champion(c)).not.toBeNull();
  }, 30000);
});
