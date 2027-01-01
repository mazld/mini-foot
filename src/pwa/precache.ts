/**
 * Hors ligne : liste des fichiers à garder en cache et code du service worker.
 * Utilisé au build par le plugin de vite.config.ts, qui écrit dist/sw.js.
 */

/** Fichiers à précharger : la page (sous « ./ »), le build et le dossier public, sauf l'image de partage. */
export function precacheList(
  bundle: string[],
  publicFiles: string[]
): string[] {
  const keep = (f: string) =>
    !f.endsWith(".map") &&
    f !== "sw.js" &&
    f !== "index.html" &&
    f !== "og-image.png";
  return [
    "./",
    ...[...new Set([...bundle, ...publicFiles])].filter(keep).sort(),
  ];
}

/** Empreinte courte (FNV-1a) : le nom du cache change à chaque nouvelle version du jeu. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

/**
 * Service worker : tout est préchargé à l'installation ; la page passe d'abord par le réseau
 * (pour avoir la dernière version en ligne) puis par le cache ; le reste vient du cache.
 * `ignoreVary` : un serveur qui répond « Vary: Origin » (vite preview) empêcherait sinon de retrouver
 * hors ligne les fichiers chargés avec crossorigin (feuille de style, scripts).
 */
export function swSource(files: string[]): string {
  const cache = `mini-foot-${hash(files.join("\n"))}`;
  return `const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mini-foot-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); }
          return res;
        })
        .catch(() => caches.match('./', { ignoreVary: true })),
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })),
  );
});
`;
}
