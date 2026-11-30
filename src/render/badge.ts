import type { Kit, TeamDef } from '../sim/types';
import { contrastText, luminance } from './kit';

/** Contour d'un écusson classique dans un rectangle w × h : haut droit, flancs droits, pointe arrondie. */
export function shieldPath(ctx: CanvasRenderingContext2D, w: number, h: number, inset = 0): void {
  const l = w * 0.07 + inset;
  const r = w * 0.93 - inset;
  const t = h * 0.04 + inset;
  const tip = h * 0.97 - inset * 1.4;
  const c = w * 0.05; // coins du haut légèrement arrondis
  ctx.beginPath();
  ctx.moveTo(l + c, t);
  ctx.lineTo(r - c, t);
  ctx.quadraticCurveTo(r, t, r, t + c);
  ctx.lineTo(r, h * 0.52);
  ctx.bezierCurveTo(r, h * 0.76, w * 0.68, h * 0.88, w / 2, tip);
  ctx.bezierCurveTo(w * 0.32, h * 0.88, l, h * 0.76, l, h * 0.52);
  ctx.lineTo(l, t + c);
  ctx.quadraticCurveTo(l, t, l + c, t);
  ctx.closePath();
}

/** Les deux couleurs se distinguent-elles assez pour être posées l'une sur l'autre ? */
const contrasts = (a: string, b: string): boolean => Math.abs(luminance(a) - luminance(b)) > 0.3;

/** Couleur du sigle : la couleur secondaire du club si elle se lit bien, sinon noir ou blanc. */
export function monogramColor(kit: Kit): string {
  return Math.abs(luminance(kit.p) - luminance(kit.s)) > 0.42 ? kit.s : contrastText(kit.p);
}

/**
 * Taille de police pour que le texte tienne dans une boîte maxW × maxH.
 * `widthAt(size)` donne la largeur du texte à cette taille (mesurée sur le canvas).
 */
export function fitFont(widthAt: (size: number) => number, maxW: number, maxH: number): number {
  const size = maxH;
  const w = widthAt(size);
  return w > maxW ? Math.max(4, (size * maxW) / w) : size;
}

/** Hauteur (fraction de h) de la ligne qui sépare le chef (sigle) de la pointe (motif du maillot). */
const DIVIDE = 0.6;

/** Motif du maillot dans la pointe de l'écusson (sous la ligne de séparation). */
function drawBase(ctx: CanvasRenderingContext2D, kit: Kit, w: number, h: number): void {
  const top = h * DIVIDE;
  const bh = h - top;
  ctx.fillStyle = kit.s;
  switch (kit.pattern ?? 'plain') {
    case 'stripes':
      for (let i = 0; i < 3; i++) ctx.fillRect(w * (0.2 + i * 0.24), top, w * 0.12, bh);
      break;
    case 'hoops':
      ctx.fillRect(0, top + bh * 0.22, w, bh * 0.18);
      ctx.fillRect(0, top + bh * 0.58, w, bh * 0.18);
      break;
    case 'halves':
      ctx.fillRect(w / 2, top, w / 2, bh);
      break;
    case 'diagonal':
    case 'sash':
      ctx.beginPath();
      ctx.moveTo(0, top + bh * 0.05);
      ctx.lineTo(w * 0.3, top);
      ctx.lineTo(w, top + bh * 0.75);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 'band':
    case 'hechter':
      ctx.fillRect(w * 0.38, top, w * 0.24, bh);
      break;
    default:
      // Maillot uni : pointe à la couleur secondaire (écusson coupé en deux)
      ctx.fillRect(0, top, w, bh);
  }
}

/**
 * Blason simplifié aux couleurs du club (ce n'est pas le logo officiel) :
 * le sigle dans le chef de l'écusson, le motif du maillot dans la pointe,
 * un double liseré et un léger reflet.
 */
export function drawBadge(ctx: CanvasRenderingContext2D, team: TeamDef, w: number, h: number): void {
  const k = team.kit;
  const accent = k.t ?? k.s;
  const rim = contrasts(k.p, k.s) ? k.s : accent !== k.p ? accent : contrastText(k.p);
  const border = Math.max(1.2, w * 0.045);
  ctx.save();

  // Ombre portée discrète
  shieldPath(ctx, w, h);
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = w * 0.06;
  ctx.shadowOffsetY = w * 0.02;
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Champ intérieur : couleur du club, motif dans la pointe, reflet
  ctx.save();
  shieldPath(ctx, w, h, border);
  ctx.clip();
  ctx.fillStyle = k.p;
  ctx.fillRect(0, 0, w, h);
  drawBase(ctx, k, w, h);
  ctx.fillStyle = accent;
  ctx.fillRect(0, h * DIVIDE - Math.max(1, h * 0.012), w, Math.max(1.5, h * 0.025));
  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.04)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Filet intérieur clair : la touche « écusson brodé »
  if (w >= 26) {
    shieldPath(ctx, w, h, border + Math.max(1, w * 0.03));
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = Math.max(0.6, w * 0.012);
    ctx.stroke();
  }
  shieldPath(ctx, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Sigle centré dans le chef, ajusté à sa largeur réelle pour rester dans l'écusson
  const text = team.short;
  const family = '"Segoe UI",system-ui,sans-serif';
  const top = h * 0.04 + border;
  const bottom = h * DIVIDE - h * 0.02;
  const size = fitFont(
    (s) => {
      ctx.font = `800 ${s}px ${family}`;
      return ctx.measureText(text).width;
    },
    w * 0.68,
    (bottom - top) * 0.62,
  );
  ctx.font = `800 ${size}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const color = monogramColor(k);
  // Lettres claires : légère ombre portée pour les détacher, sans contour
  const cy = (top + bottom) / 2 + size * 0.04;
  if (luminance(color) > 0.5) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = Math.max(1, size * 0.12);
    ctx.shadowOffsetY = Math.max(0.5, size * 0.05);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, cy);
  ctx.restore();
}
