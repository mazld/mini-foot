/**
 * Section « Amis » : la liste d'amis (friends.ts) et « Défier un ami » : envoyer son équipe par un lien,
 * relever le défi reçu, revoir les matchs joués.
 * Pas de serveur : tout tient dans le lien. Un match entre amis ne rapporte pas de pièces.
 */
import { randomSeed } from "../core/random";
import type { ClubSave } from "../sim/club";
import {
  type Duel,
  type DuelTeam,
  acceptDuel,
  checkDuel,
  codeIn,
  duelOptions,
  inviteCode,
  readCode,
} from "../sim/duel";
import { initFriends } from "./friends";
import { banner, button, el, linkOf, share } from "./share";
import { loadDuels, saveDuels } from "./storage";
import { kitElement } from "./visuals";

/** Un match entre amis à montrer à l'écran. */
export interface DuelMatch {
  choice: ReturnType<typeof duelOptions>;
  /** Le match a été regardé jusqu'au bout : affiche le résultat, et de quoi l'envoyer. */
  onEnd(host: HTMLElement): void;
}

export interface DuelPanel {
  /** Lien ouvert ou code collé. */
  receive(text: string): void;
  /** Un défi, un match ou un ami reçu attend une réponse. */
  waiting(): boolean;
  /** Le bloc à placer dans l'écran du club ; null : club pas encore fondé. */
  element(save: ClubSave | null): HTMLElement | null;
}

const ERRORS = {
  invalid: "Ce lien ou ce code est incomplet ou abîmé. Recopie-le en entier.",
  version:
    "Vos deux jeux n’ont pas la même version. Fermez-le et rouvrez-le chacun, puis refaites un défi.",
} as const;

export function initDuel(
  play: (m: DuelMatch) => void,
  refresh: () => void
): DuelPanel {
  const storage =
    typeof localStorage === "undefined" ? undefined : localStorage;
  /** Défi reçu, en attente de réponse. */
  let pending: { team: DuelTeam; nonce: number } | null = null;
  /** Match reçu, pas encore regardé. */
  let incoming: { duel: Duel; code: string } | null = null;
  let message = "";
  const friends = initFriends(storage, refresh);

  /** Garde le match dans la liste, pour le revoir ou renvoyer son lien. */
  function remember(code: string): void {
    const d = loadDuels(storage);
    saveDuels(storage, {
      ...d,
      matches: [code, ...d.matches.filter((c) => c !== code)].slice(0, 10),
    });
  }

  function watch(duel: Duel, code: string): void {
    remember(code);
    play({
      choice: duelOptions(duel),
      onEnd(host) {
        const [x, y] = duel.score;
        const result =
          x === y
            ? `Match nul ${x}–${y} entre ${duel.a.name} et ${duel.b.name}`
            : `${x > y ? duel.a.name : duel.b.name} gagne ${Math.max(x, y)}–${Math.min(x, y)}`;
        host.replaceChildren(
          el("span", undefined, result),
          sendMatch(duel, code)
        );
      },
    });
    refresh();
  }

  /** Bouton pour envoyer le match, et son message de retour. */
  function sendMatch(duel: Duel, code: string): HTMLElement {
    const box = el("span", "duel-send");
    const feedback = el("small", "duel-feedback");
    feedback.setAttribute("role", "status");
    box.append(
      button(
        "",
        "📤 Envoyer le match",
        () =>
          void share(
            `Notre match de Mini Foot, ${duel.a.name} contre ${duel.b.name} :`,
            linkOf("defi", code),
            feedback
          )
      ),
      feedback
    );
    return box;
  }

  function receive(text: string): void {
    const read = readCode(text);
    pending = null;
    incoming = null;
    message = "";
    friends.reset();
    if (read.kind === "friend") friends.receive(read.club, codeIn(text));
    else if (read.kind === "error") message = ERRORS[read.reason];
    else if (read.kind === "invite") {
      if (loadDuels(storage).sent.includes(read.nonce))
        message =
          "C’est ton propre défi : envoie ce lien à un ami, c’est à lui de l’ouvrir.";
      else pending = read;
    } else if (!checkDuel(read.duel)) message = ERRORS.version;
    else incoming = { duel: read.duel, code: codeIn(text) };
    refresh();
  }

  function news(save: ClubSave | null): HTMLElement[] {
    const later = (): HTMLButtonElement =>
      button("ghost", "Ignorer", () => {
        pending = null;
        incoming = null;
        refresh();
      });
    if (pending) {
      const invite = pending;
      if (!save)
        return [
          banner(
            kitElement(invite.team.kit, 40, "10"),
            `${invite.team.name} te défie !`,
            "Fonde ton club pour relever le défi."
          ),
        ];
      return [
        banner(
          kitElement(invite.team.kit, 40, "10"),
          `${invite.team.name} te défie !`,
          "Vérifie ta composition, puis joue le match avec ton équipe actuelle.",
          button("primary", "Relever le défi", () => {
            const { duel, code } = acceptDuel(invite, save);
            pending = null;
            watch(duel, code);
          }),
          later()
        ),
      ];
    }
    if (incoming) {
      const { duel, code } = incoming;
      return [
        banner(
          kitElement(duel.b.kit, 40, "10"),
          `${duel.b.name} contre ${duel.a.name}`,
          "Le défi est relevé : regarde le match.",
          button("primary", "Voir le match", () => {
            incoming = null;
            watch(duel, code);
          }),
          later()
        ),
      ];
    }
    return [];
  }

  function element(save: ClubSave | null): HTMLElement | null {
    const open = friends.view(save);
    if (open) return open;
    const notes = [...news(save), ...friends.news(save)];
    if (message) {
      const m = el("p", "duel-error", message);
      m.setAttribute("role", "alert");
      notes.push(m);
    }
    if (!save) {
      if (notes.length === 0) return null;
      const only = el("div", "box club-duel");
      only.append(...notes);
      return only;
    }
    const page = el("div", "club-friends");
    if (notes.length > 0) {
      const top = el("div", "box club-news");
      top.append(...notes);
      page.append(top);
    }
    const box = el("div", "box club-duel");
    const feedback = el("p", "duel-feedback");
    feedback.setAttribute("role", "status");
    box.append(
      el("h3", undefined, "Défier un ami"),
      el(
        "p",
        "club-hint",
        "Envoie ton équipe par un lien. Ton ami joue le match avec la sienne, puis te renvoie le lien du match : vous voyez exactement le même. Pas de pièces à gagner."
      ),
      button("primary", "⚔️ Envoyer un défi", () => {
        const nonce = randomSeed();
        const d = loadDuels(storage);
        saveDuels(storage, { ...d, sent: [nonce, ...d.sent].slice(0, 30) });
        void share(
          `${save.name} te défie à Mini Foot !`,
          linkOf("defi", inviteCode(save, nonce)),
          feedback
        );
      }),
      feedback
    );

    const form = el("form", "duel-form");
    const input = el("input", "duel-input");
    Object.assign(input, {
      type: "text",
      placeholder: "Colle ici le lien reçu",
      autocomplete: "off",
    });
    input.setAttribute("aria-label", "Lien ou code reçu");
    input.dataset.focus = "duel:input";
    const ok = el("button", undefined, "Ouvrir");
    ok.type = "submit";
    form.append(input, ok);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (input.value.trim()) receive(input.value);
    };
    const paste = el("div", "box club-paste");
    paste.append(
      el("h3", undefined, "Lien reçu"),
      el(
        "p",
        "club-hint",
        "Un lien d’ami ou de défi s’ouvre tout seul. S’il s’ouvre dans le navigateur au lieu du jeu installé, copie-le et colle-le ici."
      ),
      form
    );

    const list = el("div", "duel-list");
    for (const code of loadDuels(storage).matches) {
      const read = readCode(code);
      if (read.kind !== "match") continue;
      const { duel } = read;
      const row = el("div", "duel-row");
      row.append(
        el(
          "span",
          "duel-names",
          `${duel.a.name} ${duel.score[0]}–${duel.score[1]} ${duel.b.name}`
        ),
        button("", "Revoir", () => {
          if (checkDuel(duel)) return watch(duel, code);
          message =
            "Le jeu a changé depuis ce match : il ne peut plus être rejoué à l’identique.";
          refresh();
        }),
        sendMatch(duel, code)
      );
      list.append(row);
    }
    if (list.childElementCount > 0)
      box.append(el("span", "opt-label", "Derniers matchs entre amis"), list);
    page.append(friends.list(save), box, paste);
    return page;
  }

  return {
    receive,
    waiting: () => pending !== null || incoming !== null || friends.waiting(),
    element,
  };
}
