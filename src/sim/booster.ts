/**
 * Booster du jour : 8 cartes de joueurs pas encore obtenus, au moins une Argent ou mieux,
 * et au plus une Légende.
 * Un booster par jour, sans cumul ; le nouveau arrive à midi (heure locale), pas à minuit :
 * personne n'a à veiller pour l'ouvrir.
 */
import type { Rng } from "../core/random";
import { CATALOG, type PlayerCard, RARITIES, type Rarity } from "./cards";

export const BOOSTER_SIZE = 8;

/** Chances de chaque rareté, pour une carte : une Légende dans 1 booster sur 20 environ, une Or 1 jour sur 2. */
export const RARITY_ODDS: Record<Rarity, number> = {
  bronze: 0.62,
  silver: 0.29,
  gold: 0.084,
  legend: 0.006,
};

type Odds = Record<Rarity, number>;

/** Tire une rareté selon les chances, au moins égale à `min`. */
function rollRarity(rng: Rng, odds: Odds, min: Rarity): Rarity {
  const pool = RARITIES.slice(RARITIES.indexOf(min));
  const total = pool.reduce((s, r) => s + odds[r], 0);
  let x = rng() * total;
  for (const r of pool) {
    x -= odds[r];
    if (x < 0) return r;
  }
  return pool[pool.length - 1]!;
}

/** Rareté demandée, sinon la plus proche qui a encore des cartes (vers le bas d'abord). */
function nearestAvailable(
  wanted: Rarity,
  left: Record<Rarity, PlayerCard[]>
): Rarity | null {
  const i = RARITIES.indexOf(wanted);
  for (let d = 0; d < RARITIES.length; d++) {
    for (const j of [i - d, i + d]) {
      const r = RARITIES[j];
      if (r && left[r].length > 0) return r;
    }
  }
  return null;
}

/**
 * Indice de la carte tirée dans une rareté. Les Bronze vont de 0 à 45 environ mais se tassent
 * vers 40 : une fois sur deux, on vise une note au hasard dans toute la plage pour varier les niveaux.
 */
function pickIndex(
  rng: Rng,
  rarity: Rarity,
  pool: readonly PlayerCard[]
): number {
  if (rarity !== "bronze" || rng() < 0.5)
    return Math.floor(rng() * pool.length);
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of pool) {
    lo = Math.min(lo, c.rating);
    hi = Math.max(hi, c.rating);
  }
  const target = lo + rng() * (hi - lo);
  const gap = Math.min(...pool.map((c) => Math.abs(c.rating - target)));
  const closest = pool.flatMap((c, i) =>
    Math.abs(c.rating - target) === gap ? [i] : []
  );
  return closest[Math.floor(rng() * closest.length)]!;
}

/**
 * Tire `size` cartes parmi celles pas encore possédées (moins s'il n'en reste plus assez),
 * dont au moins une de rareté `guaranteed` ou mieux, et au plus une Légende.
 */
export function drawCards(
  rng: Rng,
  owned: ReadonlySet<string>,
  catalog: readonly PlayerCard[],
  size: number,
  odds: Odds,
  guaranteed: Rarity
): PlayerCard[] {
  const rank = (r: Rarity): number => RARITIES.indexOf(r);
  const left = { bronze: [], silver: [], gold: [], legend: [] } as Record<
    Rarity,
    PlayerCard[]
  >;
  for (const c of catalog) if (!owned.has(c.id)) left[c.rarity].push(c);
  const out: PlayerCard[] = [];
  for (let i = 0; i < size; i++) {
    // La dernière carte tient la promesse si aucune autre ne l'a fait
    const needed =
      i === size - 1 && out.every((c) => rank(c.rarity) < rank(guaranteed));
    const rolled = rollRarity(rng, odds, needed ? guaranteed : "bronze");
    // Une seule Légende par tirage : la deuxième devient une Or
    const second =
      rolled === "legend" && out.some((c) => c.rarity === "legend");
    const r = nearestAvailable(second ? "gold" : rolled, left);
    if (!r) break;
    const pool = left[r];
    const [card] = pool.splice(pickIndex(rng, r, pool), 1);
    out.push(card!);
  }
  // Les plus rares à la fin, pour la révélation
  return out.sort(
    (a, b) => rank(a.rarity) - rank(b.rarity) || a.rating - b.rating
  );
}

/** Tire le booster du jour. */
export const drawBooster = (
  rng: Rng,
  owned: ReadonlySet<string>,
  catalog: readonly PlayerCard[] = CATALOG
): PlayerCard[] =>
  drawCards(rng, owned, catalog, BOOSTER_SIZE, RARITY_ODDS, "silver");

/** Jour local au format AAAA-MM-JJ. */
export function dayKey(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Heure (locale) où arrive le booster du jour. */
export const BOOSTER_HOUR = 12;

/** Jour du booster à cette date : avant midi, c'est encore celui de la veille. */
export function boosterDay(d: Date): string {
  return dayKey(
    new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      d.getHours() - BOOSTER_HOUR,
      d.getMinutes()
    )
  );
}

/** Un booster est disponible si aucun n'a été ouvert depuis le dernier midi. */
export const boosterReady = (lastDay: string | null, now: Date): boolean =>
  lastDay !== boosterDay(now);

/** Temps restant jusqu'au prochain midi (heure locale), en millisecondes. */
export function msUntilNextBooster(now: Date): number {
  const next = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    BOOSTER_HOUR
  );
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}
