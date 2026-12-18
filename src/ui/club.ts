/**
 * Écran « Club » : fonder son club, défier les équipes de sa division, voir son effectif.
 * Les pièces du club sont affichées dans l'en-tête ; la collection s'en sert pour recruter.
 */
import { mulberry32, randomSeed } from '../core/random';
import type { Lineup } from '../data/squads';
import { type PlayerCard, cardById } from '../sim/cards';
import {
  CLUB_KITS,
  CLUB_PLAYERS,
  type ClubSave,
  DIVISIONS,
  DIVISION_NAMES,
  type MatchResult,
  PROMOTION_WINS,
  clubLineup,
  clubTeam,
  newClub,
  recordResult,
  recruit as recruitCard,
  reward,
  squadCards,
  teamLevel,
} from '../sim/club';
import type { TeamDef } from '../sim/types';
import { cardElement } from './card';
import { byId } from './dom';
import { loadClub, saveClub } from './storage';
import { badgeElement, crestImg, kitElement } from './visuals';

/** Un match du club à jouer : l'adversaire, sa division, et de quoi lancer le match. */
export interface ClubMatch {
  opponent: TeamDef;
  division: number;
  choice: { teamA: TeamDef; teamB: TeamDef; playersPerTeam: number; home: 0; allowDraw: true; lineupA: Lineup };
}

export interface ClubApi {
  exists(): boolean;
  has(cardId: string): boolean;
  coins(): number;
  /** Recrute la carte ; faux si refusé (pas de club, pièces, déjà au club). */
  recruit(c: PlayerCard): boolean;
  /** Crédite le match terminé ; renvoie le texte à afficher (« Victoire · +60 🪙 », montée comprise). */
  finish(m: ClubMatch, r: MatchResult): string;
  /** Prévient quand le club change (pièces, effectif), pour redessiner l'album. */
  onChange(fn: () => void): void;
}

const RESULT_LABEL: Record<MatchResult, string> = { win: 'Victoire', draw: 'Match nul', loss: 'Défaite' };
const KIT_NAMES = ['Bleu', 'Rouge', 'Vert', 'Jaune', 'Noir', 'Blanc'];
const POS_GROUP = { GK: 'Gardiens', DF: 'Défenseurs', MF: 'Milieux', FW: 'Attaquants' } as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const coinsText = (n: number): string => `${n.toLocaleString('fr-FR')} 🪙`;

export function initClub(play: (m: ClubMatch) => void, onFounded: (cards: PlayerCard[]) => void): ClubApi {
  const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
  const known = (id: string): boolean => !!cardById(id);
  let save: ClubSave | null = loadClub(storage, known);
  const listeners: (() => void)[] = [];
  const root = byId('clubRoot');
  const coins = byId('coins');
  /** Message affiché une fois, juste après la création du club. */
  let welcome = false;

  function commit(next: ClubSave): void {
    save = next;
    saveClub(storage, next);
    render();
    for (const fn of listeners) fn();
  }

  function renderCoins(): void {
    coins.hidden = !save;
    if (save) coins.querySelector('b')!.textContent = save.coins.toLocaleString('fr-FR');
  }

  function render(): void {
    renderCoins();
    if (!save) renderFounding();
    else renderClub(save);
  }

  // ---------- Création ----------

  function renderFounding(): void {
    const box = el('div', 'box club-found');
    box.append(
      el('h3', undefined, 'Fonde ton club'),
      el('p', 'club-intro', 'Tu reçois 13 joueurs modestes et 200 pièces. Gagne des matchs pour remporter des pièces, recrute les joueurs de ta collection et grimpe les divisions jusqu’à l’Élite.'),
    );
    const name = el('input', 'club-name-input');
    Object.assign(name, { type: 'text', maxLength: 24, placeholder: 'Nom du club', value: 'Mon club' });
    name.setAttribute('aria-label', 'Nom du club');
    let kit = 0;
    const kits = el('div', 'club-kits');
    kits.setAttribute('role', 'radiogroup');
    kits.setAttribute('aria-label', 'Maillot');
    const kitButtons = CLUB_KITS.map((k, i) => {
      const b = el('button', 'club-kit');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.title = KIT_NAMES[i]!;
      b.append(kitElement(k, 30, '1'));
      b.onclick = () => {
        kit = i;
        kitButtons.forEach((x, j) => x.setAttribute('aria-checked', String(j === i)));
      };
      b.setAttribute('aria-checked', String(i === 0));
      return b;
    });
    kits.append(...kitButtons);
    const go = el('button', 'primary', 'Fonder le club');
    go.type = 'button';
    go.onclick = () => {
      const { save: fresh, starters } = newClub(name.value, kit, mulberry32(randomSeed()));
      onFounded(starters);
      welcome = true;
      commit(fresh);
    };
    const form = el('div', 'club-form');
    form.append(el('label', 'opt-label', 'Nom'), name, el('span', 'opt-label', 'Maillot'), kits, go);
    box.append(form);
    root.replaceChildren(box);
  }

  // ---------- Club ----------

  function renderClub(s: ClubSave): void {
    const team = clubTeam(s);
    const cards = squadCards(s);
    const lineup = clubLineup(cards, CLUB_PLAYERS);
    const starterNames = new Set(lineup.starters.map((p) => p.name));

    // En-tête : écusson, nom, division et progression
    const head = el('div', 'box club-head');
    const nameBtn = el('button', 'club-name', s.name);
    nameBtn.type = 'button';
    nameBtn.title = 'Renommer le club';
    nameBtn.onclick = () => {
      const next = window.prompt('Nom du club', s.name)?.trim().slice(0, 24);
      if (next) commit({ ...s, name: next });
    };
    const top = s.division >= DIVISION_NAMES.length - 1;
    const progress = el('div', 'club-progress');
    const bar = el('div', 'club-bar');
    const fill = el('i');
    fill.style.width = `${top ? 100 : (s.wins / PROMOTION_WINS) * 100}%`;
    bar.append(fill);
    progress.append(bar, el('small', undefined, top ? 'Tu joues dans l’élite' : `${s.wins} / ${PROMOTION_WINS} victoires vers la montée`));
    const info = el('div', 'club-info');
    info.append(nameBtn, el('span', 'club-div', DIVISION_NAMES[s.division]!), progress);
    head.append(badgeElement(team, 46), info, el('b', 'club-coins', coinsText(s.coins)));

    const parts: HTMLElement[] = [head];
    if (welcome) {
      welcome = false;
      parts.push(el('p', 'club-welcome', 'Ton club est fondé ! Voici ton effectif de départ ; ces joueurs rejoignent aussi ta collection.'));
    }

    // Adversaires de la division
    const opp = el('div', 'box club-opponents');
    const [w, d, l] = (['win', 'draw', 'loss'] as const).map((r) => reward(s.division, r));
    opp.append(el('h3', undefined, `Adversaires · ${DIVISION_NAMES[s.division]}`), el('p', 'club-gains', `Victoire +${w} · nul +${d} · défaite +${l} 🪙`));
    const list = el('div', 'club-list');
    for (const t of [...DIVISIONS[s.division]!].sort((a, b) => teamLevel(a) - teamLevel(b) || a.name.localeCompare(b.name, 'fr'))) {
      const row = el('div', 'club-opp');
      const go = el('button', 'club-play', 'Jouer');
      go.type = 'button';
      go.title = `Jouer contre ${t.name}`;
      go.onclick = () => play({ opponent: t, division: s.division, choice: { teamA: team, teamB: t, playersPerTeam: CLUB_PLAYERS, home: 0, allowDraw: true, lineupA: lineup } });
      row.append(crestImg(t, 22), el('span', 'club-opp-name', t.name), el('small', 'club-opp-level', `niv. ${teamLevel(t).toFixed(1)}`), go);
      list.append(row);
    }
    opp.append(list);
    parts.push(opp);

    // Effectif : par poste, titulaires d'abord
    const squad = el('div', 'box club-squad');
    squad.append(el('h3', undefined, `Effectif · ${cards.length} joueurs`), el('p', 'club-hint', `Les ${CLUB_PLAYERS} mieux notés à chaque poste sont titulaires. Recrute dans l’album de ta collection.`));
    for (const pos of ['GK', 'DF', 'MF', 'FW'] as const) {
      const group = cards.filter((c) => c.pos === pos).sort((a, b) => Number(starterNames.has(b.name)) - Number(starterNames.has(a.name)) || b.rating - a.rating);
      if (group.length === 0) continue;
      const grid = el('div', 'club-grid');
      for (const c of group) {
        const cell = el('div', 'club-cell');
        cell.append(cardElement(c, { inClub: true, tilt: false }));
        if (starterNames.has(c.name)) cell.append(el('small', 'club-starter', 'Titulaire'));
        grid.append(cell);
      }
      squad.append(el('span', 'opt-label', POS_GROUP[pos]), grid);
    }
    parts.push(squad);
    root.replaceChildren(...parts);
  }

  // Une autre fenêtre a modifié le club : on relit la sauvegarde
  window.addEventListener('storage', (e) => {
    if (e.key !== null && !e.key.includes('club')) return;
    save = loadClub(storage, known);
    render();
    for (const fn of listeners) fn();
  });

  render();

  return {
    exists: () => save !== null,
    has: (id) => !!save?.squad.includes(id),
    coins: () => save?.coins ?? 0,
    recruit(c) {
      const next = save && recruitCard(save, c);
      if (!next) return false;
      commit(next);
      return true;
    },
    finish(m, r) {
      if (!save) return '';
      const { save: next, gain, promoted } = recordResult(save, r, m.division);
      commit(next);
      return `${RESULT_LABEL[r]} · +${gain} 🪙${promoted ? ` · Montée en ${DIVISION_NAMES[next.division]} !` : ''}`;
    },
    onChange: (fn) => void listeners.push(fn),
  };
}
