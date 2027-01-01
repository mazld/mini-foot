/**
 * Cartes à collectionner : une carte par joueur réel de la base, avec une note sur 100,
 * une rareté et un prix. Les données n'ont pas de note individuelle : la note part du niveau
 * de l'équipe sur le poste du joueur, ajusté par son profil (toujours le même pour un même nom).
 */
import { clamp } from "../core/math";
import { mulberry32 } from "../core/random";
import { type Position, SQUADS, normName } from "../data/squads";
import { TEAMS } from "../data/teams";
import { makeAttributes, nameSeed } from "./attributes";
import type { Attributes, Role, Stats } from "./types";

export type Rarity = "bronze" | "silver" | "gold" | "legend";
export const RARITIES: readonly Rarity[] = [
  "bronze",
  "silver",
  "gold",
  "legend",
];
export const RARITY_LABEL: Record<Rarity, string> = {
  bronze: "Bronze",
  silver: "Argent",
  gold: "Or",
  legend: "Légende",
};

export interface PlayerCard {
  /** Nom normalisé : un joueur n'a qu'une carte. */
  id: string;
  name: string;
  pos: Position;
  /** Club, ou sélection pour un joueur dont le club n'est pas dans la base. */
  team: string;
  /** Sélection nationale (si le joueur y figure et a aussi un club). */
  nation?: string;
  /** Nationalité (code du drapeau). */
  nat?: string;
  rating: number;
  rarity: Rarity;
  /** Prix indicatif, pour l'achat (étape suivante). */
  price: number;
  /** Six notes de carte, façon FIFA : [abréviation, valeur]. */
  stats: [string, number][];
}

const ROLE: Record<Position, Role> = { GK: "GK", DF: "D", MF: "M", FW: "A" };

/** Note de l'équipe (sur 10) la plus utile au poste. */
function positionBase(pos: Position, st: Stats): number {
  switch (pos) {
    case "GK":
      return st.gk;
    case "DF":
      return st.def * 0.75 + st.vit * 0.25;
    case "MF":
      return st.passe * 0.6 + st.def * 0.2 + st.tir * 0.2;
    case "FW":
      return st.tir * 0.65 + st.vit * 0.35;
  }
}

/** Écart propre au joueur, entre -1 et 1 environ, tiré de son nom. */
function nameSpread(name: string): number {
  const rng = mulberry32(nameSeed(name) ^ 0x5bd1e995);
  return (rng() + rng() + rng() - 1.5) / 1.5;
}

/**
 * Les grands numéros (au-delà de 30) sont le plus souvent des jeunes du centre de formation
 * ou des réservistes ; un numéro inconnu (0) laisse un doute.
 */
function squadPenalty(num: number): number {
  if (num === 0) return 0.4;
  if (num > 30) return 1.1;
  return 0;
}

/** Note brute (≈ 2 à 11) : poste, niveau général de l'équipe, profil, numéro et écart individuel. */
function rawRating(
  name: string,
  pos: Position,
  num: number,
  st: Stats,
  a: Attributes
): number {
  const level = (st.vit + st.passe + st.tir + st.def + st.gk) / 5;
  const profile =
    ((a.composure - 5) * 0.5 +
      (a.acc - 5) * (pos === "GK" ? 0 : 0.3) +
      (a.endurance - 5) * 0.2) *
    0.25;
  return (
    positionBase(pos, st) * 0.75 +
    level * 0.25 +
    profile +
    nameSpread(name) * 0.9 -
    squadPenalty(num)
  );
}

/**
 * Les équipes de la base sont toutes professionnelles : sur l'échelle du moteur, leurs joueurs tiennent
 * entre 40 et 99, avec un gros paquet vers 65. On étire cet écart pour que les notes affichées
 * occupent toute l'échelle de 0 à 100.
 */
const SPREAD = 1.6;
const stretch = (engine: number): number => 99 - (99 - engine) * SPREAD;
/** Note affichée vers l'échelle du moteur (l'inverse de l'étirement) : la force en match n'en dépend pas. */
export const engineRating = (rating: number): number =>
  99 - (99 - rating) / SPREAD;

/** Note de 0 à 100 ; `num` est le numéro de maillot (0 si inconnu). */
export function playerRating(
  name: string,
  pos: Position,
  num: number,
  st: Stats
): number {
  const a = makeAttributes(name, ROLE[pos], st);
  return Math.round(
    clamp(stretch(45 + (rawRating(name, pos, num, st, a) - 3.5) * 7.4), 0, 100)
  );
}

/** Prix indicatif : de quelques dizaines de pièces à plusieurs milliers pour les meilleurs. */
export function cardPrice(rating: number): number {
  const p = 50 * 1.085 ** (engineRating(rating) - 40);
  const step = p < 200 ? 10 : p < 2000 ? 50 : 250;
  return Math.round(p / step) * step;
}

/** Six notes de carte, autour de la note globale selon les points forts du joueur. */
function cardStats(
  name: string,
  pos: Position,
  st: Stats,
  rating: number
): [string, number][] {
  const a = makeAttributes(name, ROLE[pos], st);
  const rng = mulberry32(nameSeed(name) ^ 0x27d4eb2f);
  // Points forts et faibles (sur 10), puis centrés sur la note globale
  const raw: [string, number][] =
    pos === "GK"
      ? [
          ["PLO", st.gk + (a.acc - 5) * 0.3],
          ["MAI", st.gk + (a.composure - 5) * 0.3],
          ["DÉG", st.passe - 1],
          ["RÉF", st.gk + (a.acc - 5) * 0.2 + 0.3],
          ["VIT", st.vit * 0.5 + a.acc * 0.3 - 1.5],
          ["PLA", st.gk + (a.discipline - 5) * 0.3],
        ]
      : (() => {
          const att = pos === "FW" ? 1.5 : pos === "DF" ? -1.5 : 0;
          return [
            ["VIT", st.vit + (a.acc - 5) * 0.4],
            ["TIR", st.tir + att + (a.composure - 5) * 0.3],
            ["PAS", st.passe + (pos === "MF" ? 1 : 0) + (a.risk - 5) * 0.2],
            ["DRI", (st.vit + st.passe) / 2 + att * 0.5 + (a.risk - 5) * 0.3],
            ["DEF", st.def - att * 1.6 + (a.aggression - 5) * 0.3],
            [
              "PHY",
              (st.def + st.vit) / 2 +
                (a.endurance - 5) * 0.3 +
                (a.weight - 75) * 0.06,
            ],
          ] as [string, number][];
        })();
  const mean = raw.reduce((s, [, x]) => s + x, 0) / raw.length;
  // Comme sur les vraies cartes, la moyenne des six notes reste sous la note globale
  return raw.map(([k, x]) => [
    k,
    Math.round(clamp(rating - 6 + (x - mean) * 7 + (rng() - 0.5) * 6, 1, 99)),
  ]);
}

/** Parts visées du catalogue, des moins bonnes aux meilleures. */
const RARITY_SHARE: Record<Rarity, number> = {
  bronze: 0.45,
  silver: 0.35,
  gold: 0.18,
  legend: 0.02,
};

/** Deux joueurs différents de même nom : autre nationalité, ou l'un gardien et l'autre joueur de champ. */
const isHomonym = (
  a: Pick<PlayerCard, "nat" | "pos">,
  b: Pick<PlayerCard, "nat" | "pos">
): boolean =>
  (!!a.nat && !!b.nat && a.nat !== b.nat) ||
  (a.pos === "GK") !== (b.pos === "GK");

function buildCatalog(): PlayerCard[] {
  const byId = new Map<string, Omit<PlayerCard, "rarity" | "price">>();
  // Les clubs d'abord : un joueur de club et de sélection garde son club
  const clubs = TEAMS.filter((t) => !t.flag);
  const nations = TEAMS.filter((t) => t.flag);
  for (const t of clubs) {
    for (const p of SQUADS.get(t.id) ?? []) {
      let id = normName(p.name);
      const known = byId.get(id);
      if (known) {
        if (!isHomonym(known, p)) continue;
        // Le premier garde son identifiant, pour ne pas toucher aux collections déjà commencées
        id = `${id} (${t.id})`;
      }
      const rating = playerRating(p.name, p.pos, p.num, t.st);
      byId.set(id, {
        id,
        name: p.name,
        pos: p.pos,
        team: t.id,
        nat: p.nat,
        rating,
        stats: cardStats(p.name, p.pos, t.st, rating),
      });
    }
  }
  for (const t of nations) {
    for (const p of SQUADS.get(t.id) ?? []) {
      const id = normName(p.name);
      const known = byId.get(id);
      if (known) {
        if (!known.nation)
          byId.set(id, { ...known, nation: t.id, nat: known.nat ?? t.flag });
        continue;
      }
      // Pas de club dans la base : la sélection fait office d'équipe
      const rating = playerRating(p.name, p.pos, p.num, t.st);
      byId.set(id, {
        id,
        name: p.name,
        pos: p.pos,
        team: t.id,
        nat: p.nat ?? t.flag,
        rating,
        stats: cardStats(p.name, p.pos, t.st, rating),
      });
    }
  }
  // Raretés par quantiles : les seuils suivent le catalogue réel
  const sorted = [...byId.values()].sort(
    (a, b) => b.rating - a.rating || a.id.localeCompare(b.id)
  );
  const n = sorted.length;
  const legendEnd = Math.round(n * RARITY_SHARE.legend);
  const goldEnd = legendEnd + Math.round(n * RARITY_SHARE.gold);
  const silverEnd = goldEnd + Math.round(n * RARITY_SHARE.silver);
  return sorted.map((c, i) => ({
    ...c,
    rarity:
      i < legendEnd
        ? "legend"
        : i < goldEnd
          ? "gold"
          : i < silverEnd
            ? "silver"
            : "bronze",
    price: cardPrice(c.rating),
  }));
}

/** Toutes les cartes, de la meilleure note à la moins bonne. */
export const CATALOG: readonly PlayerCard[] = buildCatalog();

const INDEX = new Map(CATALOG.map((c) => [c.id, c]));
export const cardById = (id: string): PlayerCard | undefined => INDEX.get(id);
