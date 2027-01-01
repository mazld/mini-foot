import type { Kit } from "../sim/types";

/** Luminosité perçue d'une couleur "#rrggbb" (0 = noir, 1 = blanc). */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Noir ou blanc, selon ce qui se lit le mieux sur la couleur donnée. */
export const contrastText = (bg: string): string =>
  luminance(bg) > 0.6 ? "#111111" : "#ffffff";

/**
 * Dessine le motif du maillot dans un disque de rayon r centré en (x, y).
 * `angle` oriente le motif dans le sens du joueur (les rayures suivent la direction de course).
 */
export function drawShirt(
  ctx: CanvasRenderingContext2D,
  kit: Kit,
  x: number,
  y: number,
  r: number,
  angle = 0
): void {
  const accent = kit.t ?? kit.s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = kit.p;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = accent;
  switch (kit.pattern ?? "plain") {
    case "stripes": {
      const w = r * 0.4;
      for (let k = -3; k <= 3; k += 2)
        ctx.fillRect(-r, k * w - w / 2, 2 * r, w);
      break;
    }
    case "hoops": {
      const w = r * 0.4;
      for (let k = -3; k <= 3; k += 2)
        ctx.fillRect(k * w - w / 2, -r, w, 2 * r);
      break;
    }
    case "halves":
      ctx.fillRect(-r, 0, 2 * r, r);
      break;
    case "diagonal":
      ctx.beginPath();
      ctx.moveTo(-r, r);
      ctx.lineTo(r, -r);
      ctx.lineTo(r, r);
      ctx.closePath();
      ctx.fill();
      break;
    case "sash":
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-r, -r * 0.22, 2 * r, r * 0.44);
      break;
    case "band":
      ctx.fillRect(r * 0.05, -r, r * 0.38, 2 * r);
      break;
    case "hechter":
      ctx.fillStyle = kit.s;
      ctx.fillRect(-r, -r * 0.34, 2 * r, r * 0.68);
      ctx.fillStyle = accent;
      ctx.fillRect(-r, -r * 0.2, 2 * r, r * 0.4);
      break;
    case "plain":
      break;
  }
  ctx.restore();
}
