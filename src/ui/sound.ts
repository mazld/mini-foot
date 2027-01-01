/**
 * Bruitages, fabriqués à la volée avec Web Audio (aucun fichier son) : frappes, sifflet, clameur de la foule.
 * Le son peut être coupé ; le choix est gardé d'une visite à l'autre.
 */
import type { Cue } from "./cues";

export const SOUND_KEY = "mini-foot:sound";

/** Son activé sauf si on l'a coupé. */
export const soundOn = (saved: string | null | undefined): boolean =>
  saved !== "off";

/** Écart minimal entre deux sons du même genre (secondes) : en accéléré, les frappes s'enchaînent trop vite. */
const MIN_GAP: Record<Cue, number> = {
  kick: 0.06,
  shot: 0.1,
  whistle: 0.4,
  half: 1,
  final: 2,
  goal: 2.5,
  fanfare: 3,
  tear: 0.5,
  flip: 0.05,
  shine: 0.3,
  charge: 0.5,
  chargeLong: 1,
  boom: 0.5,
};

const VOLUME = 0.5;

export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last: Partial<Record<Cue, number>> = {};

  constructor(public muted: boolean) {}

  /** À appeler lors d'un geste de l'utilisateur : le navigateur n'autorise le son qu'après. */
  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.out = this.ctx.createGain();
      this.out.gain.value = VOLUME;
      this.out.connect(this.ctx.destination);
      // Deux secondes de bruit blanc, réutilisées par la foule et le contact du pied
      const n = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) void this.ctx?.suspend();
    else this.unlock();
  }

  play(cue: Cue): void {
    const ctx = this.ctx;
    if (this.muted || !ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (now - (this.last[cue] ?? -Infinity) < MIN_GAP[cue]) return;
    this.last[cue] = now;
    switch (cue) {
      case "kick":
        return this.thump(now, 0.35);
      case "shot":
        return this.thump(now, 0.8);
      case "whistle":
        return this.whistle(now, 0.22);
      case "half":
        this.whistle(now, 0.3);
        return this.whistle(now + 0.45, 0.3);
      case "final":
        this.whistle(now, 0.3);
        this.whistle(now + 0.45, 0.3);
        return this.whistle(now + 0.9, 0.9);
      case "goal":
        return this.crowd(now);
      case "fanfare":
        return this.fanfare(now);
      case "tear":
        return this.swish(now, 0.45, 2400, 600, 0.5);
      case "flip":
        return this.swish(now, 0.12, 1800, 3200, 0.25);
      case "shine":
        return this.shine(now);
      case "charge":
        return this.riser(now, 1);
      case "chargeLong":
        return this.riser(now, 2.2);
      case "boom":
        return this.boom(now);
    }
  }

  /** Souffle filtré qui glisse d'une fréquence à l'autre : papier déchiré, carte retournée. */
  private swish(
    t: number,
    dur: number,
    from: number,
    to: number,
    vol: number
  ): void {
    const ctx = this.ctx!;
    const src = this.noiseSource(t, dur);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.out!);
  }

  /** Tension qui monte : une note et un souffle qui grimpent, coupés net avant l'explosion. */
  private riser(t: number, dur: number): void {
    const ctx = this.ctx!;
    this.swish(t, dur, 300, 5000, 0.25);
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(70, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(200, t);
    lp.frequency.exponentialRampToValueAtTime(2400, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + dur * 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp).connect(g).connect(this.out!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Explosion : un grave profond qui tombe, et un souffle qui s'éteint. */
  private boom(t: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1);
    osc.connect(g).connect(this.out!);
    osc.start(t);
    osc.stop(t + 1.02);
    this.swish(t, 0.9, 1400, 90, 0.6);
  }

  /** Scintillement pour une carte rare : notes aiguës en cascade. */
  private shine(t: number): void {
    const ctx = this.ctx!;
    [1318.5, 1568, 1975.5, 2637].forEach((f, i) => {
      const at = t + i * 0.07;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.12, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
      osc.connect(g).connect(this.out!);
      osc.start(at);
      osc.stop(at + 0.62);
    });
  }

  /** Fanfare de cuivres pour la remise du trophée : un arpège montant, puis l'accord tenu. */
  private fanfare(t: number): void {
    const ctx = this.ctx!;
    // Do – Mi – Sol – Do, puis l'accord de do majeur
    const notes: [number, number, number][] = [
      [523.25, 0, 0.16],
      [659.25, 0.18, 0.16],
      [783.99, 0.36, 0.16],
      [1046.5, 0.54, 1.3],
      [659.25, 0.54, 1.3],
      [783.99, 0.54, 1.3],
    ];
    for (const [f, at, dur] of notes) {
      const start = t + at;
      for (const detune of [-6, 6]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = f;
        osc.detune.value = detune;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(900, start);
        lp.frequency.linearRampToValueAtTime(2600, start + 0.06);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.07, start + 0.03);
        g.gain.setValueAtTime(0.07, start + dur - 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(lp).connect(g).connect(this.out!);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      }
    }
  }

  /** Frappe de balle : un son grave qui tombe vite, et le claquement du pied. */
  private thump(t: number, power: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(170, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(power, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g).connect(this.out!);
    osc.start(t);
    osc.stop(t + 0.15);

    const click = this.noiseSource(t, 0.03);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1500;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(power * 0.25, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    click.connect(hp).connect(cg).connect(this.out!);
  }

  /** Sifflet d'arbitre : une note aiguë qui roule (la bille du sifflet). */
  private whistle(t: number, dur: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 2900;
    const trill = ctx.createOscillator();
    trill.frequency.value = 32;
    const depth = ctx.createGain();
    depth.gain.value = 140;
    trill.connect(depth).connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.setValueAtTime(0.22, t + dur - 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.out!);
    osc.start(t);
    trill.start(t);
    osc.stop(t + dur);
    trill.stop(t + dur);
  }

  /** Clameur de la foule après un but : un bruit filtré qui monte, tient, puis retombe. */
  private crowd(t: number): void {
    const ctx = this.ctx!;
    const dur = 3.2;
    const src = this.noiseSource(t, dur);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(500, t);
    bp.frequency.linearRampToValueAtTime(900, t + 0.6);
    bp.frequency.linearRampToValueAtTime(600, t + dur);
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.35);
    g.gain.setValueAtTime(0.7, t + 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.out!);
  }

  private noiseSource(t: number, dur: number): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.start(t, Math.random());
    src.stop(t + dur);
    return src;
  }
}

const readSaved = (): string | null => {
  try {
    return localStorage.getItem(SOUND_KEY);
  } catch {
    return null;
  }
};

/** Branche le bouton haut-parleur ; renvoie les bruitages, à jouer pendant le match. */
export function initSound(button: HTMLElement): Sfx {
  const sfx = new Sfx(!soundOn(readSaved()));
  const apply = (): void => {
    button.classList.toggle("muted", sfx.muted);
    button.setAttribute("aria-pressed", String(sfx.muted));
    const label = sfx.muted ? "Activer les bruitages" : "Couper les bruitages";
    button.title = label;
    button.setAttribute("aria-label", label);
  };
  apply();
  button.onclick = () => {
    sfx.setMuted(!sfx.muted);
    try {
      localStorage.setItem(SOUND_KEY, sfx.muted ? "off" : "on");
    } catch {
      // Stockage interdit : le choix ne vaut que pour cette visite
    }
    apply();
  };
  // Le navigateur n'autorise le son qu'après un geste : on prépare l'audio au premier clic ou toucher
  document.addEventListener("pointerdown", () => sfx.unlock());
  document.addEventListener("keydown", () => sfx.unlock());
  return sfx;
}
