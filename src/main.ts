import './style.css';
import { drawMatch } from './render/draw';
import { createMatch, step } from './sim/match';
import type { MatchState } from './sim/types';
import { appendEvents, initBoard, updateScore, updateStats } from './ui/board';
import { byId } from './ui/dom';
import { type SetupChoice, initSetup } from './ui/setup';
import { loadView, saveView } from './ui/storage';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 30;

const ctx = byId<HTMLCanvasElement>('pitch').getContext('2d');
if (!ctx) throw new Error('Canvas 2D indisponible');

let S: MatchState | null = null;
let lastChoice: SetupChoice | null = null;
let speed = 1;
let paused = false;
let shownEvents = 0;
let statsTimer = 0;
const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
const view = loadView(storage);

function setPaused(value: boolean): void {
  paused = value;
  byId('pauseBtn').textContent = paused ? '▶ Reprendre' : '⏸ Pause';
}

function start(choice: SetupChoice): void {
  lastChoice = choice;
  S = createMatch(choice);
  shownEvents = 0;
  initBoard(S);
  byId('setup').hidden = true;
  byId('match').hidden = false;
  document.body.classList.add('in-match');
  setPaused(false);
}

initSetup(start);
byId('replayBtn').onclick = () => lastChoice && start(lastChoice);
byId('newBtn').onclick = () => {
  S = null;
  byId('match').hidden = true;
  byId('setup').hidden = false;
  document.body.classList.remove('in-match');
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
  if (S && !paused) {
    acc += real * speed;
    let n = 0;
    while (acc >= STEP && n < MAX_STEPS_PER_FRAME) {
      step(S, STEP);
      acc -= STEP;
      n++;
    }
    if (n >= MAX_STEPS_PER_FRAME) acc = 0;
  }
  drawMatch(ctx!, S, paused, view);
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
