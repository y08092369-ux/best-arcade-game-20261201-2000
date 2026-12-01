// The simulation: one World holds the whole game state and advances it one
// fixed step at a time. It knows nothing about the canvas or the DOM — the
// renderer reads it, and the main loop feeds it input and a sound callback.

import { BEST_KEY, BULLET, COMBO, ENEMY, FIELD, GEM, GRAZE, LIVES, PLAYER, STEP, WAVE } from './config.js';
import { makeRng, range } from './random.js';
import {
  burst, dropGem, drawEnemy, drawPlayer, drawShotsAndFx, fireBullet, fireEnemyBullet,
  makePlayer, makePools, popup, splitEnemy, updateBullets, updateFx, updateGems,
} from './entities.js';
import { buildWaveQueue, burstSize, spawnGroup, spawnInterval, waveBanner, waveBreather, waveClearBonus } from './waves.js';
import { endStep, isHeld, moveVector, wasPressed } from './input.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_PAUSE = 'pause';
export const PHASE_OVER = 'over';

const DEATH_WORDS = {
  mite: 'A mite clipped your hull',
  spinner: 'Caught by spinner fire',
  splitter: 'A splitter rammed you',
  charger: 'A charger speared you',
  bullet: 'Shot down by spinner fire',
};

/** A fresh world. Call reset(seed) before the first step. */
export function makeWorld() {
  return {
    rng: makeRng(1),
    pools: makePools(),
    player: makePlayer(),
    phase: PHASE_TITLE,
    score: 0,
    best: 0,
    lives: LIVES,
    wave: 0,
    kills: 0,
    streak: 0,
    gemStreak: 0,
    gemWindow: 0,
    rushTimer: 0,
    time: 0,
    queue: [],
    spawnTimer: 0,
    breather: 0,
    banner: null,
    shake: 0,
    flash: 0,
    deathReason: '',
    muted: false,
    sfx: () => {},
  };
}

/** Reset to a fresh run from `seed`; the title screen shows until start(). */
export function resetWorld(world, seed) {
  world.rng = makeRng(seed);
  world.pools = makePools();
  world.player = makePlayer();
  world.phase = PHASE_TITLE;
  world.score = 0;
  world.lives = LIVES;
  world.wave = 0;
  world.kills = 0;
  world.streak = 0;
  world.gemStreak = 0;
  world.gemWindow = 0;
  world.rushTimer = 0;
  world.time = 0;
  world.queue = [];
  world.spawnTimer = 0;
  world.breather = 0;
  world.banner = null;
  world.shake = 0;
  world.flash = 0;
  world.deathReason = '';
}

/** The score multiplier from the kill streak, doubled during a shard rush. */
export function multiplier(world) {
  const base = Math.min(COMBO.max, 1 + world.streak * COMBO.perKill);
  return world.rushTimer > 0 ? base * 2 : base;
}

/** Add points, already multiplied, and float the number where it happened. */
export function addScore(world, base, x, y) {
  const pts = Math.round(base * multiplier(world));
  world.score += pts;
  popup(world.pools, x, y, `+${pts}`, '#ffd23f', 16);
  return pts;
}

/** Begin a run: wave 1, fresh score, ship in the middle. */
export function startGame(world) {
  resetWorld(world, (world.rngSeed ?? 1));
  world.phase = PHASE_PLAY;
  world.wave = 1;
  world.queue = buildWaveQueue(world.rng, 1);
  world.spawnTimer = 0.4;
  world.banner = waveBanner(world.rng, 1);
  world.sfx('start');
}

/** Seed the run and keep it for restarts. */
export function seedRun(world, seed) {
  world.rngSeed = seed;
  resetWorld(world, seed);
}

function hurtPlayer(world, kind, x, y) {
  const p = world.player;
  if (p.invuln > 0 || world.phase !== PHASE_PLAY) return;
  world.lives -= 1;
  world.streak = 0;
  world.gemStreak = 0;
  world.rushTimer = 0;
  world.shake = 1;
  world.flash = 0.7;
  world.deathReason = DEATH_WORDS[kind] || DEATH_WORDS.mite;
  p.invuln = PLAYER.invulnerable;
  burst(world.pools, world.rng, x, y, '#ff5d73', 26, 320);
  world.sfx('hit');
  // Mercy: clear every enemy bullet, so one hit never chains into another.
  for (const b of world.pools.bullets) if (b.active && !b.friendly) b.active = false;
  if (world.lives <= 0) {
    p.alive = false;
    world.phase = PHASE_OVER;
    burst(world.pools, world.rng, p.x, p.y, '#37e6ff', 60, 420);
    world.sfx('over');
    if (world.score > world.best) {
      world.best = world.score;
      try { localStorage.setItem(BEST_KEY, String(world.best)); } catch { /* private mode */ }
    }
  }
}

function killEnemy(world, e) {
  e.active = false;
  world.kills += 1;
  world.streak += 1;
  addScore(world, e.score, e.x, e.y);
  burst(world.pools, world.rng, e.x, e.y, ENEMY[e.kind].color, 22, 300);
  world.sfx('explode');
  if (e.kind === 'splitter') splitEnemy(world.pools, world.rng, e.x, e.y, world.wave);
  if (world.rng() < 0.7) dropGem(world.pools, world.rng, e.x, e.y);
}

function updatePlayer(world, input, dt) {
  const p = world.player;
  if (!p.alive) return;
  const mv = moveVector(input);
  // Aim follows the mouse; keyboard-only players aim where they move.
  const dx = input.mouse.x - p.x;
  const dy = input.mouse.y - p.y;
  if (Math.hypot(dx, dy) > 4) p.aim = Math.atan2(dy, dx);
  else if (mv.x !== 0 || mv.y !== 0) p.aim = Math.atan2(mv.y, mv.x);
  // Dash: a burst with brief invulnerability, on a cooldown.
  if (wasPressed(input, 'dash') && p.dashCooldown <= 0 && p.dashTimer <= 0) {
    const d = mv.x !== 0 || mv.y !== 0 ? mv : { x: Math.cos(p.aim), y: Math.sin(p.aim) };
    p.dashX = d.x;
    p.dashY = d.y;
    p.dashTimer = PLAYER.dashTime;
    p.dashCooldown = PLAYER.dashCooldown;
    p.invuln = Math.max(p.invuln, 0.35);
    world.sfx('dash');
  }
  if (p.dashTimer > 0) {
    p.dashTimer -= dt;
    p.vx = p.dashX * PLAYER.dashSpeed;
    p.vy = p.dashY * PLAYER.dashSpeed;
    burst(world.pools, world.rng, p.x, p.y, '#37e6ff', 1, 40);
  } else {
    p.vx += mv.x * PLAYER.accel * dt;
    p.vy += mv.y * PLAYER.accel * dt;
    const drag = Math.exp(-PLAYER.drag * dt);
    p.vx *= drag;
    p.vy *= drag;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > PLAYER.maxSpeed) {
      p.vx = (p.vx / speed) * PLAYER.maxSpeed;
      p.vy = (p.vy / speed) * PLAYER.maxSpeed;
    }
  }
  p.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, p.x + p.vx * dt));
  p.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, p.y + p.vy * dt));
  p.fireTimer -= dt;
  p.dashCooldown -= dt;
  p.invuln -= dt;
  const firing = input.mouse.down || isHeld(input, 'fire');
  if (firing && p.fireTimer <= 0) {
    p.fireTimer = PLAYER.fireInterval;
    fireBullet(world.pools, p);
    world.sfx('shoot');
  }
}

function steer(e, tx, ty, dt) {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy) || 1;
  e.vx += (dx / d) * e.speed * 3 * dt;
  e.vy += (dy / d) * e.speed * 3 * dt;
  const s = Math.hypot(e.vx, e.vy);
  if (s > e.speed) {
    e.vx = (e.vx / s) * e.speed;
    e.vy = (e.vy / s) * e.speed;
  }
  e.x += e.vx * dt;
  e.y += e.vy * dt;
}

function updateEnemy(world, e, dt) {
  const p = world.player;
  if (e.spawnT > 0) {
    e.spawnT -= dt;
    return;
  }
  if (e.kind === 'mite' || e.kind === 'splitter') {
    const wobble = Math.sin(world.time * 3 + e.y * 0.05) * 40;
    steer(e, p.x + wobble, p.y, dt);
  } else if (e.kind === 'spinner') {
    // Hold an orbit around the player and fire on a timer.
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = 260;
    const radial = (d - want) / want;
    const tx = p.x + (dx / d) * want + (-dy / d) * 60;
    const ty = p.y + (dy / d) * want + (dx / d) * 60;
    e.vx += ((tx - e.x) * 1.2 - e.vx) * dt * 2;
    e.vy += ((ty - e.y) * 1.2 - e.vy) * dt * 2;
    void radial;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.shootTimer -= dt;
    if (e.shootTimer <= 0 && p.alive) {
      e.shootTimer = ENEMY.spinner.shootEvery * range(world.rng, 0.85, 1.2);
      fireEnemyBullet(world.pools, e.x, e.y, p.x, p.y, ENEMY.spinner.bulletSpeed);
      world.sfx('enemyShoot');
    }
  } else if (e.kind === 'charger') {
    if (e.state === 'chase') {
      steer(e, p.x, p.y, dt);
      if (Math.hypot(p.x - e.x, p.y - e.y) < 330) {
        e.state = 'telegraph';
        e.stateTimer = ENEMY.charger.telegraph;
        e.tx = p.x;
        e.ty = p.y;
      }
    } else if (e.state === 'telegraph') {
      e.stateTimer -= dt;
      e.vx *= 0.9;
      e.vy *= 0.9;
      e.tx = p.x;
      e.ty = p.y;
      if (e.stateTimer <= 0) {
        e.state = 'charge';
        e.stateTimer = 0.55;
        const a = Math.atan2(e.ty - e.y, e.tx - e.x);
        e.vx = Math.cos(a) * ENEMY.charger.chargeSpeed;
        e.vy = Math.sin(a) * ENEMY.charger.chargeSpeed;
        world.sfx('enemyShoot');
      }
    } else if (e.state === 'charge') {
      e.stateTimer -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.7;
      }
    } else {
      e.stateTimer -= dt;
      e.vx *= 0.9;
      e.vy *= 0.9;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.stateTimer <= 0) e.state = 'chase';
    }
  }
  // Keep enemies inside the field (they entered from outside).
  e.x = Math.min(FIELD.width + 40, Math.max(-40, e.x));
  e.y = Math.min(FIELD.height + 40, Math.max(-40, e.y));
}

function collide(world) {
  const p = world.player;
  // Friendly bullets vs enemies.
  for (const b of world.pools.bullets) {
    if (!b.active || !b.friendly) continue;
    for (const e of world.pools.enemies) {
      if (!e.active || e.spawnT > 0) continue;
      const dx = e.x - b.x;
      const dy = e.y - b.y;
      const r = e.radius + 5;
      if (dx * dx + dy * dy < r * r) {
        b.active = false;
        e.hp -= 1;
        burst(world.pools, world.rng, b.x, b.y, '#8ef6ff', 4, 160);
        if (e.hp <= 0) killEnemy(world, e);
        break;
      }
    }
  }
  if (!p.alive) return;
  // Enemies vs the player, and the graze that pays for close calls.
  for (const e of world.pools.enemies) {
    if (!e.active || e.spawnT > 0) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < e.radius + PLAYER.radius) {
      hurtPlayer(world, e.kind, e.x, e.y);
      if (!p.alive) return;
      // Shove the enemy away so one touch is one hit.
      e.x = p.x + (dx / (d || 1)) * (e.radius + PLAYER.radius + 4);
      e.y = p.y + (dy / (d || 1)) * (e.radius + PLAYER.radius + 4);
    } else if (!e.grazed && d < e.radius + PLAYER.grazeRadius) {
      e.grazed = true;
      world.score += GRAZE.score;
      world.streak += GRAZE.combo;
      popup(world.pools, p.x, p.y - 26, `GRAZE +${GRAZE.score}`, '#8ef6ff', 13);
      world.sfx('graze');
    }
  }
  // Enemy bullets vs the player (and their graze).
  for (const b of world.pools.bullets) {
    if (!b.active || b.friendly) continue;
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < BULLET.enemyRadius + PLAYER.radius) {
      b.active = false;
      hurtPlayer(world, 'bullet', b.x, b.y);
      if (!p.alive) return;
    } else if (!b.grazed && d < BULLET.enemyRadius + PLAYER.grazeRadius) {
      b.grazed = true;
      world.score += GRAZE.score;
      popup(world.pools, p.x, p.y - 26, `GRAZE +${GRAZE.score}`, '#8ef6ff', 13);
      world.sfx('graze');
    }
  }
  // Gems vs the player: five quick pickups trigger a shard rush.
  for (const g of world.pools.gems) {
    if (!g.active) continue;
    const dx = g.x - p.x;
    const dy = g.y - p.y;
    if (dx * dx + dy * dy < (GEM.radius + PLAYER.radius) * (GEM.radius + PLAYER.radius)) {
      g.active = false;
      addScore(world, g.value, g.x, g.y);
      burst(world.pools, world.rng, g.x, g.y, '#ffd23f', 8, 140);
      world.sfx('gem');
      if (world.gemWindow > 0) world.gemStreak += 1;
      else world.gemStreak = 1;
      world.gemWindow = 4;
      if (world.gemStreak >= 5 && world.rushTimer <= 0) {
        world.rushTimer = 5;
        world.gemStreak = 0;
        popup(world.pools, p.x, p.y - 40, 'SHARD RUSH ×2!', '#ffd23f', 20);
      }
    }
  }
}

function updateWaves(world, dt) {
  const alive = world.pools.enemies.some((e) => e.active);
  if (world.queue.length === 0 && !alive) {
    if (world.breather <= 0) {
      world.breather = waveBreather();
      const bonus = waveClearBonus(world.wave);
      world.score += bonus;
      popup(world.pools, FIELD.width / 2, FIELD.height / 2 - 60, `WAVE CLEAR +${bonus}`, '#4ade80', 24);
      world.sfx('wave');
    }
    world.breather -= dt;
    if (world.breather <= 0) {
      world.wave += 1;
      world.queue = buildWaveQueue(world.rng, world.wave);
      world.spawnTimer = 0.5;
      world.banner = waveBanner(world.rng, world.wave);
    }
    return;
  }
  if (world.queue.length > 0) {
    world.spawnTimer -= dt;
    const cap = 12 + world.wave;
    const active = world.pools.enemies.filter((e) => e.active).length;
    if (world.spawnTimer <= 0 && active < cap) {
      world.spawnTimer = spawnInterval(world.wave);
      spawnGroup(world, burstSize(world.rng, world.wave));
    }
  }
}

/** Advance the world one fixed step. `input` is read, `sfx` plays sounds. */
export function stepWorld(world, input, dt) {
  world.time += dt;
  if (world.banner) {
    world.banner.t -= dt;
    if (world.banner.t <= 0) world.banner = null;
  }
  world.shake = Math.max(0, world.shake - dt * 2.2);
  world.flash = Math.max(0, world.flash - dt * 1.8);
  world.gemWindow = Math.max(0, world.gemWindow - dt);
  world.rushTimer = Math.max(0, world.rushTimer - dt);

  if (world.phase === PHASE_TITLE) {
    if (wasPressed(input, 'start')) startGame(world);
    updateFx(world.pools, dt);
    endStep(input);
    return;
  }
  if (world.phase === PHASE_OVER) {
    if (wasPressed(input, 'restart') || wasPressed(input, 'start')) {
      seedRun(world, (world.rngSeed ?? 1) + 1);
      startGame(world);
    }
    updateFx(world.pools, dt);
    updateBullets(world.pools, dt);
    endStep(input);
    return;
  }
  if (world.phase === PHASE_PAUSE) {
    if (wasPressed(input, 'pause') || wasPressed(input, 'start')) world.phase = PHASE_PLAY;
    endStep(input);
    return;
  }
  // PHASE_PLAY
  if (wasPressed(input, 'pause')) {
    world.phase = PHASE_PAUSE;
    endStep(input);
    return;
  }
  if (wasPressed(input, 'mute')) world.muted = !world.muted;
  updatePlayer(world, input, dt);
  for (const e of world.pools.enemies) if (e.active) updateEnemy(world, e, dt);
  updateBullets(world.pools, dt);
  updateGems(world.pools, world.player, dt);
  updateFx(world.pools, dt);
  collide(world);
  if (world.phase === PHASE_PLAY) updateWaves(world, dt);
  endStep(input);
}

/** Read the saved best score (0 when there is none). */
export function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

// Re-export the draw helpers so render.js imports from one place.
export { drawEnemy, drawPlayer, drawShotsAndFx };
export { STEP };
