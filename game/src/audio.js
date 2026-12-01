// Tiny synthesized sound effects (WebAudio oscillators, no audio files): a chop, a pickup,
// a bite, a fire crackle and a dawn chime. Silent until the first user gesture unlocks audio.
export function createAudio() {
  let context = null;
  let enabled = true;

  function ensure() {
    if (context) return context;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!enabled) return;
    const ctx = ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      g.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Audio is decoration; a failure never breaks the game.
    }
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    chop() {
      tone(180, 0.08, 'square', 0.06, 90);
    },
    pickup() {
      tone(620, 0.1, 'sine', 0.07, 940);
    },
    eat() {
      tone(420, 0.12, 'sine', 0.07, 300);
    },
    build() {
      tone(240, 0.16, 'triangle', 0.09, 480);
    },
    hurt() {
      tone(140, 0.25, 'sawtooth', 0.1, 60);
    },
    wolfDown() {
      tone(320, 0.2, 'square', 0.06, 90);
    },
    dawn() {
      tone(523, 0.4, 'sine', 0.06, 784);
      setTimeout(() => tone(784, 0.5, 'sine', 0.05, 1046), 160);
    },
    night() {
      tone(220, 0.5, 'sine', 0.05, 110);
    },
    toggle() {
      enabled = !enabled;
      return enabled;
    },
  };
}
