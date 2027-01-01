/** Petits éléments de l'écusson de mon club : symboles, lauriers, ailes, couronne, étoiles. */
import type { Crest } from "../sim/types";
import { luminance } from "./kit";

const METAL: Record<Crest["metal"], [fill: string, dark: string]> = {
  gold: ["#e3b23c", "#8a6410"],
  silver: ["#cfd8e3", "#64748b"],
  green: ["#3f9b46", "#1d5a28"],
};

function polygon(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[]
): void {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
}

function star(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
): void {
  polygon(
    ctx,
    Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? r * 0.42 : r;
      return [x + Math.cos(a) * d, y + Math.sin(a) * d] as const;
    })
  );
}

/** Symbole centré en (x, y), de demi-taille r ; `back` est la couleur du fond, pour les détails en creux. */
export function drawSymbol(
  ctx: CanvasRenderingContext2D,
  symbol: Crest["symbol"],
  x: number,
  y: number,
  r: number,
  color: string,
  back: string
): void {
  if (symbol === "none") return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const disc = (cx: number, cy: number, rx: number, ry = rx): void => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  switch (symbol) {
    case "ball":
      disc(0, 0, 1);
      ctx.fillStyle = back;
      ctx.strokeStyle = back;
      ctx.lineWidth = 0.11;
      polygon(
        ctx,
        Array.from(
          { length: 5 },
          (_, i) =>
            [
              Math.cos(-Math.PI / 2 + i * 1.2566) * 0.38,
              Math.sin(-Math.PI / 2 + i * 1.2566) * 0.38,
            ] as const
        )
      );
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * 1.2566;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38);
        ctx.lineTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72);
        ctx.lineTo(Math.cos(a + 0.35) * 0.93, Math.sin(a + 0.35) * 0.93);
        ctx.moveTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72);
        ctx.lineTo(Math.cos(a - 0.35) * 0.93, Math.sin(a - 0.35) * 0.93);
        ctx.stroke();
      }
      break;
    case "star":
      star(ctx, 0, 0.06, 1.05);
      ctx.fill();
      break;
    case "bolt":
      polygon(ctx, [
        [0.25, -1],
        [-0.6, 0.15],
        [-0.05, 0.15],
        [-0.25, 1],
        [0.6, -0.2],
        [0.05, -0.2],
      ]);
      ctx.fill();
      break;
    case "flame":
      ctx.beginPath();
      ctx.moveTo(0.05, -1);
      ctx.bezierCurveTo(0.15, -0.5, 0.75, -0.3, 0.72, 0.35);
      ctx.bezierCurveTo(0.7, 0.8, 0.35, 1, 0, 1);
      ctx.bezierCurveTo(-0.4, 1, -0.72, 0.75, -0.72, 0.3);
      ctx.bezierCurveTo(-0.72, -0.05, -0.5, -0.2, -0.42, -0.5);
      ctx.bezierCurveTo(-0.2, -0.35, -0.15, -0.2, -0.12, -0.05);
      ctx.bezierCurveTo(0.1, -0.35, 0.12, -0.65, 0.05, -1);
      ctx.fill();
      ctx.fillStyle = back;
      ctx.beginPath();
      ctx.moveTo(0.05, 0.15);
      ctx.bezierCurveTo(0.4, 0.45, 0.3, 0.85, 0, 0.85);
      ctx.bezierCurveTo(-0.32, 0.85, -0.35, 0.5, 0.05, 0.15);
      ctx.fill();
      break;
    case "mountain":
      polygon(ctx, [
        [-1.1, 0.75],
        [-0.3, -0.85],
        [0.15, 0.05],
        [0.42, -0.35],
        [1.1, 0.75],
      ]);
      ctx.fill();
      ctx.fillStyle = back;
      polygon(ctx, [
        [-0.3, -0.6],
        [-0.56, -0.08],
        [-0.36, -0.2],
        [-0.25, 0],
        [-0.1, -0.18],
      ]);
      ctx.fill();
      break;
    case "anchor":
      ctx.lineWidth = 0.22;
      ctx.beginPath();
      ctx.arc(0, -0.75, 0.2, 0, Math.PI * 2);
      ctx.moveTo(0, -0.52);
      ctx.lineTo(0, 0.85);
      ctx.moveTo(-0.45, -0.25);
      ctx.lineTo(0.45, -0.25);
      ctx.moveTo(-0.8, 0.25);
      ctx.quadraticCurveTo(-0.65, 0.88, 0, 0.88);
      ctx.quadraticCurveTo(0.65, 0.88, 0.8, 0.25);
      ctx.stroke();
      break;
    case "tower":
      polygon(ctx, [
        [-0.7, -0.95],
        [-0.38, -0.95],
        [-0.38, -0.65],
        [-0.16, -0.65],
        [-0.16, -0.95],
        [0.16, -0.95],
        [0.16, -0.65],
        [0.38, -0.65],
        [0.38, -0.95],
        [0.7, -0.95],
        [0.7, -0.35],
        [0.52, -0.2],
        [0.52, 0.7],
        [0.72, 0.95],
        [-0.72, 0.95],
        [-0.52, 0.7],
        [-0.52, -0.2],
        [-0.7, -0.35],
      ]);
      ctx.fill();
      ctx.fillStyle = back;
      ctx.beginPath();
      ctx.arc(0, 0.4, 0.2, Math.PI, 0);
      ctx.lineTo(0.2, 0.95);
      ctx.lineTo(-0.2, 0.95);
      ctx.fill();
      break;
    case "heart":
      ctx.beginPath();
      ctx.moveTo(0, 0.95);
      ctx.bezierCurveTo(-1.5, -0.1, -0.85, -1.2, 0, -0.45);
      ctx.bezierCurveTo(0.85, -1.2, 1.5, -0.1, 0, 0.95);
      ctx.fill();
      break;
    case "penguin":
      // Ailerons, corps, puis ventre, yeux et bec
      polygon(ctx, [
        [-0.45, -0.3],
        [-0.95, 0.45],
        [-0.5, 0.3],
      ]);
      ctx.fill();
      polygon(ctx, [
        [0.45, -0.3],
        [0.95, 0.45],
        [0.5, 0.3],
      ]);
      ctx.fill();
      disc(0, 0.2, 0.6, 0.75);
      disc(0, -0.55, 0.42, 0.45);
      // Pingouin clair : ventre à la couleur du fond, sinon il disparaîtrait
      ctx.fillStyle = luminance(color) > 0.7 ? back : "#ffffff";
      disc(0, 0.32, 0.38, 0.54);
      ctx.fillStyle = "#ffffff";
      disc(-0.15, -0.55, 0.15, 0.18);
      disc(0.15, -0.55, 0.15, 0.18);
      ctx.fillStyle = "#111111";
      disc(-0.11, -0.55, 0.06);
      disc(0.11, -0.55, 0.06);
      ctx.fillStyle = "#f59e0b";
      polygon(ctx, [
        [-0.15, -0.38],
        [0.15, -0.38],
        [0, -0.16],
      ]);
      ctx.fill();
      disc(-0.25, 0.94, 0.22, 0.09);
      disc(0.25, 0.94, 0.22, 0.09);
      break;
  }
  ctx.restore();
}

/** Lauriers ou ailes, de part et d'autre de l'emblème (dessinés avant lui). */
export function drawSide(
  ctx: CanvasRenderingContext2D,
  c: Crest,
  w: number,
  h: number,
  box: { y: number; h: number }
): void {
  if (c.side === "none") return;
  const [fill, dark] = METAL[c.metal];
  const cy = box.y + box.h * 0.5;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(0.4, w * 0.008);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(w / 2, cy);
    ctx.scale(s, 1);
    if (c.side === "laurels") {
      const rx = w * 0.415;
      const ry = Math.min(box.h * 0.55, h - cy - h * 0.065);
      const at = (a: number): [number, number] => [
        Math.cos(a) * rx,
        Math.sin(a) * ry,
      ];
      ctx.save();
      ctx.lineWidth = Math.max(0.7, w * 0.016);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 0.5, -Math.PI * 0.2, true);
      ctx.stroke();
      ctx.restore();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * (0.43 - i * 0.088);
        const [x, y] = at(a);
        // Direction de la tige, vers le haut
        const dir = Math.atan2(-Math.cos(a) * ry, Math.sin(a) * rx);
        for (const turn of [-0.65, 0.65]) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(dir + turn);
          ctx.beginPath();
          ctx.ellipse(w * 0.055, 0, w * 0.06, w * 0.024, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      // Quatre plumes, de la plus longue en haut à la plus courte en bas
      for (let i = 3; i >= 0; i--) {
        const y = -box.h * 0.26 + i * box.h * 0.13;
        const tip = w * (0.49 - i * 0.035);
        ctx.beginPath();
        ctx.moveTo(w * 0.2, y);
        ctx.quadraticCurveTo(w * 0.36, y - box.h * 0.03, tip, y - box.h * 0.17);
        ctx.quadraticCurveTo(tip, y + box.h * 0.08, w * 0.2, y + box.h * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Couronne ou étoiles, dans l'espace de hauteur `space` au-dessus de l'emblème. */
export function drawTop(
  ctx: CanvasRenderingContext2D,
  c: Crest,
  w: number,
  space: number
): void {
  if (c.top === "none") return;
  const [fill, dark] = METAL[c.metal];
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = dark;
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(0.5, w * 0.012);
  const x = w / 2;
  if (c.top === "crown") {
    const k = w * 0.19;
    const b = space * 0.94;
    const t = space * 0.12;
    const m = (b - t) * 0.45;
    polygon(ctx, [
      [x - k * 0.8, b],
      [x - k, t + m * 0.35],
      [x - k * 0.45, t + m],
      [x, t],
      [x + k * 0.45, t + m],
      [x + k, t + m * 0.35],
      [x + k * 0.8, b],
    ]);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - k * 0.82, b - (b - t) * 0.22);
    ctx.lineTo(x + k * 0.82, b - (b - t) * 0.22);
    ctx.stroke();
  } else {
    const n = Number(c.top.slice(5));
    const r = Math.min(space * 0.42, w * 0.1);
    for (let i = 0; i < n; i++) {
      const at = i - (n - 1) / 2;
      // L'étoile du milieu est un peu plus haute
      star(
        ctx,
        x + at * r * 2.15,
        space * 0.5 + (n === 3 && at !== 0 ? space * 0.07 : 0),
        r
      );
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
