import clapperSampleUrl from '../assets/clapper.mp3';

let sharedAudioCtx: AudioContext | null = null;
let cachedClapperBuffer: AudioBuffer | null = null;
let clapperLoadPromise: Promise<AudioBuffer | null> | null = null;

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
    void loadClapperBuffer(ctx);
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

let activeClapperNodes: AudioScheduledSourceNode[] = [];
let activeClapperRunId = 0;

const CLAPPER_HITS: ReadonlyArray<{ offsetSec: number; gain: number }> = [
  { offsetSec: 0, gain: 0.95 },
  { offsetSec: 0.24, gain: 1.0 },
  { offsetSec: 0.48, gain: 1.05 },
];

async function loadClapperBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (cachedClapperBuffer && cachedClapperBuffer.sampleRate === ctx.sampleRate) {
    return cachedClapperBuffer;
  }
  if (clapperLoadPromise) {
    return clapperLoadPromise;
  }
  clapperLoadPromise = (async () => {
    try {
      const response = await fetch(clapperSampleUrl);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      cachedClapperBuffer = decoded;
      return decoded;
    } catch {
      return null;
    } finally {
      clapperLoadPromise = null;
    }
  })();
  return clapperLoadPromise;
}

export function stopWarningClap(): void {
  activeClapperRunId += 1;
  const nodes = activeClapperNodes;
  activeClapperNodes = [];
  for (const node of nodes) {
    try {
      node.stop();
    } catch {
      // Ignore already-stopped nodes
    }
    try {
      node.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }
}

function scheduleClapperBuffer(ctx: AudioContext, buffer: AudioBuffer): void {
  const baseTime = ctx.currentTime + 0.01;
  for (const hit of CLAPPER_HITS) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(hit.gain, baseTime + hit.offsetSec);

    source.connect(gainNode);
    gainNode.connect(ctx.destination);
    source.start(baseTime + hit.offsetSec);

    activeClapperNodes.push(source);
  }
}

function scheduleSynthesizedClapper(ctx: AudioContext): void {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.055));
  const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const channel = noiseBuffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    const decay = Math.exp(-i / (ctx.sampleRate * 0.012));
    channel[i] = (Math.random() * 2 - 1) * decay;
  }

  const baseTime = ctx.currentTime + 0.01;
  for (const hit of CLAPPER_HITS) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, baseTime + hit.offsetSec);
    filter.Q.setValueAtTime(1.6, baseTime + hit.offsetSec);

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(hit.gain * 0.85, baseTime + hit.offsetSec);

    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);
    source.start(baseTime + hit.offsetSec);

    activeClapperNodes.push(source);
  }
}

/**
 * Ringside 10-second wooden clapper (three spaced hits: CLACK - CLACK - CLACK)
 * using the recorded single-hit clapper sample, with a synthesized fallback.
 */
export function playWarningClap(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    stopWarningClap();
    const runId = activeClapperRunId;

    if (cachedClapperBuffer && cachedClapperBuffer.sampleRate === ctx.sampleRate && ctx.state === 'running') {
      scheduleClapperBuffer(ctx, cachedClapperBuffer);
      return;
    }

    void (async () => {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const buffer = await loadClapperBuffer(ctx);
      if (runId !== activeClapperRunId) return;

      if (buffer) {
        scheduleClapperBuffer(ctx, buffer);
      } else {
        scheduleSynthesizedClapper(ctx);
      }
    })().catch(() => {
      // Ignore audio errors in restricted environments
    });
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
