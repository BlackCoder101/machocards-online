// Small sound effects made with the Web Audio API (no sound files needed).
let ctx = null;
let master = null;
let enabled = true;
try {
  enabled = localStorage.getItem('mc-sound') !== 'off';
} catch (e) {
  /* ignore */
}

export function soundOn() {
  return enabled;
}
export function setSound(on) {
  enabled = on;
  try {
    localStorage.setItem('mc-sound', on ? 'on' : 'off');
  } catch (e) {
    /* ignore */
  }
}

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(t, freq, dur, type = 'sine', gain = 0.2, glide) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(t, dur, freq = 2500, gain = 0.25) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.value = gain;
  s.connect(f).connect(g).connect(master);
  s.start(t);
}

const SFX = {
  snap: (t) => noise(t, 0.07, 3200, 0.35),
  flip: (t) => {
    noise(t, 0.05, 2600, 0.2);
    noise(t + 0.08, 0.05, 2900, 0.2);
  },
  shuffle: (t) => {
    for (let i = 0; i < 16; i++) noise(t + i * 0.045, 0.04, 2000 + Math.random() * 2000, 0.16);
  },
  ping: (t) => tone(t, 880, 0.18, 'sine', 0.15),
  win: (t) => [523, 659, 784].forEach((f, i) => tone(t + i * 0.08, f, 0.22, 'triangle', 0.18)),
  round: (t) => [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.1, f, 0.3, 'triangle', 0.2)),
  gba: (t) => {
    tone(t, 220, 0.35, 'sawtooth', 0.15, 110);
    tone(t + 0.12, 160, 0.4, 'square', 0.1, 80);
  },
};

export function sfx(name) {
  if (!enabled || !ctx || !SFX[name]) return;
  try {
    SFX[name](ctx.currentTime + 0.01);
  } catch (e) {
    /* ignore */
  }
}
