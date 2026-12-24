// Ses dosyası yok; tüm efektler WebAudio ile üretilir.
let ac = null, noise = null, out = null;

export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ac) {
    ac = new AC();
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    out = ac.createGain();
    out.gain.value = 0.7;
    out.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
}
export const ready = () => ac?.state === 'running';

function burst({ type = 'bandpass', f = 1000, q = 1, gain = 0.5, len = 0.1, at = 0, sweep = 1 }) {
  const t = ac.currentTime + at, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; s.loop = true;
  fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  fl.frequency.exponentialRampToValueAtTime(Math.max(40, f * sweep), t + len);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  s.connect(fl).connect(g).connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02);
}
function tone({ f = 440, to = f, gain = 0.3, len = 0.15, at = 0, type = 'sine' }) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + len + 0.02);
}

const fx = {
  hit(p = 1, putter = false) {
    if (putter) { tone({ f: 1250, to: 820, gain: 0.25 + p * 0.2, len: 0.07 }); burst({ f: 2400, q: 2, gain: 0.12, len: 0.03 }); return; }
    burst({ f: 3200, q: 0.8, gain: 0.5 + p * 0.5, len: 0.05 });
    tone({ f: 1900, to: 900, gain: 0.35 * p, len: 0.09, type: 'triangle' });
    tone({ f: 240, to: 90, gain: 0.5 * p, len: 0.12 });
    burst({ f: 900, q: 0.6, gain: 0.16 * p, len: 0.5, at: 0.02, sweep: 0.3 });
  },
  bounce(v = 0.5) { tone({ f: 150, to: 70, gain: 0.45 * v, len: 0.09 }); burst({ type: 'lowpass', f: 700, gain: 0.25 * v, len: 0.07 }); },
  sand() { burst({ type: 'highpass', f: 2200, gain: 0.35, len: 0.3, sweep: 0.5 }); },
  tree() { for (let i = 0; i < 4; i++) burst({ f: 3000 + i * 700, q: 0.7, gain: 0.2, len: 0.16, at: i * 0.05 }); },
  trunk() { tone({ f: 420, to: 210, gain: 0.5, len: 0.08, type: 'triangle' }); burst({ f: 1200, gain: 0.3, len: 0.05 }); },
  lip() { tone({ f: 900, to: 700, gain: 0.2, len: 0.05, type: 'triangle' }); },
  splash() { burst({ f: 700, q: 0.5, gain: 0.7, len: 0.7, sweep: 2.4 }); tone({ f: 320, to: 110, gain: 0.3, len: 0.25 }); },
  holed() {
    [0, 0.09, 0.16, 0.21].forEach((at, i) => tone({ f: 620 - i * 60, to: 380, gain: 0.35 - i * 0.06, len: 0.06, at, type: 'triangle' }));
    [523, 659, 784, 1047].forEach((f, i) => tone({ f, gain: 0.16, len: 0.5, at: 0.4 + i * 0.09, type: 'triangle' }));
  },
  tick() { tone({ f: 1400, gain: 0.14, len: 0.05 }); },
};
export function play(name, ...args) { if (ready() && fx[name]) fx[name](...args); }
