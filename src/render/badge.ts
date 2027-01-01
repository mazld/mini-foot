import type { Crest, Kit, TeamDef } from "../sim/types";
import { drawSide, drawSymbol, drawTop } from "./ornaments";
import { contrastText, luminance } from "./kit";

/** Contour d'un écusson classique dans un rectangle w × h : haut droit, flancs droits, pointe arrondie. */
export function shieldPath(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  inset = 0
): void {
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

/** Contour de l'écusson selon sa forme, dans un rectangle w × h. */
function crestPath(
  ctx: CanvasRenderingContext2D,
  shape: Crest["shape"],
  w: number,
  h: number,
  inset = 0
): void {
  if (shape === "shield") return shieldPath(ctx, w, h, inset);
  const l = w * 0.05 + inset;
  const r = w * 0.95 - inset;
  const t = h * 0.04 + inset;
  const b = h * 0.97 - inset;
  const x = w / 2;
  ctx.beginPath();
  switch (shape) {
    case "pointed":
      // Écu triangulaire, haut légèrement bombé
      ctx.moveTo(l, t + h * 0.05);
      ctx.quadraticCurveTo(x, t - h * 0.03, r, t + h * 0.05);
      ctx.bezierCurveTo(r, h * 0.55, w * 0.78, h * 0.8, x, b - inset * 0.6);
      ctx.bezierCurveTo(w * 0.22, h * 0.8, l, h * 0.55, l, t + h * 0.05);
      break;
    case "scallop":
      // Écu à l'ancienne : pointe au milieu du haut, épaules creusées
      ctx.moveTo(x, t);
      ctx.quadraticCurveTo(w * 0.68, t + h * 0.09, r - w * 0.06, t + h * 0.01);
      ctx.quadraticCurveTo(r - w * 0.02, t + h * 0.12, r, h * 0.3);
      ctx.bezierCurveTo(r, h * 0.7, w * 0.74, h * 0.86, x, b - inset * 0.4);
      ctx.bezierCurveTo(w * 0.26, h * 0.86, l, h * 0.7, l, h * 0.3);
      ctx.quadraticCurveTo(
        l + w * 0.02,
        t + h * 0.12,
        l + w * 0.06,
        t + h * 0.01
      );
      ctx.quadraticCurveTo(w * 0.32, t + h * 0.09, x, t);
      break;
    case "round": {
      const rad = Math.min(r - l, b - t) / 2;
      ctx.arc(x, h / 2, rad, 0, Math.PI * 2);
      break;
    }
    case "hexagon":
      ctx.moveTo(x, t);
      ctx.lineTo(r, h * 0.27 + inset * 0.5);
      ctx.lineTo(r, h * 0.74 - inset * 0.5);
      ctx.lineTo(x, b);
      ctx.lineTo(l, h * 0.74 - inset * 0.5);
      ctx.lineTo(l, h * 0.27 + inset * 0.5);
      break;
    case "diamond":
      ctx.moveTo(x, t + inset * 0.4);
      ctx.lineTo(r - inset * 0.4, h * 0.5);
      ctx.lineTo(x, b - inset * 0.4);
      ctx.lineTo(l + inset * 0.4, h * 0.5);
      break;
  }
  ctx.closePath();
}

/** Place du sigle selon la forme : haut (fraction de h), ligne de séparation avec la pointe, largeur (fraction de w). */
const LAYOUT: Record<
  Crest["shape"],
  { top: number; divide: number; width: number }
> = {
  shield: { top: 0.04, divide: 0.6, width: 0.68 },
  pointed: { top: 0.07, divide: 0.55, width: 0.66 },
  scallop: { top: 0.09, divide: 0.58, width: 0.68 },
  round: { top: 0.14, divide: 0.6, width: 0.68 },
  hexagon: { top: 0.18, divide: 0.62, width: 0.7 },
  diamond: { top: 0.23, divide: 0.64, width: 0.6 },
};

/** Place de l'emblème dans le cadre : les ornements prennent les côtés et le haut. */
export function emblemBox(
  c: Pick<Crest, "side" | "top">,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const side = c.side !== "none";
  const top = c.top !== "none";
  const k = side ? (top ? 0.66 : 0.7) : top ? 0.79 : 1;
  const free = h * (1 - k);
  // Avec des lauriers, un peu de place dessous pour qu'ils se rejoignent
  const y = top ? free - (side ? h * 0.07 : 0) : free * 0.35;
  return { x: (w - w * k) / 2, y, w: w * k, h: h * k };
}

/** Les deux couleurs se distinguent-elles assez pour être posées l'une sur l'autre ? */
const contrasts = (a: string, b: string): boolean =>
  Math.abs(luminance(a) - luminance(b)) > 0.3;

/** Couleur du sigle : la couleur secondaire du club si elle se lit bien, sinon noir ou blanc. */
export function monogramColor(kit: Kit): string {
  return Math.abs(luminance(kit.p) - luminance(kit.s)) > 0.42
    ? kit.s
    : contrastText(kit.p);
}

/**
 * Taille de police pour que le texte tienne dans une boîte maxW × maxH.
 * `widthAt(size)` donne la largeur du texte à cette taille (mesurée sur le canvas).
 */
export function fitFont(
  widthAt: (size: number) => number,
  maxW: number,
  maxH: number
): number {
  const size = maxH;
  const w = widthAt(size);
  return w > maxW ? Math.max(4, (size * maxW) / w) : size;
}

/** Motif du maillot dans la pointe de l'écusson (sous la ligne de séparation). */
function drawBase(
  ctx: CanvasRenderingContext2D,
  kit: Kit,
  w: number,
  h: number,
  divide: number
): void {
  const top = h * divide;
  const bh = h - top;
  ctx.fillStyle = kit.s;
  switch (kit.pattern ?? "plain") {
    case "stripes":
      for (let i = 0; i < 3; i++)
        ctx.fillRect(w * (0.2 + i * 0.24), top, w * 0.12, bh);
      break;
    case "hoops":
      ctx.fillRect(0, top + bh * 0.22, w, bh * 0.18);
      ctx.fillRect(0, top + bh * 0.58, w, bh * 0.18);
      break;
    case "halves":
      ctx.fillRect(w / 2, top, w / 2, bh);
      break;
    case "diagonal":
    case "sash":
      ctx.beginPath();
      ctx.moveTo(0, top + bh * 0.05);
      ctx.lineTo(w * 0.3, top);
      ctx.lineTo(w, top + bh * 0.75);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      break;
    case "band":
    case "hechter":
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
export function drawBadge(
  ctx: CanvasRenderingContext2D,
  team: TeamDef,
  w: number,
  h: number
): void {
  const crest = team.crest;
  if (!crest) return drawEmblem(ctx, team, w, h);
  const box = emblemBox(crest, w, h);
  drawSide(ctx, crest, w, h, box);
  ctx.save();
  ctx.translate(box.x, box.y);
  drawEmblem(ctx, team, box.w, box.h);
  ctx.restore();
  drawTop(ctx, crest, w, box.y + box.h * 0.04);
}

function drawEmblem(
  ctx: CanvasRenderingContext2D,
  team: TeamDef,
  w: number,
  h: number
): void {
  const k = team.crestKit ?? team.kit;
  const accent = k.t ?? k.s;
  const rim = team.crestKit?.t
    ? team.crestKit.t
    : contrasts(k.p, k.s)
      ? k.s
      : accent !== k.p
        ? accent
        : contrastText(k.p);
  const border = Math.max(1.2, w * 0.045);
  const shape = team.crest?.shape ?? "shield";
  const symbol = team.crest?.symbol ?? "none";
  const layout = LAYOUT[shape];
  // Sans sigle, le symbole occupe tout l'écusson ; avec, il se place dans la pointe, un peu agrandie
  const alone = symbol !== "none" && team.crest?.text === false;
  const divide = layout.divide - (symbol === "none" ? 0 : 0.07);
  ctx.save();

  // Ombre portée discrète
  crestPath(ctx, shape, w, h);
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = w * 0.06;
  ctx.shadowOffsetY = w * 0.02;
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.shadowColor = "transparent";

  // Champ intérieur : couleur du club, motif dans la pointe, reflet
  ctx.save();
  crestPath(ctx, shape, w, h, border);
  ctx.clip();
  ctx.fillStyle = k.p;
  ctx.fillRect(0, 0, w, h);
  if (alone)
    drawSymbol(
      ctx,
      symbol,
      w / 2,
      h * 0.5,
      w * (shape === "diamond" ? 0.23 : 0.3),
      monogramColor(k),
      k.p
    );
  else {
    if (symbol === "none") drawBase(ctx, k, w, h, divide);
    else {
      // Pointe unie, pour que le symbole se détache
      ctx.fillStyle = k.s;
      ctx.fillRect(0, h * divide, w, h);
      const r =
        (0.93 - divide) *
        h *
        (shape === "round" || shape === "shield" || shape === "hexagon"
          ? 0.42
          : 0.36);
      drawSymbol(
        ctx,
        symbol,
        w / 2,
        h * divide + h * 0.025 + r * 1.12,
        r,
        contrasts(k.p, k.s) ? k.p : contrastText(k.s),
        k.s
      );
    }
    ctx.fillStyle = accent;
    ctx.fillRect(
      0,
      h * divide - Math.max(1, h * 0.012),
      w,
      Math.max(1.5, h * 0.025)
    );
  }
  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, "rgba(255,255,255,0.22)");
  sheen.addColorStop(0.45, "rgba(255,255,255,0.04)");
  sheen.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Filet intérieur clair : la touche « écusson brodé »
  if (w >= 26) {
    crestPath(ctx, shape, w, h, border + Math.max(1, w * 0.03));
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = Math.max(0.6, w * 0.012);
    ctx.stroke();
  }
  crestPath(ctx, shape, w, h);
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (alone) return ctx.restore();

  // Sigle centré dans le chef, ajusté à sa largeur réelle pour rester dans l'écusson
  const text = team.short;
  const family = '"Segoe UI",system-ui,sans-serif';
  const top = h * layout.top + border;
  const bottom = h * divide - h * 0.02;
  const size = fitFont(
    (s) => {
      ctx.font = `800 ${s}px ${family}`;
      return ctx.measureText(text).width;
    },
    w * layout.width,
    (bottom - top) * 0.62
  );
  ctx.font = `800 ${size}px ${family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const color = monogramColor(k);
  // Lettres claires : légère ombre portée pour les détacher, sans contour
  const cy = (top + bottom) / 2 + size * 0.04;
  if (luminance(color) > 0.5) {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = Math.max(1, size * 0.12);
    ctx.shadowOffsetY = Math.max(0.5, size * 0.05);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, cy);
  ctx.restore();
}
