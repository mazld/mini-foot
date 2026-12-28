/**
 * Booster du jour : 8 cartes de joueurs pas encore obtenus, au moins une Argent ou mieux,
 * et au plus une Légende.
 * Un booster par jour, sans cumul ; le nouveau arrive à midi (heure locale), pas à minuit :
 * personne n'a à veiller pour l'ouvrir.
 */
import type { Rng } from '../core/random';
import { CATALOG, type PlayerCard, RARITIES, type Rarity } from './cards';

export const BOOSTER_SIZE = 8;

/** Chances de chaque rareté, pour une carte : une Légende dans 1 booster sur 20 environ, une Or 1 jour sur 2. */
export const RARITY_ODDS: Record<Rarity, number> = { bronze: 0.62, silver: 0.29, gold: 0.084, legend: 0.006 };

function rollRarity(rng: Rng, atLeastSilver: boolean): Rarity {
  const pool = atLeastSilver ? RARITIES.filter((r) => r !== 'bronze') : RARITIES;
  const total = pool.reduce((s, r) => s + RARITY_ODDS[r], 0);
  let x = rng() * total;
  for (const r of pool) {
    x -= RARITY_ODDS[r];
    if (x < 0) return r;
  }
  return pool[pool.length - 1]!;
}

/** Rareté demandée, sinon la plus proche qui a encore des cartes (vers le bas d'abord). */
function nearestAvailable(wanted: Rarity, left: Record<Rarity, PlayerCard[]>): Rarity | null {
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
function pickIndex(rng: Rng, rarity: Rarity, pool: readonly PlayerCard[]): number {
  if (rarity !== 'bronze' || rng() < 0.5) return Math.floor(rng() * pool.length);
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of pool) {
    lo = Math.min(lo, c.rating);
    hi = Math.max(hi, c.rating);
  }
  const target = lo + rng() * (hi - lo);
  const gap = Math.min(...pool.map((c) => Math.abs(c.rating - target)));
  const closest = pool.flatMap((c, i) => (Math.abs(c.rating - target) === gap ? [i] : []));
  return closest[Math.floor(rng() * closest.length)]!;
}

/** Tire un booster parmi les cartes pas encore possédées ; moins de 8 cartes s'il n'en reste plus assez. */
export function drawBooster(rng: Rng, owned: ReadonlySet<string>, catalog: readonly PlayerCard[] = CATALOG): PlayerCard[] {
  const left = { bronze: [], silver: [], gold: [], legend: [] } as Record<Rarity, PlayerCard[]>;
  for (const c of catalog) if (!owned.has(c.id)) left[c.rarity].push(c);
  const out: PlayerCard[] = [];
  for (let i = 0; i < BOOSTER_SIZE; i++) {
    // La dernière carte est au moins Argent si le booster n'en a pas encore
    const needSilver = i === BOOSTER_SIZE - 1 && out.every((c) => c.rarity === 'bronze');
    const rolled = rollRarity(rng, needSilver);
    // Une seule Légende par booster : la deuxième devient une Or
    const second = rolled === 'legend' && out.some((c) => c.rarity === 'legend');
    const r = nearestAvailable(second ? 'gold' : rolled, left);
    if (!r) break;
    const pool = left[r];
    const [card] = pool.splice(pickIndex(rng, r, pool), 1);
    out.push(card!);
  }
  // Les plus rares à la fin, pour la révélation
  return out.sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity) || a.rating - b.rating);
}

/** Jour local au format AAAA-MM-JJ. */
export function dayKey(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Heure (locale) où arrive le booster du jour. */
export const BOOSTER_HOUR = 12;

/** Jour du booster à cette date : avant midi, c'est encore celui de la veille. */
export function boosterDay(d: Date): string {
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() - BOOSTER_HOUR, d.getMinutes()));
}

/** Un booster est disponible si aucun n'a été ouvert depuis le dernier midi. */
export const boosterReady = (lastDay: string | null, now: Date): boolean => lastDay !== boosterDay(now);

/** Temps restant jusqu'au prochain midi (heure locale), en millisecondes. */
export function msUntilNextBooster(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), BOOSTER_HOUR);
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}
