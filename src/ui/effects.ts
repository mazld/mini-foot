/**
 * Effets d'ouverture des packs et de révélation des cartes : étincelles, rayons, éclair, secousse, confettis.
 * Chaque rareté a ses réglages, de plus en plus spectaculaires du Bronze à la Légende.
 * Rien ne bouge si le système demande de réduire les animations.
 */
import type { Rarity } from "../sim/cards";
import type { Cue } from "./cues";

export interface Fx {
  /** Montée en tension avant l'explosion (ms). */
  charge: number;
  /** Étincelles de l'explosion. */
  sparks: number;
  /** Amplitude de la secousse (px). */
  shake: number;
  /** Opacité de l'éclair (un seul, jamais de clignotement). */
  flash: number;
  /** Ondes de choc. */
  rings: number;
  /** Assombrissement de l'écran autour de la scène. */
  dim: number;
  confetti: number;
  /** Rayons tournants derrière la scène. */
  rays: boolean;
  chargeCue?: Cue;
  cues: readonly Cue[];
}

export const PACK_FX: Record<Rarity, Fx> = {
  bronze: {
    charge: 300,
    sparks: 24,
    shake: 0,
    flash: 0,
    rings: 0,
    dim: 0,
    confetti: 0,
    rays: false,
    cues: ["tear"],
  },
  silver: {
    charge: 700,
    sparks: 60,
    shake: 3,
    flash: 0.25,
    rings: 1,
    dim: 0,
    confetti: 0,
    rays: false,
    cues: ["tear", "shine"],
  },
  gold: {
    charge: 1300,
    sparks: 130,
    shake: 8,
    flash: 0.5,
    rings: 2,
    dim: 0.5,
    confetti: 0,
    rays: true,
    chargeCue: "charge",
    cues: ["tear", "boom", "shine"],
  },
  legend: {
    charge: 2400,
    sparks: 260,
    shake: 16,
    flash: 0.75,
    rings: 4,
    dim: 0.85,
    confetti: 90,
    rays: true,
    chargeCue: "chargeLong",
    cues: ["tear", "boom", "shine"],
  },
};

export const CARD_FX: Record<Rarity, Fx> = {
  bronze: {
    charge: 0,
    sparks: 8,
    shake: 0,
    flash: 0,
    rings: 0,
    dim: 0,
    confetti: 0,
    rays: false,
    cues: ["flip"],
  },
  silver: {
    charge: 0,
    sparks: 26,
    shake: 0,
    flash: 0,
    rings: 1,
    dim: 0,
    confetti: 0,
    rays: false,
    cues: ["flip"],
  },
  gold: {
    charge: 900,
    sparks: 90,
    shake: 5,
    flash: 0.3,
    rings: 2,
    dim: 0.45,
    confetti: 0,
    rays: true,
    chargeCue: "charge",
    cues: ["shine"],
  },
  legend: {
    charge: 2100,
    sparks: 220,
    shake: 14,
    flash: 0.7,
    rings: 4,
    dim: 0.85,
    confetti: 170,
    rays: true,
    chargeCue: "chargeLong",
    cues: ["boom", "shine", "fanfare", "goal"],
  },
};

const COLORS: Record<Rarity, readonly string[]> = {
  bronze: ["#d4915a", "#b06a32", "#f0c79a"],
  silver: ["#94a3b8", "#cbd5e1", "#ffffff", "#7dd3fc"],
  gold: ["#facc15", "#fde68a", "#f59e0b", "#ffffff"],
  legend: ["#c084fc", "#f472b6", "#22d3ee", "#facc15", "#ffffff"],
};

const reducedMotion = (): boolean =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
export const wait = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, reducedMotion() ? 0 : ms));

// ---------- Particules : un seul calque pour tout l'écran, retiré dès qu'il est vide ----------

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  /** Part de vitesse gardée après une seconde. */
  drag: number;
  life: number;
  max: number;
  size: number;
  color: string;
  paper: boolean;
  spin: number;
}

const particles: Particle[] = [];
let canvas: HTMLCanvasElement | null = null;

const between = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T =>
  list[Math.floor(Math.random() * list.length)]!;

function startLoop(): void {
  if (canvas) return;
  const c = document.createElement("canvas");
  c.className = "fx-canvas";
  c.setAttribute("aria-hidden", "true");
  const ctx = c.getContext("2d");
  if (!ctx) {
    particles.length = 0;
    return;
  }
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas = c;
  document.body.append(c);
  const width = c.clientWidth;
  const height = c.clientHeight;
  c.width = width * ratio;
  c.height = height * ratio;
  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      const keep = p.drag ** dt;
      p.vx *= keep;
      p.vy = p.vy * keep + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      if (p.paper) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin * p.life);
        ctx.scale(1, Math.cos(p.spin * 1.7 * p.life));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size / 2, p.size * 2, p.size);
        ctx.restore();
      } else {
        // Une étincelle s'étire dans le sens de sa course
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
    }
    if (particles.length > 0) requestAnimationFrame(frame);
    else {
      c.remove();
      canvas = null;
    }
  };
  requestAnimationFrame(frame);
}

function burst(
  x: number,
  y: number,
  n: number,
  colors: readonly string[]
): void {
  const power = 220 + n * 2.6;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = power * between(0.25, 1);
    const max = between(0.5, 1) + n / 400;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      gravity: 320,
      drag: 0.12,
      life: max,
      max,
      size: between(1.5, 4),
      color: pick(colors),
      paper: false,
      spin: 0,
    });
  }
  startLoop();
}

/** Confettis tirés des deux coins du bas. */
function confetti(n: number, colors: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const left = i % 2 === 0;
    const max = between(2.2, 3.6);
    particles.push({
      x: left ? 0 : innerWidth,
      y: innerHeight * 0.85,
      vx: (left ? 1 : -1) * between(0.15, 1.3) * innerWidth,
      vy: -between(0.9, 2) * innerHeight,
      gravity: innerHeight * 0.9,
      drag: 0.25,
      life: max,
      max,
      size: between(3, 6),
      color: pick(colors),
      paper: true,
      spin: between(-9, 9),
    });
  }
  startLoop();
}

/** Étincelles aspirées vers la scène pendant la montée en tension. */
function gather(
  center: () => { x: number; y: number },
  ms: number,
  n: number,
  colors: readonly string[]
): void {
  const every = ms / n;
  let left = n;
  const add = (): void => {
    const { x, y } = center();
    const a = Math.random() * Math.PI * 2;
    const d = between(140, 260);
    const max = between(0.35, 0.6);
    particles.push({
      x: x + Math.cos(a) * d,
      y: y + Math.sin(a) * d,
      vx: (-Math.cos(a) * d) / max,
      vy: (-Math.sin(a) * d) / max,
      gravity: 0,
      drag: 1,
      life: max,
      max,
      size: between(1.5, 3),
      color: pick(colors),
      paper: false,
      spin: 0,
    });
    startLoop();
    if (--left <= 0) clearInterval(timer);
  };
  const timer = setInterval(add, every);
}

// ---------- Décor ----------

const layer = (
  cls: string,
  parent: HTMLElement,
  rarity: Rarity
): HTMLElement => {
  const e = document.createElement("div");
  e.className = `${cls} fx-${rarity}`;
  e.setAttribute("aria-hidden", "true");
  parent.prepend(e);
  return e;
};

/** Tremblement d'amplitude croissante, avec un halo de plus en plus vif. */
function tremble(e: HTMLElement, ms: number, amplitude: number): Animation {
  const steps = Math.max(4, Math.round(ms / 45));
  const frames = Array.from({ length: steps + 1 }, (_, i) => {
    const k = (i / steps) ** 2;
    const a = i === 0 ? 0 : amplitude * k;
    return {
      transform: `translate(${between(-a, a)}px, ${between(-a, a)}px) rotate(${between(-a, a) * 0.35}deg) scale(${1 + 0.12 * k})`,
      filter: `brightness(${1 + 0.7 * k})`,
    };
  });
  return e.animate(frames, { duration: ms, fill: "forwards" });
}

function shake(e: HTMLElement, amplitude: number): void {
  if (amplitude === 0) return;
  const frames = Array.from({ length: 13 }, (_, i) => {
    const a = i === 12 ? 0 : amplitude * (1 - i / 12);
    return { transform: `translate(${between(-a, a)}px, ${between(-a, a)}px)` };
  });
  e.animate(frames, { duration: 260 + amplitude * 25 });
}

const centerOf = (e: HTMLElement): { x: number; y: number } => {
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** Éclair, ondes de choc, étincelles et confettis à partir du centre de `e`. */
function explode(e: HTMLElement, fx: Fx, rarity: Rarity): void {
  if (reducedMotion() || !e.offsetParent) return;
  const { x, y } = centerOf(e);
  burst(x, y, fx.sparks, COLORS[rarity]);
  if (fx.confetti > 0) confetti(fx.confetti, COLORS[rarity]);
  if (fx.flash > 0) {
    const flash = layer("fx-flash", document.body, rarity);
    flash.style.setProperty("--x", `${x}px`);
    flash.style.setProperty("--y", `${y}px`);
    flash.animate([{ opacity: fx.flash }, { opacity: 0 }], {
      duration: 350 + fx.flash * 700,
      easing: "ease-out",
    }).onfinish = () => flash.remove();
  }
  for (let i = 0; i < fx.rings; i++) {
    const ring = layer("fx-ring", document.body, rarity);
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    ring.animate(
      [
        { transform: "translate(-50%, -50%) scale(.2)", opacity: 0.9 },
        {
          transform: `translate(-50%, -50%) scale(${3 + fx.rings})`,
          opacity: 0,
        },
      ],
      {
        duration: 700 + i * 80,
        delay: i * 130,
        easing: "cubic-bezier(.1,.7,.3,1)",
        fill: "both",
      }
    ).onfinish = () => ring.remove();
  }
}

/** Montée en tension autour de `e` ; renvoie de quoi retirer le décor. */
async function charge(
  e: HTMLElement,
  host: HTMLElement,
  fx: Fx,
  rarity: Rarity,
  play: (cue: Cue) => void
): Promise<() => void> {
  if (reducedMotion() || fx.charge === 0) return () => {};
  // Décor fixe, coupé aux bords de l'écran : les rayons n'élargissent pas la page
  const scene = layer("fx-scene", host, rarity);
  if (fx.dim > 0) {
    layer("fx-dim", scene, rarity).animate(
      [{ opacity: 0 }, { opacity: fx.dim }],
      { duration: fx.charge * 0.5, fill: "forwards" }
    );
  }
  if (fx.rays) {
    const rays = layer("fx-rays", scene, rarity);
    scene.append(rays);
    const { x, y } = centerOf(e);
    rays.style.left = `${x}px`;
    rays.style.top = `${y}px`;
    rays.style.animationDuration = `600ms, ${rarity === "legend" ? 7 : 14}s`;
  }
  if (fx.chargeCue) play(fx.chargeCue);
  gather(
    () => centerOf(e),
    fx.charge * 0.85,
    Math.round(fx.sparks * 0.5),
    COLORS[rarity]
  );
  const trembling = tremble(e, fx.charge, 2 + fx.shake * 0.6);
  await wait(fx.charge);
  trembling.cancel();
  return () => {
    scene.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 450,
      fill: "forwards",
    }).onfinish = () => scene.remove();
  };
}

/** Durée de l'envol du paquet déchiré (voir `pack-open` dans la feuille de style). */
const TEAR_MS = 700;

/** Ouvre le paquet : tension, explosion, puis le paquet s'envole. */
export async function openPack(
  pack: HTMLElement,
  host: HTMLElement,
  rarity: Rarity,
  play: (cue: Cue) => void
): Promise<void> {
  const fx = PACK_FX[rarity];
  const clear = await charge(pack, host, fx, rarity, play);
  for (const cue of fx.cues) play(cue);
  explode(pack, fx, rarity);
  if (!reducedMotion()) shake(pack.parentElement!, fx.shake);
  pack.classList.add("opening");
  // La lumière revient pendant que le paquet s'envole
  await wait(TEAR_MS - 450);
  clear();
  await wait(450);
}

/**
 * Retourne une carte (`turn`) avec les effets de sa rareté. `fast` : sans la montée en tension.
 */
export async function flipCard(
  card: HTMLElement,
  host: HTMLElement,
  rarity: Rarity,
  play: (cue: Cue) => void,
  fast: boolean,
  turn: () => void
): Promise<void> {
  const fx = CARD_FX[rarity];
  const grid = card.parentElement!;
  const spotlight = !fast && fx.dim > 0 && !reducedMotion();
  if (spotlight) {
    card.classList.add("star");
    grid.classList.add("spotlight");
  }
  const clear = fast ? () => {} : await charge(card, host, fx, rarity, play);
  turn();
  for (const cue of fx.cues) play(cue);
  explode(card, fx, rarity);
  if (!reducedMotion()) shake(grid, fx.shake);
  if (!spotlight) return;
  // Le temps d'admirer la carte avant de rallumer la scène
  await wait(rarity === "legend" ? 1500 : 600);
  clear();
  grid.classList.remove("spotlight");
  card.classList.remove("star");
}
