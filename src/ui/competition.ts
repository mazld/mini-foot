import { LEAGUE_LABEL, TEAMS, teamById } from '../data/teams';
import { randomSeed } from '../core/random';
import {
  type Competition,
  type CompetitionConfig,
  FORMAT_LABEL,
  type Fixture,
  type Format,
  type MatchResult,
  champion,
  createCompetition,
  cupRoundName,
  estimateMatchMs,
  fixtures,
  goalDiff,
  playedCount,
  recordResult,
  standings,
  summary,
  topScorers,
  totalMatches,
} from '../sim/competition';
import type { WorkerReply } from '../sim/competition.worker';
import { HIGHLIGHT_LABEL, bestMatches } from '../sim/highlights';
import { minuteLabel } from '../sim/match';
import type { League, TeamDef } from '../sim/types';
import { byId } from './dom';
import { flagElement } from './flags';
import { MatchPool, poolSize } from './pool';
import { type CupSettings, PLAYER_CHOICES, loadCup, saveCup } from './storage';
import { crestImg } from './visuals';

/** Ce qu'il faut pour revoir un match de la compétition à l'écran. */
export interface WatchChoice {
  teamA: TeamDef;
  teamB: TeamDef;
  playersPerTeam: number;
  home: 0;
  seed: number;
  allowDraw: boolean;
}

const LEAGUES: readonly League[] = ['L1', 'L2', 'PL', 'LL', 'BL', 'LP', 'EK', 'WC'];
const LEAGUE_FLAG: Record<League, string> = { L1: 'fr', L2: 'fr', PL: 'gb-eng', LL: 'es', BL: 'de', LP: 'pt', EK: 'pl', WC: 'un' };
const FORMATS: readonly Format[] = ['league2', 'league', 'cup'];
const FORMAT_SHORT: Record<Format, string> = { league2: 'Championnat aller-retour', league: 'Championnat aller simple', cup: 'Coupe' };

const leagueTeams = (l: League): string[] => TEAMS.filter((t) => t.league === l).map((t) => t.id);
const known = (id: string): boolean => TEAMS.some((t) => t.id === id);

/** Championnat dont la sélection est exactement composée, s'il y en a un. */
function presetOf(teams: readonly string[]): League | 'all' | null {
  const set = new Set(teams);
  if (set.size === TEAMS.length) return 'all';
  for (const l of LEAGUES) {
    const ids = leagueTeams(l);
    if (ids.length === set.size && ids.every((id) => set.has(id))) return l;
  }
  return null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** « 12 s », « 3 min 20 ». */
export function formatDuration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r === 0 || m >= 10 ? `${m} min` : `${m} min ${String(r).padStart(2, '0')}`;
}

/** Boutons à choix unique. */
function segmented<T>(host: HTMLElement, options: readonly (readonly [T, string])[], current: T, onPick: (v: T) => void): void {
  host.replaceChildren();
  host.setAttribute('role', 'radiogroup');
  for (const [v, label] of options) {
    const b = el('button', 'seg', label);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(v === current));
    b.onclick = () => {
      for (const x of host.children) x.setAttribute('aria-checked', 'false');
      b.setAttribute('aria-checked', 'true');
      onPick(v);
    };
    host.append(b);
  }
}

/** Branche l'écran « Compétition » ; `onWatch` lance l'affichage d'un match déjà simulé. */
export function initCompetition(onWatch: (choice: WatchChoice) => void): void {
  const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
  const s: CupSettings = loadCup(storage, known, leagueTeams('L1'));
  const selected = new Set(s.teams);
  const save = (): void => {
    s.teams = TEAMS.filter((t) => selected.has(t.id)).map((t) => t.id);
    saveCup(storage, s);
  };

  // ----------------------------------------------------------------
  // Organisation : clubs engagés, format, réglages
  // ----------------------------------------------------------------
  const presetHost = byId('cupPresets');
  const teamsHost = byId('cupTeams');
  const chips = new Map<string, HTMLButtonElement>();

  const refreshSelection = (): void => {
    const preset = presetOf([...selected]);
    for (const b of presetHost.querySelectorAll<HTMLButtonElement>('button')) b.classList.toggle('on', b.dataset.preset === (preset ?? 'custom'));
    for (const [id, chip] of chips) chip.setAttribute('aria-pressed', String(selected.has(id)));
    for (const head of teamsHost.querySelectorAll<HTMLElement>('.cup-league')) {
      const ids = leagueTeams(head.dataset.league as League);
      const n = ids.filter((id) => selected.has(id)).length;
      head.querySelector('.cup-league-count')!.textContent = `${n}/${ids.length}`;
    }
    const n = selected.size;
    const total = totalMatches({ teams: [...selected], format: s.format });
    const time = (total * estimateMatchMs(s.players)) / poolSize();
    byId('cupEstimate').textContent =
      n < 2 ? 'Choisissez au moins 2 équipes' : `${n} équipes · ${total} matchs · ≈ ${formatDuration(time)} de calcul`;
    byId<HTMLButtonElement>('cupStartBtn').disabled = n < 2;
    save();
  };

  const presetButton = (key: string, label: string, flag: string | null, ids: () => string[]): HTMLButtonElement => {
    const b = el('button', 'cup-preset');
    b.type = 'button';
    b.dataset.preset = key;
    if (flag) b.append(flagElement(flag, 12));
    b.append(el('span', undefined, label));
    b.onclick = () => {
      selected.clear();
      for (const id of ids()) selected.add(id);
      refreshSelection();
    };
    return b;
  };
  presetHost.replaceChildren(
    ...LEAGUES.map((l) => presetButton(l, LEAGUE_LABEL[l], LEAGUE_FLAG[l], () => leagueTeams(l))),
    presetButton('all', `Toutes les équipes (${TEAMS.length})`, null, () => TEAMS.map((t) => t.id)),
    presetButton('custom', 'Vider la sélection', null, () => []),
  );
  // « Sur mesure » s'allume dès que la sélection ne correspond à aucun championnat
  presetHost.lastElementChild!.textContent = '';
  presetHost.lastElementChild!.append(el('span', undefined, '✎ Sur mesure'));
  presetHost.lastElementChild!.setAttribute('title', 'Vider la sélection pour choisir ses équipes une à une');

  for (const l of LEAGUES) {
    const group = el('div', 'cup-group');
    const head = el('div', 'cup-league');
    head.dataset.league = l;
    const toggle = el('button', 'cup-league-toggle', 'Tout / rien');
    toggle.type = 'button';
    toggle.onclick = () => {
      const ids = leagueTeams(l);
      const all = ids.every((id) => selected.has(id));
      for (const id of ids) all ? selected.delete(id) : selected.add(id);
      refreshSelection();
    };
    head.append(flagElement(LEAGUE_FLAG[l], 11), el('b', undefined, LEAGUE_LABEL[l]), el('small', 'cup-league-count'), toggle);
    const list = el('div', 'cup-chips');
    for (const t of TEAMS.filter((x) => x.league === l)) {
      const chip = el('button', 'cup-chip');
      chip.type = 'button';
      chip.title = t.name;
      chip.append(crestImg(t, 16), el('span', undefined, t.name));
      chip.onclick = () => {
        selected.has(t.id) ? selected.delete(t.id) : selected.add(t.id);
        refreshSelection();
      };
      chips.set(t.id, chip);
      list.append(chip);
    }
    group.append(head, list);
    teamsHost.append(group);
  }

  segmented(byId('cupFormat'), FORMATS.map((f) => [f, FORMAT_SHORT[f]] as const), s.format, (f) => {
    s.format = f;
    refreshSelection();
  });
  segmented(byId('cupNbp'), PLAYER_CHOICES.map((n) => [n, String(n)] as const), s.players, (n) => {
    s.players = n;
    refreshSelection();
  });
  refreshSelection();

  // ----------------------------------------------------------------
  // Déroulement : progression, matchs en cours, classement
  // ----------------------------------------------------------------
  let comp: Competition | null = null;
  let pool: MatchPool | null = null;
  let startedAt = 0;
  let elapsed = 0;
  /** Matchs confiés aux workers, avec la dernière minute et le score connus. */
  const live = new Map<number, { minute: number; score: [number, number] }>();
  const dispatched = new Set<number>();
  const rows = new Map<number, HTMLElement>();
  const changed = new Set<number>();
  let renderedRounds = 0;
  let dirty = false;
  let lastScroll = 0;

  const roundsHost = byId('cupRounds');
  roundsHost.addEventListener('wheel', () => (lastScroll = performance.now()), { passive: true });
  roundsHost.addEventListener('pointerdown', () => (lastScroll = performance.now()));

  const nextFixture = (): Fixture | null => {
    if (!comp) return null;
    for (const f of fixtures(comp)) {
      if (!comp.results[f.id] && !dispatched.has(f.id)) {
        dispatched.add(f.id);
        live.set(f.id, { minute: 0, score: [0, 0] });
        changed.add(f.id);
        return f;
      }
    }
    return null;
  };

  const onReply = (r: WorkerReply): void => {
    if (!comp) return;
    if (r.type === 'tick') live.set(r.id, { minute: r.minute, score: r.score });
    else {
      live.delete(r.id);
      recordResult(comp, r.id, r.result);
      if (comp.done) finish();
    }
    changed.add(r.id);
    invalidate();
  };

  const startPool = (): void => {
    if (!comp) return;
    const { format, playersPerTeam } = comp.config;
    pool = new MatchPool({ format, playersPerTeam }, nextFixture, onReply);
    startedAt = performance.now();
    pool.fill();
    byId('cupStopBtn').textContent = '■ Arrêter';
    byId('cupStopBtn').hidden = false;
  };

  const stopPool = (): void => {
    if (!pool) return;
    pool.stop();
    pool = null;
    elapsed += performance.now() - startedAt;
    // Les matchs en cours sont abandonnés : ils seront rejoués depuis le début
    for (const id of live.keys()) {
      dispatched.delete(id);
      changed.add(id);
    }
    live.clear();
  };

  function finish(): void {
    stopPool();
    byId('cupStopBtn').hidden = true;
    invalidate();
  }

  byId('cupStartBtn').onclick = () => {
    if (selected.size < 2) return;
    save();
    const config: CompetitionConfig = { teams: [...s.teams], format: s.format, playersPerTeam: s.players, seed: randomSeed() };
    comp = createCompetition(config);
    live.clear();
    dispatched.clear();
    rows.clear();
    changed.clear();
    renderedRounds = 0;
    elapsed = 0;
    roundsHost.replaceChildren();
    const preset = presetOf(config.teams);
    byId('cupTitle').textContent =
      preset === 'all' ? 'Toutes les équipes' : preset ? LEAGUE_LABEL[preset] : 'Compétition sur mesure';
    byId('cupSub').textContent = `${FORMAT_LABEL[config.format]} · ${config.teams.length} équipes · ${config.playersPerTeam} contre ${config.playersPerTeam}`;
    byId('cupMainTitle').textContent = config.format === 'cup' ? 'Tableau' : 'Classement';
    byId('cupSetup').hidden = true;
    byId('cupRun').hidden = false;
    byId('cupChampion').hidden = true;
    window.scrollTo(0, 0);
    startPool();
    invalidate();
  };

  byId('cupStopBtn').onclick = () => {
    if (!comp || comp.done) return;
    if (pool) {
      stopPool();
      byId('cupStopBtn').textContent = '▶ Reprendre';
      invalidate();
    } else startPool();
  };

  byId('cupNewBtn').onclick = () => {
    stopPool();
    comp = null;
    byId('cupRun').hidden = true;
    byId('cupSetup').hidden = false;
  };

  // ----------------------------------------------------------------
  // Affichage, regroupé sur une image d'animation
  // ----------------------------------------------------------------
  function invalidate(): void {
    if (dirty) return;
    dirty = true;
    requestAnimationFrame(render);
  }

  let lastTables = 0;
  function render(now: number): void {
    dirty = false;
    if (!comp) return;
    const c = comp;
    renderProgress(c);
    renderRounds(c);
    // Classement et buteurs : quelques fois par seconde suffisent
    if (now - lastTables > 250 || c.done || !pool) {
      lastTables = now;
      if (c.config.format === 'cup') renderBracket(c);
      else renderStandings(c);
      renderBest(c);
      renderScorers(c);
      renderChampion(c);
    } else invalidate();
  }

  function renderProgress(c: Competition): void {
    const total = totalMatches(c.config);
    const done = playedCount(c);
    const time = elapsed + (pool ? performance.now() - startedAt : 0);
    byId('cupBar').style.width = `${(done / total) * 100}%`;
    byId('cupBar').classList.toggle('done', c.done);
    let text = `${done} / ${total} matchs`;
    if (live.size > 0) text += ` · ${live.size} en cours`;
    if (c.done) text += ` · terminé en ${formatDuration(time)}`;
    else if (!pool) text += ' · en pause';
    else if (done > 0) text += ` · encore ≈ ${formatDuration(((total - done) * time) / done)}`;
    byId('cupCount').textContent = text;
  }

  function matchRow(c: Competition, f: Fixture): HTMLElement {
    const row = el('div', 'cm');
    const home = el('span', 'cm-team home');
    const ht = teamById(f.home);
    home.append(el('span', 'cm-name', ht.name), crestImg(ht, 14));
    const away = el('span', 'cm-team away');
    const at = teamById(f.away);
    away.append(crestImg(at, 14), el('span', 'cm-name', at.name));
    row.append(home, el('span', 'cm-score'), away);
    row.onclick = () => {
      if (c.results[f.id]) watch(c, f);
    };
    return row;
  }

  /** Rejoue un match de la compétition à l'écran : même graine, donc exactement le même match. */
  function watch(c: Competition, f: Fixture): void {
    onWatch({
      teamA: teamById(f.home),
      teamB: teamById(f.away),
      playersPerTeam: c.config.playersPerTeam,
      home: 0,
      seed: f.seed,
      allowDraw: c.config.format !== 'cup',
    });
  }

  function updateRow(c: Competition, f: Fixture, row: HTMLElement): void {
    const r = c.results[f.id];
    const l = live.get(f.id);
    const score = row.querySelector<HTMLElement>('.cm-score')!;
    row.classList.toggle('live', !!l);
    row.classList.toggle('played', !!r);
    row.classList.toggle('w-home', !!r && r.winner === f.home);
    row.classList.toggle('w-away', !!r && r.winner === f.away);
    if (r) {
      score.textContent = `${r.score[0]} – ${r.score[1]}`;
      if (r.pens) score.append(el('small', 'cm-pens', `${r.pens[0]}-${r.pens[1]} tab`));
      row.title = `Revoir ${teamById(f.home).name} – ${teamById(f.away).name} à l'écran\n${goalLines(r)}`;
    } else if (l) {
      score.textContent = `${l.score[0]} – ${l.score[1]}`;
      score.dataset.minute = minuteLabel(l.minute, 0);
      row.title = '';
    } else {
      score.textContent = '–';
      row.title = '';
    }
    if (!l) delete score.dataset.minute;
  }

  function goalLines(r: MatchResult): string {
    return r.goals
      .map((g) => `${minuteLabel(g.minute, g.extra)} ${g.name}${g.penalty ? ' (pen.)' : ''}${g.ownGoal ? ' (csc)' : ''}`)
      .join('\n');
  }

  function renderRounds(c: Competition): void {
    // Nouveaux tours (en coupe, ils sont tirés au fur et à mesure)
    for (; renderedRounds < c.rounds.length; renderedRounds++) {
      const round = c.rounds[renderedRounds]!;
      const box = el('div', 'cr');
      box.dataset.round = String(renderedRounds);
      const head = el('div', 'cr-head', round.name);
      box.append(head);
      for (const f of round.fixtures) {
        const row = matchRow(c, f);
        rows.set(f.id, row);
        changed.add(f.id);
        box.append(row);
      }
      if (round.byes.length > 0) box.append(el('div', 'cr-byes', `Exemptés : ${round.byes.map((id) => teamById(id).short).join(', ')}`));
      roundsHost.append(box);
    }
    let firstLive: HTMLElement | null = null;
    const all = fixtures(c);
    for (const id of changed) {
      const f = all[id];
      const row = rows.get(id);
      if (f && row) updateRow(c, f, row);
    }
    changed.clear();
    for (const box of roundsHost.children as HTMLCollectionOf<HTMLElement>) {
      const fx = c.rounds[Number(box.dataset.round)]!.fixtures;
      const state = fx.every((f) => c.results[f.id]) ? 'done' : fx.some((f) => live.has(f.id)) ? 'live' : 'todo';
      box.dataset.state = state;
      if (state === 'live' && !firstLive) firstLive = box;
    }
    // On suit les matchs en cours, sauf si on vient de faire défiler la liste à la main
    if (firstLive && performance.now() - lastScroll > 4000) {
      roundsHost.scrollTo({ top: firstLive.offsetTop - 4, behavior: 'smooth' });
    }
  }

  function renderStandings(c: Competition): void {
    const table = el('table', 'st');
    const head = el('tr');
    for (const [h, title] of [['#', ''], ['Club', ''], ['J', 'Joués'], ['G', 'Gagnés'], ['N', 'Nuls'], ['P', 'Perdus'], ['BP', 'Buts pour'], ['BC', 'Buts contre'], ['Diff', 'Différence'], ['Pts', 'Points'], ['Forme', '5 derniers matchs']] as const) {
      const th = el('th', undefined, h);
      if (title) th.title = title;
      head.append(th);
    }
    const thead = el('thead');
    thead.append(head);
    const body = el('tbody');
    const rowsData = standings(c);
    rowsData.forEach((r, i) => {
      const t = teamById(r.team);
      const tr = el('tr');
      if (c.done && i === 0) tr.className = 'first';
      const club = el('td', 'st-club');
      const clubIn = el('div', 'st-club-in');
      clubIn.append(crestImg(t, 16), el('span', undefined, t.name));
      club.append(clubIn);
      const diff = goalDiff(r);
      const form = el('td');
      const formIn = el('div', 'st-form-in');
      for (const x of r.form) formIn.append(el('i', `f-${x}`, x));
      form.append(formIn);
      tr.append(
        el('td', 'st-pos', String(i + 1)),
        club,
        el('td', undefined, String(r.played)),
        el('td', undefined, String(r.won)),
        el('td', undefined, String(r.drawn)),
        el('td', undefined, String(r.lost)),
        el('td', undefined, String(r.gf)),
        el('td', undefined, String(r.ga)),
        el('td', diff > 0 ? 'pos' : diff < 0 ? 'neg' : undefined, diff > 0 ? `+${diff}` : String(diff)),
        el('td', 'st-pts', String(r.points)),
        form,
      );
      body.append(tr);
    });
    table.append(thead, body);
    byId('cupTable').replaceChildren(table);
  }

  function renderBracket(c: Competition): void {
    const wrap = el('div', 'bk');
    // Tours encore à venir : des cases vides pour voir le chemin jusqu'à la finale
    let entrants = c.rounds[c.rounds.length - 1]!.fixtures.length + c.rounds[c.rounds.length - 1]!.byes.length;
    const future: string[] = [];
    if (!c.done) {
      while (entrants > 1) {
        future.push(cupRoundName(entrants, false));
        entrants /= 2;
      }
    }
    for (const round of c.rounds) {
      const col = el('div', 'bk-col');
      const list = el('div', 'bk-list');
      col.append(el('div', 'bk-title', round.name), list);
      for (const f of round.fixtures) {
        const r = c.results[f.id];
        const l = live.get(f.id);
        const m = el('div', `bk-match${l ? ' live' : ''}`);
        for (const [id, s] of [[f.home, 0], [f.away, 1]] as const) {
          const t = teamById(id);
          const line = el('div', `bk-team${r && r.winner === id ? ' win' : ''}${r && r.winner !== id ? ' out' : ''}`);
          const sc = r ? `${r.score[s]}${r.pens ? ` (${r.pens[s]})` : ''}` : l ? String(l.score[s]) : '';
          line.append(crestImg(t, 14), el('span', 'bk-name', t.name), el('b', undefined, sc));
          m.append(line);
        }
        list.append(m);
      }
      for (const id of round.byes) {
        const t = teamById(id);
        const m = el('div', 'bk-match bye');
        const line = el('div', 'bk-team');
        line.append(crestImg(t, 14), el('span', 'bk-name', t.name), el('small', undefined, 'exempté'));
        m.append(line);
        list.append(m);
      }
      wrap.append(col);
    }
    for (const name of future) {
      const col = el('div', 'bk-col future');
      col.append(el('div', 'bk-title', name));
      wrap.append(col);
    }
    byId('cupTable').replaceChildren(wrap);
  }

  /** Les 5 matchs les plus spectaculaires (jusqu'ici, tant que la compétition n'est pas finie), à revoir d'un clic. */
  function renderBest(c: Competition): void {
    byId('cupBestTitle').textContent = c.done ? 'Les 5 matchs à revoir' : 'Matchs à revoir (pour l’instant)';
    const list = el('ol', 'best');
    for (const b of bestMatches(c, 5)) {
      const { fixture: f, result: r } = b;
      const ht = teamById(f.home);
      const at = teamById(f.away);
      const li = el('li');
      const btn = el('button', 'best-match');
      btn.type = 'button';
      btn.title = `Revoir ${ht.name} – ${at.name} à l'écran\n${goalLines(r)}`;
      const teams = el('span', 'best-teams');
      const score = `${r.score[0]}–${r.score[1]}${r.pens ? ` (${r.pens[0]}-${r.pens[1]} tab)` : ''}`;
      teams.append(crestImg(ht, 14), el('span', 'best-name', ht.short), el('b', undefined, score), el('span', 'best-name', at.short), crestImg(at, 14));
      const meta = el('span', 'best-meta');
      const round = c.rounds[f.round]!.name;
      meta.append(el('small', 'best-round', round));
      for (const t of b.tags) meta.append(el('i', `best-tag t-${t}`, HIGHLIGHT_LABEL[t]));
      btn.append(teams, meta, el('span', 'best-play', '▶ Revoir'));
      btn.onclick = () => watch(c, f);
      li.append(btn);
      list.append(li);
    }
    byId('cupBest').replaceChildren(list.children.length ? list : el('p', 'cup-empty', 'Pas encore de match joué.'));
  }

  function renderScorers(c: Competition): void {
    const list = el('ol', 'sc');
    for (const sc of topScorers(c, 10)) {
      const t = teamById(sc.team);
      const li = el('li');
      li.append(crestImg(t, 14), el('span', 'sc-name', sc.name), el('b', undefined, String(sc.goals)));
      if (sc.penalties) li.title = `dont ${sc.penalties} sur penalty`;
      list.append(li);
    }
    byId('cupScorers').replaceChildren(list.children.length ? list : el('p', 'cup-empty', 'Pas encore de but.'));
    const sum = summary(c);
    const facts = byId('cupFacts');
    facts.replaceChildren();
    if (sum.matches > 0) {
      facts.append(
        el('span', undefined, `${sum.goals} buts`),
        el('span', undefined, `${(sum.goals / sum.matches).toFixed(2)} par match`),
      );
      if (c.config.format !== 'cup') facts.append(el('span', undefined, `${sum.draws} nuls`));
      if (sum.biggest) {
        const f = sum.biggest;
        const r = c.results[f.id]!;
        facts.append(el('span', undefined, `Plus large score : ${teamById(f.home).short} ${r.score[0]}–${r.score[1]} ${teamById(f.away).short}`));
      }
    }
  }

  function renderChampion(c: Competition): void {
    const box = byId('cupChampion');
    const id = champion(c);
    box.hidden = !id;
    if (!id) return;
    const t = teamById(id);
    const text = el('div', 'cc-text');
    text.append(el('small', undefined, c.config.format === 'cup' ? 'Vainqueur de la coupe' : 'Champion'), el('b', undefined, t.name));
    let detail = '';
    if (c.config.format === 'cup') {
      const final = c.rounds[c.rounds.length - 1]!.fixtures[0]!;
      const r = c.results[final.id]!;
      // Score vu du vainqueur
      const w = final.home === id ? 0 : 1;
      const l = 1 - w;
      const other = teamById(w === 0 ? final.away : final.home);
      detail = `Finale gagnée ${r.score[w]}–${r.score[l]} contre ${other.name}${r.pens ? `, ${r.pens[w]}-${r.pens[l]} aux tirs au but` : ''}`;
    } else {
      const table = standings(c);
      const row = table[0]!;
      const gap = row.points - (table[1]?.points ?? 0);
      detail = `${row.points} points · ${row.won} V, ${row.drawn} N, ${row.lost} D · ${gap > 0 ? `${gap} point${gap > 1 ? 's' : ''} d'avance` : 'à la différence de buts'}`;
    }
    text.append(el('span', undefined, detail));
    box.replaceChildren(el('span', 'cc-cup', '🏆'), crestImg(t, 48), text);
  }
}
