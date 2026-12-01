import './style.css';
import { drawMatch, drawReplayOverlay } from './render/draw';
import { type Frame, REPLAY_BEFORE, REPLAY_DELAY, type Replay, Recorder, advanceReplay, frameAt, replayLength, replayView } from './render/replay';
import { createMatch, step } from './sim/match';
import type { MatchState } from './sim/types';
import { appendEvents, initBoard, updateScore, updateStats } from './ui/board';
import { type WatchChoice, initCompetition } from './ui/competition';
import { byId } from './ui/dom';
import { initShare } from './ui/share';
import { initTheme } from './ui/theme';
import { type SetupChoice, initSetup } from './ui/setup';
import { loadView, saveView } from './ui/storage';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 30;

const ctx = byId<HTMLCanvasElement>('pitch').getContext('2d');
if (!ctx) throw new Error('Canvas 2D indisponible');

let S: MatchState | null = null;
let lastChoice: SetupChoice | WatchChoice | null = null;
/** Écran où revenir après le match : sélection des équipes ou compétition. */
let back: 'setup' | 'cup' = 'setup';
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

function setPaused(value: boolean): void {
  paused = value;
  byId('pauseBtn').textContent = paused ? '▶ Reprendre' : '⏸ Pause';
}

type View = 'setup' | 'match' | 'cup';
function show(v: View): void {
  byId('setup').hidden = v !== 'setup';
  byId('match').hidden = v !== 'match';
  byId('cup').hidden = v !== 'cup';
  document.body.classList.toggle('in-match', v === 'match');
  document.body.classList.toggle('in-cup', v === 'cup');
  byId('modeMatch').classList.toggle('on', v === 'setup');
  byId('modeCup').classList.toggle('on', v === 'cup');
  window.scrollTo(0, 0);
}

function start(choice: SetupChoice | WatchChoice, from: 'setup' | 'cup' = back): void {
  lastChoice = choice;
  back = from;
  byId('newBtn').textContent = from === 'cup' ? '← Retour à la compétition' : "Changer d'équipes";
  S = createMatch(choice);
  shownEvents = 0;
  recorder.clear();
  replay = null;
  replayIn = -1;
  goalsSeen = 0;
  initBoard(S);
  show('match');
  setPaused(false);
}

initSetup((choice) => start(choice, 'setup'));
initCompetition((choice) => start(choice, 'cup'));
byId('modeMatch').onclick = () => show('setup');
byId('modeCup').onclick = () => show('cup');
initTheme(byId('themeBtn'));
initShare(byId('qrBtn'), byId<HTMLDialogElement>('qrDialog'));
byId('replayBtn').onclick = () => lastChoice && start(lastChoice);
byId('newBtn').onclick = () => {
  S = null;
  replay = null;
  replayIn = -1;
  show(back);
};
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
// Un clic sur le terrain (ou Échap) passe le ralenti
const skipReplay = (): void => {
  replay = null;
};
byId('pitch').addEventListener('click', skipReplay);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') skipReplay();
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
function frame(now: number): void {
  const real = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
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
      step(S, STEP);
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
    if (replayIn >= 0) {
      replayIn -= real;
      if (replayIn < 0 && view.replays && pendingFrames.length > 0) replay = { frames: pendingFrames, t: 0 };
    }
  }
  if (S && replay) {
    drawMatch(ctx!, replayView(S, frameAt(replay.frames, replay.t)), paused, { ...view, vision: false });
    drawReplayOverlay(ctx!, replay.t / replayLength(replay), now / 1000);
  } else drawMatch(ctx!, S, paused, view);
  if (S) {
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
