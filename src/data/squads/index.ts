import { type Rng, shuffle } from "../../core/random";
import type { Role, Stats } from "../../sim/types";
import { makeNames } from "../names";
import { BUNDESLIGA_SQUADS } from "./bundesliga";
import { LALIGA_SQUADS } from "./laliga";
import { LIGUE1_SQUADS } from "./ligue1";
import { LIGUE2_SQUADS } from "./ligue2";
import { NATIONAL_SQUADS } from "./national";
import { NATIONALITIES } from "./nationalities";
import { POLAND_SQUADS } from "./poland";
import { PORTUGAL_SQUADS } from "./portugal";
import { PREMIER_LEAGUE_SQUADS } from "./premierleague";
import { SERIEA_SQUADS } from "./seriea";

/** Poste tel qu'écrit dans les effectifs. */
export type Position = "GK" | "DF" | "MF" | "FW";

export interface SquadPlayer {
  /** Numéro de maillot (0 = pas de numéro connu). */
  num: number;
  pos: Position;
  name: string;
  /** Nationalité (code ISO du drapeau), si on la connaît. */
  nat?: string;
}

const POSITIONS = new Set<string>(["GK", "DF", "MF", "FW"]);

/** Lit un texte « ## id » suivi de lignes « numéro|poste|nom », avec parfois « |nationalité » en plus. */
export function parseSquads(text: string): Map<string, SquadPlayer[]> {
  const out = new Map<string, SquadPlayer[]>();
  let current: SquadPlayer[] | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("## ")) {
      current = [];
      out.set(line.slice(3).trim(), current);
      continue;
    }
    const [num, pos, name, nat] = line.split("|").map((s) => s.trim());
    if (!current || !name || !pos || !POSITIONS.has(pos))
      throw new Error(`Ligne d'effectif invalide : « ${line} »`);
    current.push(
      nat
        ? {
            num: Number(num) || 0,
            pos: pos as Position,
            name,
            nat: nat.toLowerCase(),
          }
        : { num: Number(num) || 0, pos: pos as Position, name }
    );
  }
  return out;
}

/** Nom sans accents ni majuscules, pour rapprocher deux orthographes d'un même joueur. */
export const normName = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Lit un texte « ## id » suivi de lignes « nom|code pays ». */
export function parseNationalities(
  text: string
): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>();
  let current: Map<string, string> | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("## ")) {
      current = new Map();
      out.set(line.slice(3).trim(), current);
      continue;
    }
    const [name, code] = line.split("|").map((s) => s.trim());
    if (current && name && code)
      current.set(normName(name), code.toLowerCase());
  }
  return out;
}

const NATS = parseNationalities(NATIONALITIES);

export const SQUADS: ReadonlyMap<string, readonly SquadPlayer[]> = new Map(
  [
    LIGUE1_SQUADS,
    LIGUE2_SQUADS,
    PREMIER_LEAGUE_SQUADS,
    LALIGA_SQUADS,
    BUNDESLIGA_SQUADS,
    PORTUGAL_SQUADS,
    POLAND_SQUADS,
    SERIEA_SQUADS,
    NATIONAL_SQUADS,
  ]
    .flatMap((text) => [...parseSquads(text)])
    .map(([id, players]) => {
      const nats = NATS.get(id);
      return [
        id,
        players.map((p) => ({
          ...p,
          nat: p.nat ?? nats?.get(normName(p.name)),
        })),
      ] as const;
    })
);

/** Effectif réel d'un club (vide si on ne le connaît pas). */
export const squadOf = (id: string): readonly SquadPlayer[] =>
  SQUADS.get(id) ?? [];

/** Poste réel préféré pour chaque rôle de la formation, puis les postes de repli. */
const PREFERENCE: Record<Role, Position[]> = {
  GK: ["GK"],
  D: ["DF", "MF", "FW"],
  M: ["MF", "DF", "FW"],
  A: ["FW", "MF", "DF"],
};

export interface Pick {
  num: number;
  name: string;
  nat?: string;
  /** Notes propres du joueur (voir BenchPlayer.st). */
  st?: Stats;
}

export interface Lineup {
  /** Un joueur par poste de la formation, dans le même ordre. */
  starters: Pick[];
  /** Les joueurs restants, qui peuvent entrer en jeu. */
  bench: Pick[];
}

/**
 * Compose l'équipe à partir de l'effectif réel : un gardien dans les buts, des défenseurs derrière, etc.
 * Si l'effectif est trop court, on complète avec des noms inventés et des numéros libres.
 */
export function pickLineup(
  squad: readonly SquadPlayer[],
  roles: readonly Role[],
  rng: Rng,
  benchSize = 7,
  /** Noms déjà pris (par l'autre équipe) : les noms inventés les évitent. */
  taken: Set<string> = new Set()
): Lineup {
  const pools = new Map<Position, SquadPlayer[]>();
  // Les numéros 1 à 11 (souvent les titulaires) passent en priorité, avec une part de hasard.
  // On pioche par la fin de chaque liste : les mieux classés y sont rangés.
  const tier = (p: SquadPlayer) =>
    p.num >= 1 && p.num <= 11 ? 0 : p.num <= 30 ? 1 : 2;
  for (const pos of ["GK", "DF", "MF", "FW"] as const) {
    const ranked = shuffle(
      rng,
      squad.filter((p) => p.pos === pos)
    ).map((p) => ({ p, k: tier(p) + rng() * 1.3 }));
    pools.set(
      pos,
      ranked.sort((a, b) => b.k - a.k).map((x) => x.p)
    );
  }

  const used = new Set(squad.map((p) => p.num).filter((n) => n > 0));
  const need = Math.max(0, roles.length + benchSize - squad.length);
  const extraNames =
    need > 0
      ? makeNames(need + taken.size, rng)
          .filter((n) => !taken.has(n))
          .slice(0, need)
      : [];
  for (const n of extraNames) taken.add(n);
  const freeNum = (): number => {
    let n = 1;
    while (used.has(n)) n++;
    used.add(n);
    return n;
  };
  const invent = (): Pick => ({ num: freeNum(), name: extraNames.pop()! });
  const take = (p: SquadPlayer): Pick => ({
    num: p.num > 0 ? p.num : freeNum(),
    name: p.name,
    nat: p.nat,
  });

  // Gardiens d'abord, pour qu'un joueur de champ ne leur prenne pas leur place
  const starters: (Pick | null)[] = roles.map(() => null);
  const order = roles
    .map((r, i) => [r, i] as const)
    .sort((a, b) => Number(b[0] === "GK") - Number(a[0] === "GK"));
  for (const [role, i] of order) {
    const pos = PREFERENCE[role].find((x) => pools.get(x)!.length > 0);
    starters[i] = pos ? take(pools.get(pos)!.pop()!) : invent();
  }

  // Le banc : ce qui reste de l'effectif (gardiens compris), complété si besoin
  const rest = [
    ...pools.get("DF")!,
    ...pools.get("MF")!,
    ...pools.get("FW")!,
    ...pools.get("GK")!,
  ];
  const bench = rest.slice(0, benchSize).map(take);
  while (bench.length < benchSize && extraNames.length > 0)
    bench.push(invent());
  return { starters: starters as Pick[], bench };
}
