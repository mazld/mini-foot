import { describe, expect, it } from "vitest";
import { CLUB_KITS, DEFAULT_CREST, defaultAlt } from "../sim/club";
import {
  CLUB_KEY,
  DUEL_KEY,
  COLLECTION_KEY,
  DEFAULTS,
  STORAGE_KEY,
  VIEW_KEY,
  loadClub,
  loadCollection,
  loadDuels,
  loadSettings,
  loadView,
  sanitize,
  sanitizeClub,
  sanitizeCollection,
  sanitizeCup,
  saveClub,
  saveCollection,
  saveDuels,
  saveSettings,
  saveView,
} from "./storage";

const known = (id: string) => ["psg", "om", "liv"].includes(id);

describe("sauvegarde des réglages", () => {
  it("relit ce qui a été enregistré", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    const s = { teamA: "liv", teamB: "psg", players: 11, home: 1 as const };
    saveSettings(storage, s);
    expect(mem.has(STORAGE_KEY)).toBe(true);
    expect(loadSettings(storage, known)).toEqual(s);
  });

  it("remplace les valeurs inconnues ou abîmées par les valeurs par défaut", () => {
    expect(
      sanitize(
        { teamA: "nantes", teamB: "liv", players: 30, duration: 42, home: "x" },
        known
      )
    ).toEqual({
      ...DEFAULTS,
      teamB: "liv",
    });
    expect(loadSettings({ getItem: () => "{pas du json" }, known)).toEqual(
      DEFAULTS
    );
    expect(loadSettings(undefined, known)).toEqual(DEFAULTS);
  });

  it("ne plante pas si le stockage est interdit", () => {
    expect(() =>
      saveSettings(
        {
          setItem: () => {
            throw new Error("quota");
          },
        },
        DEFAULTS
      )
    ).not.toThrow();
  });
});

describe("préférences d’affichage", () => {
  it("le champ de vision est caché par défaut, et l’option est retenue", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    expect(loadView(storage)).toEqual({ vision: false, replays: true });
    saveView(storage, { vision: true, replays: false });
    expect(mem.has(VIEW_KEY)).toBe(true);
    expect(loadView(storage)).toEqual({ vision: true, replays: false });
    // Ancienne sauvegarde, sans l'option des ralentis : ils sont activés
    mem.set(VIEW_KEY, '{"vision":true}');
    expect(loadView(storage)).toEqual({ vision: true, replays: true });
    mem.set(VIEW_KEY, "{abîmé");
    expect(loadView(storage)).toEqual({ vision: false, replays: true });
    expect(loadView(undefined)).toEqual({ vision: false, replays: true });
  });
});

describe("réglages de compétition", () => {
  it("garde une sélection valide et écarte les clubs inconnus ou en double", () => {
    expect(
      sanitizeCup(
        {
          teams: ["psg", "om", "nantes", "om"],
          format: "cup",
          players: 11,
          duration: 180,
        },
        known,
        ["liv"]
      )
    ).toEqual({
      teams: ["psg", "om"],
      format: "cup",
      players: 11,
    });
  });

  it("revient aux valeurs par défaut si tout est abîmé", () => {
    expect(
      sanitizeCup(
        { teams: ["psg"], format: "x", players: 2, duration: 1 },
        known,
        ["psg", "liv"]
      )
    ).toEqual({
      teams: ["psg", "liv"],
      format: "league2",
      players: 5,
    });
  });
});

describe("sauvegarde de la collection", () => {
  const knownCard = (id: string) =>
    ["kylian mbappe", "harry kane"].includes(id);

  it("relit ce qui a été enregistré", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    const s = {
      owned: { "kylian mbappe": 1765000000000 },
      lastBooster: "2026-12-16",
    };
    expect(saveCollection(storage, s)).toBe(true);
    expect(mem.has(COLLECTION_KEY)).toBe(true);
    expect(loadCollection(storage, knownCard)).toEqual(s);
  });

  it("ignore les données abîmées et les joueurs disparus", () => {
    expect(
      sanitizeCollection(
        {
          owned: { "kylian mbappe": "hier", "harry kane": 5, inconnu: 6 },
          lastBooster: "demain",
        },
        knownCard
      )
    ).toEqual({
      owned: { "harry kane": 5 },
      lastBooster: null,
    });
    expect(sanitizeCollection({ owned: ["harry kane"] }, knownCard)).toEqual({
      owned: {},
      lastBooster: null,
    });
    expect(
      loadCollection({ getItem: () => "{pas du json" }, knownCard)
    ).toEqual({ owned: {}, lastBooster: null });
    expect(loadCollection(undefined, knownCard)).toEqual({
      owned: {},
      lastBooster: null,
    });
  });

  it("retient les cartes du dernier booster, à part de celles achetées en pack", () => {
    const raw = {
      owned: { "kylian mbappe": 5, "harry kane": 5 },
      lastBooster: "2026-12-16",
      boosterCards: ["harry kane", "inconnu", 3],
    };
    expect(sanitizeCollection(raw, knownCard).boosterCards).toEqual([
      "harry kane",
    ]);
    // Sauvegarde d'avant la boutique : pas de liste
    expect(
      sanitizeCollection({ ...raw, boosterCards: undefined }, knownCard)
        .boosterCards
    ).toBeUndefined();
  });

  it("signale un enregistrement refusé", () => {
    expect(
      saveCollection(
        {
          setItem: () => {
            throw new Error("plein");
          },
        },
        { owned: {}, lastBooster: null }
      )
    ).toBe(false);
  });
});

describe("sauvegarde du club", () => {
  it("absent ou illisible → pas de club", () => {
    expect(sanitizeClub(null, () => true)).toBeNull();
    expect(sanitizeClub({ name: "x" }, () => true)).toBeNull(); // pas d'effectif
    expect(loadClub({ getItem: () => "{pas du json" }, () => true)).toBeNull();
  });

  const base = {
    formation: "4-4-2",
    xi: [],
    away: false,
    crest: DEFAULT_CREST,
    matchDay: null,
    matchCount: 0,
  };

  it("valeurs bornées, cartes inconnues écartées", () => {
    const s = sanitizeClub(
      {
        name: "  ",
        kit: 99,
        coins: -5,
        squad: ["a", "zz", "a", "b"],
        division: 12,
        wins: 40,
      },
      (id) => id !== "zz"
    )!;
    expect(s).toEqual({
      ...base,
      name: "Mon club",
      kit: CLUB_KITS[0],
      alt: defaultAlt(CLUB_KITS[0]!),
      coins: 0,
      squad: ["a", "b"],
      division: 5,
      wins: 4,
    });
    expect(
      sanitizeClub(
        {
          name: "x".repeat(40),
          kit: 2,
          coins: 12.7,
          squad: ["a"],
          division: -1,
          wins: "beaucoup",
        },
        () => true
      )
    ).toEqual({
      ...base,
      name: "x".repeat(24),
      kit: CLUB_KITS[2],
      alt: defaultAlt(CLUB_KITS[2]!),
      coins: 12,
      squad: ["a"],
      division: 0,
      wins: 0,
    });
  });

  it("matchs payés du jour : relus, valeurs abîmées écartées", () => {
    const read = (matchDay: unknown, matchCount: unknown) => {
      const { matchDay: d, matchCount: n } = sanitizeClub(
        { squad: ["a"], matchDay, matchCount },
        () => true
      )!;
      return [d, n];
    };
    expect(read("2026-12-29", 3)).toEqual(["2026-12-29", 3]);
    expect(read("2026-12-29", 99)).toEqual(["2026-12-29", 5]);
    expect(read("hier", 3)).toEqual([null, 0]);
  });

  it("maillots, formation et titulaires : valeurs abîmées écartées", () => {
    const raw = {
      squad: ["a", "b"],
      formation: "9-9-9",
      away: "oui",
      kit: { p: "red", s: "#ffffff", pattern: "plain" },
      alt: { p: "#FF8800", s: "#000000", pattern: "pois" },
      xi: ["a", "a", "zz", null, "b", ...Array(20).fill("b")],
    };
    const s = sanitizeClub(raw, () => true)!;
    expect(s.formation).toBe("4-4-2");
    expect(s.away).toBe(false);
    expect(s.kit).toEqual(CLUB_KITS[0]);
    expect(s.alt).toEqual({ p: "#ff8800", s: "#000000", pattern: "plain" });
    expect(s.xi).toEqual([
      "a",
      null,
      null,
      null,
      "b",
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("écusson : absent des anciennes sauvegardes, ou abîmé → valeurs par défaut", () => {
    expect(sanitizeClub({ squad: ["a"] }, () => true)!.crest).toEqual(
      DEFAULT_CREST
    );
    const s = sanitizeClub(
      {
        squad: ["a"],
        crest: {
          shape: "triangle",
          symbol: "ball",
          side: 12,
          top: "crown",
          metal: null,
          text: "non",
        },
      },
      () => true
    )!;
    expect(s.crest).toEqual({ ...DEFAULT_CREST, symbol: "ball", top: "crown" });
  });

  it("aller-retour", () => {
    const mem = new Map<string, string>();
    const st = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    const crest = {
      shape: "round" as const,
      symbol: "penguin" as const,
      side: "laurels" as const,
      top: "stars3" as const,
      metal: "silver" as const,
      text: false,
    };
    const club = {
      name: "Les Pingouins",
      crest,
      kit: { p: "#aa0000", s: "#ffffff", pattern: "stripes" as const },
      alt: { p: "#ffffff", s: "#aa0000", pattern: "sash" as const },
      coins: 340,
      squad: ["a", "b"],
      formation: "4-3-3",
      xi: [null, "b", null, null, null, null, null, null, null, null, null],
      away: true,
      division: 1,
      wins: 2,
      matchDay: "2026-12-29",
      matchCount: 2,
    };
    expect(saveClub(st, club)).toBe(true);
    expect(mem.has(CLUB_KEY)).toBe(true);
    expect(loadClub(st, () => true)).toEqual(club);
  });
});

describe("sauvegarde des défis entre amis", () => {
  it("aller-retour, et données abîmées ignorées", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    expect(loadDuels(storage)).toEqual({ sent: [], matches: [] });
    saveDuels(storage, { sent: [12], matches: ["abc"] });
    expect(loadDuels(storage)).toEqual({ sent: [12], matches: ["abc"] });
    mem.set(DUEL_KEY, '{"sent":["x",3],"matches":[null,"d"]}');
    expect(loadDuels(storage)).toEqual({ sent: [3], matches: ["d"] });
    mem.set(DUEL_KEY, "pas du json");
    expect(loadDuels(storage)).toEqual({ sent: [], matches: [] });
  });
});
