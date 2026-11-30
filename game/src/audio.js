// Small synthesised sounds (WebAudio, no audio files): a thock for the
// axe, a plip for a pickup, a chime for a craft, a low growl when a wolf
// closes in. Everything is guarded, so a browser without audio — or a
// screenshot run — simply stays silent.

export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, slideTo, when = 0) {
    const ctx = ensure();
    if (ctx === null || master === null) return;
    try {
      const start = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
      gain.gain.setValueAtTime(0.9, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    } catch {
      // Audio is decoration; a failure here must never stop the game.
    }
  }

  function noise(dur, lowpass) {
    const ctx = ensure();
    if (ctx === null || master === null) return;
    try {
      const len = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const gain = ctx.createGain();
      gain.gain.value = 0.7;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start();
    } catch {
      // As above: silence is fine.
    }
  }

  return {
    /** Call from the first user gesture so the context is allowed to run. */
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    chop() { noise(0.09, 900); tone(140, 0.08, 'triangle', 70); },
    pickup() { tone(660, 0.09, 'sine', 990); },
    craft() { tone(523, 0.12, 'sine'); tone(784, 0.16, 'sine', undefined, 0.09); },
    eat() { tone(300, 0.07, 'square', 180); tone(420, 0.07, 'square', 240, 0.08); },
    hurt() { tone(180, 0.25, 'sawtooth', 60); noise(0.15, 500); },
    wolfDown() { tone(320, 0.2, 'sawtooth', 90); },
    growl() { tone(70, 0.5, 'sawtooth', 48); },
    dawn() { tone(392, 0.3, 'sine'); tone(523, 0.35, 'sine', undefined, 0.14); tone(659, 0.4, 'sine', undefined, 0.28); },
    denied() { tone(160, 0.1, 'square', 120); },
  };
}
