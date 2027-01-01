import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/random";
import { TEAMS } from "../data/teams";
import { CATALOG } from "./cards";
import {
  CLUB_KITS,
  DIVISIONS,
  cardToStats,
  clubEleven,
  clubKit,
  clubLineup,
  clubTeam,
  newClub,
  placePlayer,
  MATCHES_PER_DAY,
  paidLeft,
  recordResult,
  recruit,
  reward,
  setFormation,
  squadCards,
  starterSquad,
  teamLevel,
} from "./club";

const DAY = "2026-12-29";

describe("mon club", () => {
  it("6 divisions qui couvrent toutes les équipes, de la plus faible à la plus forte", () => {
    expect(DIVISIONS).toHaveLength(6);
    expect(DIVISIONS.flat()).toHaveLength(TEAMS.length);
    expect(Math.max(...DIVISIONS[0]!.map(teamLevel))).toBeLessThanOrEqual(
      Math.min(...DIVISIONS[1]!.map(teamLevel))
    );
    expect(DIVISIONS[5]!.map((t) => t.id)).toContain("rma");
  });

  it("gains : 60 / 25 / 10 en Division 5, ×1,8 par division", () => {
    expect([reward(0, "win"), reward(0, "draw"), reward(0, "loss")]).toEqual([
      60, 25, 10,
    ]);
    expect(reward(1, "win")).toBe(110); // 108 arrondi à 5
    expect(reward(5, "win")).toBe(1135); // 60 × 1,8^5 = 1133,8
  });

  it("effectif de départ : 13 joueurs notés 37 ou moins, tous les postes", () => {
    const s = starterSquad(mulberry32(1));
    expect(s).toHaveLength(13);
    expect(s.every((c) => c.rating <= 37)).toBe(true);
    expect(
      ["GK", "DF", "MF", "FW"].map((p) => s.filter((c) => c.pos === p).length)
    ).toEqual([2, 4, 4, 3]);
    expect(new Set(s.map((c) => c.id)).size).toBe(13);
    expect(starterSquad(mulberry32(1))).toEqual(s);
  });

  it("notes de match tirées de la carte, sur 1 à 10", () => {
    const fw = CATALOG.find((c) => c.pos === "FW" && c.rating >= 77)!;
    const st = cardToStats(fw);
    expect(st.tir).toBeGreaterThanOrEqual(8);
    expect(st.gk).toBe(1);
    const gk = CATALOG.find((c) => c.pos === "GK" && c.rating <= 21)!;
    expect(cardToStats(gk).gk).toBeLessThanOrEqual(5);
    for (const c of CATALOG.slice(0, 200)) {
      for (const v of Object.values(cardToStats(c))) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(10);
      }
    }
  });

  it("titulaires : le meilleur à chaque poste, un poste vide pris par le meilleur restant", () => {
    const squad = starterSquad(mulberry32(2));
    const lu = clubLineup(squad, "4-4-2");
    expect(lu.starters).toHaveLength(11);
    expect(new Set(lu.starters.map((p) => p.name)).size).toBe(11);
    expect(lu.starters.map((p) => p.num)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    expect(lu.starters[0]!.name).toBe(
      squad
        .filter((c) => c.pos === "GK")
        .sort((a, b) => b.rating - a.rating)[0]!.name
    );
    expect(lu.bench).toHaveLength(2);
    expect(lu.starters.every((p) => p.st !== undefined)).toBe(true);
    const noKeeper = squad.filter((c) => c.pos !== "GK");
    expect(clubLineup(noKeeper, "4-4-2").starters).toHaveLength(11);
    // 5 défenseurs demandés, 4 dans l'effectif : un autre joueur de champ dépanne, pas le gardien remplaçant
    const five = clubEleven(squad, "5-3-2");
    expect(five.slice(1).some((c) => c?.pos === "GK")).toBe(false);
    expect(five.slice(1, 6).filter((c) => c?.pos === "DF")).toHaveLength(4);
    expect(five.slice(9).every((c) => c?.pos === "FW")).toBe(true);
  });

  it("titulaire choisi à la main : il prend le poste, l’échange garde 11 joueurs distincts", () => {
    const { save } = newClub("Test", 0, mulberry32(2));
    const auto = clubEleven(squadCards(save), save.formation, save.xi);
    const sub = squadCards(save).find(
      (c) => c.pos === "FW" && !auto.includes(c)
    )!;
    const a = placePlayer(save, 10, sub.id);
    const eleven = clubEleven(squadCards(a), a.formation, a.xi);
    expect(eleven[10]).toBe(sub);
    expect(new Set(eleven).size).toBe(11);
    // Deux titulaires échangent leurs postes
    const b = placePlayer(a, 1, eleven[9]!.id);
    const swapped = clubEleven(squadCards(b), b.formation, b.xi);
    expect(swapped[1]).toBe(eleven[9]);
    expect(swapped[9]).toBe(eleven[1]);
    expect(swapped[10]).toBe(sub);
    // Changer de formation remet les meilleurs
    expect(setFormation(b, "4-3-3")).toMatchObject({
      formation: "4-3-3",
      xi: [],
    });
    expect(placePlayer(save, 3, "inconnu")).toBe(save);
  });

  it("maillots : domicile chez soi, extérieur en déplacement, l’autre si on se confond avec l’hôte", () => {
    const { save } = newClub("Test", 0, mulberry32(2));
    const s = {
      ...save,
      kit: { p: "#0000ff", s: "#ffffff" },
      alt: { p: "#ff0000", s: "#ffffff" },
    };
    const host = (p: string) => ({ ...TEAMS[0]!, kit: { p, s: "#000000" } });
    expect(clubKit(s, host("#0000ff"), false)).toBe(s.kit);
    expect(clubKit(s, host("#00ff00"), true)).toBe(s.alt);
    expect(clubKit(s, host("#ff0000"), true)).toBe(s.kit);
  });

  it("recrutement : payé une fois, refusé sans assez de pièces", () => {
    const { save } = newClub("Les Pingouins", 0, mulberry32(3));
    expect(save.coins).toBe(200);
    const cheap = CATALOG.filter(
      (c) => !save.squad.includes(c.id) && c.price <= 200
    ).at(-1)!;
    const after = recruit(save, cheap)!;
    expect(after.coins).toBe(200 - cheap.price);
    expect(after.squad).toContain(cheap.id);
    expect(recruit(after, cheap)).toBeNull();
    expect(recruit(save, CATALOG[0]!)).toBeNull(); // trop cher
    expect(save.squad).not.toContain(cheap.id); // la sauvegarde d'origine n'a pas bougé
  });

  it("résultats : gain, et montée à la 5e victoire", () => {
    let { save } = newClub("Test", 1, mulberry32(4));
    for (let i = 0; i < 4; i++) save = recordResult(save, "win", DAY).save;
    expect(save.wins).toBe(4);
    const fifth = recordResult(save, "win", DAY);
    expect(fifth).toMatchObject({ gain: 60, promoted: true });
    expect(fifth.save).toMatchObject({
      division: 1,
      wins: 0,
      coins: 200 + 5 * 60,
    });
    expect(recordResult(fifth.save, "loss", "2026-12-30").gain).toBe(20); // 10 × 1,8 = 18 → 20
  });

  it("5 matchs payés par jour : ensuite, ni pièces ni victoire comptée, jusqu’au lendemain", () => {
    let save = { ...newClub("Test", 1, mulberry32(4)).save, division: 1 };
    expect(MATCHES_PER_DAY).toBe(5);
    expect(paidLeft(save, DAY)).toBe(5);
    for (const [i, r] of (
      ["loss", "draw", "win", "loss", "loss"] as const
    ).entries()) {
      const played = recordResult(save, r, DAY);
      expect(played.paid).toBe(true);
      save = played.save;
      expect(paidLeft(save, DAY)).toBe(4 - i);
    }
    const sixth = recordResult(save, "win", DAY);
    expect(sixth).toMatchObject({ gain: 0, promoted: false, paid: false });
    expect(sixth.save).toEqual(save);
    const next = "2026-12-30";
    expect(paidLeft(save, next)).toBe(5);
    const again = recordResult(save, "win", next);
    expect(again.gain).toBeGreaterThan(0);
    expect(again.save.wins).toBe(save.wins + 1);
    expect(paidLeft(again.save, next)).toBe(4);
  });

  it("match contre une division inférieure (rejoué après une montée) : gain de cette division, victoire non comptée", () => {
    const { save } = newClub("Montée", 0, mulberry32(7));
    const up = { ...save, division: 1, wins: 2 };
    const r = recordResult(up, "win", DAY, 0);
    expect(r.gain).toBe(60);
    expect(r.save).toMatchObject({
      division: 1,
      wins: 2,
      coins: save.coins + 60,
    });
    expect(recordResult(up, "win", DAY, 1).save.wins).toBe(3);
  });

  it("pas de montée au-delà de l’Élite", () => {
    let { save } = newClub("Top", 0, mulberry32(6));
    save = { ...save, division: 5, wins: 4 };
    const r = recordResult(save, "win", DAY);
    expect(r.promoted).toBe(false);
    expect(r.save.division).toBe(5);
  });

  it("équipe du club : nom, sigle, maillot et championnat « mon club »", () => {
    const { save } = newClub("Étoile Bleue", 0, mulberry32(5));
    const t = clubTeam(save);
    expect(t).toMatchObject({
      id: "club",
      league: "MC",
      name: "Étoile Bleue",
      short: "ETO",
    });
    expect(t.kit).toEqual(CLUB_KITS[0]);
    // Niveau de gardien : celui du gardien titulaire, pas la moyenne des joueurs de champ
    expect(t.st.gk).toBe(
      clubLineup(squadCards(save), save.formation).starters[0]!.st!.gk
    );
    expect(t.st.gk).toBeGreaterThan(1);
  });
});
