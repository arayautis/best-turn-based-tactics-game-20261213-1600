// Synthesised WebAudio only: lantern chimes, harpoon thunks, tide splashes.
// No audio files, no network. Starts on the first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export function sfx(name) {
  switch (name) {
    case 'select': tone(880, 0.08, 'sine', 0.07); break;
    case 'move': tone(320, 0.14, 'triangle', 0.06, 460); break;
    case 'hit': noiseBurst(0.16, 0.14); tone(140, 0.18, 'square', 0.07, 70); break;
    case 'miss': tone(700, 0.16, 'sine', 0.06, 300); break;
    case 'kill': tone(520, 0.3, 'triangle', 0.12, 130); noiseBurst(0.3, 0.1, 0.05); break;
    case 'heal': tone(660, 0.18, 'sine', 0.09); tone(990, 0.24, 'sine', 0.09, null, 0.12); break;
    case 'splash': noiseBurst(0.35, 0.12); tone(240, 0.3, 'sine', 0.08, 90); break;
    case 'bell': tone(196, 0.7, 'sine', 0.14); tone(294, 0.6, 'sine', 0.07, null, 0.02); break;
    case 'turn': tone(523, 0.1, 'triangle', 0.06); tone(784, 0.12, 'triangle', 0.06, null, 0.09); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.11, null, i * 0.14)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'sine', 0.11, null, i * 0.18)); break;
    default: break;
  }
}
