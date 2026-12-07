let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'triangle',
  gainPeak: number = 0.22
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime + startOffsetSec;

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore audio errors in restricted environments
  }
}

export function playBellSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 880, 0, 0.22, 'triangle', 0.25);
    playTone(ctx, 880, 0.25, 0.22, 'triangle', 0.25);
    playTone(ctx, 1174.66, 0.5, 0.45, 'triangle', 0.28);
  } catch {
    // Ignore audio errors in restricted/headless environments
  }
}

let sharedNoiseBuffer: AudioBuffer | null = null;

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.22));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    channel[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

function playWoodClack(
  ctx: AudioContext,
  startOffsetSec: number,
  bodyFreqHz: number = 370,
  volume: number = 1
): void {
  const now = ctx.currentTime + startOffsetSec;

  // Layer 1: Broad hardwood slap (lower, longer noise burst from two boards meeting)
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(860, now);
  bandpass.Q.setValueAtTime(1.35, now);

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(210, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.001, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.85 * volume, now + 0.0025);
  noiseGain.gain.exponentialRampToValueAtTime(0.08 * volume, now + 0.055);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

  noise.connect(bandpass);
  bandpass.connect(highpass);
  highpass.connect(noiseGain);
  noiseGain.connect(ctx.destination);

  noise.start(now);
  noise.stop(now + 0.18);

  // Layer 2: Deep wooden board body resonance
  const osc = ctx.createOscillator();
  const bodyLowpass = ctx.createBiquadFilter();
  const bodyGain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(bodyFreqHz, now);
  osc.frequency.exponentialRampToValueAtTime(bodyFreqHz * 0.68, now + 0.09);

  bodyLowpass.type = 'lowpass';
  bodyLowpass.frequency.setValueAtTime(1100, now);

  bodyGain.gain.setValueAtTime(0.001, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.46 * volume, now + 0.0025);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.135);

  osc.connect(bodyLowpass);
  bodyLowpass.connect(bodyGain);
  bodyGain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.15);

  // Layer 3: Hardwood plank inharmonic overtone
  const overtoneOsc = ctx.createOscillator();
  const overtoneGain = ctx.createGain();

  overtoneOsc.type = 'sine';
  overtoneOsc.frequency.setValueAtTime(bodyFreqHz * 1.78, now);
  overtoneOsc.frequency.exponentialRampToValueAtTime(bodyFreqHz * 1.48, now + 0.07);

  overtoneGain.gain.setValueAtTime(0.001, now);
  overtoneGain.gain.exponentialRampToValueAtTime(0.18 * volume, now + 0.002);
  overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

  overtoneOsc.connect(overtoneGain);
  overtoneGain.connect(ctx.destination);

  overtoneOsc.start(now);
  overtoneOsc.stop(now + 0.11);
}

/**
 * Ringside 10-second heavy wooden clapper (three spaced slams: CLACK - CLACK - CLACK).
 */
export function playWarningClap(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playWoodClack(ctx, 0, 375, 0.95);
    playWoodClack(ctx, 0.24, 355, 1.0);
    playWoodClack(ctx, 0.48, 385, 1.05);
  } catch {
    // Ignore audio errors
  }
}

export function playCountdownTick(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 523.25, 0, 0.08, 'sine', 0.12);
  } catch {
    // Ignore audio errors
  }
}
