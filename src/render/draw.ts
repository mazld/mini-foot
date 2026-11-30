import { AREA_R, BR, CENTER_R, F, GB, GOAL_DEPTH, GOAL_H, GT, H, PENALTY_SPOT, W } from '../sim/field';
import { AIR_Z } from '../sim/physics';
import { FOV_HALF, VISION_DRAW_R } from '../sim/vision';
import { armPositions } from './arms';
import { drawShirt, luminance } from './kit';
import type { Kit, MatchState, Player } from '../sim/types';

const TAU = Math.PI * 2;

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

export function drawPitch(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2f8a3a';
  ctx.fillRect(F.l, F.t, F.w, F.h);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 10; i += 2) ctx.fillRect(F.l + (i * F.w) / 10, F.t, F.w / 10, F.h);

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(F.l, F.t, F.w, F.h);
  ctx.beginPath(); ctx.moveTo(F.cx, F.t); ctx.lineTo(F.cx, F.b); ctx.stroke();
  circle(ctx, F.cx, F.cy, CENTER_R); ctx.stroke();
  ctx.beginPath(); ctx.arc(F.l, F.cy, AREA_R, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(F.r, F.cy, AREA_R, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
  ctx.fillStyle = '#fff';
  for (const [x, y] of [[F.cx, F.cy], [F.l + PENALTY_SPOT, F.cy], [F.r - PENALTY_SPOT, F.cy]] as const) {
    circle(ctx, x, y, 3); ctx.fill();
  }
  // Arcs de corner
  ctx.lineWidth = 2;
  for (const [x, y, a] of [[F.l, F.t, 0], [F.r, F.t, Math.PI / 2], [F.r, F.b, Math.PI], [F.l, F.b, Math.PI * 1.5]] as const) {
    ctx.beginPath(); ctx.arc(x, y, 10, a, a + Math.PI / 2); ctx.stroke();
  }

  // Buts avec filet
  for (const left of [true, false]) {
    const x0 = left ? F.l - GOAL_DEPTH : F.r;
    const x1 = x0 + GOAL_DEPTH;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x0, GT, GOAL_DEPTH, GOAL_H);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let y = GT; y <= GB; y += 10) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
    for (let x = x0; x <= x1; x += 8) { ctx.beginPath(); ctx.moveTo(x, GT); ctx.lineTo(x, GB); ctx.stroke(); }
    const line = left ? F.l : F.r;
    const back = left ? x0 : x1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(line, GT); ctx.lineTo(back, GT); ctx.lineTo(back, GB); ctx.lineTo(line, GB); ctx.stroke();
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, S: MatchState, p: Player): void {
  const k = S.teams[p.team].k;
  const pr = S.pr;
  const gk = p.role === 'GK'; // le gardien porte le maillot inversé
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 4, pr, pr * 0.6, 0, 0, TAU); ctx.fill();
  if (S.ball.owner === p) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    circle(ctx, p.x, p.y, pr + 5); ctx.stroke();
  }
  // Maillot porté : le gardien a un maillot uni aux couleurs inversées
  const kit: Kit = gk ? { p: k.s, s: k.p, pattern: 'plain' } : k;
  // Petits bras (dessinés sous le corps) : manche, puis main à la couleur de peau du joueur
  ctx.lineCap = 'round';
  for (const arm of armPositions(p, pr)) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = Math.max(3.5, pr * 0.5 + 1.5);
    ctx.beginPath(); ctx.moveTo(arm.shoulder.x, arm.shoulder.y); ctx.lineTo(arm.hand.x, arm.hand.y); ctx.stroke();
    ctx.strokeStyle = kit.sl ?? kit.p;
    ctx.lineWidth = Math.max(2.5, pr * 0.5);
    ctx.stroke();
    ctx.fillStyle = p.skin;
    circle(ctx, arm.hand.x, arm.hand.y, Math.max(2, pr * 0.34)); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  }
  drawShirt(ctx, kit, p.x, p.y, pr, p.face);
  // Liseré fin : couleur secondaire, cerclé de sombre pour ressortir sur la pelouse
  ctx.strokeStyle = kit.s;
  ctx.lineWidth = 1.5;
  circle(ctx, p.x, p.y, pr - 1.2); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  circle(ctx, p.x, p.y, pr); ctx.stroke();
  // Numéro, avec un léger contour pour rester lisible sur les rayures
  const numColor = kit.s;
  ctx.font = `800 ${Math.round(pr * (p.num > 9 ? 0.85 : 1))}px system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = luminance(numColor) > 0.6 ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.75)';
  ctx.strokeText(String(p.num), p.x, p.y + 0.5);
  ctx.fillStyle = numColor;
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Joueur averti : petit carton jaune au-dessus de l'épaule
  if (p.yellow > 0) {
    const cw = Math.max(4, pr * 0.42);
    const ch = Math.max(6, pr * 0.62);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(p.x + pr * 0.5, p.y - pr - ch * 0.6, cw, ch, 1); ctx.fill(); ctx.stroke();
  }
}

/**
 * Nom affiché au-dessus du porteur, façon retransmission : le nom de famille
 * (tout ce qui suit le prénom), ou le dernier mot s'il est trop long.
 */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return name.trim();
  const rest = words.slice(1).join(' ');
  return rest.length <= 18 ? rest : words[words.length - 1]!;
}

/** Étiquette discrète au-dessus du porteur du ballon (en dessous s'il est collé au haut du terrain). */
function drawCarrierName(ctx: CanvasRenderingContext2D, S: MatchState): void {
  const p = S.ball.owner;
  if (!p) return;
  const text = shortName(p.name);
  ctx.font = '700 11px system-ui,sans-serif';
  const tw = ctx.measureText(text).width;
  const w = tw + 20;
  const h = 17;
  const above = p.y - S.pr - 8 - h > 2;
  const y = above ? p.y - S.pr - 8 - h : p.y + S.pr + 8;
  const x = Math.min(W - w - 2, Math.max(2, p.x - w / 2));
  ctx.fillStyle = 'rgba(15,23,42,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  // Pastille aux couleurs de l'équipe
  ctx.fillStyle = S.teams[p.team].k.p;
  circle(ctx, x + 8, y + h / 2, 3.5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 14, y + h / 2 + 0.5);
}

function drawBanner(ctx: CanvasRenderingContext2D, text: string, size: number, band: boolean): void {
  ctx.fillStyle = band ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.35)';
  if (band) ctx.fillRect(0, H / 2 - 46, W, 92);
  else ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.font = `800 ${size}px system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, H / 2 + 2);
}

/** Petite annonce en haut du terrain (touche, corner, carton…). */
function drawNotice(ctx: CanvasRenderingContext2D, text: string, y: number, accent = false): void {
  ctx.font = '700 15px system-ui,sans-serif';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = accent ? 'rgba(250,204,21,0.95)' : 'rgba(15,23,42,0.85)';
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, y, w, 26, 13); ctx.fill();
  ctx.fillStyle = accent ? '#111' : '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, y + 13.5);
}

/**
 * Poteau de corner vu de dessus, avec son petit drapeau aux couleurs du club qui flotte au vent.
 * Le drapeau pointe vers l'extérieur du terrain.
 */
export function drawCornerFlag(ctx: CanvasRenderingContext2D, x: number, y: number, kit: Kit, t: number): void {
  const out = { x: x < W / 2 ? -1 : 1, y: y < H / 2 ? -1 : 1 };
  const wave = Math.sin(t * 3.2 + x * 0.01 + y * 0.02);
  const len = 18;
  const dir = Math.atan2(out.y, out.x) + wave * 0.18;
  const tip = { x: x + Math.cos(dir) * len, y: y + Math.sin(dir) * len };
  const perp = dir + Math.PI / 2;
  const half = 5.5;
  const base = { x: x + Math.cos(dir) * 1.5, y: y + Math.sin(dir) * 1.5 };
  // Ombre du drapeau sur la pelouse
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.moveTo(base.x + 3, base.y + 4);
  ctx.lineTo(tip.x + 3 + Math.cos(perp) * wave * 2, tip.y + 4 + Math.sin(perp) * wave * 2);
  ctx.lineTo(base.x + 3 + Math.cos(perp) * half * 2, base.y + 4 + Math.sin(perp) * half * 2);
  ctx.closePath();
  ctx.fill();
  // Drapeau : deux bandes (couleur principale et secondaire)
  const p1 = { x: base.x + Math.cos(perp) * half * 2, y: base.y + Math.sin(perp) * half * 2 };
  const mid = { x: base.x + Math.cos(perp) * half, y: base.y + Math.sin(perp) * half };
  const tipW = { x: tip.x + Math.cos(perp) * (half + wave * 1.5), y: tip.y + Math.sin(perp) * (half + wave * 1.5) };
  ctx.fillStyle = kit.p;
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(tipW.x, tipW.y); ctx.lineTo(mid.x, mid.y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = kit.s;
  ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.lineTo(tipW.x, tipW.y); ctx.lineTo(p1.x, p1.y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(p1.x, p1.y); ctx.closePath(); ctx.stroke();
  // Poteau
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  circle(ctx, x, y, 3); ctx.fill(); ctx.stroke();
}

function drawCornerFlags(ctx: CanvasRenderingContext2D, S: MatchState): void {
  const t = performance.now() / 1000;
  // Chaque équipe a ses couleurs sur les poteaux de son côté du terrain
  for (const [x, kit] of [[F.l, S.teams[0].k], [F.r, S.teams[1].k]] as const) {
    drawCornerFlag(ctx, x, F.t, kit, t);
    drawCornerFlag(ctx, x, F.b, kit, t);
  }
}

/** Cône de vision de chaque joueur : deux traits et un arc, presque transparents. */
function drawVision(ctx: CanvasRenderingContext2D, S: MatchState): void {
  ctx.save();
  ctx.lineWidth = 0.6;
  for (const p of S.players) {
    const sees = p.mem.unseen === 0;
    ctx.strokeStyle = sees ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.07)';
    const a0 = p.face - FOV_HALF;
    const a1 = p.face + FOV_HALF;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a0) * VISION_DRAW_R, p.y + Math.sin(a0) * VISION_DRAW_R);
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a1) * VISION_DRAW_R, p.y + Math.sin(a1) * VISION_DRAW_R);
    ctx.arc(p.x, p.y, VISION_DRAW_R, a1, a0, true);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Ombre du ballon : la lumière vient d'en haut à gauche, donc plus le ballon monte,
 * plus son ombre s'écarte vers le bas à droite, grandit et pâlit.
 */
export function ballShadow(z: number): { dx: number; dy: number; r: number; alpha: number } {
  const h = Math.max(0, z);
  return { dx: 2 + h * 0.55, dy: 3 + h * 0.75, r: BR * (1 + h / 45), alpha: Math.max(0.1, 0.3 - h * 0.0035) };
}

/** Taille apparente du ballon : il grossit en montant vers la caméra. */
export const ballRadius = (z: number): number => BR * (1 + Math.max(0, z) / 40);

function drawBallShadow(ctx: CanvasRenderingContext2D, S: MatchState): void {
  const b = S.ball;
  const sh = ballShadow(b.z);
  ctx.fillStyle = `rgba(0,0,0,${sh.alpha.toFixed(3)})`;
  ctx.beginPath(); ctx.ellipse(b.x + sh.dx, b.y + sh.dy, sh.r, sh.r * 0.65, 0, 0, TAU); ctx.fill();
}

function drawBall(ctx: CanvasRenderingContext2D, S: MatchState): void {
  const b = S.ball;
  const r = ballRadius(b.z);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 1.5;
  circle(ctx, b.x, b.y, r); ctx.fill(); ctx.stroke();
  if (b.z > 2) {
    // Reflet : le ballon a du volume quand il est en l'air
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    circle(ctx, b.x - r * 0.35, b.y - r * 0.35, r * 0.3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.75, 0.2, 1.6); ctx.stroke();
  }
}

/** Options d'affichage choisies par le spectateur. */
export interface ViewOptions {
  /** Montrer le champ de vision des joueurs (traits fins, très discrets). */
  vision: boolean;
}

/** Dessine le terrain, les joueurs, le ballon et les bandeaux. */
export function drawMatch(ctx: CanvasRenderingContext2D, S: MatchState | null, paused: boolean, view: ViewOptions = { vision: false }): void {
  drawPitch(ctx);
  if (!S) return;
  drawCornerFlags(ctx, S);
  if (view.vision) drawVision(ctx, S);
  // L'ombre est au sol ; un ballon en l'air passe au-dessus des joueurs
  drawBallShadow(ctx, S);
  const air = S.ball.z > AIR_Z;
  if (!air) drawBall(ctx, S);
  for (const p of [...S.players].sort((a, c) => a.y - c.y)) drawPlayer(ctx, S, p);
  if (air) drawBall(ctx, S);
  if (!S.banner) drawCarrierName(ctx, S);

  if (S.notice) drawNotice(ctx, S.notice, 6);
  if (S.flash) drawNotice(ctx, S.flash, S.notice ? 36 : 6, true);
  if (S.banner) drawBanner(ctx, S.banner, 52, true);
  if (paused && !S.over) drawBanner(ctx, 'PAUSE', 40, false);
}
