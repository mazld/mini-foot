/**
 * Onglet « Collection » : le booster du jour (8 cartes, une fois par jour) et l'album des cartes obtenues.
 * Les cartes sont verrouillées (grisées) : on pourra les acheter à l'étape suivante du mode.
 */
import { randomSeed, mulberry32 } from '../core/random';
import { LEAGUE_LABEL, TEAMS, teamById } from '../data/teams';
import { BOOSTER_SIZE, boosterDay, boosterReady, drawBooster, msUntilNextBooster } from '../sim/booster';
import { CATALOG, type PlayerCard, RARITIES, RARITY_LABEL, type Rarity, cardById } from '../sim/cards';
import type { League } from '../sim/types';
import { POS_NAME, cardElement } from './card';
import type { ClubApi } from './club';
import type { Cue } from './cues';
import { byId } from './dom';
import { countryName } from './flags';
import { type CollectionSave, loadCollection, saveCollection } from './storage';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, reducedMotion() ? 0 : ms));
const isRare = (r: Rarity): boolean => r === 'gold' || r === 'legend';

/** « 5 h 12 min 03 s » */
function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h} h ${String(m).padStart(2, '0')} min ${String(s % 60).padStart(2, '0')} s`;
}

type Sort = 'rating' | 'name' | 'team' | 'date';
interface Filters {
  league: League | '';
  team: string;
  nat: string;
  pos: PlayerCard['pos'] | '';
  rarity: Rarity | '';
  sort: Sort;
}

/** Ce que la collection laisse faire de l'extérieur. */
export interface CollectionApi {
  /** Ajoute des cartes à la collection (effectif de départ du club), sans toucher au booster. */
  addCards(cards: readonly PlayerCard[]): void;
}

export function initCollection(play: (cue: Cue) => void, club: ClubApi): CollectionApi {
  const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
  let save: CollectionSave = loadCollection(storage, (id) => !!cardById(id));
  const filters: Filters = { league: '', team: '', nat: '', pos: '', rarity: '', sort: 'rating' };
  let tab: 'booster' | 'album' = 'booster';
  /** Ouverture en cours : on ne redessine pas l'écran du booster pendant l'animation. */
  let opening = false;

  const root = byId('cards');
  const counter = byId('cardsCount');
  const boosterTab = byId('cardsTabBooster');
  const albumTab = byId('cardsTabAlbum');
  const boosterPane = byId('cardsBooster');
  const albumPane = byId('cardsAlbum');

  const owned = (): Set<string> => new Set(Object.keys(save.owned));
  const persist = (): boolean => saveCollection(storage, save);

  boosterTab.onclick = () => setTab('booster');
  albumTab.onclick = () => setTab('album');

  function setTab(t: typeof tab): void {
    tab = t;
    boosterTab.classList.toggle('on', t === 'booster');
    albumTab.classList.toggle('on', t === 'album');
    boosterTab.setAttribute('aria-selected', String(t === 'booster'));
    albumTab.setAttribute('aria-selected', String(t === 'album'));
    boosterPane.hidden = t !== 'booster';
    albumPane.hidden = t !== 'album';
    render();
  }

  function renderCounter(): void {
    const n = Object.keys(save.owned).length;
    counter.textContent = `${n.toLocaleString('fr-FR')} / ${CATALOG.length.toLocaleString('fr-FR')} cartes`;
    const ready = boosterReady(save.lastBooster, new Date()) && n < CATALOG.length;
    boosterTab.classList.toggle('ready', ready);
  }

  function render(): void {
    renderCounter();
    if (tab === 'booster') {
      if (!opening) renderBooster();
    } else renderAlbum();
  }

  // ---------- Booster du jour ----------

  let tick = 0;
  function startCountdown(target: HTMLElement): void {
    clearInterval(tick);
    const update = (): void => {
      const now = new Date();
      if (boosterReady(save.lastBooster, now)) {
        clearInterval(tick);
        if (!root.hidden && tab === 'booster' && !opening) render();
        else renderCounter();
        return;
      }
      target.textContent = countdown(msUntilNextBooster(now));
    };
    update();
    tick = window.setInterval(update, 1000);
  }

  /** Cartes du dernier booster (pour les remontrer jusqu'au suivant, à midi). */
  function todaysCards(): PlayerCard[] {
    if (!save.lastBooster) return [];
    return Object.entries(save.owned)
      .filter(([, at]) => boosterDay(new Date(at)) === save.lastBooster)
      .map(([id]) => cardById(id)!)
      .sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity) || a.rating - b.rating);
  }

  function renderBooster(): void {
    clearInterval(tick);
    const now = new Date();
    const left = CATALOG.length - Object.keys(save.owned).length;
    if (left === 0) {
      boosterPane.replaceChildren(el('p', 'bo-msg', 'Collection complète : tu as toutes les cartes ! 🏆'));
      return;
    }
    if (boosterReady(save.lastBooster, now)) {
      const pack = el('button', 'pack');
      pack.type = 'button';
      pack.setAttribute('aria-label', 'Ouvrir le booster du jour');
      const foil = el('span', 'pack-foil');
      foil.append(el('span', 'pack-logo', '⚽'), el('b', undefined, 'Booster du jour'), el('small', undefined, `${Math.min(BOOSTER_SIZE, left)} cartes`));
      pack.append(foil, el('span', 'pack-tear'));
      pack.onclick = () => void open(pack);
      const hint = el('p', 'bo-hint', 'Clique sur le booster pour l’ouvrir');
      boosterPane.replaceChildren(el('div', 'pack-stage'), hint);
      boosterPane.firstElementChild!.append(pack);
      return;
    }
    // Booster déjà ouvert aujourd'hui : on remontre ses cartes et le temps restant
    const cards = todaysCards();
    const grid = el('div', 'bo-grid');
    for (const c of cards) grid.append(cardElement(c, { inClub: club.has(c.id) }));
    const next = el('div', 'bo-next');
    const time = el('b', 'bo-time');
    next.append(el('span', undefined, 'Prochain booster dans '), time);
    const toAlbum = el('button', 'ghost', 'Voir l’album');
    toAlbum.type = 'button';
    toAlbum.onclick = () => setTab('album');
    const bar = el('div', 'bo-bar');
    bar.append(next, toAlbum);
    boosterPane.replaceChildren(el('p', 'bo-title', cards.length ? 'Ton booster du jour' : 'Booster du jour déjà ouvert'), grid, bar);
    startCountdown(time);
  }

  async function open(pack: HTMLButtonElement): Promise<void> {
    if (opening) return;
    opening = true;
    // Le tirage est enregistré tout de suite : recharger la page ne retire pas un autre booster
    const drawn = drawBooster(mulberry32(randomSeed()), owned());
    const at = Date.now();
    for (const c of drawn) save.owned[c.id] = at;
    save.lastBooster = boosterDay(new Date(at));
    const saved = persist();
    renderCounter();

    play('tear');
    pack.disabled = true;
    pack.classList.add('opening');
    await wait(750);

    const grid = el('div', 'bo-grid reveal');
    const cards = drawn.map((c) => {
      const e = cardElement(c, { faceDown: true });
      e.classList.add('dealt');
      grid.append(e);
      return e;
    });
    const actions = el('div', 'bo-bar');
    const next = el('button', 'primary', 'Retourner la carte');
    next.type = 'button';
    const all = el('button', 'ghost', 'Tout révéler');
    all.type = 'button';
    actions.append(next, all);
    const msg = el('p', 'bo-hint', saved ? 'Clique sur une carte ou sur « Retourner la carte »' : '⚠️ La collection n’a pas pu être enregistrée dans ce navigateur.');
    boosterPane.replaceChildren(grid, actions, msg);

    let i = 0;
    let busy = false;
    const flip = async (fast = false): Promise<void> => {
      if (busy || i >= cards.length) return;
      busy = true;
      const e = cards[i]!;
      const c = drawn[i]!;
      i++;
      if (isRare(c.rarity) && !fast) {
        // Suspense : la carte rare s'illumine avant de se retourner
        e.classList.add('teasing');
        await wait(c.rarity === 'legend' ? 1300 : 800);
      }
      e.classList.remove('face-down', 'teasing');
      e.classList.add('revealed', 'turning');
      setTimeout(() => e.classList.remove('turning'), 650);
      play(isRare(c.rarity) ? 'shine' : 'flip');
      if (c.rarity === 'legend') play('fanfare');
      await wait(fast ? 90 : 280);
      busy = false;
      if (i >= cards.length) done();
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
    const done = (): void => {
      opening = false;
      next.remove();
      all.remove();
      const toAlbum = el('button', 'primary', 'Voir dans l’album');
      toAlbum.type = 'button';
      toAlbum.onclick = () => setTab('album');
      const nextIn = el('div', 'bo-next');
      const time = el('b', 'bo-time');
      nextIn.append(el('span', undefined, 'Prochain booster dans '), time);
      actions.append(toAlbum, nextIn);
      msg.textContent = 'Les cartes rejoignent ta collection. Recrute-les dans ton club avec tes pièces.';
      startCountdown(time);
    };
    await wait(400);
    next.focus({ preventScroll: true });
  }

  // ---------- Album ----------

  const sel = (label: string, options: [string, string][], value: string, onChange: (v: string) => void): HTMLLabelElement => {
    const l = el('label', 'al-filter');
    const s = el('select');
    for (const [v, t] of options) {
      const o = el('option', undefined, t);
      o.value = v;
      s.append(o);
    }
    s.value = value;
    s.onchange = () => onChange(s.value);
    l.append(el('span', undefined, label), s);
    return l;
  };

  const leagueOf = (c: PlayerCard): League => teamById(c.team).league;

  function renderAlbum(): void {
    const mine = Object.keys(save.owned).map((id) => cardById(id)!);
    const head = el('div', 'al-head');
    // Compteurs par rareté
    const counts = el('div', 'al-counts');
    for (const r of RARITIES) {
      const total = CATALOG.filter((c) => c.rarity === r).length;
      const got = mine.filter((c) => c.rarity === r).length;
      const chip = el('span', `al-count r-${r}`);
      chip.append(el('b', undefined, String(got)), el('small', undefined, ` / ${total} ${RARITY_LABEL[r]}`));
      counts.append(chip);
    }
    head.append(counts);

    if (mine.length === 0) {
      const go = el('button', 'primary', 'Ouvrir mon premier booster');
      go.type = 'button';
      go.onclick = () => setTab('booster');
      albumPane.replaceChildren(head, el('p', 'bo-msg', 'Ton album est vide pour l’instant.'), go);
      return;
    }

    const leagues = [...new Set(TEAMS.map((t) => t.league))];
    const teams = TEAMS.filter((t) => !filters.league || t.league === filters.league).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    if (filters.team && !teams.some((t) => t.id === filters.team)) filters.team = '';
    const nats = [...new Set(mine.map((c) => c.nat).filter((n): n is string => !!n))]
      .map((n) => [n, countryName(n)] as [string, string])
      .sort((a, b) => a[1].localeCompare(b[1], 'fr'));
    const set = <K extends keyof Filters>(k: K) => (v: string): void => {
      (filters as Record<K, string>)[k] = v;
      renderAlbum();
    };
    const bar = el('div', 'al-filters');
    bar.append(
      sel('Championnat', [['', 'Tous'], ...leagues.map((l) => [l, LEAGUE_LABEL[l]] as [string, string])], filters.league, set('league')),
      sel('Équipe', [['', 'Toutes'], ...teams.map((t) => [t.id, t.name] as [string, string])], filters.team, set('team')),
      sel('Nationalité', [['', 'Toutes'], ...nats], filters.nat, set('nat')),
      sel('Poste', [['', 'Tous'], ...(['GK', 'DF', 'MF', 'FW'] as const).map((p) => [p, POS_NAME[p]] as [string, string])], filters.pos, set('pos')),
      sel('Rareté', [['', 'Toutes'], ...RARITIES.map((r) => [r, RARITY_LABEL[r]] as [string, string])], filters.rarity, set('rarity')),
      sel('Trier par', [['rating', 'Note'], ['name', 'Nom'], ['team', 'Équipe'], ['date', 'Date d’obtention']], filters.sort, set('sort')),
    );
    head.append(bar);

    const match = (c: PlayerCard): boolean =>
      (!filters.league || leagueOf(c) === filters.league || (filters.league === 'WC' && !!c.nation)) &&
      (!filters.team || c.team === filters.team || c.nation === filters.team) &&
      (!filters.nat || c.nat === filters.nat) &&
      (!filters.pos || c.pos === filters.pos) &&
      (!filters.rarity || c.rarity === filters.rarity);
    const shown = mine.filter(match);
    const name = (c: PlayerCard): string => c.name;
    shown.sort((a, b) => {
      switch (filters.sort) {
        case 'name': return name(a).localeCompare(name(b), 'fr');
        case 'team': return teamById(a.team).name.localeCompare(teamById(b.team).name, 'fr') || b.rating - a.rating;
        case 'date': return save.owned[b.id]! - save.owned[a.id]! || b.rating - a.rating;
        default: return b.rating - a.rating || name(a).localeCompare(name(b), 'fr');
      }
    });
    // Ce qu'il reste à découvrir avec ces filtres (sans montrer les cartes)
    const missing = CATALOG.filter((c) => !save.owned[c.id] && match(c)).length;
    const info = el('p', 'al-info', `${shown.length} carte${shown.length > 1 ? 's' : ''} · encore ${missing.toLocaleString('fr-FR')} à découvrir${filters.league || filters.team || filters.nat || filters.pos || filters.rarity ? ' avec ces filtres' : ''}`);

    const grid = el('div', 'al-grid');
    for (const c of shown) {
      const e = cardElement(c, { inClub: club.has(c.id) });
      e.tabIndex = 0;
      e.setAttribute('role', 'button');
      e.onclick = () => zoom(c);
      e.onkeydown = (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          zoom(c);
        }
      };
      grid.append(e);
    }
    albumPane.replaceChildren(head, info, grid);
  }

  /** Carte agrandie, inclinable, par-dessus l'album. */
  function zoom(c: PlayerCard): void {
    const layer = el('div', 'card-zoom');
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-label', c.name);
    const card = cardElement(c, { inClub: club.has(c.id) });
    const close = (): void => {
      layer.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    const got = new Date(save.owned[c.id] ?? Date.now()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    const team = teamById(c.team);
    const caption = el('div', 'cz-caption');
    caption.append(
      el('b', undefined, c.name),
      el('span', undefined, `${POS_NAME[c.pos]} · ${team.name}${c.nation ? ` · ${teamById(c.nation).name}` : ''}`),
      el('small', undefined, `Obtenue le ${got} · ${c.price.toLocaleString('fr-FR')} pièces`),
    );
    const btn = el('button', 'ghost', 'Fermer');
    btn.type = 'button';
    btn.onclick = close;
    layer.onclick = (e) => {
      if (e.target === layer) close();
    };
    const actions = el('div', 'cz-actions');
    if (club.has(c.id)) actions.append(el('span', 'cz-in-club', '✓ Dans ton club'));
    else if (save.owned[c.id] !== undefined) {
      // Recruter : il faut un club et assez de pièces
      const hire = el('button', 'primary', `Recruter pour ${c.price.toLocaleString('fr-FR')} 🪙`);
      hire.type = 'button';
      const missing = !club.exists() ? 'Fonde ton club (onglet Club) pour recruter.' : club.coins() < c.price ? `Il te manque ${(c.price - club.coins()).toLocaleString('fr-FR')} pièces.` : '';
      hire.disabled = missing !== '';
      hire.onclick = () => {
        if (!club.recruit(c)) return;
        play('shine');
        close();
        zoom(c);
      };
      actions.append(hire);
      if (missing) actions.append(el('small', 'cz-missing', missing));
    }
    actions.append(btn);
    layer.append(card, caption, actions);
    document.body.append(layer);
    document.addEventListener('keydown', onKey);
    btn.focus({ preventScroll: true });
  }

  /** Appelé quand l'onglet s'affiche : le jour a pu changer depuis. */
  root.addEventListener('cards:show', () => render());
  // Une autre fenêtre a ouvert le booster : on relit la sauvegarde
  window.addEventListener('storage', (e) => {
    if (e.key !== null && !e.key.includes('collection')) return;
    save = loadCollection(storage, (id) => !!cardById(id));
    if (!opening) render();
  });
  club.onChange(() => {
    if (!opening) render();
  });
  setTab('booster');

  return {
    addCards(cards) {
      const at = Date.now();
      for (const c of cards) save.owned[c.id] ??= at;
      persist();
      if (!opening) render();
    },
  };
}
