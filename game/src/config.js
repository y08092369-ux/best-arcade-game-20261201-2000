// NOVA DRIFT — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  accel: 2600,
  maxSpeed: 360,
  drag: 4.2,
  fireInterval: 0.13,
  bulletSpeed: 760,
  bulletLife: 1.4,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.5,
  invulnerable: 1.6,
  grazeRadius: 34,
};

export const LIVES = 3;

/** Enemy kinds: chaser, shooter, splitter, charger. */
export const ENEMY = {
  mite: { radius: 15, hp: 1, speed: 120, score: 100, color: '#ff5d73' },
  spinner: { radius: 18, hp: 2, speed: 70, score: 150, color: '#c77dff', shootEvery: 2.6, bulletSpeed: 200 },
  splitter: { radius: 26, hp: 3, speed: 55, score: 200, color: '#ff9f1c' },
  charger: { radius: 17, hp: 2, speed: 90, score: 250, color: '#ff4d6d', telegraph: 0.7, chargeSpeed: 520 },
};

export const BULLET = { radius: 5, enemyRadius: 6 };

export const GEM = { radius: 9, score: 50, magnetRadius: 130, life: 9 };

/** Combo: each kill adds one streak; multiplier = 1 + streak * 0.1, capped. */
export const COMBO = { perKill: 0.1, max: 3, resetOnHit: true };

/** Graze: an enemy bullet or enemy passing close without hitting. */
export const GRAZE = { score: 25, combo: 0.05 };

/** Wave clear bonus and the breather before the next wave. */
export const WAVE = { clearBonus: 500, breather: 2.2, baseBudget: 6, budgetPerWave: 4 };

/** How many of each thing can exist at once; pools are allocated once. */
export const POOL = { bullets: 128, enemies: 48, gems: 64, particles: 320, popups: 24 };

export const PALETTE = {
  backdrop: '#070a18',
  nebulaA: '#1b1040',
  nebulaB: '#0b2b3a',
  star: '#dfe8ff',
  player: '#37e6ff',
  playerCore: '#eafcff',
  bullet: '#8ef6ff',
  enemyBullet: '#ff8fa3',
  gem: '#ffd23f',
  panel: '#10182e',
  panelEdge: '#2b3f66',
  text: '#eef3ff',
  muted: '#8b98b8',
  danger: '#ff5d73',
  good: '#4ade80',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'nova-drift.best';
