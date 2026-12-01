// NOVA DRIFT — boot, fixed-step loop, and the ?shot= scenes for screenshots.
// The game runs at a fixed 60 Hz simulation whatever the display's rate; the
// renderer scales the 1280x720 logical field to the window.

import { FIELD, STEP } from './config.js';
import { attachInput, makeInput } from './input.js';
import { makeAudio, playSound, unlockAudio } from './audio.js';
import { loadBest, makeWorld, resetWorld, seedRun, stepWorld } from './world.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot');

const world = makeWorld();
world.best = loadBest();
seedRun(world, seed);
world.sfx = (name) => {
  if (!world.muted) playSound(audio, name);
};

const audio = makeAudio();
const input = makeInput();
attachInput(input, canvas);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  const w = Math.floor(FIELD.width * scale);
  const h = Math.floor(FIELD.height * scale);
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.style.left = `${(window.innerWidth - w) / 2}px`;
  canvas.style.top = `${(window.innerHeight - h) / 2}px`;
  // Map client pixels back to logical field coordinates for the mouse aim.
  input.scale.x = FIELD.width / w;
  input.scale.y = FIELD.height / h;
  input.scale.ox = 0;
  input.scale.oy = 0;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// First gesture unlocks audio (browsers block sound before one).
window.addEventListener('pointerdown', () => unlockAudio(audio), { once: true });
window.addEventListener('keydown', () => unlockAudio(audio), { once: true });

function announce() {
  if (!statusEl) return;
  statusEl.textContent = `Score ${world.score}, wave ${world.wave}, ${world.lives} lives.`;
}

// Screenshot scenes run the real simulation to a fixed frame, then stop.
if (shot) {
  stageShot(shot, world, (w, pilotInput) => stepWorld(w, pilotInput, STEP));
  render(ctx, world);
  announce();
} else {
  let last = performance.now();
  let acc = 0;
  let announced = 0;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    while (acc >= STEP) {
      stepWorld(world, input, STEP);
      acc -= STEP;
    }
    render(ctx, world);
    announced += dt;
    if (announced > 1) {
      announced = 0;
      announce();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
