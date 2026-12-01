import qrcode from 'qrcode-generator';

/**
 * Bouton « QR code » : affiche en grand l'adresse du jeu sur le réseau local,
 * pour l'ouvrir sur un téléphone connecté au même Wi-Fi.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** Rang d'une adresse réseau : d'abord le Wi-Fi ou l'Ethernet d'une box (192.168.x), puis les autres réseaux privés. */
function rank(url: string): number {
  const host = new URL(url).hostname;
  if (host.startsWith('192.168.')) return 0;
  if (host.startsWith('10.')) return 1;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return 2;
  return 3;
}

/**
 * Adresses à proposer au téléphone, la meilleure en premier.
 * Si la page est déjà ouverte avec une adresse réseau, c'est celle-là.
 */
export function shareUrls(here: { hostname: string; href: string; pathname: string }, network: readonly string[]): string[] {
  if (!LOCAL_HOSTS.has(here.hostname)) return [here.href.split('#')[0]!];
  return [...network]
    .sort((a, b) => rank(a) - rank(b))
    .map((base) => new URL(here.pathname, base).href);
}

/** QR code en SVG (modules sombres sur fond clair, avec la marge réglementaire). */
export function qrSvg(text: string): SVGSVGElement {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const margin = 4;
  const size = n + margin * 2;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `QR code : ${text}`);
  const bg = document.createElementNS(ns, 'rect');
  bg.setAttribute('width', String(size));
  bg.setAttribute('height', String(size));
  bg.setAttribute('fill', '#ffffff');
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + margin} ${r + margin}h1v1h-1z`;
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', '#05080f');
  svg.append(bg, path);
  return svg;
}

/** Adresses réseau données par le serveur de développement (vide si la page est hébergée ailleurs). */
async function fetchNetwork(): Promise<string[]> {
  try {
    const res = await fetch('/__network', { cache: 'no-store' });
    if (!res.ok) return [];
    const urls: unknown = await res.json();
    return Array.isArray(urls) ? urls.filter((u): u is string => typeof u === 'string') : [];
  } catch {
    return [];
  }
}

/** Branche le bouton et la fenêtre du QR code. */
export function initShare(button: HTMLElement, dialog: HTMLDialogElement): void {
  const code = dialog.querySelector<HTMLElement>('.qr-code')!;
  const link = dialog.querySelector<HTMLAnchorElement>('.qr-url')!;
  const others = dialog.querySelector<HTMLElement>('.qr-others')!;
  const hint = dialog.querySelector<HTMLElement>('.qr-hint')!;

  const show = (urls: string[], i: number): void => {
    const url = urls[i];
    others.replaceChildren();
    if (!url) {
      code.replaceChildren();
      link.hidden = true;
      hint.textContent = 'Adresse réseau introuvable. Lancez le jeu avec « npm run dev » sur le PC, puis réessayez.';
      return;
    }
    code.replaceChildren(qrSvg(url));
    link.hidden = false;
    link.href = url;
    link.textContent = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    hint.textContent = 'Scannez avec l’appareil photo d’un téléphone connecté au même Wi-Fi.';
    // Plusieurs cartes réseau (VPN, machine virtuelle…) : on peut changer d'adresse
    if (urls.length > 1) {
      urls.forEach((u, j) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = new URL(u).host;
        b.classList.toggle('on', j === i);
        b.onclick = () => show(urls, j);
        others.append(b);
      });
    }
  };

  button.onclick = async () => {
    code.replaceChildren();
    link.hidden = true;
    others.replaceChildren();
    hint.textContent = 'Recherche de l’adresse réseau…';
    dialog.showModal();
    const local = LOCAL_HOSTS.has(location.hostname);
    show(shareUrls(location, local ? await fetchNetwork() : []), 0);
  };
  // Un clic n'importe où (sauf sur le lien et les adresses) referme la fenêtre ; Échap aussi
  dialog.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('a, button')) dialog.close();
  });
  dialog.querySelector<HTMLButtonElement>('.qr-close')!.onclick = () => dialog.close();
}
