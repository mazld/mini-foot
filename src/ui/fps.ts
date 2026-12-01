/**
 * Mode debug : un petit compteur d'images par seconde, affiché par-dessus la page.
 * Le choix est gardé d'une visite à l'autre.
 */

export const DEBUG_KEY = 'mini-foot:debug';

/** Compte les images et donne une moyenne toutes les demi-secondes (plus lisible qu'une valeur par image). */
export class FpsMeter {
  fps = 0;
  /** Durée de la plus longue image sur la période, en ms (les saccades). */
  worst = 0;
  private frames = 0;
  private start = -1;
  private last = -1;
  private longest = 0;

  constructor(private readonly period = 500) {}

  /** À appeler à chaque image ; renvoie vrai quand une nouvelle moyenne est prête. */
  tick(now: number): boolean {
    if (this.start < 0) {
      this.start = this.last = now;
      return false;
    }
    this.longest = Math.max(this.longest, now - this.last);
    this.last = now;
    this.frames++;
    const span = now - this.start;
    if (span < this.period) return false;
    this.fps = (this.frames * 1000) / span;
    this.worst = this.longest;
    this.frames = 0;
    this.longest = 0;
    this.start = now;
    return true;
  }
}

const readSaved = (): boolean => {
  try {
    return localStorage.getItem(DEBUG_KEY) === '1';
  } catch {
    return false;
  }
};

/** Branche le bouton debug ; renvoie la fonction à appeler à chaque image. */
export function initDebug(button: HTMLElement, panel: HTMLElement): (now: number) => void {
  const meter = new FpsMeter();
  let on = readSaved();
  const apply = (): void => {
    panel.hidden = !on;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', String(on));
    const label = on ? 'Masquer le compteur d’images (debug)' : 'Afficher le compteur d’images (debug)';
    button.title = label;
    button.setAttribute('aria-label', label);
  };
  apply();
  button.onclick = () => {
    on = !on;
    try {
      localStorage.setItem(DEBUG_KEY, on ? '1' : '0');
    } catch {
      // Stockage interdit : le choix ne vaut que pour cette visite
    }
    apply();
  };
  return (now) => {
    if (!meter.tick(now) || !on) return;
    const fps = Math.round(meter.fps);
    panel.textContent = `${fps} FPS · ${meter.worst.toFixed(1)} ms max`;
    panel.classList.toggle('slow', fps < 50);
  };
}
