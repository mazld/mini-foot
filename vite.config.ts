import type { Plugin, PreviewServer, ViteDevServer } from 'vite';
import { defineConfig } from 'vitest/config';

/** Adresse d'où le navigateur demande les adresses réseau du serveur (pour le QR code). */
const NETWORK_ENDPOINT = '/__network';

/**
 * Le navigateur ouvert sur « localhost » ne connaît pas l'adresse IP du PC :
 * le serveur la lui donne, pour fabriquer un QR code qu'un téléphone peut scanner.
 */
function networkUrls(): Plugin {
  const serve = (server: ViteDevServer | PreviewServer): void => {
    server.middlewares.use(NETWORK_ENDPOINT, (_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(server.resolvedUrls?.network ?? []));
    });
  };
  return { name: 'mini-foot:network-urls', configureServer: serve, configurePreviewServer: serve };
}

export default defineConfig({
  // Chemins relatifs : le dossier dist/ peut être hébergé dans n'importe quel sous-dossier
  base: './',
  plugins: [networkUrls()],
  // Serveur visible sur le réseau local : on peut ouvrir le jeu sur un téléphone connecté au même Wi-Fi
  server: { host: true },
  preview: { host: true },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
