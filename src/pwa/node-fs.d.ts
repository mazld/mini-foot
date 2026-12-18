// Seul appel à Node du projet (vite.config.ts lit le dossier public/) : pas besoin de @types/node,
// qui changerait les types des fonctions du navigateur (setTimeout…) dans tout le code du jeu
declare module 'node:fs' {
  export function readdirSync(path: string): string[];
}
