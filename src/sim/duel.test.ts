import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/random";
import { nameSeed } from "./attributes";
import { CATALOG } from "./cards";
import {
  type ClubSave,
  DEFAULT_CREST,
  clubEleven,
  newClub,
  placePlayer,
  setFormation,
  squadCards,
} from "./club";
import {
  acceptDuel,
  checkDuel,
  duelOptions,
  inviteCode,
  readCode,
} from "./duel";
import { createMatch, runToEnd } from "./match";

const club = (name: string, seed: number): ClubSave =>
  newClub(name, seed % 6, mulberry32(seed)).save;
const invite = (s: ClubSave, nonce = 7): string => inviteCode(s, nonce);

function accept(a: ClubSave, b: ClubSave, nonce = 7) {
  const read = readCode(invite(a, nonce));
  if (read.kind !== "invite") throw new Error("défi illisible");
  return acceptDuel(read, b);
}

describe("défi entre amis", () => {
  it("chaque carte a une empreinte différente", () => {
    expect(new Set(CATALOG.map((c) => nameSeed(c.id))).size).toBe(
      CATALOG.length
    );
  });

  it("le code transporte le nom, les maillots, la formation et les titulaires choisis", () => {
    let a = setFormation(club("Étoile d’Orée ⚽", 3), "4-4-2");
    const sub = squadCards(a).find(
      (c) =>
        c.pos !== "GK" && !clubEleven(squadCards(a), a.formation).includes(c)
    )!;
    a = placePlayer(a, 10, sub.id);
    const code = invite(a);
    expect(code).toMatch(/^[\w-]+$/);
    expect(code.length).toBeLessThan(500);
    const read = readCode(code);
    if (read.kind !== "invite") throw new Error("illisible");
    expect(read.team).toMatchObject({
      name: a.name,
      kit: a.kit,
      alt: a.alt,
      formation: "4-4-2",
    });
    expect(read.team.eleven).toEqual(
      clubEleven(squadCards(a), a.formation, a.xi)
    );
    expect(read.team.eleven[10]!.id).toBe(sub.id);
  });

  it("se lit aussi depuis un lien ou un message collé en entier", () => {
    const code = invite(club("Alpha", 1));
    for (const text of [
      `https://exemple.fr/mini-foot/#defi=${code}`,
      `Viens m’affronter !\nhttps://exemple.fr/#defi=${code} \n`,
      `  ${code}\n`,
    ])
      expect(readCode(text).kind).toBe("invite");
  });

  it("les deux amis voient exactement le même match", () => {
    const { duel, code } = accept(club("Alpha", 1), club("Bravo", 2));
    const read = readCode(code);
    if (read.kind !== "match") throw new Error("illisible");
    const mine = runToEnd(createMatch(duelOptions(duel)));
    const theirs = runToEnd(createMatch(duelOptions(read.duel)));
    expect(theirs.score).toEqual(mine.score);
    expect(theirs.tick).toBe(mine.tick);
    expect(theirs.events).toEqual(mine.events);
    expect(theirs.players.map((p) => [p.name, p.x, p.y])).toEqual(
      mine.players.map((p) => [p.name, p.x, p.y])
    );
    expect(duel.score).toEqual(mine.score);
    expect(checkDuel(read.duel)).toBe(true);
    expect(
      checkDuel({ ...read.duel, score: [mine.score[0] + 1, mine.score[1]] })
    ).toBe(false);
  });

  it("chacun joue avec ses joueurs, sa formation et des maillots qu’on distingue", () => {
    const a = club("Alpha", 1);
    const b = setFormation({ ...club("Bravo", 2), kit: a.kit }, "3-5-2");
    const { duel } = accept(a, b);
    const S = createMatch(duelOptions(duel));
    const names = (s: ClubSave) =>
      clubEleven(squadCards(s), s.formation).map((c) => c!.name);
    expect(S.players.filter((p) => p.team === 0).map((p) => p.name)).toEqual(
      names(a)
    );
    expect(S.players.filter((p) => p.team === 1).map((p) => p.name)).toEqual(
      names(b)
    );
    expect(S.teams.map((t) => t.name)).toEqual(["Alpha", "Bravo"]);
    expect(S.teams[0].k).toEqual(a.kit);
    expect(S.teams[1].k).toEqual(b.alt);
  });

  it("relever deux fois le même défi redonne le même match (pas de nouvelle chance), un nouveau défi en donne un autre", () => {
    const [a, b] = [club("Alpha", 1), club("Bravo", 2)];
    expect(accept(a, b).code).toBe(accept(a, b).code);
    expect(accept(a, b, 8).duel.seed).not.toBe(accept(a, b, 7).duel.seed);
  });

  it("l’écusson voyage avec le défi, sans changer le match", () => {
    const crest = {
      shape: "diamond",
      symbol: "bolt",
      side: "wings",
      top: "crown",
      metal: "silver",
      text: true,
    } as const;
    const [a, b] = [club("Alpha", 1), club("Bravo", 2)];
    const plain = accept(a, b);
    const fancy = accept({ ...a, crest }, b);
    const read = readCode(fancy.code);
    if (read.kind !== "match") throw new Error("illisible");
    expect(duelOptions(read.duel).teamA.crest).toEqual(crest);
    expect(read.duel.seed).toBe(plain.duel.seed);
    expect(read.duel.score).toEqual(plain.duel.score);
  });

  it("lit les codes d’avant les écussons, et l’écusson de base n’allonge pas le code", () => {
    const raw = JSON.parse(
      atob(invite(club("Alpha", 1)).replace(/-/g, "+").replace(/_/g, "/"))
    ) as unknown[][];
    expect(raw[1]).toHaveLength(6);
    expect(readCode(invite(club("Alpha", 1)))).toMatchObject({
      kind: "invite",
      team: { crest: DEFAULT_CREST },
    });
  });

  it("refuse un code abîmé, trafiqué ou d’une autre version, sans planter", () => {
    const encode = (x: unknown): string =>
      btoa(JSON.stringify(x))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    const code = invite(club("Alpha", 1));
    for (const bad of [
      "",
      "bonjour",
      code.slice(0, 80),
      encode(null),
      encode([1]),
      encode([1, "x", 3]),
      encode({ a: 1 }),
      "a".repeat(20000),
    ])
      expect(readCode(bad).kind, bad.slice(0, 20)).toBe("error");
    const raw = JSON.parse(
      atob(code.replace(/-/g, "+").replace(/_/g, "/"))
    ) as unknown[];
    expect(readCode(encode([99, ...raw.slice(1)]))).toMatchObject({
      kind: "error",
      reason: "version",
    });
    const team = raw[1] as unknown[];
    const eleven = team[4] as unknown[];
    const withEleven = (e: unknown[]): string =>
      encode([
        raw[0],
        [...team.slice(0, 4), e, ...team.slice(5)],
        ...raw.slice(2),
      ]);
    // Joueur inconnu, joueur en double, équipe trop courte
    expect(readCode(withEleven(["zzz", ...eleven.slice(1)]))).toMatchObject({
      kind: "error",
      reason: "version",
    });
    expect(readCode(withEleven([eleven[1], ...eleven.slice(1)]))).toMatchObject(
      { kind: "error", reason: "invalid" }
    );
    expect(readCode(withEleven(eleven.slice(1)))).toMatchObject({
      kind: "error",
      reason: "invalid",
    });
  });
});
