// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (chase the nearest gem, keep clear of enemies, fire at the
// nearest enemy, dash when one gets too close), so the frame is what a short
// game really looks like and the same seed always gives the same frame.

import { FIELD, PLAYER, STEP } from './config.js';
import { PHASE_OVER, PHASE_PLAY, PHASE_TITLE, startGame } from './world.js';

const START_SECONDS = 4;
/** The play scene searches this window for its busiest frame. */
const PLAY_WINDOW_SECONDS = 45;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** The autopilot's input for one step: a fake keyboard + mouse state. */
function pilotInput(world, brave) {
  const p = world.player;
  const input = {
    held: new Set(),
    pressed: new Set(),
    mouse: { x: p.x, y: p.y - 200, down: true, rightDown: false },
    scale: { x: 1, y: 1, ox: 0, oy: 0 },
  };
  // Nearest live enemy and nearest gem.
  let enemy = null;
  let enemyD = Infinity;
  for (const e of world.pools.enemies) {
    if (!e.active || e.spawnT > 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < enemyD) { enemyD = d; enemy = e; }
  }
  let gem = null;
  let gemD = Infinity;
  for (const g of world.pools.gems) {
    if (!g.active) continue;
    const d = Math.hypot(g.x - p.x, g.y - p.y);
    if (d < gemD) { gemD = d; gem = g; }
  }
  // Aim at the nearest enemy, leading it by the bullet's flight time.
  if (enemy) {
    const flight = enemyD / 760;
    input.mouse.x = enemy.x + enemy.vx * flight;
    input.mouse.y = enemy.y + enemy.vy * flight;
  }
  // Move: hunt when the field is nearly clear (close in and finish the last
  // enemies off), else keep clear of the nearest enemy and drift to centre.
  // A gem nearby is always worth chasing.
  const activeCount = world.pools.enemies.filter((e) => e.active).length;
  let mx = 0;
  let my = 0;
  if (gem && gemD < 260) {
    mx = gem.x - p.x;
    my = gem.y - p.y;
  } else if (enemy && activeCount <= 2) {
    mx = enemy.x - p.x;
    my = enemy.y - p.y;
  } else if (enemy) {
    const d = Math.max(1, enemyD);
    mx = (p.x - enemy.x) / d;
    my = (p.y - enemy.y) / d;
    // …but drift toward the middle so the ship never hugs a wall.
    mx += (FIELD.width / 2 - p.x) / FIELD.width;
    my += (FIELD.height / 2 - p.y) / FIELD.height;
  } else {
    mx = FIELD.width / 2 - p.x;
    my = FIELD.height / 2 - p.y;
  }
  const len = Math.hypot(mx, my) || 1;
  mx /= len;
  my /= len;
  if (mx < -0.3) input.held.add('ArrowLeft');
  if (mx > 0.3) input.held.add('ArrowRight');
  if (my < -0.3) input.held.add('ArrowUp');
  if (my > 0.3) input.held.add('ArrowDown');
  // Dash when an enemy closes in — unless this is the end scene's pilot,
  // which never dashes and gets caught out as the waves speed up.
  if (brave && enemy && enemyD < 150 && p.dashCooldown <= 0) input.pressed.add('ShiftLeft');
  return input;
}

/** How busy the frame is: enemies count most, then bullets and gems. */
function busyness(world) {
  let n = 0;
  for (const e of world.pools.enemies) if (e.active) n += 3;
  for (const b of world.pools.bullets) if (b.active) n += 1;
  for (const g of world.pools.gems) if (g.active) n += 2;
  for (const p of world.pools.particles) if (p.active) n += 0.2;
  // Prefer frames where the ship is out in the open, not hugging a wall.
  const p = world.player;
  if (p.x > 256 && p.x < 1024 && p.y > 144 && p.y < 576) n += 12;
  return n;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it. `stepFn` advances the world one
 * fixed step under the autopilot input it is given.
 *
 * The play scene runs the window twice: once to find the busiest frame, then
 * again from the same seed to stop exactly there, so the shot shows the game
 * at its liveliest instead of at an arbitrary second.
 */
export function stageShot(name, world, stepFn) {
  world.phase = PHASE_TITLE;
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      stepFn(world, pilotInput(world, true));
    }
    return { phase: PHASE_TITLE };
  }
  if (name === 'play') {
    startGame(world);
    let bestStep = 0;
    let bestScore = -1;
    const total = Math.floor(PLAY_WINDOW_SECONDS / STEP);
    for (let i = 0; i < total; i += 1) {
      if (world.phase === PHASE_OVER) break;
      stepFn(world, pilotInput(world, true));
      if (i % 6 === 0) {
        const busy = busyness(world);
        if (busy > bestScore) {
          bestScore = busy;
          bestStep = i + 1;
        }
      }
    }
    startGame(world);
    for (let i = 0; i < bestStep; i += 1) {
      if (world.phase === PHASE_OVER) break;
      stepFn(world, pilotInput(world, true));
    }
    return { phase: world.phase === PHASE_OVER ? PHASE_OVER : PHASE_PLAY };
  }
  startGame(world);
  const limit = END_LIMIT_SECONDS;
  const brave = false;
  for (let i = 0; i < limit / STEP; i += 1) {
    if (world.phase === PHASE_OVER) break;
    stepFn(world, pilotInput(world, brave));
  }
  return { phase: world.phase === PHASE_OVER ? PHASE_OVER : PHASE_PLAY };
}

export { PHASE_OVER, PHASE_PLAY, PHASE_TITLE, PLAYER };
