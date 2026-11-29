// Toppleworks — synthesized sound with WebAudio. No audio files.
// One clear job: every thud, creak, boom and chime, made from oscillators
// and filtered noise, plus a small music-box loop the player can mute.

let ctx = null;
let master = null;
let musicOn = true;
let musicTimer = null;
let soundOn = true;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function setSoundOn(on) {
  soundOn = on;
  if (master) master.gain.value = on ? 0.5 : 0;
}

export function setMusicOn(on) {
  musicOn = on;
  if (!on) stopMusic();
  else startMusic();
}

function noiseBuffer(duration) {
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || !soundOn) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, filterFreq, vol, type = 'lowpass') {
  if (!ctx || !soundOn) return;
  const t0 = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

// Impact sounds, scaled by how hard the hit was (0..1).
export function playImpact(strength) {
  if (!ctx || !soundOn) return;
  const s = Math.min(1, strength);
  noise(0.09 + s * 0.08, 300 + s * 500, 0.15 + s * 0.5);
  tone(90 + s * 40, 0.12, 'sine', 0.2 + s * 0.35, 45);
}

export function playCreak() {
  if (!ctx || !soundOn) return;
  tone(180 + Math.random() * 120, 0.18, 'sawtooth', 0.05, 90);
}

export function playClick() {
  tone(1200, 0.05, 'square', 0.12, 800);
}

export function playPop() {
  tone(500, 0.09, 'sine', 0.25, 900);
}

export function playBoom() {
  noise(0.5, 220, 0.8);
  tone(70, 0.5, 'sine', 0.6, 28);
  noise(0.25, 3000, 0.25, 'highpass');
}

export function playExplode() {
  noise(0.9, 180, 0.9);
  tone(55, 0.8, 'sine', 0.7, 24);
  noise(0.4, 2500, 0.3, 'bandpass');
}

export function playWin() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    setTimeout(() => tone(f, 0.35, 'triangle', 0.3), i * 110);
  });
}

export function playDenied() {
  tone(220, 0.12, 'square', 0.15, 160);
}

// Named sound effects the game calls: 'impact' | 'boom' | 'explode' | 'win' | 'click' | 'pop'.
export function playEffect(name, strength = 0.5) {
  if (!ctx) return;
  if (name === 'impact') playImpact(strength);
  else if (name === 'boom') playBoom();
  else if (name === 'explode') playExplode();
  else if (name === 'win') playWin();
  else if (name === 'click') playClick();
  else if (name === 'pop') playPop();
}

// A gentle music-box loop: C major arpeggio, one note per beat.
const MELODY = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0];
let melodyStep = 0;

export function startMusic() {
  if (!ctx || musicTimer || !musicOn) return;
  musicTimer = setInterval(() => {
    if (!musicOn || !ctx || !soundOn) return;
    tone(MELODY[melodyStep % MELODY.length], 0.5, 'sine', 0.06);
    if (melodyStep % 4 === 0) tone(MELODY[melodyStep % MELODY.length] / 2, 0.6, 'sine', 0.05);
    melodyStep++;
  }, 420);
}

export function stopMusic() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}
