// Rendering: the starfield backdrop, the entities, the HUD and the screens.
// Everything is drawn on one canvas in the fixed 1280x720 logical field.

import { FIELD, FONT, LIVES, PALETTE, PLAYER } from './config.js';
import { makeRng, range } from './random.js';
import { drawEnemy, drawPlayer, drawShotsAndFx } from './entities.js';
import { multiplier } from './world.js';
import { PHASE_OVER, PHASE_PAUSE, PHASE_PLAY, PHASE_TITLE } from './world.js';

/** A heart shape, drawn at (x, y) with the given size and colour. */
function drawHeart(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-11, -4, -6, -12, 0, -6);
  ctx.bezierCurveTo(6, -12, 11, -4, 0, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// The backdrop never changes with the run: one seeded starfield and two
// nebula blobs, painted once onto an offscreen canvas and blitted per frame.
let backdrop = null;
function getBackdrop() {
  if (backdrop) return backdrop;
  const rng = makeRng(20261201);
  backdrop = document.createElement('canvas');
  backdrop.width = FIELD.width;
  backdrop.height = FIELD.height;
  const b = backdrop.getContext('2d');
  b.fillStyle = PALETTE.backdrop;
  b.fillRect(0, 0, FIELD.width, FIELD.height);
  const nebula = (x, y, r, color) => {
    const g = b.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = g;
    b.fillRect(x - r, y - r, r * 2, r * 2);
  };
  nebula(240, 150, 420, 'rgba(60,30,120,0.55)');
  nebula(1080, 560, 460, 'rgba(10,70,90,0.5)');
  nebula(900, 110, 300, 'rgba(120,20,70,0.28)');
  for (let layer = 0; layer < 3; layer += 1) {
    const count = 70 + layer * 50;
    for (let i = 0; i < count; i += 1) {
      const x = range(rng, 0, FIELD.width);
      const y = range(rng, 0, FIELD.height);
      const s = 0.6 + layer * 0.7 + rng() * 0.9;
      b.globalAlpha = 0.35 + layer * 0.25 + rng() * 0.3;
      b.fillStyle = rng() < 0.12 ? '#ffd23f' : PALETTE.star;
      b.fillRect(x, y, s, s);
    }
  }
  b.globalAlpha = 1;
  return backdrop;
}

/** The HUD: score at the top, wave at the left, lives at the right. */
function drawHud(ctx, world) {
  const mult = multiplier(world);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  // Score, dead centre at the top.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('S C O R E', FIELD.width / 2, 12);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(String(world.score).padStart(6, '0'), FIELD.width / 2, 28);
  // Combo meter under the score.
  if (world.streak >= 3) {
    ctx.fillStyle = world.rushTimer > 0 ? PALETTE.gem : PALETTE.player;
    ctx.font = `800 16px ${FONT}`;
    const label = world.rushTimer > 0
      ? `SHARD RUSH ×${mult.toFixed(1)}`
      : `COMBO ×${mult.toFixed(1)}  ·  ${world.streak} STREAK`;
    ctx.fillText(label, FIELD.width / 2, 66);
  }
  // Wave, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('W A V E', 20, 12);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(String(world.wave), 20, 28);
  const remaining = world.queue.length + world.pools.enemies.filter((e) => e.active).length;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText(remaining > 0 ? `${remaining} HOSTILES LEFT` : 'WAVE CLEAR!', 20, 62);
  // Lives, top right: hearts in a corner.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('L I V E S', FIELD.width - 20, 12);
  for (let i = 0; i < LIVES; i += 1) {
    const x = FIELD.width - 28 - i * 30;
    drawHeart(ctx, x, 48, 22, i < world.lives ? '#ff5d73' : '#2b3f66');
  }
  // Dash cooldown bar under the hearts.
  const p = world.player;
  const ready = p.dashCooldown <= 0;
  const frac = ready ? 1 : 1 - p.dashCooldown / 1.5;
  ctx.fillStyle = '#1c2740';
  ctx.fillRect(FIELD.width - 140, 66, 120, 7);
  ctx.fillStyle = ready ? PALETTE.player : PALETTE.muted;
  ctx.fillRect(FIELD.width - 140, 66, 120 * Math.max(0, Math.min(1, frac)), 7);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 11px ${FONT}`;
  ctx.fillText(ready ? 'DASH READY [SHIFT]' : 'DASH…', FIELD.width - 20, 78);
  // Best score, bottom right, small.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText(`BEST ${Math.max(world.best, world.score)}`, FIELD.width - 20, FIELD.height - 24);
  if (world.muted) ctx.fillText('MUTED [M]', FIELD.width - 20, FIELD.height - 44);
}

function drawBanner(ctx, world) {
  if (!world.banner) return;
  const alpha = Math.min(1, world.banner.t);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 54px ${FONT}`;
  ctx.fillText(world.banner.title, FIELD.width / 2, FIELD.height / 2 - 90);
  ctx.fillStyle = PALETTE.gem;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText(world.banner.note, FIELD.width / 2, FIELD.height / 2 - 48);
  ctx.restore();
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(4,6,16,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.player;
  ctx.font = `800 84px ${FONT}`;
  ctx.fillText('NOVA DRIFT', FIELD.width / 2, 190);
  ctx.fillStyle = PALETTE.gem;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText('BLAST THE DRIFT · CHAIN THE COMBO · DASH THROUGH DANGER', FIELD.width / 2, 248);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 17px ${FONT}`;
  const lines = [
    'WASD / ARROWS — fly      MOUSE — aim      HOLD CLICK / SPACE — fire',
    'SHIFT / RIGHT-CLICK — dash through bullets      GRAZE enemies for bonus points',
    'Collect 5 starshards fast for a SHARD RUSH — double points for 5 seconds',
  ];
  lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 310 + i * 28));
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText(world.best > 0 ? `BEST SCORE  ${world.best}` : 'NO RUNS YET — SET THE FIRST BEST', FIELD.width / 2, 420);
  const pulse = 0.65 + 0.35 * Math.sin(world.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', FIELD.width / 2, 480);
  ctx.globalAlpha = 1;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 13px ${FONT}`;
  ctx.fillText('3 lives · waves get faster and meaner · P pauses · M mutes', FIELD.width / 2, 540);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(4,6,16,0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 56px ${FONT}`;
  ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 20);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 18px ${FONT}`;
  ctx.fillText('Press P to resume', FIELD.width / 2, FIELD.height / 2 + 30);
}

function drawOver(ctx, world) {
  ctx.fillStyle = 'rgba(10,4,10,0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.danger;
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText('GAME OVER', FIELD.width / 2, 170);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 19px ${FONT}`;
  ctx.fillText(world.deathReason, FIELD.width / 2, 224);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 14px ${FONT}`;
  ctx.fillText('F I N A L   S C O R E', FIELD.width / 2, 292);
  ctx.fillStyle = PALETTE.gem;
  ctx.font = `800 72px ${FONT}`;
  ctx.fillText(String(world.score), FIELD.width / 2, 350);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 19px ${FONT}`;
  ctx.fillText(`Wave ${world.wave}  ·  ${world.kills} destroyed  ·  Best ${Math.max(world.best, world.score)}`, FIELD.width / 2, 420);
  const pulse = 0.65 + 0.35 * Math.sin(world.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText('PRESS R FOR AN INSTANT REMATCH', FIELD.width / 2, 490);
  ctx.globalAlpha = 1;
}

/** Draw the whole frame for the world's current phase. */
export function render(ctx, world) {
  ctx.save();
  // Screen shake while the shake timer runs.
  if (world.shake > 0) {
    const mag = world.shake * 9;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  ctx.drawImage(getBackdrop(), 0, 0);
  const pools = world.pools;
  for (const e of pools.enemies) if (e.active) drawEnemy(ctx, e, world.time);
  if (world.player.alive && world.phase !== PHASE_TITLE) drawPlayer(ctx, world.player, world.time);
  drawShotsAndFx(ctx, pools, world.time);
  ctx.restore();
  // Red flash on taking a hit.
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255,40,70,${(world.flash * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
  if (world.phase === PHASE_PLAY || world.phase === PHASE_PAUSE) drawHud(ctx, world);
  drawBanner(ctx, world);
  if (world.phase === PHASE_TITLE) drawTitle(ctx, world);
  else if (world.phase === PHASE_PAUSE) drawPause(ctx);
  else if (world.phase === PHASE_OVER) drawOver(ctx, world);
}

export { PHASE_OVER, PHASE_PAUSE, PHASE_PLAY, PHASE_TITLE };
