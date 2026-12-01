import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Chemins relatifs : le dossier dist/ peut être hébergé dans n'importe quel sous-dossier
  base: './',
  // Serveur visible sur le réseau local : on peut ouvrir le jeu sur un téléphone connecté au même Wi-Fi
  server: { host: true },
  preview: { host: true },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
