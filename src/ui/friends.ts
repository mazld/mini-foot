/**
 * Amis : envoyer son club par un lien, ajouter ceux qu'on reçoit, regarder leur club.
 * Pas de serveur : on voit le club tel qu'il était quand le lien a été envoyé ; un nouveau lien le met à jour.
 */
import { randomSeed } from "../core/random";
import {
  type ClubSave,
  DIVISION_NAMES,
  lineupOf,
  teamLevel,
  teamOf,
} from "../sim/club";
import { type FriendClub, friendCode, readCode } from "../sim/duel";
import { formationSlots } from "../sim/formation";
import { FRIENDS_MAX, addFriend } from "../sim/friends";
import type { TeamDef } from "../sim/types";
import { banner, button, el, linkOf, share } from "./share";
import { loadFriends, saveFriends } from "./storage";
import { badgeElement, kitElement, placeOnPitch } from "./visuals";

export interface FriendsPanel {
  /** Club reçu par un lien, avec son code. */
  receive(club: FriendClub, code: string): void;
  /** Oublie le message et le club en attente. */
  reset(): void;
  waiting(): boolean;
  /** Demande d'ajout et messages. */
  news(save: ClubSave | null): HTMLElement[];
  /** « Mes amis ». */
  list(save: ClubSave): HTMLElement;
  /** Le club ouvert, en pleine section ; null si aucun. */
  view(save: ClubSave | null): HTMLElement | null;
}

const POS_LABEL = { GK: "GB", DF: "DEF", MF: "MIL", FW: "ATT" } as const;
const nowSeconds = (): number => Math.floor(Date.now() / 1000);
const dateText = (at: number): string =>
  new Date(at * 1000).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const teamDef = (c: FriendClub): TeamDef =>
  teamOf(
    `friend-${c.id}`,
    c.team,
    lineupOf(c.team.eleven, c.team.bench).starters
  );

export function initFriends(
  storage: Storage | undefined,
  refresh: () => void
): FriendsPanel {
  /** Club reçu, pas encore ajouté. */
  let pending: { club: FriendClub; code: string } | null = null;
  /** Club affiché. */
  let open: FriendClub | null = null;
  let message: { text: string; error: boolean } | null = null;

  function show(club: FriendClub | null): void {
    open = club;
    refresh();
    window.scrollTo({ top: 0 });
  }

  /** Ajoute ou met à jour l'ami ; `message` dit ce qui s'est passé. */
  function keep({ club, code }: { club: FriendClub; code: string }): void {
    const name = club.team.name;
    const saved = loadFriends(storage);
    const { list, result } = addFriend(saved.list, {
      id: club.id,
      name,
      at: club.at,
      code,
    });
    if (result === "full")
      message = {
        text: `Tu as déjà ${FRIENDS_MAX} amis : retires-en un pour ajouter ${name}.`,
        error: true,
      };
    else if (result === "old")
      message = {
        text: `Ce lien est ancien : tu as déjà une version plus récente du club ${name}.`,
        error: false,
      };
    else if (!saveFriends(storage, { ...saved, list }))
      message = {
        text: "Ton navigateur refuse d’enregistrer : l’ami n’a pas été ajouté.",
        error: true,
      };
    else if (result === "updated")
      message = { text: `Le club ${name} est à jour.`, error: false };
    else
      message = {
        text: `${name} est dans tes amis. Envoie aussi ton club, pour être dans les siens.`,
        error: false,
      };
  }

  function accept(): void {
    if (pending) keep(pending);
    pending = null;
    open = null;
    refresh();
  }

  /** Identifiant de mon club, créé au premier partage. */
  function myId(): number {
    const saved = loadFriends(storage);
    const me = saved.me ?? randomSeed();
    if (saved.me === null) saveFriends(storage, { ...saved, me });
    return me;
  }

  const addButton = (): HTMLButtonElement =>
    button("primary", "Ajouter", accept);

  function news(save: ClubSave | null): HTMLElement[] {
    const notes: HTMLElement[] = [];
    if (pending) {
      const { club } = pending;
      const see = button("", "Voir son club", () => show(club));
      const later = button("ghost", "Ignorer", () => {
        pending = null;
        refresh();
      });
      notes.push(
        banner(
          badgeElement(teamDef(club), 44),
          `${club.team.name} veut être ton ami`,
          save
            ? "Ajoute ce club pour le retrouver ici."
            : "Fonde ton club pour pouvoir l’ajouter.",
          ...(save ? [addButton()] : []),
          see,
          later
        )
      );
    }
    if (message) {
      const m = el(
        "p",
        message.error ? "duel-error" : "friend-ok",
        message.text
      );
      m.setAttribute("role", message.error ? "alert" : "status");
      notes.push(m);
    }
    return notes;
  }

  function list(save: ClubSave): HTMLElement {
    const box = el("div", "box");
    const { list: friends } = loadFriends(storage);
    box.append(
      el(
        "h3",
        undefined,
        friends.length > 0 ? `Mes amis · ${friends.length}` : "Mes amis"
      )
    );
    const rows = el("div", "friend-list");
    for (const f of [...friends].sort((a, b) =>
      a.name.localeCompare(b.name, "fr")
    )) {
      const read = readCode(f.code);
      if (read.kind !== "friend") {
        // Le jeu a changé depuis (joueur retiré, nouveau format) : on garde l'ami, son prochain lien le remettra à jour
        const row = el("div", "friend-row");
        const words = el("span");
        words.append(
          el("b", undefined, f.name),
          el(
            "small",
            undefined,
            "Club illisible depuis une mise à jour : demande un nouveau lien."
          )
        );
        row.append(
          words,
          button("ghost", "Retirer", () => remove(f.id, f.name))
        );
        rows.append(row);
        continue;
      }
      const { club } = read;
      const team = teamDef(club);
      const row = button("friend-row", "", () => show(club));
      row.dataset.focus = `friend:${f.id}`;
      const words = el("span");
      words.append(
        el("b", undefined, club.team.name),
        el(
          "small",
          undefined,
          `${DIVISION_NAMES[club.division]!} · niv. ${teamLevel(team).toFixed(1)}`
        )
      );
      row.append(
        badgeElement(team, 34),
        words,
        el("small", undefined, "Voir ›")
      );
      rows.append(row);
    }
    if (friends.length > 0) box.append(rows);
    const feedback = el("p", "duel-feedback");
    feedback.setAttribute("role", "status");
    box.append(
      el(
        "p",
        "club-hint",
        "Envoie ton club par un lien : ton ami l’ouvre et t’ajoute. Il voit ton club tel qu’il est aujourd’hui ; renvoie le lien quand ton équipe change."
      ),
      button("primary", "👋 Envoyer mon club", () => {
        void share(
          `Ajoute mon club ${save.name} à tes amis sur Mini Foot !`,
          linkOf("ami", friendCode(save, myId(), nowSeconds())),
          feedback
        );
      }),
      feedback
    );
    return box;
  }

  function remove(id: number, name: string): void {
    if (!window.confirm(`Retirer ${name} de tes amis ?`)) return;
    const saved = loadFriends(storage);
    saveFriends(storage, {
      ...saved,
      list: saved.list.filter((f) => f.id !== id),
    });
    message = null;
    show(null);
  }

  function view(save: ClubSave | null): HTMLElement | null {
    if (!open) return null;
    const club = open;
    const { team: t } = club;
    const team = teamDef(club);
    const page = el("div", "friend-view");

    const bar = el("div", "friend-bar");
    bar.append(button("", "‹ Retour", () => show(null)));
    if (pending?.club === club) {
      if (save) bar.append(addButton());
    } else
      bar.append(button("ghost", "Retirer", () => remove(club.id, t.name)));

    const head = el("div", "box club-head");
    const info = el("div", "club-info");
    info.append(
      el("b", "club-name", t.name),
      el("span", "club-div", DIVISION_NAMES[club.division]!),
      el(
        "small",
        "club-hint",
        `Niveau ${teamLevel(team).toFixed(1)} · club au ${dateText(club.at)}`
      )
    );
    head.append(badgeElement(team, 84), info);

    const lineup = el("div", "box club-lineup");
    const pitch = el("div", "club-pitch");
    formationSlots(t.formation).forEach((slot, i) => {
      const c = t.eleven[i];
      const spot = el("div", "club-spot");
      placeOnPitch(spot, slot);
      spot.append(
        kitElement(t.kit, 32, String(i + 1)),
        el("b", undefined, c ? c.name.split(" ").at(-1)! : "Jeune"),
        el("small", undefined, c ? String(c.rating) : "")
      );
      pitch.append(spot);
    });
    lineup.append(el("h3", undefined, `Composition · ${t.formation}`), pitch);

    const kits = el("div", "box");
    const pair = el("div", "friend-kits");
    for (const [kit, label] of [
      [t.kit, "Domicile"],
      [t.alt, "Extérieur"],
    ] as const) {
      const one = el("span");
      one.append(kitElement(kit, 60, "10"), label);
      pair.append(one);
    }
    kits.append(el("h3", undefined, "Maillots"), pair);
    page.append(bar, head, lineup, kits);

    if (t.bench.length > 0) {
      const bench = el("div", "box friend-bench");
      const roster = el("div", "club-roster");
      for (const c of t.bench) {
        const row = el("div", "club-choice");
        row.append(
          el("b", undefined, String(c.rating)),
          el("span", "club-choice-name", c.name),
          el("small", undefined, POS_LABEL[c.pos])
        );
        roster.append(row);
      }
      bench.append(el("h3", undefined, "Remplaçants"), roster);
      page.append(bench);
    }
    return page;
  }

  return {
    receive(club, code) {
      const saved = loadFriends(storage);
      if (club.id === saved.me)
        message = {
          text: "C’est le lien de ton propre club : envoie-le à un ami, c’est à lui de l’ouvrir.",
          error: true,
        };
      else if (saved.list.some((f) => f.id === club.id)) keep({ club, code });
      else pending = { club, code };
    },
    reset() {
      pending = null;
      open = null;
      message = null;
    },
    waiting: () => pending !== null,
    news,
    list,
    view,
  };
}
