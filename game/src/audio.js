// Every sound in Skybreak Isle is made here with WebAudio: a filtered noise knock while mining, a
// soft clunk for placing, a bell for a crystal, a long low grind when the rim gives way, and short
// tones for the beacon and the end of a run. Not one audio file is loaded.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    const length = Math.floor(ctx.sampleRate * 1.4);
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  function grit(duration, gain, type, from, q, to) {
    const c = ensure();
    if (!c || muted) return;
    const now = c.currentTime;
    const source = c.createBufferSource();
    source.buffer = noise;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, now);
    if (to) filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), now + duration);
    filter.Q.value = q;
    const amp = c.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.014);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(amp).connect(master);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  function tone(freq, duration, gain, type = 'sine', delay = 0, endFreq = 0) {
    const c = ensure();
    if (!c || muted) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    const amp = c.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp).connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted: () => muted,
    dig() {
      grit(0.12, 0.2, 'bandpass', 640 + Math.random() * 420, 1.2, 380);
    },
    breakBlock() {
      grit(0.22, 0.3, 'lowpass', 980, 0.8, 240);
      tone(126, 0.13, 0.08, 'triangle');
    },
    place() {
      grit(0.08, 0.18, 'bandpass', 460, 1.1, 190);
      tone(272, 0.09, 0.1, 'square');
    },
    step() {
      grit(0.05, 0.045, 'lowpass', 320 + Math.random() * 110, 0.6);
    },
    crystal() {
      tone(924, 0.45, 0.14);
      tone(1386, 0.55, 0.09, 'sine', 0.05);
      tone(1848, 0.7, 0.06, 'sine', 0.11);
    },
    crumble() {
      grit(1.7, 0.4, 'lowpass', 380, 0.6, 80);
      tone(52, 1.2, 0.13, 'sawtooth', 0, 36);
    },
    fail() {
      tone(340, 0.5, 0.15, 'triangle', 0, 105);
      tone(150, 0.85, 0.13, 'sine', 0.16, 55);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.6, 0.14, 'triangle', i * 0.1));
      tone(1568, 1.3, 0.06, 'sine', 0.42);
    },
    ui() {
      tone(540, 0.07, 0.09, 'triangle');
    },
    warn() {
      tone(300, 0.16, 0.09, 'square');
      tone(230, 0.2, 0.09, 'square', 0.11);
    },
  };
}
