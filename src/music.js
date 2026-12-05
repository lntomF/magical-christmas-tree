const FREQ = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99 };

// Compact score: "NOTE:BEATS[:BASS]"
const MELODY = (
  'E5:1:C4 E5:1 E5:2:G4 E5:1:C4 E5:1 E5:2:G4 E5:1:C4 G5:1 C5:1.5:E4 D5:.5 E5:4:G4 ' +
  'F5:1:F4 F5:1 F5:1.5:C4 F5:.5 F5:1:C4 E5:1 E5:1:G4 E5:.5 E5:.5 E5:1:D4 D5:1 D5:1:G4 E5:1 D5:2:G4 G5:2:G4 ' +
  'E5:1:C4 E5:1 E5:2:G4 E5:1:C4 E5:1 E5:2:G4 E5:1:C4 G5:1 C5:1.5:E4 D5:.5 E5:4:G4 ' +
  'F5:1:F4 F5:1 F5:1.5:C4 F5:.5 F5:1:C4 E5:1 E5:1:G4 E5:.5 E5:.5 G5:1:G4 G5:1 F5:1:G4 D5:1 C5:4:C4 ' +
  'G4:1:C4 C5:1:C4 C5:.5 D5:.5 C5:.5 B4:.5 A4:1:F4 A4:1 A4:1:F4 D5:1:G4 D5:.5 E5:.5 D5:.5 C5:.5 ' +
  'B4:1:G4 G4:1 G4:1:E4 E5:1:A4 E5:.5 F5:.5 E5:.5 D5:.5 C5:1:F4 A4:1 G4:.5:G4 G4:.5 A4:1:F4 D5:1:G4 B4:1:G4 C5:3:C4'
).split(' ').map((tok) => {
  const [n, b, bass] = tok.split(':');
  return [n, Number(b), bass || null];
});

export function createMusicController(onStateChange) {
  let ctx = null;
  let master = null;
  let delay = null;
  let timer = null;
  let step = 0;
  let customAudio = null;
  let customUrl = null;
  let mode = 'box';
  let trackName = '节日八音盒 · Holiday Music Box';
  let isPlaying = false;
  let volume = 0.55;
  const BEAT_MS = 380;

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = volume * 0.45;
      delay = ctx.createDelay(1);
      delay.delayTime.value = 0.28;
      const fb = ctx.createGain(); fb.gain.value = 0.26;
      const wet = ctx.createGain(); wet.gain.value = 0.35;
      delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function playBell(freq, dur, level) {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const env = ctx.createGain();
    o1.type = 'sine'; o1.frequency.setValueAtTime(freq, now);
    o2.type = 'triangle'; o2.frequency.setValueAtTime(freq * 2, now);
    g2.gain.setValueAtTime(0.14, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(level, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0008, now + Math.max(0.45, dur * 1.6));
    o1.connect(env); o2.connect(g2); g2.connect(env); env.connect(master); env.connect(delay);
    const stopAt = now + Math.max(0.55, dur * 1.7);
    o1.onended = () => { o1.disconnect(); o2.disconnect(); g2.disconnect(); env.disconnect(); };
    o1.start(now); o2.start(now); o1.stop(stopAt); o2.stop(stopAt);
  }

  function tick() {
    if (!isPlaying || mode !== 'box') return;
    const [note, beats, bass] = MELODY[step++ % MELODY.length];
    const dur = (beats * BEAT_MS) / 1000;
    if (FREQ[note]) playBell(FREQ[note], dur, 0.28);
    if (bass && FREQ[bass]) playBell(FREQ[bass] * 0.5, dur * 1.4, 0.14);
    timer = setTimeout(tick, beats * BEAT_MS);
  }

  function start() {
    if (isPlaying) return true;
    isPlaying = true;
    if (mode === 'custom' && customAudio) {
      customAudio.volume = volume;
      customAudio.play().catch(() => {
        isPlaying = false;
        onStateChange?.();
      });
    } else {
      ensureCtx();
      tick();
    }
    return isPlaying;
  }

  function stop() {
    isPlaying = false;
    clearTimeout(timer);
    timer = null;
    if (customAudio) customAudio.pause();
    if (ctx && ctx.state === 'running') ctx.suspend();
  }

  return {
    get isPlaying() { return isPlaying; },
    get trackName() { return trackName; },
    start,
    stop,
    toggle() { isPlaying ? stop() : start(); return isPlaying; },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v) || 0));
      if (master && ctx) master.gain.setTargetAtTime(volume * 0.45, ctx.currentTime, 0.04);
      if (customAudio) customAudio.volume = volume;
    },
    loadFile(file) {
      if (!file) return;
      stop();
      if (customUrl) URL.revokeObjectURL(customUrl);
      customUrl = URL.createObjectURL(file);
      customAudio = new Audio(customUrl);
      customAudio.playsInline = true;
      customAudio.loop = true;
      customAudio.volume = volume;
      mode = 'custom';
      trackName = file.name.replace(/\.[^/.]+$/, '') || 'Custom BGM';
      start();
    },
    useMusicBox() {
      const was = isPlaying;
      stop();
      mode = 'box';
      trackName = '节日八音盒 · Holiday Music Box';
      step = 0;
      if (was) start();
    },
  };
}
