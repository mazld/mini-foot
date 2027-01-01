import { readdirSync } from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";
import { precacheList, swSource } from "./src/pwa/precache";

/** Écrit sw.js au build, avec la liste de tous les fichiers du jeu pour qu'il marche hors ligne. */
function serviceWorker(): Plugin {
  return {
    name: "mini-foot-sw",
    apply: "build",
    generateBundle(_options, bundle) {
      const files = precacheList(Object.keys(bundle), readdirSync("public"));
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: swSource(files),
      });
    },
  };
}

export default defineConfig({
  // Chemins relatifs : le dossier dist/ peut être hébergé dans n'importe quel sous-dossier
  base: "./",
  plugins: [serviceWorker()],
  // Serveur visible sur le réseau local : on peut ouvrir le jeu sur un téléphone connecté au même Wi-Fi
  server: { host: true },
  preview: { host: true },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
