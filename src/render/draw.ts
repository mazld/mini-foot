import {
  AREA_R,
  BR,
  CENTER_R,
  F,
  GB,
  GOAL_DEPTH,
  GOAL_H,
  GT,
  H,
  PENALTY_SPOT,
  W,
} from "../sim/field";
import { AIR_Z } from "../sim/physics";
import { FEEL_DIST, FOV_HALF, inFieldOfView, seesBall } from "../sim/vision";
import { armPositions } from "./arms";
import { drawShirt, luminance } from "./kit";
import type { Kit, MatchState, Player } from "../sim/types";

const TAU = Math.PI * 2;

/** Rotation à annuler pour écrire les numéros à l'endroit (terrain tourné en vue portrait). */
let upright = 0;

function circle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

/** Couleur du bord de pelouse (hors des lignes) : presque noire en sombre, verte en clair. */
export const SURROUND = { dark: "#0c2418", light: "#3f8f57" } as const;

export function drawPitch(ctx: CanvasRenderingContext2D, light = false): void {
  // Pelouse et bandes de tonte discrètes, lignes fines (thème « verre et néon »)
  ctx.fillStyle = light ? SURROUND.light : SURROUND.dark;
  ctx.fillRect(0, 0, W, H);
  const grass = ctx.createLinearGradient(0, F.t, 0, F.b);
  grass.addColorStop(0, "#22703a");
  grass.addColorStop(1, "#1c6233");
  ctx.fillStyle = grass;
  ctx.fillRect(F.l, F.t, F.w, F.h);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let i = 0; i < 10; i += 2)
    ctx.fillRect(F.l + (i * F.w) / 10, F.t, F.w / 10, F.h);

  ctx.strokeStyle = "rgba(255,255,255,0.78)";
  ctx.lineWidth = 2;
  ctx.strokeRect(F.l, F.t, F.w, F.h);
  ctx.beginPath();
  ctx.moveTo(F.cx, F.t);
  ctx.lineTo(F.cx, F.b);
  ctx.stroke();
  circle(ctx, F.cx, F.cy, CENTER_R);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(F.l, F.cy, AREA_R, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(F.r, F.cy, AREA_R, Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  for (const [x, y] of [
    [F.cx, F.cy],
    [F.l + PENALTY_SPOT, F.cy],
    [F.r - PENALTY_SPOT, F.cy],
  ] as const) {
    circle(ctx, x, y, 3);
    ctx.fill();
  }
  // Arcs de corner
  ctx.lineWidth = 2;
  for (const [x, y, a] of [
    [F.l, F.t, 0],
    [F.r, F.t, Math.PI / 2],
    [F.r, F.b, Math.PI],
    [F.l, F.b, Math.PI * 1.5],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x, y, 10, a, a + Math.PI / 2);
    ctx.stroke();
  }

  // Buts avec filet
  for (const left of [true, false]) {
    const x0 = left ? F.l - GOAL_DEPTH : F.r;
    const x1 = x0 + GOAL_DEPTH;
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(x0, GT, GOAL_DEPTH, GOAL_H);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    for (let y = GT; y <= GB; y += 10) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
    for (let x = x0; x <= x1; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, GT);
      ctx.lineTo(x, GB);
      ctx.stroke();
    }
    const line = left ? F.l : F.r;
    const back = left ? x0 : x1;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(line, GT);
    ctx.lineTo(back, GT);
    ctx.lineTo(back, GB);
    ctx.lineTo(line, GB);
    ctx.stroke();
  }
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  S: MatchState,
  p: Player
): void {
  const k = S.teams[p.team].k;
  const pr = S.pr;
  const gk = p.role === "GK"; // le gardien porte le maillot inversé
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + 4, pr, pr * 0.6, 0, 0, TAU);
  ctx.fill();
  if (S.ball.owner === p) {
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2;
    circle(ctx, p.x, p.y, pr + 5);
    ctx.stroke();
  }
  // Maillot porté : le gardien a un maillot uni aux couleurs inversées
  const kit: Kit = gk ? { p: k.s, s: k.p, pattern: "plain" } : k;
  // Petits bras (dessinés sous le corps) : manche, puis main à la couleur de peau du joueur
  ctx.lineCap = "round";
  for (const arm of armPositions(p, pr)) {
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = Math.max(3.5, pr * 0.5 + 1.5);
    ctx.beginPath();
    ctx.moveTo(arm.shoulder.x, arm.shoulder.y);
    ctx.lineTo(arm.hand.x, arm.hand.y);
    ctx.stroke();
    ctx.strokeStyle = kit.sl ?? kit.p;
    ctx.lineWidth = Math.max(2.5, pr * 0.5);
    ctx.stroke();
    ctx.fillStyle = p.skin;
    circle(ctx, arm.hand.x, arm.hand.y, Math.max(2, pr * 0.34));
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  drawShirt(ctx, kit, p.x, p.y, pr, p.face);
  // Liseré fin : couleur secondaire, cerclé de sombre pour ressortir sur la pelouse
  ctx.strokeStyle = kit.s;
  ctx.lineWidth = 1.5;
  circle(ctx, p.x, p.y, pr - 1.2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 1;
  circle(ctx, p.x, p.y, pr);
  ctx.stroke();
  // Numéro, avec un léger contour pour rester lisible sur les rayures
  const numColor = kit.s;
  ctx.font = `800 ${Math.round(pr * (p.num > 9 ? 0.85 : 1))}px system-ui,sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.5;
  ctx.strokeStyle =
    luminance(numColor) > 0.6 ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.75)";
  ctx.save();
  ctx.translate(p.x, p.y + 0.5);
  ctx.rotate(upright);
  ctx.strokeText(String(p.num), 0, 0);
  ctx.fillStyle = numColor;
  ctx.fillText(String(p.num), 0, 0);
  ctx.restore();
  // Joueur averti : petit carton jaune au-dessus de l'épaule
  if (p.yellow > 0) {
    const cw = Math.max(4, pr * 0.42);
    const ch = Math.max(6, pr * 0.62);
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(p.x + pr * 0.5, p.y - pr - ch * 0.6, cw, ch, 1);
    ctx.fill();
    ctx.stroke();
  }
}

function drawBanner(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  band: boolean
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = band ? "rgba(5,8,15,0.62)" : "rgba(5,8,15,0.45)";
  if (band) {
    ctx.fillRect(0, H / 2 - 46, W, 92);
    // Filets néon au-dessus et au-dessous du bandeau
    const edge = ctx.createLinearGradient(0, 0, W, 0);
    edge.addColorStop(0, "rgba(34,211,238,0)");
    edge.addColorStop(0.5, "rgba(34,211,238,0.9)");
    edge.addColorStop(1, "rgba(34,211,238,0)");
    ctx.fillStyle = edge;
    ctx.fillRect(0, H / 2 - 46, W, 1.5);
    ctx.fillRect(0, H / 2 + 44.5, W, 1.5);
  } else ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff";
  ctx.font = `300 ${size}px "Segoe UI Variable Display","Segoe UI",system-ui,sans-serif`;
  ctx.letterSpacing = `${Math.round(size * 0.12)}px`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(34,211,238,0.7)";
  ctx.shadowBlur = 18;
  ctx.fillText(text, W / 2, H / 2 + 2);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.letterSpacing = "0px";
}

/**
 * Habillage du ralenti, façon retransmission : bandes noires en haut et en bas,
 * pastille « RALENTI » qui clignote, barre de progression et rappel pour passer.
 */
export function drawReplayOverlay(
  ctx: CanvasRenderingContext2D,
  progress: number,
  now: number,
  hint = "Cliquer pour passer"
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const bar = 26;
  ctx.fillStyle = "rgba(5,8,15,0.78)";
  ctx.fillRect(0, 0, W, bar);
  ctx.fillRect(0, H - bar, W, bar);
  // Filet néon sous la bande du haut
  ctx.fillStyle = "rgba(34,211,238,0.55)";
  ctx.fillRect(0, bar, W, 1);
  ctx.fillRect(0, H - bar - 1, W, 1);

  ctx.textBaseline = "middle";
  ctx.font =
    '600 12px "Cascadia Code","JetBrains Mono",ui-monospace,Consolas,monospace';
  ctx.letterSpacing = "3px";
  const blink = 0.55 + 0.45 * Math.sin(now * 6);
  ctx.fillStyle = `rgba(244,63,94,${blink})`;
  ctx.shadowColor = "rgba(244,63,94,0.9)";
  ctx.shadowBlur = 8;
  circle(ctx, 18, bar / 2, 4.5);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#e6edf7";
  ctx.textAlign = "left";
  ctx.fillText("RALENTI", 30, bar / 2 + 1);
  ctx.font =
    '400 11px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
  ctx.letterSpacing = "0.5px";
  ctx.fillStyle = "rgba(230,237,247,0.55)";
  ctx.textAlign = "right";
  ctx.fillText(hint, W - 14, bar / 2 + 1);
  ctx.letterSpacing = "0px";

  // Progression du ralenti
  const w = W - 28;
  ctx.fillStyle = "rgba(148,163,184,0.2)";
  ctx.fillRect(14, H - bar / 2 - 1, w, 2);
  ctx.fillStyle = "#22d3ee";
  ctx.shadowColor = "rgba(34,211,238,0.8)";
  ctx.shadowBlur = 6;
  ctx.fillRect(14, H - bar / 2 - 1, w * Math.max(0, Math.min(1, progress)), 2);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
}

/** Petite annonce en haut du terrain (touche, corner, carton…). */
function drawNotice(
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  accent = false
): void {
  const W = ctx.canvas.width;
  ctx.font =
    '500 13px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
  ctx.letterSpacing = "0.5px";
  const w = ctx.measureText(text).width + 30;
  const tint = accent ? "250,204,21" : "34,211,238";
  ctx.fillStyle = "rgba(5,8,15,0.72)";
  ctx.beginPath();
  ctx.roundRect(W / 2 - w / 2, y + 2, w, 24, 8);
  ctx.fill();
  ctx.strokeStyle = `rgba(${tint},0.65)`;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = accent ? "#fde68a" : "#e6edf7";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, W / 2, y + 14.5);
  ctx.letterSpacing = "0px";
}

/**
 * Poteau de corner vu de dessus, avec son petit drapeau aux couleurs du club qui flotte au vent.
 * Le drapeau pointe vers l'extérieur du terrain.
 */
export function drawCornerFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kit: Kit,
  t: number
): void {
  const out = { x: x < W / 2 ? -1 : 1, y: y < H / 2 ? -1 : 1 };
  const wave = Math.sin(t * 3.2 + x * 0.01 + y * 0.02);
  const len = 18;
  const dir = Math.atan2(out.y, out.x) + wave * 0.18;
  const tip = { x: x + Math.cos(dir) * len, y: y + Math.sin(dir) * len };
  const perp = dir + Math.PI / 2;
  const half = 5.5;
  const base = { x: x + Math.cos(dir) * 1.5, y: y + Math.sin(dir) * 1.5 };
  // Ombre du drapeau sur la pelouse
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath();
  ctx.moveTo(base.x + 3, base.y + 4);
  ctx.lineTo(
    tip.x + 3 + Math.cos(perp) * wave * 2,
    tip.y + 4 + Math.sin(perp) * wave * 2
  );
  ctx.lineTo(
    base.x + 3 + Math.cos(perp) * half * 2,
    base.y + 4 + Math.sin(perp) * half * 2
  );
  ctx.closePath();
  ctx.fill();
  // Drapeau : deux bandes (couleur principale et secondaire)
  const p1 = {
    x: base.x + Math.cos(perp) * half * 2,
    y: base.y + Math.sin(perp) * half * 2,
  };
  const mid = {
    x: base.x + Math.cos(perp) * half,
    y: base.y + Math.sin(perp) * half,
  };
  const tipW = {
    x: tip.x + Math.cos(perp) * (half + wave * 1.5),
    y: tip.y + Math.sin(perp) * (half + wave * 1.5),
  };
  ctx.fillStyle = kit.p;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(tipW.x, tipW.y);
  ctx.lineTo(mid.x, mid.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = kit.s;
  ctx.beginPath();
  ctx.moveTo(mid.x, mid.y);
  ctx.lineTo(tipW.x, tipW.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.closePath();
  ctx.stroke();
  // Poteau
  ctx.fillStyle = "#f8fafc";
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 1;
  circle(ctx, x, y, 3);
  ctx.fill();
  ctx.stroke();
}

function drawCornerFlags(ctx: CanvasRenderingContext2D, S: MatchState): void {
  const t = performance.now() / 1000;
  // Chaque équipe a ses couleurs sur les poteaux de son côté du terrain
  for (const [x, kit] of [
    [F.l, S.teams[0].k],
    [F.r, S.teams[1].k],
  ] as const) {
    drawCornerFlag(ctx, x, F.t, kit, t);
    drawCornerFlag(ctx, x, F.b, kit, t);
  }
}

/** Cône de vision de chaque joueur : deux traits et un arc, presque transparents. */
/** Couleur #rgb ou #rrggbb avec une transparence. */
export function withAlpha(hex: string, a: number): string {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n)
    ? `rgba(255,255,255,${a})`
    : `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Portée du cône dessiné : la vue porte en fait jusqu'au bout du terrain, le dégradé s'efface au loin. */
export const VISION_FADE_R = 150;

/**
 * Champ de vision tel que le moteur le calcule (src/sim/vision.ts) :
 * cône de 170° devant le joueur, portée illimitée (le dégradé s'efface seulement pour rester lisible),
 * petit cercle où il sent le ballon sans le voir, et ballon caché par un autre joueur quand il est au sol.
 * Trait plein vers le ballon : il le voit. Pointillés vers un ballon fantôme : il ne le voit pas
 * et l'imagine là où sa mémoire le place (orange s'il est masqué par un joueur, gris s'il est hors du champ).
 */
function drawVision(ctx: CanvasRenderingContext2D, S: MatchState): void {
  const b = S.ball;
  ctx.save();
  // Cônes : dégradé à la couleur de l'équipe, bords nets
  for (const p of S.players) {
    const color = S.teams[p.team].k.p;
    const a0 = p.face - FOV_HALF;
    const a1 = p.face + FOV_HALF;
    const g = ctx.createRadialGradient(p.x, p.y, S.pr, p.x, p.y, VISION_FADE_R);
    g.addColorStop(0, withAlpha(color, 0.24));
    g.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.arc(p.x, p.y, VISION_FADE_R, a0, a1);
    ctx.closePath();
    ctx.fill();
    const e = ctx.createRadialGradient(p.x, p.y, S.pr, p.x, p.y, VISION_FADE_R);
    e.addColorStop(0, "rgba(255,255,255,0.45)");
    e.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = e;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(
      p.x + Math.cos(a0) * VISION_FADE_R,
      p.y + Math.sin(a0) * VISION_FADE_R
    );
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(
      p.x + Math.cos(a1) * VISION_FADE_R,
      p.y + Math.sin(a1) * VISION_FADE_R
    );
    ctx.stroke();
    // Zone où il sent le ballon même dans son dos
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    circle(ctx, p.x, p.y, FEEL_DIST);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Ce que chacun sait du ballon (pendant une remise en jeu, tout le monde sait où il est)
  ctx.lineWidth = 1.2;
  for (const p of S.restart ? [] : S.players) {
    if (b.owner === p) continue;
    if (seesBall(S, p)) {
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      continue;
    }
    const masked = inFieldOfView(p, b.x, b.y);
    const tint = masked ? "251,146,60" : "203,213,225";
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = `rgba(${tint},0.75)`;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.mem.x, p.mem.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(${tint},0.18)`;
    circle(ctx, p.mem.x, p.mem.y, BR + 1.5);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Légende du champ de vision, en bas à gauche de l'écran. */
function drawVisionLegend(ctx: CanvasRenderingContext2D): void {
  const H = ctx.canvas.height;
  const items: [string, string, boolean][] = [
    ["rgba(255,255,255,0.9)", "voit le ballon", false],
    ["rgba(251,146,60,1)", "masqué par un joueur", true],
    ["rgba(203,213,225,1)", "hors de son champ", true],
  ];
  ctx.save();
  ctx.font =
    '500 11px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
  const w =
    14 + Math.max(...items.map(([, t]) => ctx.measureText(t).width)) + 34;
  const h = items.length * 16 + 10;
  const x = 8;
  const y = H - h - 8;
  ctx.fillStyle = "rgba(5,8,15,0.62)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1.5;
  items.forEach(([color, text, dashed], i) => {
    const ly = y + 13 + i * 16;
    ctx.strokeStyle = color;
    ctx.setLineDash(dashed ? [4, 3] : []);
    ctx.beginPath();
    ctx.moveTo(x + 10, ly);
    ctx.lineTo(x + 32, ly);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#e6edf7";
    ctx.fillText(text, x + 40, ly + 0.5);
  });
  ctx.restore();
}

/**
 * Ombre du ballon : la lumière vient d'en haut à gauche, donc plus le ballon monte,
 * plus son ombre s'écarte vers le bas à droite, grandit et pâlit.
 */
export function ballShadow(z: number): {
  dx: number;
  dy: number;
  r: number;
  alpha: number;
} {
  const h = Math.max(0, z);
  return {
    dx: 2 + h * 0.55,
    dy: 3 + h * 0.75,
    r: BR * (1 + h / 45),
    alpha: Math.max(0.1, 0.3 - h * 0.0035),
  };
}

/** Taille apparente du ballon : il grossit en montant vers la caméra. */
export const ballRadius = (z: number): number => BR * (1 + Math.max(0, z) / 40);

function drawBallShadow(ctx: CanvasRenderingContext2D, S: MatchState): void {
  const b = S.ball;
  const sh = ballShadow(b.z);
  ctx.fillStyle = `rgba(0,0,0,${sh.alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(b.x + sh.dx, b.y + sh.dy, sh.r, sh.r * 0.65, 0, 0, TAU);
  ctx.fill();
}

function drawBall(ctx: CanvasRenderingContext2D, S: MatchState): void {
  const b = S.ball;
  const r = ballRadius(b.z);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 1.5;
  circle(ctx, b.x, b.y, r);
  ctx.fill();
  ctx.stroke();
  if (b.z > 2) {
    // Reflet : le ballon a du volume quand il est en l'air
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    circle(ctx, b.x - r * 0.35, b.y - r * 0.35, r * 0.3);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r * 0.75, 0.2, 1.6);
    ctx.stroke();
  }
}

/** Options d'affichage choisies par le spectateur. */
export interface ViewOptions {
  /** Montrer le champ de vision des joueurs (traits fins, très discrets). */
  vision: boolean;
  /** Thème clair de la page : bord de pelouse plus clair. */
  light?: boolean;
  /** Vue portrait (téléphone en plein écran) : terrain tourné d'un quart de tour, dans la hauteur. */
  portrait?: boolean;
}

/** Dessine le terrain, les joueurs, le ballon et les bandeaux. */
export function drawMatch(
  ctx: CanvasRenderingContext2D,
  S: MatchState | null,
  paused: boolean,
  view: ViewOptions = { vision: false }
): void {
  // En portrait, le canvas fait H × W : on tourne le terrain d'un quart de tour (le but de gauche en haut)
  ctx.save();
  upright = 0;
  if (view.portrait) {
    ctx.translate(ctx.canvas.width, 0);
    ctx.rotate(Math.PI / 2);
    upright = -Math.PI / 2;
  }
  drawPitch(ctx, view.light);
  if (S) drawWorld(ctx, S, view);
  ctx.restore();
  if (!S) return;
  if (view.vision) drawVisionLegend(ctx);
  if (S.notice) drawNotice(ctx, S.notice, 6);
  if (S.flash) drawNotice(ctx, S.flash, S.notice ? 36 : 6, true);
  if (S.banner) drawBanner(ctx, S.banner, view.portrait ? 40 : 52, true);
  if (paused && !S.over) drawBanner(ctx, "PAUSE", 40, false);
}

/** Joueurs, ballon et drapeaux, dans les coordonnées du terrain. */
function drawWorld(
  ctx: CanvasRenderingContext2D,
  S: MatchState,
  view: ViewOptions
): void {
  drawCornerFlags(ctx, S);
  if (view.vision) drawVision(ctx, S);
  // L'ombre est au sol ; un ballon en l'air passe au-dessus des joueurs
  drawBallShadow(ctx, S);
  const air = S.ball.z > AIR_Z;
  if (!air) drawBall(ctx, S);
  for (const p of [...S.players].sort((a, c) => a.y - c.y))
    drawPlayer(ctx, S, p);
  if (air) drawBall(ctx, S);
}
