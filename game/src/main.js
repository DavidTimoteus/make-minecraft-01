// Skybreak Isle boots here: build the renderer, HUD, sound and input, then either play normally or
// stage one of the screenshot scenes named in ?shot=. The clock clamps its step so a slow frame can
// never tunnel the player through the isle.
import { createRenderer } from './gl.js';
import { createUi } from './ui.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createGame, MODE } from './game.js';
import { stageShot } from './shots.js';
import { BEST_KEY } from './config.js';

const canvas = document.getElementById('scene');
const ui = createUi();
const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(canvas);
const game = createGame({ renderer, ui, audio, input });

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 90210);
let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY) || 0);
} catch {
  best = 0;
}

window.__game = game;
window.__shotReady = false;

function freshSeed() {
  return (Math.random() * 1e9) | 0;
}

function rememberBest() {
  if (game.mode === MODE.END && game.run.score > best) {
    best = game.run.score;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      /* storage can be blocked; the run still counts */
    }
  }
}

if (shot) {
  game.newRun(seed);
  stageShot(shot, game);
} else {
  game.newRun(seed);
  game.setMode(MODE.TITLE);
  ui.showTitle(best);

  ui.els.start.addEventListener('click', () => {
    audio.unlock();
    audio.ui();
    game.startRun(freshSeed());
  });
  ui.els.restart.addEventListener('click', () => {
    audio.unlock();
    audio.ui();
    game.startRun(freshSeed());
  });
  canvas.addEventListener('mousedown', () => {
    if (game.mode === MODE.PLAY && !input.isLocked()) {
      audio.unlock();
      input.lock();
    }
  });
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && (game.mode === MODE.PLAY || game.mode === MODE.END)) {
      audio.unlock();
      game.startRun(freshSeed());
    }
  });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (shot) {
    game.animate(dt);
  } else {
    rememberBest();
    game.update(dt);
  }
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener('resize', () => renderer.resize());
