import { logoUrl } from "../data/logos";
import { drawBadge } from "../render/badge";
import { drawShirt } from "../render/kit";
import { flagUrl } from "./flags";
import type { Slot } from "../sim/formation";
import type { Kit, TeamDef } from "../sim/types";

/** Canvas net sur les écrans haute densité. */
function hiDpiCanvas(
  w: number,
  h: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const dpr = window.devicePixelRatio || 1;
  const c = document.createElement("canvas");
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  const ctx = c.getContext("2d")!;
  ctx.scale(dpr, dpr);
  return [c, ctx];
}

/** Drapeau d'une sélection nationale, à la place du blason. */
const teamFlag = (team: TeamDef): string | undefined =>
  team.flag ? flagUrl(team.flag) : undefined;

/** Logo du club s'il a été fourni, drapeau pour une sélection, sinon blason dessiné aux couleurs du club. */
export function badgeElement(team: TeamDef, size: number): HTMLElement {
  const flag = teamFlag(team);
  if (flag) {
    const img = document.createElement("img");
    img.src = flag;
    img.alt = team.name;
    img.className = "badge badge-flag";
    Object.assign(img.style, {
      width: `${size}px`,
      height: `${Math.round(size * 0.75)}px`,
    });
    return img;
  }
  const url = logoUrl(team.id);
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = team.name;
    img.className = "badge";
    Object.assign(img.style, {
      width: `${size}px`,
      height: `${size}px`,
      objectFit: "contain",
    });
    return img;
  }
  const h = Math.round(size * 1.12);
  const [c, ctx] = hiDpiCanvas(size, h);
  drawBadge(ctx, team, size, h);
  c.className = "badge";
  c.title = team.name;
  return c;
}

/** Place un joueur sur le terrain vertical (`.club-pitch`) selon son poste. */
export function placeOnPitch(e: HTMLElement, slot: Slot): void {
  e.style.left = `${slot.fy * 100}%`;
  e.style.top = `${90 - ((slot.fx - 0.03) / 0.5) * 82}%`;
}

/** Petit joueur vu de dessus avec le maillot, pour l'aperçu. */
export function kitElement(kit: Kit, size: number, num = "9"): HTMLElement {
  const [c, ctx] = hiDpiCanvas(size, size);
  const r = size / 2 - 3;
  drawShirt(ctx, kit, size / 2, size / 2, r, -Math.PI / 2);
  ctx.strokeStyle = kit.s;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `800 ${Math.round(size * 0.36)}px system-ui,sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.strokeText(num, size / 2, size / 2 + 1);
  ctx.fillStyle = kit.s;
  ctx.fillText(num, size / 2, size / 2 + 1);
  c.className = "kitpreview";
  return c;
}

const crestCache = new Map<string, string>();

/**
 * Adresse d'une image du blason, dessinée une seule fois par club et par taille :
 * pratique pour les longues listes (classement, calendrier).
 */
export function crestUrl(team: TeamDef, size: number): string {
  const logo = teamFlag(team) ?? logoUrl(team.id);
  if (logo) return logo;
  // Le sigle et le maillot de mon club peuvent changer
  const key = `${team.id}|${size}|${team.short}|${team.kit.p}|${team.kit.s}|${team.kit.pattern ?? ""}|${JSON.stringify(team.crest ?? "")}`;
  let url = crestCache.get(key);
  if (!url) {
    const scale = Math.max(2, Math.ceil(window.devicePixelRatio || 1));
    const c = document.createElement("canvas");
    const h = Math.round(size * 1.12);
    c.width = size * scale;
    c.height = h * scale;
    const ctx = c.getContext("2d")!;
    ctx.scale(scale, scale);
    drawBadge(ctx, team, size, h);
    url = c.toDataURL();
    crestCache.set(key, url);
  }
  return url;
}

/** Petit blason en image (léger, pour les listes). */
export function crestImg(team: TeamDef, size: number): HTMLImageElement {
  const img = document.createElement("img");
  img.src = crestUrl(team, size);
  img.alt = "";
  img.className = team.flag ? "crest-img crest-flag" : "crest-img";
  img.style.width = `${size}px`;
  img.style.height = `${Math.round(size * 1.12)}px`;
  return img;
}
