// Tiny synthesized engine hum + fire crackle via WebAudio. Created lazily on first user
// input (autoplay policies block an AudioContext before a gesture) and guarded throughout
// so a headless render never throws even when audio is unavailable or blocked.
export function createAudio() {
  let ctx = null;
  let engineGain = null;
  let engineOsc = null;
  let fireGain = null;
  let started = false;

  function safely(fn) {
    try {
      return fn();
    } catch {
      return null;
    }
  }

  function makeNoiseBuffer(context) {
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function start() {
    if (started) return;
    started = true;
    safely(() => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();

      // Engine hum: a detuned pair of oscillators through a low-pass filter.
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0001;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 90;
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 135;
      const mix = ctx.createGain();
      mix.gain.value = 0.5;
      engineOsc.connect(filter);
      osc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      osc2.start();
      engineOsc._osc2 = osc2;

      // Fire crackle: filtered looping noise, kept low in the mix.
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = makeNoiseBuffer(ctx);
      noiseSource.loop = true;
      const crackleFilter = ctx.createBiquadFilter();
      crackleFilter.type = 'bandpass';
      crackleFilter.frequency.value = 1800;
      crackleFilter.Q.value = 0.7;
      fireGain = ctx.createGain();
      fireGain.gain.value = 0.015;
      noiseSource.connect(crackleFilter);
      crackleFilter.connect(fireGain);
      fireGain.connect(ctx.destination);
      noiseSource.start();

      if (ctx.state === 'suspended') safely(() => ctx.resume());
    });
  }

  function setThrottle(throttle01) {
    if (!ctx || !engineGain || !engineOsc) return;
    safely(() => {
      const now = ctx.currentTime;
      const t = Math.max(0, Math.min(1, throttle01));
      engineGain.gain.setTargetAtTime(0.02 + t * 0.09, now, 0.08);
      engineOsc.frequency.setTargetAtTime(80 + t * 160, now, 0.1);
      if (engineOsc._osc2) engineOsc._osc2.frequency.setTargetAtTime(120 + t * 210, now, 0.1);
    });
  }

  function setFireProximity(amount01) {
    if (!ctx || !fireGain) return;
    safely(() => {
      const t = Math.max(0, Math.min(1, amount01));
      fireGain.gain.setTargetAtTime(0.01 + t * 0.05, ctx.currentTime, 0.2);
    });
  }

  function stop() {
    safely(() => ctx && ctx.close());
  }

  return { start, setThrottle, setFireProximity, stop };
}

export default createAudio;
