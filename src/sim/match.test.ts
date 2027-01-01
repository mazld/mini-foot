import { describe, expect, it } from "vitest";
import { hyp } from "../core/math";
import { mulberry32 } from "../core/random";
import { squadOf } from "../data/squads";
import { TEAMS } from "../data/teams";
import { freeBall, outfieldOf, parkEveryone, testMatch } from "../test/helpers";
import { CENTER_R, F, fracOf } from "./field";
import { realMinute } from "./clock";
import {
  GOAL_PAUSE,
  HALFTIME_PAUSE,
  createMatch,
  pickLineups,
  extraMinute,
  gameSeconds,
  minute,
  runToEnd,
  step,
  topScorer,
  winner,
} from "./match";
import { formationSlots, makeFormation } from "./formation";
import type { MatchState } from "./types";

const DT = 1 / 60;

/** Amène le match au coup de sifflet final (temps additionnel écoulé). */
function endRegularTime(S: MatchState): void {
  Object.assign(S, {
    half: 2,
    time: S.dur,
    added: 1,
    extra: realMinute(S),
    restart: null,
  });
  step(S, DT);
}
const goalEvents = (S: MatchState, t: 0 | 1) =>
  S.events.filter((e) => e.team === t && e.text.includes("BUT pour")).length;

describe("createMatch", () => {
  it("la graine des compositions donne les titulaires de l’aperçu, quel que soit le match", () => {
    const opts = {
      teamA: TEAMS[0]!,
      teamB: TEAMS[1]!,
      duration: 180,
      playersPerTeam: 11,
      lineupSeed: 7,
    };
    const names = (S: MatchState) => S.players.map((p) => p.name);
    const [a, b] = pickLineups(TEAMS[0]!, TEAMS[1]!, 11, mulberry32(7));
    const preview = [...a.starters, ...b.starters].map((p) => p.name);
    expect(names(createMatch({ ...opts, seed: 1 }))).toEqual(preview);
    expect(names(createMatch({ ...opts, seed: 2 }))).toEqual(preview);
  });

  it.each([2, 5, 11, 30])(
    "crée %i joueurs par équipe, numérotés et nommés",
    (n) => {
      const S = testMatch(n);
      expect(S.players).toHaveLength(n * 2);
      for (const t of [0, 1] as const) {
        const nums = S.players.filter((p) => p.team === t).map((p) => p.num);
        expect(new Set(nums).size).toBe(n);
        for (const k of nums) expect(k).toBeGreaterThan(0);
      }
      expect(new Set(S.players.map((p) => p.name)).size).toBe(n * 2);
    }
  );

  it("aligne les vrais joueurs du club, avec un vrai gardien dans les buts", () => {
    const S = testMatch(11);
    for (const t of [0, 1] as const) {
      const squad = squadOf(S.teams[t].id);
      for (const p of S.players.filter((q) => q.team === t)) {
        const real = squad.find((x) => x.name === p.name);
        expect(real).toBeDefined();
        if (p.role === "GK") expect(real!.pos).toBe("GK");
        if (real!.num > 0) expect(p.num).toBe(real!.num);
      }
    }
    expect(S.bench[0].length).toBeGreaterThan(0);
  });

  it("donne des notes individuelles proches de celles de l’équipe", () => {
    const S = testMatch(11);
    for (const p of S.players) {
      const base = S.teams[p.team].st;
      for (const k of Object.keys(base) as (keyof typeof base)[]) {
        expect(Math.abs(p.st[k] - base[k])).toBeLessThanOrEqual(1);
        expect(p.st[k]).toBeGreaterThanOrEqual(1);
        expect(p.st[k]).toBeLessThanOrEqual(10);
      }
    }
  });

  it("l’équipe qui reçoit garde son maillot, c’est l’autre qui change", () => {
    const om = TEAMS.find((t) => t.id === "om")!;
    const ol = TEAMS.find((t) => t.id === "ol")!;
    const S = createMatch({
      teamA: om,
      teamB: ol,
      duration: 180,
      playersPerTeam: 5,
      seed: 1,
      home: 1,
    });
    expect(S.home).toBe(1);
    expect(S.teams[1].k).toBe(ol.kit);
    expect(S.teams[0].k).toBe(om.alt);
  });

  it("fait porter le maillot extérieur si les deux équipes sont pareilles", () => {
    const S = testMatch(5, 1, 3, 3);
    expect(S.teams[1].k).toBe(TEAMS[3]!.alt);
  });

  it("refuse une durée ou un nombre de joueurs invalide", () => {
    const base = { teamA: TEAMS[0]!, teamB: TEAMS[1]! };
    expect(() =>
      createMatch({ ...base, duration: 0, playersPerTeam: 5 })
    ).toThrow(RangeError);
    expect(() =>
      createMatch({ ...base, duration: 180, playersPerTeam: 31 })
    ).toThrow(RangeError);
  });
});

describe("coup d’envoi", () => {
  it("chacun est dans son camp, l’adversaire hors du rond central", () => {
    const S = testMatch(11);
    expect(S.ball.owner?.team).toBe(0);
    for (const p of S.players) {
      expect(fracOf(p.team, p.x)).toBeLessThanOrEqual(0.5);
      if (p.team === 1)
        expect(hyp(p.x - F.cx, p.y - F.cy)).toBeGreaterThan(CENTER_R);
    }
    expect(S.events[0]!.text).toContain("Coup d'envoi");
  });
});

describe("déroulement", () => {
  it("un but est compté, puis l’équipe qui a encaissé engage", () => {
    const S = testMatch();
    parkEveryone(S);
    const scorer = outfieldOf(S, 0)[3]!;
    freeBall(S, F.r + 4, F.cy, 400, 0);
    S.ball.last = scorer;
    step(S, DT);
    expect(S.score).toEqual([1, 0]);
    expect(scorer.goals).toBe(1);
    expect(S.banner).toBe("BUT !");
    expect(S.events.at(-1)!.text).toContain(scorer.name);

    const t = S.time;
    for (let i = 0; i < Math.ceil(GOAL_PAUSE / DT) + 1; i++) step(S, DT);
    expect(S.banner).toBeNull();
    expect(S.ball.owner?.team).toBe(1);
    expect(S.time).toBe(t); // le chrono est arrêté pendant la célébration
  });

  it("un but contre son camp n’est pas crédité au joueur", () => {
    const S = testMatch();
    parkEveryone(S);
    const unlucky = outfieldOf(S, 0)[0]!;
    freeBall(S, F.l - 4, F.cy, -400, 0);
    S.ball.last = unlucky;
    step(S, DT);
    expect(S.score).toEqual([0, 1]);
    expect(unlucky.goals).toBe(0);
    expect(S.events.at(-1)!.text).toContain("contre son camp");
  });

  it("mi-temps : pause puis engagement de l’équipe de droite", () => {
    const S = testMatch();
    while (S.half === 1) step(S, DT);
    expect(S.banner).toBe("MI-TEMPS");
    expect(S.events.some((e) => e.text.startsWith("Mi-temps"))).toBe(true);
    for (let i = 0; i < Math.ceil(HALFTIME_PAUSE / DT) + 1; i++) step(S, DT);
    expect(S.ball.owner?.team).toBe(1);
  });

  it("l’horloge affiche 90 minutes de jeu", () => {
    const S = testMatch();
    expect(minute(S)).toBe(1);
    S.time = S.dur / 2;
    expect(gameSeconds(S)).toBe(45 * 60);
    S.time = S.dur;
    S.half = 2;
    expect(minute(S)).toBe(90);
  });

  it("annonce du temps additionnel à la 45e, puis siffle la mi-temps", () => {
    const S = testMatch();
    parkEveryone(S);
    S.time = S.dur / 2 - 0.001;
    step(S, DT);
    expect(S.added).toBeGreaterThanOrEqual(1);
    expect(S.half).toBe(1);
    expect(S.events.at(-1)!.text).toContain("Temps additionnel");
    // On joue le temps additionnel : les minutes s'affichent « 45+x »
    S.extra = realMinute(S) * 0.5;
    expect(minute(S)).toBe(45);
    expect(extraMinute(S)).toBe(1);
    S.extra = S.added! * realMinute(S);
    S.restart = null;
    step(S, DT);
    expect(S.half).toBe(2);
    expect(S.banner).toBe("MI-TEMPS");
    expect(S.added).toBeNull();
  });
});

describe("match complet", () => {
  it("se termine avec un score cohérent avec le résumé", () => {
    const S = runToEnd(testMatch(5, 7));
    expect(S.over).toBe(true);
    expect(S.half).toBe(2);
    expect(S.time).toBe(S.dur);
    expect(S.banner).toBe("FIN DU MATCH");
    expect(goalEvents(S, 0)).toBe(S.score[0]);
    expect(goalEvents(S, 1)).toBe(S.score[1]);
    expect(
      S.events.some((e) => e.text.startsWith("Coup de sifflet final"))
    ).toBe(true);
    expect(S.shots[0] + S.shots[1]).toBeGreaterThan(0);
    expect(S.passes[0] + S.passes[1]).toBeGreaterThan(0);
  });

  it("est reproductible avec la même graine", () => {
    const a = runToEnd(testMatch(5, 99));
    const b = runToEnd(testMatch(5, 99));
    expect(a.score).toEqual(b.score);
    expect(a.events).toEqual(b.events);
  });

  it.each([2, 11, 30])(
    "fonctionne avec %i joueurs par équipe",
    (n) => {
      const S = runToEnd(testMatch(n, 3));
      expect(S.over).toBe(true);
      for (const p of S.players) {
        expect(p.x).toBeGreaterThanOrEqual(F.l);
        expect(p.x).toBeLessThanOrEqual(F.r);
      }
    },
    20_000
  );

  it("aucun camp n’est avantagé (mêmes équipes, 30 matchs)", () => {
    let left = 0;
    let right = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const S = runToEnd(testMatch(5, seed, 4, 4));
      left += S.score[0];
      right += S.score[1];
    }
    expect(left + right).toBeGreaterThan(30);
    expect(Math.abs(left - right)).toBeLessThan(0.3 * (left + right));
  }, 20_000);

  it("en cas d’égalité, le match se décide aux tirs au but", () => {
    const S = testMatch();
    parkEveryone(S);
    endRegularTime(S);
    expect(S.shootout).not.toBeNull();
    expect(S.over).toBe(false);
    runToEnd(S);
    expect(S.over).toBe(true);
    expect(winner(S)).not.toBeNull();
  });

  it("sans égalité, pas de tirs au but", () => {
    const S = testMatch();
    S.score = [2, 1];
    endRegularTime(S);
    expect(S.shootout).toBeNull();
    expect(S.over).toBe(true);
  });

  it("winner et topScorer reflètent le résultat", () => {
    const S = testMatch();
    expect(winner(S)).toBeNull();
    expect(topScorer(S)).toBeNull();
    S.score = [2, 1];
    S.players[4]!.goals = 2;
    expect(winner(S)).toBe(0);
    expect(topScorer(S)).toBe(S.players[4]);
  });

  it("une composition imposée remplace le tirage, avec les notes propres des joueurs", () => {
    const st = { vit: 9, passe: 8, tir: 10, def: 3, gk: 1 };
    const starters = makeFormation(7).map((s, i) => ({
      num: i + 1,
      name: `Joueur ${i + 1}`,
      st: { ...st, gk: s.role === "GK" ? 9 : 1 },
    }));
    const S = createMatch({
      teamA: TEAMS[0]!,
      teamB: TEAMS[1]!,
      playersPerTeam: 7,
      seed: 3,
      lineupA: { starters, bench: [] },
    });
    const mine = S.players.filter((p) => p.team === 0);
    expect(mine.map((p) => p.name)).toEqual(starters.map((s) => s.name));
    expect(mine[1]!.st).toEqual(st); // pas de ±1 : la carte est exacte
    expect(S.bench[0]).toEqual([]);
  });

  it("sans composition imposée, rien ne change (même graine, même match)", () => {
    const a = runToEnd(
      createMatch({
        teamA: TEAMS[0]!,
        teamB: TEAMS[1]!,
        playersPerTeam: 5,
        seed: 11,
        duration: 30,
      })
    );
    const b = runToEnd(
      createMatch({
        teamA: TEAMS[0]!,
        teamB: TEAMS[1]!,
        playersPerTeam: 5,
        seed: 11,
        duration: 30,
        lineupA: undefined,
      })
    );
    expect(a.score).toEqual(b.score);
    expect(a.events.length).toBe(b.events.length);
  });

  it("formation et maillot imposés à l’équipe A seulement", () => {
    const kitA = { p: "#123456", s: "#ffffff" };
    const S = createMatch({
      teamA: TEAMS[0]!,
      teamB: TEAMS[1]!,
      playersPerTeam: 11,
      seed: 5,
      home: 1,
      formA: formationSlots("4-4-2"),
      kitA,
    });
    const count = (t: number) =>
      ["D", "M", "A"].map(
        (r) => S.players.filter((p) => p.team === t && p.role === r).length
      );
    // Les deux milieux de côté du 4-4-2 attaquent
    expect(count(0)).toEqual([4, 2, 4]);
    expect(count(1)).toEqual([3, 4, 3]);
    expect(S.teams[0].k).toBe(kitA);
    expect(S.teams[1].k).toBe(TEAMS[1]!.kit);
  });
});
