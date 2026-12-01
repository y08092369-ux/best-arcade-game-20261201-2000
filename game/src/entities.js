// Entities: everything that moves on the field — the player ship, bullets,
// enemies, starshards and particles. Each kind has one spawn, one update and
// one draw function; the world owns the lists and the collisions.

import { BULLET, ENEMY, FIELD, GEM, PALETTE, PLAYER, POOL } from './config.js';
import { angle, intRange, pick, range } from './random.js';

/** The player's ship. */
export function makePlayer() {
  return {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: 0,
    vy: 0,
    aim: -Math.PI / 2,
    fireTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashX: 0,
    dashY: 0,
    invuln: 0,
    alive: true,
  };
}

/** A bullet: friendly ones fly from the ship, enemy ones from spinners. */
export function makeBullet() {
  return { active: false, friendly: true, x: 0, y: 0, vx: 0, vy: 0, life: 0 };
}

/** An enemy: kind is mite | spinner | splitter | charger. */
export function makeEnemy() {
  return {
    active: false,
    kind: 'mite',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    hp: 1,
    radius: 15,
    speed: 120,
    score: 100,
    shootTimer: 0,
    state: 'chase',
    stateTimer: 0,
    tx: 0,
    ty: 0,
    grazed: false,
    spawnT: 0,
  };
}

/** A starshard gem dropped by a destroyed enemy. */
export function makeGem() {
  return { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, value: GEM.score };
}

/** A spark: short-lived visual debris from hits and explosions. */
export function makeParticle() {
  return { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff' };
}

/** Floating score text that rises and fades. */
export function makePopup() {
  return { active: false, x: 0, y: 0, life: 0, text: '', color: '#fff', size: 16 };
}

/** All the entity pools, allocated once. */
export function makePools() {
  const fill = (n, fn) => Array.from({ length: n }, fn);
  return {
    bullets: fill(POOL.bullets, makeBullet),
    enemies: fill(POOL.enemies, makeEnemy),
    gems: fill(POOL.gems, makeGem),
    particles: fill(POOL.particles, makeParticle),
    popups: fill(POOL.popups, makePopup),
  };
}

function take(pool) {
  for (let i = 0; i < pool.length; i += 1) {
    if (!pool[i].active) {
      pool[i].active = true;
      return pool[i];
    }
  }
  return null;
}

/** Fire one friendly bullet from the ship's nose toward its aim. */
export function fireBullet(pools, player) {
  const b = take(pools.bullets);
  if (!b) return;
  b.friendly = true;
  b.x = player.x + Math.cos(player.aim) * (PLAYER.radius + 6);
  b.y = player.y + Math.sin(player.aim) * (PLAYER.radius + 6);
  b.vx = Math.cos(player.aim) * PLAYER.bulletSpeed;
  b.vy = Math.sin(player.aim) * PLAYER.bulletSpeed;
  b.life = PLAYER.bulletLife;
}

/** Fire one enemy bullet from a spinner toward the player. */
export function fireEnemyBullet(pools, x, y, tx, ty, speed) {
  const b = take(pools.bullets);
  if (!b) return;
  const a = Math.atan2(ty - y, tx - x);
  b.friendly = false;
  b.x = x;
  b.y = y;
  b.vx = Math.cos(a) * speed;
  b.vy = Math.sin(a) * speed;
  b.life = 4;
}

/** Spawn an enemy of `kind` at the field edge, outside the player's view. */
export function spawnEnemy(pools, rng, kind, wave) {
  const e = take(pools.enemies);
  if (!e) return null;
  const spec = ENEMY[kind];
  const side = intRange(rng, 0, 3);
  const m = 30;
  if (side === 0) { e.x = range(rng, 0, FIELD.width); e.y = -m; }
  else if (side === 1) { e.x = FIELD.width + m; e.y = range(rng, 0, FIELD.height); }
  else if (side === 2) { e.x = range(rng, 0, FIELD.width); e.y = FIELD.height + m; }
  else { e.x = -m; e.y = range(rng, 0, FIELD.height); }
  e.kind = kind;
  e.hp = spec.hp;
  e.radius = spec.radius;
  e.speed = spec.speed * (1 + (wave - 1) * 0.07);
  e.score = spec.score;
  e.shootTimer = range(rng, 1, spec.shootEvery ?? 2.6);
  e.state = 'chase';
  e.stateTimer = 0;
  e.vx = 0;
  e.vy = 0;
  e.grazed = false;
  e.spawnT = 0.6;
  return e;
}

/** A splitter bursts into three mites where it died. */
export function splitEnemy(pools, rng, x, y, wave) {
  for (let i = 0; i < 3; i += 1) {
    const e = take(pools.enemies);
    if (!e) return;
    const spec = ENEMY.mite;
    const a = angle(rng);
    e.kind = 'mite';
    e.x = x + Math.cos(a) * 20;
    e.y = y + Math.sin(a) * 20;
    e.hp = spec.hp;
    e.radius = spec.radius;
    e.speed = spec.speed * (1 + (wave - 1) * 0.07) * 1.25;
    e.score = spec.score;
    e.shootTimer = 0;
    e.state = 'chase';
    e.stateTimer = 0;
    e.vx = Math.cos(a) * 140;
    e.vy = Math.sin(a) * 140;
    e.grazed = false;
    e.spawnT = 0;
  }
}

/** Drop a starshard where an enemy died. */
export function dropGem(pools, rng, x, y) {
  const g = take(pools.gems);
  if (!g) return;
  g.x = x;
  g.y = y;
  const a = angle(rng);
  g.vx = Math.cos(a) * range(rng, 20, 80);
  g.vy = Math.sin(a) * range(rng, 20, 80);
  g.life = GEM.life;
  g.value = GEM.score;
}

/** Burst of sparks at a point. */
export function burst(pools, rng, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const p = take(pools.particles);
    if (!p) return;
    const a = angle(rng);
    const s = range(rng, speed * 0.3, speed);
    p.x = x;
    p.y = y;
    p.vx = Math.cos(a) * s;
    p.vy = Math.sin(a) * s;
    p.maxLife = range(rng, 0.25, 0.6);
    p.life = p.maxLife;
    p.size = range(rng, 2, 5);
    p.color = pick(rng, [color, '#ffffff', color]);
  }
}

/** Floating text at a point. */
export function popup(pools, x, y, text, color, size) {
  const p = take(pools.popups);
  if (!p) return;
  p.x = x;
  p.y = y;
  p.life = 0.9;
  p.text = text;
  p.color = color;
  p.size = size || 16;
}

/** Move all bullets one step; dead ones go inactive. */
export function updateBullets(pools, dt) {
  for (const b of pools.bullets) {
    if (!b.active) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
      b.active = false;
    }
  }
}

/** Move gems one step; they drift, slow down, then home in when close. */
export function updateGems(pools, player, dt) {
  for (const g of pools.gems) {
    if (!g.active) continue;
    const dx = player.x - g.x;
    const dy = player.y - g.y;
    const d = Math.hypot(dx, dy);
    if (player.alive && d < GEM.magnetRadius) {
      const pull = 900 * (1 - d / GEM.magnetRadius) + 200;
      g.vx += (dx / (d || 1)) * pull * dt;
      g.vy += (dy / (d || 1)) * pull * dt;
    }
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.vx *= 0.96;
    g.vy *= 0.96;
    g.life -= dt;
    if (g.life <= 0) g.active = false;
  }
}

/** Fade particles and popups one step. */
export function updateFx(pools, dt) {
  for (const p of pools.particles) {
    if (!p.active) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
    if (p.life <= 0) p.active = false;
  }
  for (const p of pools.popups) {
    if (!p.active) continue;
    p.y -= 42 * dt;
    p.life -= dt;
    if (p.life <= 0) p.active = false;
  }
}

/** Draw one enemy by kind: bold vector shapes with a bright core. */
export function drawEnemy(ctx, e, time) {
  const spec = ENEMY[e.kind];
  const c = spec.color;
  ctx.save();
  ctx.translate(e.x, e.y);
  if (e.spawnT > 0) ctx.globalAlpha = 0.35 + 0.65 * (1 - e.spawnT / 0.6);
  ctx.fillStyle = c;
  ctx.strokeStyle = c;
  ctx.lineWidth = 2;
  if (e.kind === 'mite') {
    // Spiked shard: a diamond with teeth.
    ctx.beginPath();
    ctx.moveTo(0, -e.radius);
    ctx.lineTo(e.radius * 0.7, 0);
    ctx.lineTo(0, e.radius);
    ctx.lineTo(-e.radius * 0.7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.kind === 'spinner') {
    // Ring with orbiting prongs.
    ctx.beginPath();
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a0a3d';
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      const a = time * 2 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * e.radius, Math.sin(a) * e.radius, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (e.kind === 'splitter') {
    // Hex shell that cracks as it takes damage.
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      const x = Math.cos(a) * e.radius;
      const y = Math.sin(a) * e.radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-e.radius * 0.5, -e.radius * 0.4);
    ctx.lineTo(0, 0);
    ctx.lineTo(e.radius * 0.5, -e.radius * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(e.hp), 0, 1);
  } else {
    // Charger: arrowhead, flashing white while it telegraphs.
    if (e.state === 'telegraph' && Math.floor(time * 14) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
    }
    const a = Math.atan2(e.ty - e.y, e.tx - e.x);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(e.radius + 6, 0);
    ctx.lineTo(-e.radius * 0.8, e.radius * 0.75);
    ctx.lineTo(-e.radius * 0.4, 0);
    ctx.lineTo(-e.radius * 0.8, -e.radius * 0.75);
    ctx.closePath();
    ctx.fill();
    if (e.state === 'telegraph') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(e.radius, 0);
      ctx.lineTo(220, 0);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

/** Draw the player's ship: a dart with a glowing core and a dash trail. */
export function drawPlayer(ctx, player, time) {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.aim);
  if (player.invuln > 0 && Math.floor(time * 16) % 2 === 0) ctx.globalAlpha = 0.35;
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-14, 13);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-14, -13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.playerCore;
  ctx.beginPath();
  ctx.arc(2, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draw bullets, gems, particles and popups. */
export function drawShotsAndFx(ctx, pools, time) {
  for (const b of pools.bullets) {
    if (!b.active) continue;
    // A short trail makes fast bullets read at a glance.
    ctx.strokeStyle = b.friendly ? PALETTE.bullet : PALETTE.enemyBullet;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = b.friendly ? '#ffffff' : PALETTE.enemyBullet;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.friendly ? BULLET.radius : BULLET.enemyRadius, 0, Math.PI * 2);
    ctx.fill();
    if (!b.friendly) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const g of pools.gems) {
    if (!g.active) continue;
    const pulse = 1 + 0.18 * Math.sin(time * 6 + g.x);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.gem;
    const s = GEM.radius * pulse;
    ctx.fillRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
    ctx.fillStyle = '#fff7cc';
    ctx.fillRect(-s * 0.35, -s * 0.35, s * 0.7, s * 0.7);
    ctx.restore();
  }
  for (const p of pools.particles) {
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of pools.popups) {
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / 0.9);
    ctx.fillStyle = p.color;
    ctx.font = `bold ${p.size}px ${'system-ui, sans-serif'}`;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}
