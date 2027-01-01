/**
 * Boutique : des packs de cartes payés avec les pièces du club, un par rareté.
 * Chaque pack garantit au moins une carte de sa rareté. Comme pour le booster du jour, les cartes
 * rejoignent la collection ; recruter le joueur dans son club se paie ensuite à part.
 */
import type { Rng } from "../core/random";
import { drawCards } from "./booster";
import { CATALOG, type PlayerCard, type Rarity } from "./cards";

export interface Pack {
  /** Rareté garantie, qui sert aussi d'identifiant. */
  id: Rarity;
  name: string;
  price: number;
  size: number;
  /** Chances de chaque rareté, pour une carte (hors carte garantie). */
  odds: Record<Rarity, number>;
}

/** Repères : une victoire rapporte 60 pièces en Division 5, 350 en Division 2, 1 135 en Élite. */
export const PACKS: readonly Pack[] = [
  {
    id: "bronze",
    name: "Pack Bronze",
    price: 100,
    size: 5,
    odds: { bronze: 0.8, silver: 0.19, gold: 0.01, legend: 0 },
  },
  {
    id: "silver",
    name: "Pack Argent",
    price: 300,
    size: 5,
    odds: { bronze: 0.35, silver: 0.57, gold: 0.075, legend: 0.005 },
  },
  {
    id: "gold",
    name: "Pack Or",
    price: 900,
    size: 5,
    odds: { bronze: 0, silver: 0.7, gold: 0.285, legend: 0.015 },
  },
  {
    id: "legend",
    name: "Pack Légende",
    price: 3000,
    size: 5,
    odds: { bronze: 0, silver: 0.4, gold: 0.6, legend: 0 },
  },
];

export const packById = (id: Rarity): Pack => PACKS.find((p) => p.id === id)!;

/** Le pack peut-il tenir sa promesse : assez de cartes à découvrir, dont une de la rareté garantie ? */
export function packAvailable(pack: Pack, owned: ReadonlySet<string>): boolean {
  const left = CATALOG.filter((c) => !owned.has(c.id));
  return left.length >= pack.size && left.some((c) => c.rarity === pack.id);
}

/** Tire un pack parmi les cartes pas encore possédées, les plus rares à la fin. */
export const drawPack = (
  rng: Rng,
  pack: Pack,
  owned: ReadonlySet<string>
): PlayerCard[] =>
  drawCards(rng, owned, CATALOG, pack.size, pack.odds, pack.id);
