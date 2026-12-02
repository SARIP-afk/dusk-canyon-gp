// Sound, all generated in code with WebAudio: an engine hum that follows
// speed, a skid noise while drifting, and a small synthwave bass loop.
// No audio files, no network. Audio starts only after a user gesture.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let noiseGain = null;
  let musicTimer = null;
  let step = 0;

  // A minor-key bassline that loops every 8 steps (120 bpm eighth notes).
  const BASS = [55, 0, 55, 65.41, 0, 55, 49, 58.27, 55, 0, 55, 65.41, 82.41, 73.42, 65.41, 49];
  const LEAD = [220, 261.63, 329.63, 261.63, 220, 0, 196, 246.94];

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    // Skid: looped white noise through a bandpass.
    const len = ctx.sampleRate * 0.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start();
    musicTimer = window.setInterval(() => {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + 0.05;
      const bassNote = BASS[step % BASS.length];
      if (bassNote) blip(t, bassNote, 0.22, 'triangle', 0.10);
      if (step % 2 === 0) {
        const leadNote = LEAD[(step / 2) % LEAD.length];
        if (leadNote) blip(t, leadNote, 0.2, 'sine', 0.045);
      }
      step += 1;
    }, 250);
    return true;
  }

  function blip(t, freq, dur, type, vol) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function update(speed, drifting, racing) {
    if (!ctx || ctx.state !== 'running') return;
    const s = Math.abs(speed);
    engineOsc.frequency.setTargetAtTime(55 + s * 0.32, ctx.currentTime, 0.08);
    engineGain.gain.setTargetAtTime(racing ? 0.045 + s / 640 * 0.05 : 0.0, ctx.currentTime, 0.1);
    noiseGain.gain.setTargetAtTime(drifting && s > 200 ? 0.06 : 0, ctx.currentTime, 0.05);
  }

  function beep(freq = 880, dur = 0.12) {
    if (!ctx) return;
    blip(ctx.currentTime + 0.02, freq, dur, 'square', 0.06);
  }

  return { unlock, update, beep };
}
