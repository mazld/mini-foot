import { describe, expect, it } from "vitest";

const files = import.meta.glob<string>(
  ["./*.ts", "../core/*.ts", "!./*.test.ts", "!../core/*.test.ts"],
  { eager: true, query: "?raw", import: "default" }
);
/** Sans effet sur un match : durée estimée, prix des cartes et gains, tirage d'une graine. */
const ALLOWED = ["./competition.ts", "./cards.ts", "./club.ts"];

describe("même graine, même match sur tous les appareils", () => {
  it("le moteur n’appelle aucune fonction dont l’arrondi dépend du navigateur", () => {
    expect(Object.keys(files).length).toBeGreaterThan(15);
    for (const [path, code] of Object.entries(files)) {
      if (ALLOWED.includes(path)) continue;
      const bad = code
        .replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")
        .match(
          /Math\.(sin|cos|tan|a?sinh?|a?cosh?|atan2?|exp|expm1|log\w*|pow|hypot|cbrt)\b|[\w)] \*\* /g
        );
      if (path === "../core/random.ts") continue; // 2 ** 32, exact
      expect(bad, path).toBeNull();
    }
  });
});
