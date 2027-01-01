import { describe, expect, it } from "vitest";
import { TEAMS } from "../data/teams";
import {
  champion,
  createCompetition,
  runCompetition,
  standings,
} from "./competition";
import { competitionStats, podium } from "./stats";

describe("statistiques de compétition", () => {
  it("sont nulles avant le premier match", () => {
    const c = createCompetition({
      teams: TEAMS.slice(0, 4).map((t) => t.id),
      format: "league",
      playersPerTeam: 3,
      duration: 20,
      seed: 1,
    });
    const st = competitionStats(c);
    expect(st.matches).toBe(0);
    expect(st.goals).toBe(0);
    expect(st.bestAttack).toBeNull();
    expect(st.biggestWin).toBeNull();
  });

  it("restent cohérentes entre elles", () => {
    const c = runCompetition(
      createCompetition({
        teams: TEAMS.slice(0, 6).map((t) => t.id),
        format: "league2",
        playersPerTeam: 3,
        duration: 20,
        seed: 4,
      })
    );
    const st = competitionStats(c);
    const results = Object.values(c.results);
    expect(st.matches).toBe(results.length);
    expect(st.homeWins + st.draws + st.awayWins).toBe(st.matches);
    expect(st.goals).toBe(
      results.reduce((n, r) => n + r.score[0] + r.score[1], 0)
    );
    expect(st.byPeriod.reduce((a, b) => a + b, 0)).toBe(st.goals);
    expect(st.onTarget).toBeLessThanOrEqual(st.shots);
    expect(st.penalties + st.ownGoals + st.headers).toBeLessThanOrEqual(
      st.goals
    );
    // Chaque club joue 10 matchs en aller-retour à 6
    expect(st.bestAttack!.played).toBe(10);
    expect(st.bestAttack!.scored).toBeGreaterThanOrEqual(
      st.bestDefense!.conceded > 0 ? 1 : 0
    );
    expect(st.winStreak!.length).toBeGreaterThanOrEqual(1);
    for (const h of st.hatTricks) expect(h.goals).toBeGreaterThanOrEqual(3);
  });
});

describe("podium", () => {
  it("championnat : les trois premiers du classement", () => {
    const c = runCompetition(
      createCompetition({
        teams: TEAMS.slice(0, 5).map((t) => t.id),
        format: "league",
        playersPerTeam: 3,
        duration: 20,
        seed: 8,
      })
    );
    const table = standings(c);
    expect(podium(c)).toEqual({
      first: table[0]!.team,
      second: table[1]!.team,
      third: [table[2]!.team],
    });
  });

  it("coupe : le vainqueur, le finaliste et les deux demi-finalistes battus", () => {
    const c = runCompetition(
      createCompetition({
        teams: TEAMS.slice(0, 8).map((t) => t.id),
        format: "cup",
        playersPerTeam: 3,
        duration: 20,
        seed: 8,
      })
    );
    const p = podium(c)!;
    expect(p.first).toBe(champion(c));
    expect(p.third).toHaveLength(2);
    expect(new Set([p.first, p.second, ...p.third]).size).toBe(4);
  });

  it("pas de podium tant que la compétition n’est pas finie", () => {
    expect(
      podium(
        createCompetition({
          teams: TEAMS.slice(0, 4).map((t) => t.id),
          format: "cup",
          playersPerTeam: 3,
          duration: 20,
          seed: 1,
        })
      )
    ).toBeNull();
  });
});
