// Synthesised sound effects: every sound is built with WebAudio oscillators
// and filtered noise, so the game ships no audio files at all.

export function makeAudio() {
  return {
    ctx: null,
    muted: false,
    master: null,
  };
}

/** Create the audio context on the first user gesture (browsers require it). */
export function unlockAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.35;
    audio.master.connect(audio.ctx.destination);
  } catch {
    audio.ctx = null;
  }
}

function tone(audio, freq, dur, type, vol, slideTo) {
  if (!audio.ctx || audio.muted) return;
  const t0 = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(audio, dur, vol, filterFreq) {
  if (!audio.ctx || audio.muted) return;
  const t0 = audio.ctx.currentTime;
  const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
  const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audio.ctx.createBufferSource();
  src.buffer = buffer;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = audio.ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  src.start(t0);
}

/** Play one named effect. Unknown names are ignored. */
export function playSound(audio, name) {
  if (!audio.ctx || audio.muted) return;
  switch (name) {
    case 'shoot':
      tone(audio, 880, 0.07, 'square', 0.12, 420);
      break;
    case 'enemyShoot':
      tone(audio, 300, 0.12, 'sawtooth', 0.07, 180);
      break;
    case 'explode':
      noise(audio, 0.28, 0.5, 900);
      tone(audio, 160, 0.25, 'triangle', 0.25, 40);
      break;
    case 'hit':
      noise(audio, 0.35, 0.6, 600);
      tone(audio, 110, 0.4, 'sawtooth', 0.3, 35);
      break;
    case 'gem':
      tone(audio, 1320, 0.09, 'sine', 0.18, 1980);
      break;
    case 'dash':
      noise(audio, 0.16, 0.25, 2400);
      break;
    case 'graze':
      tone(audio, 2100, 0.05, 'sine', 0.08, 2600);
      break;
    case 'wave':
      tone(audio, 523, 0.12, 'triangle', 0.2);
      tone(audio, 784, 0.18, 'triangle', 0.2);
      break;
    case 'over':
      tone(audio, 392, 0.25, 'triangle', 0.25, 370);
      tone(audio, 311, 0.25, 'triangle', 0.25, 294);
      tone(audio, 233, 0.5, 'triangle', 0.25, 110);
      break;
    case 'start':
      tone(audio, 440, 0.1, 'triangle', 0.2, 660);
      tone(audio, 880, 0.16, 'triangle', 0.2, 1320);
      break;
    default:
      break;
  }
}
