import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { type Fixture, type GoalLine, type MatchResult, createCompetition, runCompetition } from './competition';
import { bestMatches, rateMatch } from './highlights';

const f: Fixture = { id: 0, round: 0, home: 'psg', away: 'om', seed: 1 };

const goal = (team: string, minute: number, extra = 0): GoalLine => ({ team, name: 'X', minute, extra, penalty: false, ownGoal: false });

function result(goals: GoalLine[], pens: [number, number] | null = null): MatchResult {
  const score: [number, number] = [goals.filter((g) => g.team === f.home).length, goals.filter((g) => g.team === f.away).length];
  const winner = pens ? (pens[0] > pens[1] ? f.home : f.away) : score[0] > score[1] ? f.home : score[1] > score[0] ? f.away : null;
  return { score, pens, winner, goals, shots: [10, 10], poss: [50, 50] };
}

describe('note d’intérêt d’un match', () => {
  it('un 0-0 sans histoire ne vaut rien', () => {
    expect(rateMatch(f, result([]))).toEqual({ score: 0, tags: [] });
  });

  it('une remontada vaut plus qu’une victoire tranquille avec autant de buts', () => {
    const calm = rateMatch(f, result([goal('psg', 10), goal('psg', 30), goal('psg', 50), goal('om', 60)]));
    const back = rateMatch(f, result([goal('om', 10), goal('om', 30), goal('psg', 50), goal('psg', 60), goal('psg', 70)]));
    expect(back.tags).toContain('remontada');
    expect(calm.tags).not.toContain('remontada');
    expect(back.score).toBeGreaterThan(calm.score);
  });

  it('un 1-1 gagné aux tirs au but n’est pas une remontada, un 2-2 après 0-2 l’est', () => {
    expect(rateMatch(f, result([goal('om', 20), goal('psg', 70)], [5, 4])).tags).not.toContain('remontada');
    expect(rateMatch(f, result([goal('om', 20), goal('om', 30), goal('psg', 60), goal('psg', 70)], [5, 4])).tags).toContain('remontada');
  });

  it('repère le but décisif en fin de match, pas celui de la fin de première mi-temps', () => {
    expect(rateMatch(f, result([goal('psg', 90, 2)])).tags).toContain('late');
    expect(rateMatch(f, result([goal('psg', 45, 2)])).tags).not.toContain('late');
    // Un but de plus quand le match est déjà plié ne change rien à l'issue
    expect(rateMatch(f, result([goal('psg', 10), goal('psg', 20), goal('psg', 88)])).tags).not.toContain('late');
  });

  it('compte les tirs au but, les festivals de buts et l’enjeu d’une finale', () => {
    const r = result([goal('psg', 20), goal('om', 70)], [5, 4]);
    expect(rateMatch(f, r).tags).toContain('pens');
    expect(rateMatch(f, r, 'Finale').tags[0]).toBe('final');
    expect(rateMatch(f, r, 'Finale').score).toBeGreaterThan(rateMatch(f, r).score);
    const many = result([1, 2, 3, 4].map((m) => goal('psg', m * 10)).concat([goal('om', 50), goal('om', 60)]));
    expect(rateMatch(f, many).tags).toContain('goals');
  });
});

describe('meilleurs matchs d’une compétition', () => {
  it('donne les 5 meilleurs matchs joués, du meilleur au moins bon', () => {
    const c = runCompetition(
      createCompetition({ teams: TEAMS.slice(0, 6).map((t) => t.id), format: 'league', playersPerTeam: 3, duration: 20, seed: 5 }),
    );
    const best = bestMatches(c);
    expect(best).toHaveLength(5);
    for (let i = 1; i < best.length; i++) expect(best[i - 1]!.score).toBeGreaterThanOrEqual(best[i]!.score);
    for (const b of best) expect(c.results[b.fixture.id]).toBe(b.result);
    expect(new Set(best.map((b) => b.fixture.id)).size).toBe(5);
  });

  it('se contente des matchs déjà joués', () => {
    const c = createCompetition({ teams: TEAMS.slice(0, 4).map((t) => t.id), format: 'cup', playersPerTeam: 3, duration: 20, seed: 2 });
    expect(bestMatches(c)).toEqual([]);
  });
});
