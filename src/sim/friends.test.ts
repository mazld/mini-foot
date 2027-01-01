import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/random";
import { type ClubSave, clubEleven, newClub, squadCards } from "./club";
import { friendCode, inviteCode, readCode } from "./duel";
import { FRIENDS_MAX, type Friend, addFriend } from "./friends";
import { loadFriends, saveFriends } from "../ui/storage";

const club: ClubSave = {
  ...newClub("Les Pingouins", 2, mulberry32(4)).save,
  division: 1,
  crest: {
    shape: "round",
    symbol: "penguin",
    side: "laurels",
    top: "crown",
    metal: "silver",
    text: false,
  },
};
const friend = (id: number, at = 100, name = "Alpha"): Friend => ({
  id,
  at,
  name,
  code: `c${id}-${at}`,
});
const encode = (data: unknown): string =>
  btoa(JSON.stringify(data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const decode = (code: string): unknown[] =>
  JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
        c.charCodeAt(0)
      )
    )
  ) as unknown[];

describe("lien d’ami", () => {
  it("transporte le club : nom, écusson, maillots, division et titulaires", () => {
    const code = friendCode(club, 42, 1700000000);
    for (const text of [
      code,
      `Viens voir mon club ! https://exemple.fr/mini-foot/#ami=${code}\n`,
    ]) {
      const read = readCode(text);
      if (read.kind !== "friend") throw new Error("illisible");
      expect(read.club).toMatchObject({ id: 42, division: 1, at: 1700000000 });
      expect(read.club.team).toMatchObject({
        name: "Les Pingouins",
        kit: club.kit,
        alt: club.alt,
        crest: club.crest,
        formation: club.formation,
      });
      expect(read.club.team.eleven).toEqual(
        clubEleven(squadCards(club), club.formation, club.xi)
      );
    }
  });

  it("ne contient ni les pièces ni autre chose que le club", () => {
    expect(decode(friendCode(club, 42, 5))).toHaveLength(6);
    expect(friendCode({ ...club, coins: 9999 }, 42, 5)).toBe(
      friendCode(club, 42, 5)
    );
  });

  it("refuse un lien modifié, et ne le confond pas avec un défi", () => {
    const data = decode(friendCode(club, 42, 5));
    const broken = (i: number, v: unknown): string =>
      encode(data.map((x, j) => (j === i ? v : x)));
    expect(readCode(encode(data)).kind).toBe("friend");
    for (const bad of [
      broken(2, "x"),
      broken(2, -1),
      broken(3, null),
      broken(4, 99),
      broken(5, 1.5),
    ])
      expect(readCode(bad)).toEqual({ kind: "error", reason: "invalid" });
    expect(readCode(inviteCode(club, 7)).kind).toBe("invite");
  });
});

describe("liste d’amis", () => {
  it("ajoute, met à jour sans doublon et garde le plus récent", () => {
    const one = addFriend([], friend(1));
    expect(one.result).toBe("added");
    const two = addFriend(one.list, friend(2));
    const newer = addFriend(two.list, friend(1, 200, "Alpha FC"));
    expect(newer.result).toBe("updated");
    expect(newer.list.map((f) => f.name)).toEqual(["Alpha FC", "Alpha"]);
    const older = addFriend(newer.list, friend(1, 150));
    expect(older).toEqual({ list: newer.list, result: "old" });
  });

  it("s’arrête au maximum, mais les amis connus se mettent encore à jour", () => {
    const full = Array.from({ length: FRIENDS_MAX }, (_, i) => friend(i));
    expect(addFriend(full, friend(999)).result).toBe("full");
    expect(addFriend(full, friend(3, 200)).result).toBe("updated");
  });

  it("se relit après enregistrement ; une sauvegarde abîmée ne bloque rien", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    expect(loadFriends(storage)).toEqual({ me: null, list: [] });
    expect(saveFriends(storage, { me: 7, list: [friend(1)] })).toBe(true);
    expect(loadFriends(storage)).toEqual({ me: 7, list: [friend(1)] });
    expect(
      loadFriends({
        getItem: () =>
          JSON.stringify({
            me: "x",
            list: [null, 3, { id: 1 }, friend(2), friend(2)],
          }),
      })
    ).toEqual({ me: null, list: [friend(2)] });
    expect(loadFriends({ getItem: () => "{oups" })).toEqual({
      me: null,
      list: [],
    });
  });
});
