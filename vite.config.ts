import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Chemins relatifs : le dossier dist/ peut être hébergé dans n'importe quel sous-dossier
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
