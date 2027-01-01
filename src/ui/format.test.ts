import { describe, expect, it } from "vitest";
import { realMinute } from "../sim/clock";
import { testMatch } from "../test/helpers";
import {
  formatAdded,
  formatClock,
  formatPeriod,
  scorersLine,
  shortName,
  statRows,
} from "./format";

describe("horloge", () => {
  it("affiche le temps de jeu et la mi-temps", () => {
    const S = testMatch();
    expect(formatClock(S)).toBe("00:00");
    expect(formatPeriod(S)).toBe("1re mi-temps");
    S.time = S.dur / 4;
    expect(formatClock(S)).toBe("22:30");
    S.time = (S.dur * 3) / 4;
    S.half = 2;
    expect(formatClock(S)).toBe("67:30");
    expect(formatPeriod(S)).toBe("2e mi-temps");
    S.over = true;
    expect(formatClock(S)).toBe("FIN");
    expect(formatPeriod(S)).toBe("Terminé");
  });

  it("continue après 45:00 pendant le temps additionnel", () => {
    const S = testMatch();
    S.time = S.dur / 2;
    expect(formatAdded(S)).toBe("");
    S.added = 3;
    S.extra = realMinute(S) * 1.5;
    expect(formatClock(S)).toBe("46:30");
    expect(formatAdded(S)).toBe("+3");
  });
});

describe("buteurs", () => {
  it("nom court sans le prénom", () => {
    expect(shortName("Virgil van Dijk")).toBe("van Dijk");
    expect(shortName("Rayan")).toBe("Rayan");
  });

  it("regroupe les buts de chaque joueur", () => {
    const S = testMatch();
    S.goals = [
      {
        team: 0,
        name: "Ousmane Dembélé",
        minute: 12,
        extra: 0,
        penalty: false,
        ownGoal: false,
      },
      {
        team: 1,
        name: "Amine Gouiri",
        minute: 30,
        extra: 0,
        penalty: false,
        ownGoal: false,
      },
      {
        team: 0,
        name: "Ousmane Dembélé",
        minute: 45,
        extra: 2,
        penalty: true,
        ownGoal: false,
      },
    ];
    expect(scorersLine(S, 0)).toBe("Dembélé 12', 45+2' (pen.)");
    expect(scorersLine(S, 1)).toBe("Gouiri 30'");
  });
});

describe("statRows", () => {
  it("affiche 50 % de possession quand personne n’a encore eu le ballon", () => {
    const S = testMatch();
    expect(statRows(S)[0]).toEqual(["Possession", "50%", "50%", 50, 50]);
  });

  it("calcule la possession et recopie les compteurs", () => {
    const S = testMatch();
    S.poss = [30, 10];
    S.shots = [4, 2];
    const rows = statRows(S);
    expect(rows[0]).toEqual(["Possession", "75%", "25%", 75, 25]);
    expect(rows.find((r) => r[0] === "Tirs")).toEqual(["Tirs", "4", "2", 4, 2]);
    expect(rows.map((r) => r[0])).toContain("Hors-jeu");
    expect(rows.map((r) => r[0])).toContain("Cartons rouges");
  });
});
