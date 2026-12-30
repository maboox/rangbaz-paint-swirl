// Tiny synthesized sound effects (no audio files).
let ctx = null;
const on = () => localStorage.getItem('rangbaz.mute') !== '1';
function ac() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }
function tone(freq, dur = 0.12, type = 'sine', vol = 0.15, slide = 0, delay = 0) {
  if (!on()) return; try {
    const a = ac(); const t0 = a.currentTime + delay;
    const o = a.createOscillator(); const g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  } catch { /* audio unavailable */ }
}
function noise(dur = 0.18, vol = 0.25, hp = 1800) {
  if (!on()) return; try {
    const a = ac(); const len = Math.floor(a.sampleRate * dur); const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = a.createBufferSource(); src.buffer = buf; const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = a.createGain(); g.gain.value = vol; src.connect(f).connect(g).connect(a.destination); src.start();
  } catch { /* audio unavailable */ }
}
export const sfx = {
  tick: () => tone(900, 0.04, 'triangle', 0.06),
  slice: () => { noise(0.22, 0.3, 2500); tone(520, 0.18, 'sawtooth', 0.04, -300); },
  miss: () => tone(200, 0.2, 'square', 0.05, -80),
  star: i => tone(660 * Math.pow(1.26, i), 0.18, 'triangle', 0.12),
  done: () => tone(440, 0.25, 'sine', 0.08, 80),
  win: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, 0, i * 0.09)); },
  beep: () => tone(1200, 0.07, 'square', 0.04),
  round: () => { tone(392, 0.12, 'triangle', 0.08); tone(587, 0.16, 'triangle', 0.08, 0, 0.1); },
};

// continuous pour / stir sounds
let pourNode = null;
export function pourSound(on, rate = 1) {
  if (localStorage.getItem('rangbaz.mute') === '1') on = false;
  try {
    if (on && !pourNode) {
      const a = ac(); const len = a.sampleRate * 2; const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 6 + (Math.random() < 0.0015 ? (Math.random() - 0.5) : 0); }
      const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.8;
      const g = a.createGain(); g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.35, a.currentTime + 0.08);
      src.connect(f).connect(g).connect(a.destination); src.start();
      pourNode = { src, g, f };
    }
    if (pourNode) {
      const a = ac();
      if (on) { pourNode.f.frequency.setTargetAtTime(380 + rate * 120, a.currentTime, 0.1); }
      else { pourNode.g.gain.setTargetAtTime(0.0001, a.currentTime, 0.05); const n = pourNode; setTimeout(() => { try { n.src.stop(); } catch { } }, 300); pourNode = null; }
    }
  } catch { /* no audio */ }
}
export function stirSound(dur = 2.6) {
  if (localStorage.getItem('rangbaz.mute') === '1') return;
  try {
    const a = ac(); const len = Math.floor(a.sampleRate * dur); const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const tt = i / a.sampleRate; last = last * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = last * 8 * (0.55 + 0.45 * Math.sin(tt * Math.PI * 2 * 2.2)) * Math.min(1, tt * 4, (dur - tt) * 3); }
    const src = a.createBufferSource(); src.buffer = buf; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = a.createGain(); g.gain.value = 0.5; src.connect(f).connect(g).connect(a.destination); src.start();
  } catch { /* no audio */ }
}
