import type { TeamDef } from '../sim/types';
import { contrastText } from './kit';

/** Contour d'un écusson dans un rectangle w × h. */
function shieldPath(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.06);
  ctx.lineTo(w * 0.92, h * 0.06);
  ctx.lineTo(w * 0.92, h * 0.5);
  ctx.quadraticCurveTo(w * 0.92, h * 0.82, w * 0.5, h * 0.96);
  ctx.quadraticCurveTo(w * 0.08, h * 0.82, w * 0.08, h * 0.5);
  ctx.closePath();
}

/**
 * Blason simplifié aux couleurs du club (ce n'est pas le logo officiel) :
 * un écusson de la couleur du maillot, une bande d'accent et le sigle du club.
 */
export function drawBadge(ctx: CanvasRenderingContext2D, team: TeamDef, w: number, h: number): void {
  const k = team.kit;
  const accent = k.t ?? k.s;
  ctx.save();
  shieldPath(ctx, w, h);
  ctx.fillStyle = k.p;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(0, h * 0.06, w, h * 0.14); // bandeau du haut
  ctx.restore();
  ctx.lineWidth = Math.max(1.5, w * 0.06);
  ctx.strokeStyle = k.s === k.p ? '#111111' : k.s;
  shieldPath(ctx, w, h);
  ctx.stroke();

  const text = team.short;
  ctx.fillStyle = contrastText(k.p);
  ctx.font = `900 ${Math.round((w * (text.length > 4 ? 0.26 : text.length > 3 ? 0.3 : 0.36)))}px system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h * 0.52);
  ctx.restore();
}
