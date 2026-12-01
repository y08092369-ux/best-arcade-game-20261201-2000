// Wave director: what spawns, in what mix, and how fast the pressure rises.
// Wave N has a budget of enemies; the mix shifts from mites toward spinners,
// splitters and chargers as the waves climb, and spawns come in small groups.

import { WAVE } from './config.js';
import { spawnEnemy } from './entities.js';
import { intRange, range } from './random.js';

/** Build the spawn queue for a wave: an array of enemy kinds. */
export function buildWaveQueue(rng, wave) {
  const budget = WAVE.baseBudget + WAVE.budgetPerWave * wave;
  const queue = [];
  for (let i = 0; i < budget; i += 1) {
    const roll = rng();
    if (wave >= 4 && roll < 0.12) queue.push('charger');
    else if (wave >= 3 && roll < 0.3) queue.push('splitter');
    else if (wave >= 2 && roll < 0.52) queue.push('spinner');
    else queue.push('mite');
  }
  // Shuffle so the wave never opens with the same kind twice in a row.
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = intRange(rng, 0, i);
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return queue;
}

/** How long between spawns at this wave: faster as waves climb. */
export function spawnInterval(wave) {
  return Math.max(0.35, 1.05 - wave * 0.06);
}

/** A burst of 2–3 at once on later waves, to keep the pressure readable. */
export function burstSize(rng, wave) {
  if (wave < 3) return 1;
  return rng() < 0.35 ? 2 : 1;
}

/** Spawn the next group from the queue at the field edge. */
export function spawnGroup(world, count) {
  for (let i = 0; i < count && world.queue.length > 0; i += 1) {
    const kind = world.queue.shift();
    spawnEnemy(world.pools, world.rng, kind, world.wave);
  }
}

/** Seconds of breather after a wave is cleared, before the next begins. */
export function waveBreather() {
  return WAVE.breather;
}

/** Points for clearing a wave, scaled a little with the wave number. */
export function waveClearBonus(wave) {
  return WAVE.clearBonus + (wave - 1) * 100;
}

/** A short label for the wave banner, e.g. "WAVE 3 — CHARGERS INBOUND". */
export function waveBanner(rng, wave) {
  const notes = [];
  if (wave >= 2) notes.push('SPINNERS INBOUND');
  if (wave >= 3) notes.push('SPLITTERS INBOUND');
  if (wave >= 4) notes.push('CHARGERS INBOUND');
  if (wave >= 6) notes.push('THE DRIFT THICKENS');
  const note = notes.length > 0 ? notes[intRange(rng, 0, notes.length - 1)] : 'MITES INBOUND';
  return { title: `WAVE ${wave}`, note, t: 2 };
}
