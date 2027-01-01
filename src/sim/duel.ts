/**
 * Défi entre amis, sans serveur : chaque club tient dans un code à s'envoyer.
 * 1. Alice envoie son défi (son équipe).
 * 2. Bob le relève avec son équipe, regarde le match et renvoie le code du match (les deux équipes).
 * 3. Alice ouvre ce code : le moteur rejoue exactement le même match.
 * La graine vient du défi et des deux équipes : on ne peut pas relancer jusqu'à gagner.
 */
import { nameSeed } from "./attributes";
import { CATALOG, type PlayerCard } from "./cards";
import {
  CLUB_NAME_MAX,
  CLUB_PLAYERS,
  type ClubSave,
  DEFAULT_CREST,
  DIVISION_NAMES,
  clubBench,
  clubEleven,
  clubKit,
  lineupOf,
  sanitizeCrest,
  sanitizeKit,
  squadCards,
  teamOf,
} from "./club";
import { FORMATIONS, formationSlots } from "./formation";
import { type MatchOptions, createMatch, runToEnd } from "./match";
import type { Crest, Kit } from "./types";

/** À augmenter si le format change. */
const VERSION = 1;
const FRIEND_TAG = "ami";
const BENCH_MAX = 9;
/** Un code normal fait moins de 1 000 caractères : au-delà, on ne lit même pas. */
const TEXT_MAX = 5000;

export interface DuelTeam {
  name: string;
  kit: Kit;
  alt: Kit;
  crest: Crest;
  formation: string;
  /** Un joueur par poste de la formation (null : un jeune du club dépanne). */
  eleven: (PlayerCard | null)[];
  bench: PlayerCard[];
}

export interface Duel {
  /** Celui qui a lancé le défi : il reçoit. */
  a: DuelTeam;
  b: DuelTeam;
  seed: number;
  /** Score obtenu par celui qui a relevé le défi : doit être retrouvé chez l'autre. */
  score: [number, number];
}

/** Club d'un ami, tel qu'il était quand il a partagé son lien. */
export interface FriendClub {
  id: number;
  team: DuelTeam;
  division: number;
  /** Moment du partage (secondes). */
  at: number;
}

export type ReadCode =
  | { kind: "friend"; club: FriendClub }
  | { kind: "invite"; team: DuelTeam; nonce: number }
  | { kind: "match"; duel: Duel }
  /** invalid : code abîmé ; version : les deux jeux n'ont pas les mêmes données. */
  | { kind: "error"; reason: "invalid" | "version" };

class CodeError extends Error {
  constructor(readonly reason: "invalid" | "version") {
    super(reason);
  }
}

const cardKey = (c: PlayerCard): string => nameSeed(c.id).toString(36);
const BY_KEY = new Map(CATALOG.map((c) => [cardKey(c), c]));

// ---------- Texte ----------

function encode(data: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decode(code: string): unknown {
  const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(bin, (c) => c.charCodeAt(0))
    )
  );
}

// ---------- Équipe ----------

type Packed = [
  name: string,
  kit: string[],
  alt: string[],
  formation: string,
  eleven: (string | 0)[],
  bench: string[],
  crest?: (string | boolean)[],
];

const packKit = (k: Kit): string[] => [k.p, k.s, k.pattern ?? "plain"];
const packCrest = (c: Crest): (string | boolean)[] => [
  c.shape,
  c.symbol,
  c.side,
  c.top,
  c.metal,
  c.text,
];
const PLAIN_CREST = String(packCrest(DEFAULT_CREST));
/** L'écusson vient en dernier et seulement s'il est personnalisé : les codes d'avant se lisent toujours. */
const pack = (t: DuelTeam): Packed => {
  const base: Packed = [
    t.name,
    packKit(t.kit),
    packKit(t.alt),
    t.formation,
    t.eleven.map((c) => (c ? cardKey(c) : 0)),
    t.bench.map(cardKey),
  ];
  const crest = packCrest(t.crest);
  return String(crest) === PLAIN_CREST
    ? base
    : [base[0], base[1], base[2], base[3], base[4], base[5], crest];
};

function duelTeam(save: ClubSave): DuelTeam {
  const squad = squadCards(save);
  const eleven = clubEleven(squad, save.formation, save.xi);
  return {
    name: save.name,
    kit: save.kit,
    alt: save.alt,
    crest: save.crest,
    formation: save.formation,
    eleven,
    bench: clubBench(squad, eleven).slice(0, BENCH_MAX),
  };
}

/** Relit une équipe reçue : elle vient de l'extérieur, tout est vérifié. */
function unpack(raw: unknown): DuelTeam {
  if (!Array.isArray(raw)) throw new CodeError("invalid");
  const [name, kit, alt, formation, eleven, bench, crest] = raw as unknown[];
  const [shape, symbol, side, top, metal, text] = Array.isArray(crest)
    ? (crest as unknown[])
    : [];
  const readKit = (k: unknown): Kit => {
    const ok = Array.isArray(k)
      ? sanitizeKit({ p: k[0], s: k[1], pattern: k[2] })
      : null;
    if (!ok) throw new CodeError("invalid");
    return ok;
  };
  if (typeof name !== "string" || !name.trim() || typeof formation !== "string")
    throw new CodeError("invalid");
  if (
    !Array.isArray(eleven) ||
    eleven.length !== CLUB_PLAYERS ||
    !Array.isArray(bench) ||
    bench.length > BENCH_MAX
  )
    throw new CodeError("invalid");
  if (!FORMATIONS.includes(formation)) throw new CodeError("version");
  const seen = new Set<string>();
  const card = (key: unknown): PlayerCard => {
    if (typeof key !== "string" || seen.has(key))
      throw new CodeError("invalid");
    seen.add(key);
    const c = BY_KEY.get(key);
    if (!c) throw new CodeError("version");
    return c;
  };
  return {
    name: name.trim().slice(0, CLUB_NAME_MAX),
    kit: readKit(kit),
    alt: readKit(alt),
    crest: sanitizeCrest({ shape, symbol, side, top, metal, text }),
    formation,
    eleven: eleven.map((k: unknown) => (k === 0 ? null : card(k))),
    bench: bench.map(card),
  };
}

// ---------- Match ----------

/** Réglages du match : tout vient du code, rien de l'appareil. */
export function duelOptions(d: Duel) {
  const [lineupA, lineupB] = [d.a, d.b].map((t) =>
    lineupOf(t.eleven, t.bench)
  ) as [ReturnType<typeof lineupOf>, ReturnType<typeof lineupOf>];
  // Deux clubs du même nom : on les distingue
  const b = d.a.name === d.b.name ? { ...d.b, name: `${d.b.name} 2` } : d.b;
  return {
    teamA: teamOf("duel-a", d.a, lineupA.starters),
    teamB: teamOf("duel-b", b, lineupB.starters),
    lineupA,
    lineupB,
    formA: formationSlots(d.a.formation),
    formB: formationSlots(d.b.formation),
    kitA: d.a.kit,
    kitB: clubKit(d.b, d.a, true),
    playersPerTeam: CLUB_PLAYERS,
    home: 0,
    allowDraw: true,
    seed: d.seed,
  } satisfies MatchOptions;
}

const playScore = (d: Duel): [number, number] => {
  const [x, y] = runToEnd(createMatch(duelOptions(d))).score;
  return [x, y];
};

/** Le match rejoué ici donne-t-il le score annoncé ? Non si les deux jeux n'ont pas la même version. */
export function checkDuel(d: Duel): boolean {
  const [x, y] = playScore(d);
  return x === d.score[0] && y === d.score[1];
}

// ---------- Codes ----------

/** Code du défi à envoyer ; `nonce` : un nombre au hasard, pour que chaque défi donne un autre match. */
export const inviteCode = (save: ClubSave, nonce: number): string =>
  encode([VERSION, pack(duelTeam(save)), nonce]);

/** Relève un défi : le match, et le code à renvoyer à son ami. */
export function acceptDuel(
  invite: { team: DuelTeam; nonce: number },
  save: ClubSave
): { duel: Duel; code: string } {
  // Passer par le code garantit que les deux appareils partent des mêmes données
  const a = pack(invite.team);
  const b = pack(unpack(pack(duelTeam(save))));
  // Sans l'écusson : le changer ne doit pas donner un nouveau match
  const seed = nameSeed(
    JSON.stringify([invite.nonce, a.slice(0, 6), b.slice(0, 6)])
  );
  const duel: Duel = { a: unpack(a), b: unpack(b), seed, score: [0, 0] };
  duel.score = playScore(duel);
  return { duel, code: encode([VERSION, a, b, seed, duel.score]) };
}

/** Code pour devenir amis : le club, son identifiant et sa division. */
export const friendCode = (save: ClubSave, id: number, at: number): string =>
  encode([VERSION, FRIEND_TAG, id, pack(duelTeam(save)), save.division, at]);

/** Le code seul, qu'on ait reçu un code, un lien ou un message qui contient le lien. */
export const codeIn = (text: string): string =>
  /#(?:defi|ami)=([\w-]+)/.exec(text)?.[1] ?? text.trim();

const isCount = (n: unknown, max: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;

/** Lit un code, un lien, ou un message qui contient le lien. */
export function readCode(text: string): ReadCode {
  try {
    if (text.length > TEXT_MAX) throw new CodeError("invalid");
    const data = decode(codeIn(text));
    if (!Array.isArray(data) || typeof data[0] !== "number")
      throw new CodeError("invalid");
    if (data[0] !== VERSION) throw new CodeError("version");
    if (data[1] === FRIEND_TAG) {
      const [, , id, team, division, at] = data as unknown[];
      if (
        !isCount(id, 0xffffffff) ||
        !isCount(division, DIVISION_NAMES.length - 1) ||
        !isCount(at, 0xffffffff)
      )
        throw new CodeError("invalid");
      return { kind: "friend", club: { id, team: unpack(team), division, at } };
    }
    if (data.length === 3) {
      if (!isCount(data[2], 0xffffffff)) throw new CodeError("invalid");
      return { kind: "invite", team: unpack(data[1]), nonce: data[2] };
    }
    const [, a, b, seed, score] = data as unknown[];
    if (
      !isCount(seed, 0xffffffff) ||
      !Array.isArray(score) ||
      score.length !== 2 ||
      !score.every((n) => isCount(n, 99))
    )
      throw new CodeError("invalid");
    return {
      kind: "match",
      duel: {
        a: unpack(a),
        b: unpack(b),
        seed,
        score: [score[0] as number, score[1] as number],
      },
    };
  } catch (e) {
    return {
      kind: "error",
      reason: e instanceof CodeError ? e.reason : "invalid",
    };
  }
}
