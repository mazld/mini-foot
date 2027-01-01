/** Révélation de cartes tirées (booster du jour, packs de la boutique) : on les retourne une par une. */
import type { PlayerCard } from "../sim/cards";
import { cardElement } from "./card";
import type { Cue } from "./cues";
import { flipCard, wait } from "./effects";

/**
 * Pose les cartes face cachée dans `host`. Quand toutes sont retournées, `onDone` reçoit la barre
 * d'actions (vide) et le message sous les cartes.
 */
export function revealCards(
  host: HTMLElement,
  drawn: readonly PlayerCard[],
  play: (cue: Cue) => void,
  saved: boolean,
  onDone: (actions: HTMLElement, msg: HTMLElement) => void
): void {
  const grid = document.createElement("div");
  grid.className = "bo-grid reveal";
  const cards = drawn.map((c) => {
    const e = cardElement(c, { faceDown: true });
    e.classList.add("dealt");
    grid.append(e);
    return e;
  });
  const button = (cls: string, text: string): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.textContent = text;
    return b;
  };
  const actions = document.createElement("div");
  actions.className = "bo-bar";
  const next = button("primary", "Retourner la carte");
  const all = button("ghost", "Tout révéler");
  actions.append(next, all);
  const msg = document.createElement("p");
  msg.className = "bo-hint";
  msg.textContent = saved
    ? "Clique sur une carte ou sur « Retourner la carte »"
    : "⚠️ La collection n’a pas pu être enregistrée dans ce navigateur.";
  host.replaceChildren(grid, actions, msg);

  let i = 0;
  let busy = false;
  const flip = async (fast = false): Promise<void> => {
    if (busy || i >= cards.length) return;
    busy = true;
    const e = cards[i]!;
    const c = drawn[i]!;
    i++;
    await flipCard(e, host, c.rarity, play, fast, () => {
      e.classList.remove("face-down");
      e.classList.add("revealed", "turning");
      setTimeout(() => e.classList.remove("turning"), 650);
    });
    await wait(fast ? 90 : 280);
    busy = false;
    if (i >= cards.length) {
      next.remove();
      all.remove();
      onDone(actions, msg);
    }
  };
  cards.forEach((e, k) => {
    e.onclick = () => {
      if (k === i) void flip();
    };
  });
  next.onclick = () => void flip();
  all.onclick = async () => {
    all.disabled = true;
    next.disabled = true;
    while (i < cards.length) {
      while (busy) await wait(30);
      await flip(true);
    }
  };
  void wait(400).then(() => next.focus({ preventScroll: true }));
}
