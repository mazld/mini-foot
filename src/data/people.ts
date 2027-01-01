import { type Rng, pick } from "../core/random";
import type { Role, Trait } from "../sim/types";

/** Palette de couleurs de peau, de la plus claire à la plus foncée. */
export const SKIN_TONES: readonly string[] = [
  "#fbe0cf",
  "#f3c9a8",
  "#e8b48a",
  "#d29a6c",
  "#b97d4f",
  "#9a6238",
  "#7a4a2a",
  "#5a361f",
  "#3f2616",
];

export const randomSkin = (rng: Rng): string => pick(rng, SKIN_TONES);

export const TRAIT_LABEL: Record<Trait, string> = {
  gardien: "Gardien",
  buteur: "Buteur",
  dribbleur: "Dribbleur",
  meneur: "Meneur de jeu",
  ailier: "Ailier",
  recuperateur: "Récupérateur",
  defenseur: "Défenseur rugueux",
  polyvalent: "Polyvalent",
};

/** Effet d'un profil sur le jeu. */
export interface TraitMods {
  /** Portée de tir supplémentaire (px). */
  shootRange: number;
  /** Envie de tirer en plus. */
  shootBias: number;
  /** Multiplicateur de l'envie de passer. */
  passWant: number;
  /** Bonus de dribble face aux tacles. */
  dribble: number;
  /** Bonus de tacle. */
  tackle: number;
  /** Multiplicateur de la zone de pressing. */
  press: number;
  /** Envie de dégager le ballon quand il est pressé. */
  clear: number;
  /** Décalage vers l'avant (+) ou l'arrière (−) de sa position, en fraction du terrain. */
  depth: number;
  /** Reste collé à la ligne de touche en attaque. */
  wide: boolean;
}

const BASE: TraitMods = {
  shootRange: 0,
  shootBias: 0,
  passWant: 1,
  dribble: 0,
  tackle: 0,
  press: 1,
  clear: 1,
  depth: 0,
  wide: false,
};

export const TRAIT_MODS: Record<Trait, TraitMods> = {
  gardien: BASE,
  polyvalent: BASE,
  buteur: {
    ...BASE,
    shootRange: 45,
    shootBias: 0.12,
    passWant: 0.75,
    depth: 0.08,
    press: 0.8,
  },
  dribbleur: { ...BASE, shootBias: 0.03, passWant: 0.55, dribble: 2.5 },
  meneur: { ...BASE, passWant: 1.5, depth: -0.05, shootBias: -0.03 },
  ailier: { ...BASE, wide: true, depth: 0.04, dribble: 1 },
  recuperateur: { ...BASE, tackle: 2, press: 1.35, passWant: 1.2 },
  defenseur: {
    ...BASE,
    tackle: 1.5,
    depth: -0.06,
    clear: 1.6,
    passWant: 1.1,
    shootBias: -0.05,
  },
};

/** Tire un profil cohérent avec le poste (et le couloir pour les ailiers). */
export function pickTrait(rng: Rng, role: Role, fy: number): Trait {
  const wing = fy < 0.3 || fy > 0.7;
  const r = rng();
  switch (role) {
    case "GK":
      return "gardien";
    case "D":
      return r < 0.5 ? "defenseur" : r < 0.8 ? "recuperateur" : "polyvalent";
    case "M":
      if (wing && r < 0.5) return "ailier";
      return r < 0.35
        ? "meneur"
        : r < 0.6
          ? "recuperateur"
          : r < 0.8
            ? "dribbleur"
            : "polyvalent";
    case "A":
      if (wing && r < 0.35) return "ailier";
      return r < 0.55 ? "buteur" : r < 0.85 ? "dribbleur" : "polyvalent";
  }
}
