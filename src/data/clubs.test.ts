import { describe, expect, it } from "vitest";
import { hexToRgb } from "../core/math";
import { LOGOS, logoUrl } from "./logos";
import { CLUB_CRESTS } from "./crests";
import { squadOf } from "./squads";
import { TEAMS, awayKit, teamById } from "./teams";

const PATTERNS = [
  "plain",
  "stripes",
  "hoops",
  "halves",
  "diagonal",
  "sash",
  "band",
  "hechter",
];

describe("clubs", () => {
  it("les clubs des huit championnats 2026-2027", () => {
    expect(TEAMS.filter((t) => t.league === "L1")).toHaveLength(18);
    expect(TEAMS.filter((t) => t.league === "L2")).toHaveLength(18);
    expect(TEAMS.filter((t) => t.league === "PL")).toHaveLength(20);
    expect(TEAMS.filter((t) => t.league === "LL")).toHaveLength(20);
    expect(TEAMS.filter((t) => t.league === "BL")).toHaveLength(18);
    expect(TEAMS.filter((t) => t.league === "LP")).toHaveLength(18);
    expect(TEAMS.filter((t) => t.league === "SA")).toHaveLength(20);
    expect(TEAMS.filter((t) => t.league === "EK")).toHaveLength(18);
    expect(TEAMS.filter((t) => t.league === "WC")).toHaveLength(48);
    expect(new Set(TEAMS.map((t) => t.id)).size).toBe(TEAMS.length);
    // Sigles uniques au sein d'un même championnat (les sélections gardent le code FIFA, ESP comme l'Espanyol)
    for (const l of new Set(TEAMS.map((t) => t.league))) {
      const shorts = TEAMS.filter((t) => t.league === l).map((t) => t.short);
      expect(new Set(shorts).size, l).toBe(shorts.length);
    }
    for (const name of [
      "Paris Saint-Germain",
      "Olympique de Marseille",
      "ESTAC Troyes",
      "Le Mans FC",
      "AS Saint-Étienne",
      "FC Nantes",
      "FC Sochaux-Montbéliard",
      "Dijon FCO",
      "Arsenal",
      "Sunderland",
      "Coventry City",
      "Real Madrid",
      "Inter Milan",
      "Juventus",
      "Venise FC",
      "FC Barcelone",
      "Racing de Santander",
      "Bayern Munich",
      "Schalke 04",
      "SV Elversberg",
      "FC Porto",
      "Sporting CP",
      "Académico de Viseu",
      "Legia Varsovie",
      "Wisła Cracovie",
      "Wieczysta Cracovie",
      "France",
      "Espagne",
      "Argentine",
      "Curaçao",
      "Nouvelle-Zélande",
    ]) {
      expect(TEAMS.map((t) => t.name)).toContain(name);
    }
  });

  it("chaque club a son écusson, et chaque écusson son club", () => {
    const clubs = TEAMS.filter((t) => !t.flag);
    expect(Object.keys(CLUB_CRESTS).sort()).toEqual(
      clubs.map((t) => t.id).sort()
    );
    for (const t of clubs) {
      expect(t.crest, t.id).toEqual(CLUB_CRESTS[t.id]!.crest);
      for (const c of [t.crestKit!.p, t.crestKit!.s, t.crestKit!.t!])
        expect(c, t.id).toMatch(/^#[0-9a-f]{6}$/);
    }
    // Les sélections gardent leur drapeau
    expect(TEAMS.some((t) => t.flag && t.crest)).toBe(false);
  });

  it("chaque club a un vrai effectif avec au moins un gardien et onze joueurs", () => {
    for (const t of TEAMS) {
      const squad = squadOf(t.id);
      expect(squad.length, t.id).toBeGreaterThanOrEqual(18);
      expect(
        squad.some((p) => p.pos === "GK"),
        t.id
      ).toBe(true);
      const nums = squad.map((p) => p.num).filter((n) => n > 0);
      expect(new Set(nums).size, t.id).toBe(nums.length);
    }
  });

  it("chaque maillot a des couleurs valides et un motif connu", () => {
    for (const t of TEAMS) {
      for (const kit of [t.kit, t.alt]) {
        for (const c of [kit.p, kit.s, kit.t, kit.sl])
          if (c) expect(() => hexToRgb(c)).not.toThrow();
        expect(PATTERNS).toContain(kit.pattern ?? "plain");
      }
    }
  });

  it("les tactiques restent entre 0 et 1 (sauf le goût de la passe)", () => {
    for (const t of TEAMS) {
      for (const v of [
        t.tactic.press,
        t.tactic.line,
        t.tactic.width,
        t.tactic.directness,
      ]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      expect(t.tactic.passing).toBeGreaterThan(0.5);
      expect(t.tactic.passing).toBeLessThan(1.5);
    }
  });

  it("OM contre OL : deux maillots blancs, l’OL passe en maillot extérieur", () => {
    expect(awayKit(teamById("om"), teamById("ol"))).toBe(teamById("ol").alt);
    expect(awayKit(teamById("psg"), teamById("om"))).toBe(teamById("om").kit);
  });

  it("teamById refuse un club inconnu", () => {
    expect(() => teamById("nantes")).toThrow();
  });
});

describe("logos", () => {
  it("sans fichier fourni, pas de logo (on dessine le blason)", () => {
    for (const t of TEAMS) {
      if (!(t.id in LOGOS)) expect(logoUrl(t.id)).toBeUndefined();
    }
  });
});
