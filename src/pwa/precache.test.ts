import { describe, expect, it } from "vitest";
import { precacheList, swSource } from "./precache";

describe("liste des fichiers mis en cache hors ligne", () => {
  it("garde la page, les fichiers du build et les icônes, sans l’image de partage ni les cartes de sources", () => {
    const list = precacheList(
      [
        "index.html",
        "assets/index-abc.js",
        "assets/index-abc.js.map",
        "assets/fr-x.svg",
        "sw.js",
      ],
      ["favicon.svg", "icon-192.png", "og-image.png", "manifest.webmanifest"]
    );
    expect(list).toEqual([
      "./",
      "assets/fr-x.svg",
      "assets/index-abc.js",
      "favicon.svg",
      "icon-192.png",
      "manifest.webmanifest",
    ]);
  });

  it("le service worker change de cache quand la liste change", () => {
    const a = swSource(["./", "assets/a.js"]);
    const b = swSource(["./", "assets/b.js"]);
    expect(a).toContain('"assets/a.js"');
    expect(a.match(/mini-foot-[0-9a-f]+/)?.[0]).not.toBe(
      b.match(/mini-foot-[0-9a-f]+/)?.[0]
    );
    expect(swSource(["./", "assets/a.js"])).toBe(a);
  });

  it("hors ligne, le cache répond même si le serveur a envoyé « Vary: Origin » (feuilles de style crossorigin)", () => {
    const src = swSource(["./"]);
    expect(src.match(/caches\.match\(/g)?.length).toBe(
      src.match(/ignoreVary: true/g)?.length
    );
  });
});
