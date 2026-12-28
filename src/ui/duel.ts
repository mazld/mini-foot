/**
 * « Défier un ami » : envoyer son équipe par un lien, relever le défi reçu, revoir les matchs joués.
 * Pas de serveur : tout tient dans le lien. Un match entre amis ne rapporte pas de pièces.
 */
import { randomSeed } from '../core/random';
import type { ClubSave } from '../sim/club';
import { type Duel, type DuelTeam, acceptDuel, checkDuel, duelOptions, inviteCode, readCode } from '../sim/duel';
import { loadDuels, saveDuels } from './storage';
import { kitElement } from './visuals';

/** Un match entre amis à montrer à l'écran. */
export interface DuelMatch {
  choice: ReturnType<typeof duelOptions>;
  /** Le match a été regardé jusqu'au bout : affiche le résultat, et de quoi l'envoyer. */
  onEnd(host: HTMLElement): void;
}

export interface DuelPanel {
  /** Lien ouvert ou code collé. */
  receive(text: string): void;
  /** Un défi ou un match reçu attend une réponse. */
  waiting(): boolean;
  /** Le bloc à placer dans l'écran du club ; null : club pas encore fondé. */
  element(save: ClubSave | null): HTMLElement | null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const button = (cls: string, text: string, onClick: () => void): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.onclick = onClick;
  return b;
};

const linkOf = (code: string): string => `${location.origin}${location.pathname}#defi=${code}`;
const ERRORS = {
  invalid: 'Ce lien ou ce code est incomplet ou abîmé. Recopie-le en entier.',
  version: 'Vos deux jeux n’ont pas la même version. Fermez-le et rouvrez-le chacun, puis refaites un défi.',
} as const;

/** Partage du téléphone si possible, sinon copie ; à défaut, le lien s'affiche pour être copié à la main. */
async function share(text: string, code: string, feedback: HTMLElement): Promise<void> {
  const url = linkOf(code);
  const touch = matchMedia('(pointer: coarse)').matches;
  try {
    if (touch && navigator.share) {
      await navigator.share({ text, url });
      feedback.textContent = 'Lien partagé.';
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    feedback.textContent = 'Lien copié : colle-le dans un message à ton ami.';
  } catch (e) {
    // Partage annulé : rien à dire
    if (e instanceof DOMException && e.name === 'AbortError') return;
    const field = el('input', 'duel-input');
    field.readOnly = true;
    field.value = url;
    field.setAttribute('aria-label', 'Lien à copier');
    field.onfocus = () => field.select();
    feedback.replaceChildren('Copie ce lien et envoie-le à ton ami :', field);
    field.focus();
  }
}

export function initDuel(play: (m: DuelMatch) => void, refresh: () => void): DuelPanel {
  const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
  /** Défi reçu, en attente de réponse. */
  let pending: { team: DuelTeam; nonce: number } | null = null;
  /** Match reçu, pas encore regardé. */
  let incoming: { duel: Duel; code: string } | null = null;
  let message = '';

  /** Garde le match dans la liste, pour le revoir ou renvoyer son lien. */
  function remember(code: string): void {
    const d = loadDuels(storage);
    saveDuels(storage, { ...d, matches: [code, ...d.matches.filter((c) => c !== code)].slice(0, 10) });
  }

  function watch(duel: Duel, code: string): void {
    remember(code);
    play({
      choice: duelOptions(duel),
      onEnd(host) {
        const [x, y] = duel.score;
        const result = x === y ? `Match nul ${x}–${y} entre ${duel.a.name} et ${duel.b.name}` : `${x > y ? duel.a.name : duel.b.name} gagne ${Math.max(x, y)}–${Math.min(x, y)}`;
        host.replaceChildren(el('span', undefined, result), sendMatch(duel, code));
      },
    });
    refresh();
  }

  /** Bouton pour envoyer le match, et son message de retour. */
  function sendMatch(duel: Duel, code: string): HTMLElement {
    const box = el('span', 'duel-send');
    const feedback = el('small', 'duel-feedback');
    feedback.setAttribute('role', 'status');
    box.append(button('', '📤 Envoyer le match', () => void share(`Notre match de Mini Foot, ${duel.a.name} contre ${duel.b.name} :`, code, feedback)), feedback);
    return box;
  }

  function receive(text: string): void {
    const read = readCode(text);
    pending = null;
    incoming = null;
    message = '';
    if (read.kind === 'error') message = ERRORS[read.reason];
    else if (read.kind === 'invite') {
      if (loadDuels(storage).sent.includes(read.nonce)) message = 'C’est ton propre défi : envoie ce lien à un ami, c’est à lui de l’ouvrir.';
      else pending = read;
    } else if (!checkDuel(read.duel)) message = ERRORS.version;
    else incoming = { duel: read.duel, code: /#defi=([\w-]+)/.exec(text)?.[1] ?? text.trim() };
    refresh();
  }

  function banner(kit: DuelTeam['kit'], title: string, text: string, ...actions: HTMLElement[]): HTMLElement {
    const box = el('div', 'duel-banner');
    const words = el('div', 'duel-words');
    words.append(el('b', undefined, title), el('span', undefined, text));
    const bar = el('div', 'duel-actions');
    bar.append(...actions);
    box.append(kitElement(kit, 40, '10'), words, bar);
    return box;
  }

  function news(save: ClubSave | null): HTMLElement[] {
    const later = (): HTMLButtonElement => button('ghost', 'Ignorer', () => {
      pending = null;
      incoming = null;
      refresh();
    });
    if (pending) {
      const invite = pending;
      if (!save) return [banner(invite.team.kit, `${invite.team.name} te défie !`, 'Fonde ton club pour relever le défi.')];
      return [banner(invite.team.kit, `${invite.team.name} te défie !`, 'Vérifie ta composition, puis joue le match avec ton équipe actuelle.', button('primary', 'Relever le défi', () => {
        const { duel, code } = acceptDuel(invite, save);
        pending = null;
        watch(duel, code);
      }), later())];
    }
    if (incoming) {
      const { duel, code } = incoming;
      return [banner(duel.b.kit, `${duel.b.name} contre ${duel.a.name}`, 'Le défi est relevé : regarde le match.', button('primary', 'Voir le match', () => {
        incoming = null;
        watch(duel, code);
      }), later())];
    }
    return [];
  }

  function element(save: ClubSave | null): HTMLElement | null {
    const notes = news(save);
    if (message) {
      const m = el('p', 'duel-error', message);
      m.setAttribute('role', 'alert');
      notes.push(m);
    }
    if (!save) {
      if (notes.length === 0) return null;
      const only = el('div', 'box club-duel');
      only.append(...notes);
      return only;
    }
    const box = el('div', 'box club-duel');
    const feedback = el('p', 'duel-feedback');
    feedback.setAttribute('role', 'status');
    box.append(
      el('h3', undefined, 'Défier un ami'),
      ...notes,
      el('p', 'club-hint', 'Envoie ton équipe par un lien. Ton ami joue le match avec la sienne, puis te renvoie le lien du match : vous voyez exactement le même. Pas de pièces à gagner.'),
      button('primary', '⚔️ Envoyer un défi', () => {
        const nonce = randomSeed();
        const d = loadDuels(storage);
        saveDuels(storage, { ...d, sent: [nonce, ...d.sent].slice(0, 30) });
        void share(`${save.name} te défie à Mini Foot !`, inviteCode(save, nonce), feedback);
      }),
      feedback,
    );

    const form = el('form', 'duel-form');
    const input = el('input', 'duel-input');
    Object.assign(input, { type: 'text', placeholder: 'Colle ici le lien reçu', autocomplete: 'off' });
    input.setAttribute('aria-label', 'Lien ou code reçu');
    input.dataset.focus = 'duel:input';
    const ok = el('button', undefined, 'Ouvrir');
    ok.type = 'submit';
    form.append(input, ok);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (input.value.trim()) receive(input.value);
    };
    box.append(form);

    const list = el('div', 'duel-list');
    for (const code of loadDuels(storage).matches) {
      const read = readCode(code);
      if (read.kind !== 'match') continue;
      const { duel } = read;
      const row = el('div', 'duel-row');
      row.append(
        el('span', 'duel-names', `${duel.a.name} ${duel.score[0]}–${duel.score[1]} ${duel.b.name}`),
        button('', 'Revoir', () => {
          if (checkDuel(duel)) return watch(duel, code);
          message = 'Le jeu a changé depuis ce match : il ne peut plus être rejoué à l’identique.';
          refresh();
        }),
        sendMatch(duel, code),
      );
      list.append(row);
    }
    if (list.childElementCount > 0) box.append(el('span', 'opt-label', 'Derniers matchs entre amis'), list);
    return box;
  }

  return { receive, waiting: () => pending !== null || incoming !== null, element };
}
