// Synthesised sound for Neon Monsoon Grand Prix: no audio files, every
// sound is an oscillator or filtered noise built in WebAudio when the player
// first interacts. Engine hum follows speed, tyres hiss on a skid, and
// short blips mark the countdown, a lap and the finish.
import { mulberry32 } from './rng.js';
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    // Skid: a looped noise buffer through a band-pass filter. The noise
    // comes from a seeded generator, never Math.random, so the game is
    // deterministic.
    const noise = mulberry32(0x5eed);
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = noise() * 2 - 1;
    skidSrc = ctx.createBufferSource();
    skidSrc.buffer = buf;
    skidSrc.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSrc.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSrc.start();
    return ctx;
  }

  function blip(freq, dur, vol, when = 0) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setMuted(m) { muted = m; if (engineGain) engineGain.gain.value = 0; },
    isMuted() { return muted; },
    /** Called every frame with the player's speed and skid state. */
    engine(speed, skidding) {
      if (!ensure() || muted) return;
      const rpm = 50 + (speed / 560) * 210;
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(0.028 + (speed / 560) * 0.05, ctx.currentTime, 0.08);
      skidGain.gain.setTargetAtTime(skidding ? 0.05 : 0, ctx.currentTime, 0.05);
    },
    count(final) {
      if (final) { blip(880, 0.5, 0.22); blip(1320, 0.4, 0.12, 0.02); }
      else blip(440, 0.22, 0.2);
    },
    lap() { blip(660, 0.18, 0.2); blip(990, 0.3, 0.18, 0.12); },
    finish() {
      blip(523, 0.2, 0.2); blip(659, 0.2, 0.2, 0.15);
      blip(784, 0.35, 0.22, 0.3); blip(1046, 0.5, 0.18, 0.45);
    },
  };
}
