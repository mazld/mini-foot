import './style.css';
import { drawMatch, drawReplayOverlay } from './render/draw';
import { FPS, type Frame, REPLAY_BEFORE, REPLAY_DELAY, type Replay, Recorder, advanceReplay, frameAt, replayLength, replayView, snapshot } from './render/replay';
import { GoalWatcher } from './sim/goalstyle';
import { H, W } from './sim/field';
import { randomSeed } from './core/random';
import { createMatch, step, winner } from './sim/match';
import { Timeline } from './sim/timeline';
import type { MatchState } from './sim/types';
import { appendEvents, initBoard, updateScore, updateStats } from './ui/board';
import { cuesBetween, watch } from './ui/cues';
import { type ClubMatch, initClub } from './ui/club';
import type { DuelMatch } from './ui/duel';
import { type CollectionApi, initCollection } from './ui/collection';
import { initShop } from './ui/shop';
import { type WatchChoice, initCompetition } from './ui/competition';
import { byId } from './ui/dom';
import { clampSeek, initSeekBar } from './ui/seekbar';
import { initSound } from './ui/sound';
import { initTheme } from './ui/theme';
import { type SetupChoice, initSetup } from './ui/setup';
import { loadView, saveView } from './ui/storage';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 30;

const canvas = byId<HTMLCanvasElement>('pitch');
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('Canvas 2D indisponible');

let S: MatchState | null = null;
/** Le même match joué en coulisse : sert au curseur pour se placer dans le temps. */
let timeline: Timeline | null = null;
/** Pas demandé au curseur, appliqué à la prochaine image (on ne recalcule pas à chaque mouvement de souris). */
let seekTarget: number | null = null;
/** Temps de calcul laissé à la frise à chaque image (ms) : le match affiché reste fluide. */
const TIMELINE_BUDGET = 6;
type Choice = SetupChoice | WatchChoice | ClubMatch['choice'] | DuelMatch['choice'];
let lastChoice: Choice | null = null;
/** Écran où revenir après le match : sélection des équipes ou compétition. */
let back: 'setup' | 'cup' | 'club' = 'setup';
/** Match du club en cours : on ne saute pas au-delà du moment déjà regardé, et le gain n'est crédité qu'une fois. */
let clubMatch: ClubMatch | null = null;
/** Match entre amis en cours : pas de gain, on peut se déplacer librement dans le match. */
let duelMatch: DuelMatch | null = null;
let watched = 0;
let credited = false;
let speed = 1;
let paused = false;
let shownEvents = 0;
let statsTimer = 0;
// Ralentis des buts : les dernières secondes de jeu, le ralenti en cours et l'attente avant de le lancer
const recorder = new Recorder();
let replay: Replay | null = null;
let replayIn = -1;
let goalsSeen = 0;
let pendingFrames: Frame[] = [];
const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
const view = loadView(storage);

// Plein écran sur téléphone : on touche le terrain, il occupe tout l'écran, dans la hauteur
const touch = window.matchMedia('(pointer: coarse)');
const isMobile = (): boolean => touch.matches || window.innerWidth <= 760;
const stage = document.querySelector<HTMLElement>('.match-main')!;
// Hauteur de la barre des commandes (fixée en bas sur téléphone) : la page garde la place en dessous
const matchBar = document.querySelector<HTMLElement>('.match-bar')!;
new ResizeObserver(() => document.body.style.setProperty('--bar-h', `${matchBar.offsetHeight}px`)).observe(matchBar);
// Hauteur de l'en-tête : les sous-menus se fixent juste en dessous
const topBar = document.querySelector<HTMLElement>('.top')!;
new ResizeObserver(() => document.body.style.setProperty('--top-h', `${topBar.offsetHeight}px`)).observe(topBar);
let fullscreen = false;
type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void> };

function setFullscreen(on: boolean): void {
  if (on === fullscreen) return;
  fullscreen = on;
  stage.classList.toggle('fs', on);
  document.body.classList.toggle('fs-open', on);
  if (on) {
    // Vrai plein écran quand le navigateur le permet (pas sur iPhone : la vue occupe alors toute la page),
    // puis écran bloqué en portrait pour garder le terrain dans la hauteur
    stage
      .requestFullscreen?.()
      .then(() => (screen.orientation as Lockable | undefined)?.lock?.('portrait'))
      .catch(() => {});
  } else if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) setFullscreen(false);
});

/** Taille du canvas : couché d'habitude, debout en plein écran sur un écran plus haut que large. */
function fitCanvas(): boolean {
  const portrait = fullscreen && stage.clientHeight > stage.clientWidth;
  const [w, h] = portrait ? [H, W] : [W, H];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return portrait;
}

function setPaused(value: boolean): void {
  paused = value;
  const btn = byId('pauseBtn');
  btn.innerHTML = paused ? '▶<span class="lbl"> Reprendre</span>' : '⏸<span class="lbl"> Pause</span>';
  btn.title = paused ? 'Reprendre' : 'Pause';
}

type View = 'setup' | 'match' | 'cup' | 'cards' | 'club' | 'shop';
let current: View = 'setup';
function show(v: View): void {
  current = v;
  byId('setup').hidden = v !== 'setup';
  byId('match').hidden = v !== 'match';
  byId('cup').hidden = v !== 'cup';
  byId('club').hidden = v !== 'club';
  const cards = byId('cards');
  const showCards = v === 'cards' && cards.hidden;
  cards.hidden = v !== 'cards';
  const shop = byId('shop');
  const showShop = v === 'shop' && shop.hidden;
  shop.hidden = v !== 'shop';
  document.body.classList.toggle('in-match', v === 'match');
  document.body.classList.toggle('in-cup', v === 'cup');
  // Pendant un match, l'onglet d'où il a été lancé reste allumé
  const tab = v === 'match' ? back : v;
  byId('modeMatch').classList.toggle('on', tab === 'setup');
  byId('modeCup').classList.toggle('on', tab === 'cup');
  byId('modeClub').classList.toggle('on', tab === 'club');
  byId('modeCards').classList.toggle('on', tab === 'cards');
  byId('modeShop').classList.toggle('on', tab === 'shop');
  document.body.classList.toggle('in-cards', v === 'cards');
  if (showCards) cards.dispatchEvent(new Event('cards:show'));
  if (showShop) shop.dispatchEvent(new Event('shop:show'));
  window.scrollTo(0, 0);
  updateBack();
}

function start(choice: Choice, from: typeof back = back): void {
  // « Rejouer » relance le match depuis le début, même après avoir revu un but
  lastChoice = 'goal' in choice ? { ...choice, goal: undefined } : choice;
  back = from;
  if (from !== 'club') {
    clubMatch = null;
    duelMatch = null;
  }
  watched = 0;
  credited = false;
  byId('clubResult').hidden = true;
  // Une graine fixe pour pouvoir rejouer le match en coulisse (« Rejouer » en tire une nouvelle)
  const options = { ...choice, seed: 'seed' in choice ? choice.seed : randomSeed() };
  S = createMatch(options);
  timeline = new Timeline(() => createMatch(options));
  seekTarget = null;
  seekBar.reset(timeline, S);
  shownEvents = 0;
  recorder.clear();
  replay = null;
  replayIn = -1;
  goalsSeen = 0;
  before = null;
  after = null;
  initBoard(S);
  show('match');
  setPaused(false);
  if ('goal' in choice && choice.goal !== undefined) jumpToGoal(S, choice.goal);
  else sfx.play('whistle');
}

/** Durée maximale d'une action revue depuis « les plus beaux buts » (secondes de jeu). */
const GOAL_REPLAY_MAX = 7;

/**
 * Joue le match en coulisse jusqu'au but n° `index`, puis le montre au ralenti, depuis le début de l'action.
 * Le moteur est déterministe : c'est exactement le but vu dans la compétition. Le match reprend ensuite.
 */
function jumpToGoal(M: MatchState, index: number): void {
  const rec = new Recorder(Math.ceil(GOAL_REPLAY_MAX * FPS));
  const watcher = new GoalWatcher();
  for (let i = 0; i < 2_000_000 && !M.over && M.goals.length <= index; i++) {
    const live = M.freeze <= 0 && !M.restart;
    watcher.watch(M);
    step(M, STEP);
    watcher.seen(M);
    if (live) rec.record(M);
    else rec.clear();
  }
  goalsSeen = M.goals.length;
  const move = watcher.styles[index]?.move ?? 0;
  const frames = rec.last(Math.min(GOAL_REPLAY_MAX, Math.max(REPLAY_BEFORE, move + 1.5)));
  if (M.goals.length > index && frames.length > 0) {
    replay = { frames, t: 0, speed: 0.55 };
    sfx.play('goal');
  }
}

/** Se place au pas `tick` du match : l'affichage repart de cet instant, sans son ni ralenti. */
function seekTo(tick: number): void {
  if (!timeline) return;
  S = timeline.at(tick);
  recorder.clear();
  replay = null;
  replayIn = -1;
  pendingFrames = [];
  goalsSeen = S.goals.length;
  before = null;
  after = null;
  acc = 0;
  initBoard(S);
  shownEvents = appendEvents(S, 0);
  statsTimer = 0;
}

const seekBar = initSeekBar((tick) => (seekTarget = tick));
const sfx = initSound(byId('soundBtn'));
initSetup((choice) => start(choice, 'setup'));
const cupScreen = initCompetition(
  (choice) => start(choice, 'cup'),
  (cue) => sfx.play(cue),
  () => updateBack(),
);
let collection: CollectionApi | null = null;
const club = initClub(
  (m) => {
    clubMatch = m;
    duelMatch = null;
    start(m.choice, 'club');
  },
  (m) => {
    clubMatch = null;
    duelMatch = m;
    start(m.choice, 'club');
  },
  (cards) => void collection?.addCards(cards),
  (c) => collection?.zoom(c),
);
collection = initCollection((cue) => sfx.play(cue), club);
initShop((cue) => sfx.play(cue), club, collection, goTab);
initTheme(byId('themeBtn'));

// Application installable et jouable hors ligne (seulement le build : en dev, Vite sert les fichiers à la volée)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
}
byId('replayBtn').onclick = () => lastChoice && start(lastChoice);

/** Arrête le match affiché et revient à l'écran d'où il a été lancé. */
function leaveMatch(): void {
  S = null;
  timeline = null;
  seekBar.reset(null);
  replay = null;
  replayIn = -1;
  setFullscreen(false);
  show(back);
}

// Onglets : quitter un match en cours pour aller ailleurs l'arrête (pas de son en coulisse)
function goTab(v: View): void {
  if (current === 'match') leaveMatch();
  show(v);
}
byId('modeMatch').onclick = () => goTab('setup');
byId('modeCup').onclick = () => goTab('cup');
byId('modeClub').onclick = () => goTab('club');
byId('modeCards').onclick = () => goTab('cards');
byId('modeShop').onclick = () => goTab('shop');

/** Lien d'ami ou de défi (#ami=…, #defi=…) : on ouvre l'onglet Club, et on nettoie l'adresse pour ne pas le relire au rechargement. */
function openDuelLink(): void {
  if (!/^#(defi|ami)=/.test(location.hash)) return;
  const link = location.hash;
  history.replaceState(history.state, '', location.pathname + location.search);
  goTab('club');
  club.receiveDuel(link);
}
window.addEventListener('hashchange', openDuelLink);

// Bouton retour de l'en-tête : pendant un match, ou dans une compétition lancée.
// Chacun de ces écrans a son entrée dans l'historique : le geste retour du téléphone le ferme aussi.
const backBtn = byId('backBtn');
let skipPop = false;
const canGoBack = (): boolean => current === 'match' || (current === 'cup' && cupScreen.running());
function updateBack(): void {
  const on = canGoBack();
  backBtn.hidden = !on;
  const sub = (history.state as { sub?: boolean } | null)?.sub === true;
  if (on && !sub) history.pushState({ sub: true }, '');
  else if (!on && sub) {
    skipPop = true;
    history.back();
  }
}
function goBack(): void {
  if (current === 'match') leaveMatch();
  else if (current === 'cup' && cupScreen.running()) {
    if (cupScreen.unfinished() && !window.confirm('Arrêter la compétition en cours ?')) updateBack();
    else cupScreen.leave();
  }
}
backBtn.onclick = () => {
  if ((history.state as { sub?: boolean } | null)?.sub) history.back();
  else goBack();
};
window.addEventListener('popstate', () => {
  if (skipPop) skipPop = false;
  else goBack();
});
byId('fsExitBtn').onclick = () => setFullscreen(false);
byId('pauseBtn').onclick = () => setPaused(!paused);
const visionBtn = byId('visionBtn');
const showVision = (): void => {
  visionBtn.classList.toggle('on', view.vision);
  visionBtn.setAttribute('aria-pressed', String(view.vision));
};
showVision();
visionBtn.onclick = () => {
  view.vision = !view.vision;
  saveView(storage, view);
  showVision();
};
const slowmoBtn = byId('slowmoBtn');
const showSlowmo = (): void => {
  slowmoBtn.classList.toggle('on', view.replays);
  slowmoBtn.setAttribute('aria-pressed', String(view.replays));
};
showSlowmo();
slowmoBtn.onclick = () => {
  view.replays = !view.replays;
  saveView(storage, view);
  showSlowmo();
  if (!view.replays) {
    replay = null;
    replayIn = -1;
  }
};
// Un clic sur le terrain (ou Échap) passe le ralenti ; sur téléphone, toucher le terrain ouvre ou ferme le plein écran
const skipReplay = (): void => {
  replay = null;
};
canvas.addEventListener('click', () => {
  if (replay) skipReplay();
  else if (fullscreen || isMobile()) setFullscreen(!fullscreen);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (replay) skipReplay();
  else setFullscreen(false);
});
const speedButtons = document.querySelectorAll<HTMLButtonElement>('.spd');
speedButtons.forEach((btn) => {
  btn.onclick = () => {
    speed = Number(btn.dataset.s);
    speedButtons.forEach((x) => x.classList.toggle('on', x === btn));
  };
});

// Boucle principale : simulation à pas fixe, affichage à chaque image
let lastT = performance.now();
let acc = 0;
// Vitesses lentes (×0,5, ×0,25) : moins de pas que d'images affichées, on dessine entre les deux derniers pas
let before: Frame | null = null;
let after: Frame | null = null;
function frame(now: number): void {
  const real = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  if (seekTarget !== null) {
    seekTo(clampSeek(seekTarget, clubMatch ? watched : Infinity));
    seekTarget = null;
  }
  // La frise se calcule petit à petit, sans faire ramer le match affiché
  if (timeline && !timeline.done) {
    const t0 = performance.now();
    while (!timeline.advance(120) && performance.now() - t0 < TIMELINE_BUDGET);
  }
  if (S && !paused && replay) {
    // Pendant le ralenti, le match attend
    if (!advanceReplay(replay, real)) replay = null;
  } else if (S && !paused) {
    acc += real * speed;
    let n = 0;
    while (acc >= STEP && n < MAX_STEPS_PER_FRAME) {
      // Jeu arrêté (but, remise en jeu) : on repart d'un enregistrement vide,
      // pour ne pas recoller deux actions séparées par un arrêt de jeu
      const live = S.freeze <= 0 && !S.restart;
      before = speed < 1 && live ? (after ?? snapshot(S)) : null;
      const seen = watch(S);
      step(S, STEP);
      watched = Math.max(watched, S.tick);
      for (const cue of cuesBetween(seen, S)) sfx.play(cue);
      // Pas d'entre-deux à travers un arrêt de jeu (les joueurs sont replacés d'un coup)
      after = before && S.freeze <= 0 && !S.restart ? snapshot(S) : null;
      if (live) recorder.record(S);
      else recorder.clear();
      // But marqué : on garde tout de suite les images de l'action
      if (S.goals.length > goalsSeen) {
        goalsSeen = S.goals.length;
        if (view.replays && recorder.size > 0) {
          pendingFrames = recorder.last(REPLAY_BEFORE);
          // On laisse le bandeau « BUT ! » un instant (moins longtemps en accéléré), puis le ralenti
          replayIn = Math.min(REPLAY_DELAY, (S.freeze / speed) * 0.6);
        }
      }
      acc -= STEP;
      n++;
    }
    if (n >= MAX_STEPS_PER_FRAME) acc = 0;
    // Fin d'un match du club regardé jusqu'au bout : on crédite le gain, une seule fois
    if (clubMatch && S.over && !credited) {
      credited = true;
      const w = winner(S);
      const result = byId('clubResult');
      result.textContent = club.finish(clubMatch, w === null ? 'draw' : w === 0 ? 'win' : 'loss');
      result.hidden = false;
    }
    if (duelMatch && S.over && !credited) {
      credited = true;
      const result = byId('clubResult');
      duelMatch.onEnd(result);
      result.hidden = false;
    }
    if (replayIn >= 0) {
      replayIn -= real;
      if (replayIn < 0 && view.replays && pendingFrames.length > 0) replay = { frames: pendingFrames, t: 0 };
    }
  }
  const look = { ...view, light: document.documentElement.dataset.theme === 'light', portrait: fitCanvas() };
  if (S && replay) {
    drawMatch(ctx!, replayView(S, frameAt(replay.frames, replay.t)), paused, { ...look, vision: false });
    drawReplayOverlay(ctx!, replay.t / replayLength(replay), now / 1000, touch.matches ? 'Toucher pour passer' : 'Cliquer pour passer');
  } else if (S && speed < 1 && before && after) {
    // Entre-deux pas, avec les annonces du match en cours
    const smooth = replayView(S, frameAt([before, after], acc / STEP));
    drawMatch(ctx!, { ...smooth, banner: S.banner, notice: S.notice, flash: S.flash }, paused, look);
  } else drawMatch(ctx!, S, paused, look);
  if (S) {
    seekBar.update(S, clubMatch ? watched : Infinity);
    updateScore(S);
    shownEvents = appendEvents(S, shownEvents);
    statsTimer -= real;
    if (statsTimer <= 0) {
      statsTimer = 0.3;
      updateStats(S);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
openDuelLink();
