import airHornSampleUrl from '../assets/airhorn.mp3';
import clapperSampleUrl from '../assets/clapper.mp3';
import { TimerSoundStyle } from '../types/training';

const MASTER_VOLUME_BOOST = 1.35;

let sharedAudioCtx: AudioContext | null = null;
let sharedOutputCtx: AudioContext | null = null;
let sharedOutputNode: AudioNode | null = null;
let cachedClapperBuffer: AudioBuffer | null = null;
let clapperLoadPromise: Promise<AudioBuffer | null> | null = null;
let cachedAirHornBuffer: AudioBuffer | null = null;
let airHornLoadPromise: Promise<AudioBuffer | null> | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
      sharedOutputCtx = null;
      sharedOutputNode = null;
    }
    if (sharedAudioCtx.state !== 'running') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getAudioOutput(ctx: AudioContext): AudioNode {
  if (sharedOutputCtx === ctx && sharedOutputNode) {
    return sharedOutputNode;
  }
  const masterGain = ctx.createGain();
  masterGain.gain.value = MASTER_VOLUME_BOOST;

  if (typeof ctx.createDynamicsCompressor === 'function') {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-2, ctx.currentTime);
    limiter.knee.setValueAtTime(6, ctx.currentTime);
    limiter.ratio.setValueAtTime(12, ctx.currentTime);
    limiter.attack.setValueAtTime(0.002, ctx.currentTime);
    limiter.release.setValueAtTime(0.1, ctx.currentTime);
    masterGain.connect(limiter);
    limiter.connect(ctx.destination);
  } else {
    masterGain.connect(ctx.destination);
  }

  sharedOutputCtx = ctx;
  sharedOutputNode = masterGain;
  return masterGain;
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
  gain.connect(getAudioOutput(ctx));

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      void ctx.resume();
    }
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    void loadClapperBuffer(ctx);
    void loadAirHornBuffer(ctx);
  } catch {
    // Ignore audio errors in restricted environments
  }
}

function stopScheduledNodes(nodes: AudioScheduledSourceNode[]): void {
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
  stopScheduledNodes(nodes);
}

function scheduleClapperBuffer(ctx: AudioContext, buffer: AudioBuffer): void {
  const output = getAudioOutput(ctx);
  const baseTime = ctx.currentTime + 0.01;
  for (const hit of CLAPPER_HITS) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(hit.gain, baseTime + hit.offsetSec);

    source.connect(gainNode);
    gainNode.connect(output);
    source.start(baseTime + hit.offsetSec);

    activeClapperNodes.push(source);
  }
}

function scheduleSynthesizedClapper(ctx: AudioContext): void {
  const output = getAudioOutput(ctx);
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.075));
  const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const channel = noiseBuffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    const decay = Math.exp(-i / (ctx.sampleRate * 0.018));
    channel[i] = (Math.random() * 2 - 1) * decay;
  }

  const baseTime = ctx.currentTime + 0.01;
  for (const hit of CLAPPER_HITS) {
    const startAt = baseTime + hit.offsetSec;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.setValueAtTime(430, startAt);
    bodyFilter.Q.setValueAtTime(2.0, startAt);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(hit.gain * 0.9, startAt);

    const slapFilter = ctx.createBiquadFilter();
    slapFilter.type = 'bandpass';
    slapFilter.frequency.setValueAtTime(1150, startAt);
    slapFilter.Q.setValueAtTime(1.5, startAt);

    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(hit.gain * 0.45, startAt);

    source.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(output);

    source.connect(slapFilter);
    slapFilter.connect(slapGain);
    slapGain.connect(output);

    source.start(startAt);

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
      if (ctx.state !== 'running') {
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

let activeAirHornNodes: AudioScheduledSourceNode[] = [];
let activeAirHornRunId = 0;

async function loadAirHornBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (cachedAirHornBuffer && cachedAirHornBuffer.sampleRate === ctx.sampleRate) {
    return cachedAirHornBuffer;
  }
  if (airHornLoadPromise) {
    return airHornLoadPromise;
  }
  airHornLoadPromise = (async () => {
    try {
      const response = await fetch(airHornSampleUrl);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      cachedAirHornBuffer = decoded;
      return decoded;
    } catch {
      return null;
    } finally {
      airHornLoadPromise = null;
    }
  })();
  return airHornLoadPromise;
}

export function stopAirHorn(): void {
  activeAirHornRunId += 1;
  const nodes = activeAirHornNodes;
  activeAirHornNodes = [];
  stopScheduledNodes(nodes);
}

function scheduleAirHornBuffer(ctx: AudioContext, buffer: AudioBuffer): void {
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0.85, ctx.currentTime + 0.01);

  source.connect(gainNode);
  gainNode.connect(getAudioOutput(ctx));
  source.start(ctx.currentTime + 0.01);

  activeAirHornNodes.push(source);
}

function scheduleSynthesizedAirHorn(ctx: AudioContext): void {
  const output = getAudioOutput(ctx);
  const start = ctx.currentTime + 0.01;
  const duration = 0.9;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1400, start);
  filter.Q.setValueAtTime(1.2, start);

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0.001, start);
  gainNode.gain.exponentialRampToValueAtTime(0.44, start + 0.025);
  gainNode.gain.setValueAtTime(0.44, start + 0.74);
  gainNode.gain.exponentialRampToValueAtTime(0.001, start + duration);

  filter.connect(gainNode);
  gainNode.connect(output);

  for (const baseFreq of [392, 494]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq * 0.9, start);
    osc.frequency.linearRampToValueAtTime(baseFreq, start + 0.035);
    osc.frequency.setValueAtTime(baseFreq, start + 0.74);
    osc.frequency.linearRampToValueAtTime(baseFreq * 0.93, start + 0.88);
    osc.connect(filter);
    osc.start(start);
    osc.stop(start + duration + 0.02);
    activeAirHornNodes.push(osc);
  }
}

/**
 * Ringside compressed-air horn played at the end of a round,
 * using the generated airhorn sample with a synthesized dual-trumpet fallback.
 */
export function playAirHornSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    stopAirHorn();
    const runId = activeAirHornRunId;

    if (cachedAirHornBuffer && cachedAirHornBuffer.sampleRate === ctx.sampleRate && ctx.state === 'running') {
      scheduleAirHornBuffer(ctx, cachedAirHornBuffer);
      return;
    }

    void (async () => {
      if (ctx.state !== 'running') {
        await ctx.resume();
      }
      const buffer = await loadAirHornBuffer(ctx);
      if (runId !== activeAirHornRunId) return;

      if (buffer) {
        scheduleAirHornBuffer(ctx, buffer);
      } else {
        scheduleSynthesizedAirHorn(ctx);
      }
    })().catch(() => {
      // Ignore audio errors in restricted environments
    });
  } catch {
    // Ignore audio errors
  }
}

let activeCueNodes: AudioScheduledSourceNode[] = [];

function stopCueNodes(): void {
  const nodes = activeCueNodes;
  activeCueNodes = [];
  stopScheduledNodes(nodes);
}

function scheduleCueOscillator(
  ctx: AudioContext,
  output: AudioNode,
  baseTime: number,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType,
  peak: number,
  attackSec: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = baseTime + startOffsetSec;

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);

  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + attackSec);
  gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);

  osc.connect(gain);
  gain.connect(output);

  osc.start(start);
  osc.stop(start + durationSec + 0.02);
  activeCueNodes.push(osc);
}

/**
 * Crisp, upward two-note synth chirp (C5 -> G5) for starting a work round/interval.
 */
function playDigitalStartChirp(ctx: AudioContext): void {
  const output = getAudioOutput(ctx);
  const baseTime = ctx.currentTime + 0.01;

  // Note 1 (C5)
  scheduleCueOscillator(ctx, output, baseTime, 523.25, 0, 0.14, 'triangle', 0.26, 0.006);
  scheduleCueOscillator(ctx, output, baseTime, 1046.5, 0, 0.09, 'sine', 0.07, 0.006);

  // Note 2 (G5)
  scheduleCueOscillator(ctx, output, baseTime, 783.99, 0.11, 0.26, 'triangle', 0.3, 0.006);
  scheduleCueOscillator(ctx, output, baseTime, 1567.98, 0.11, 0.15, 'sine', 0.08, 0.006);
}

/**
 * Soft, downward two-note chime (G5 -> C5) for ending a round/interval.
 */
function playDigitalEndChime(ctx: AudioContext): void {
  const output = getAudioOutput(ctx);
  const baseTime = ctx.currentTime + 0.01;

  // Note 1 (G5)
  scheduleCueOscillator(ctx, output, baseTime, 783.99, 0, 0.36, 'sine', 0.26, 0.016);
  scheduleCueOscillator(ctx, output, baseTime, 392.0, 0, 0.26, 'triangle', 0.07, 0.016);

  // Note 2 (C5)
  scheduleCueOscillator(ctx, output, baseTime, 523.25, 0.15, 0.65, 'sine', 0.28, 0.018);
  scheduleCueOscillator(ctx, output, baseTime, 261.63, 0.15, 0.48, 'triangle', 0.08, 0.018);
  scheduleCueOscillator(ctx, output, baseTime, 1046.5, 0.15, 0.24, 'sine', 0.05, 0.018);
}

const BOXING_BELL_PARTIALS: ReadonlyArray<{
  freq: number;
  gain: number;
  durationSec: number;
}> = [
  { freq: 860, gain: 0.26, durationSec: 1.15 },
  { freq: 865, gain: 0.12, durationSec: 1.05 },
  { freq: 1737, gain: 0.15, durationSec: 0.72 },
  { freq: 2374, gain: 0.12, durationSec: 0.46 },
  { freq: 3509, gain: 0.08, durationSec: 0.22 },
  { freq: 4644, gain: 0.05, durationSec: 0.1 },
];

/**
 * Sharp steel boxing bell strike(s) with inharmonic metallic partials and hammer click transient.
 */
function playBoxingBellStrikes(ctx: AudioContext, strikes: 1 | 3): void {
  const output = getAudioOutput(ctx);
  const baseTime = ctx.currentTime + 0.01;
  const offsets = strikes === 1 ? [0] : [0, 0.2, 0.4];

  const clickSamples = Math.max(1, Math.floor(ctx.sampleRate * 0.018));
  const clickBuffer = ctx.createBuffer(1, clickSamples, ctx.sampleRate);
  const clickData = clickBuffer.getChannelData(0);
  for (let i = 0; i < clickSamples; i += 1) {
    const decay = Math.exp(-i / (ctx.sampleRate * 0.004));
    clickData[i] = (Math.random() * 2 - 1) * decay;
  }

  offsets.forEach((offsetSec, idx) => {
    const isLast = idx === offsets.length - 1;
    const decayScale = isLast ? 1.0 : 0.45;
    const strikeAt = baseTime + offsetSec;

    const clickSource = ctx.createBufferSource();
    clickSource.buffer = clickBuffer;

    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'highpass';
    clickFilter.frequency.setValueAtTime(2600, strikeAt);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.22, strikeAt);

    clickSource.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(output);
    clickSource.start(strikeAt);
    activeCueNodes.push(clickSource);

    for (const partial of BOXING_BELL_PARTIALS) {
      scheduleCueOscillator(
        ctx,
        output,
        baseTime,
        partial.freq,
        offsetSec,
        partial.durationSec * decayScale,
        'sine',
        partial.gain,
        0.002
      );
    }
  });
}

export function playRoundStartSound(style: TimerSoundStyle): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    stopCueNodes();
    if (style === 'digital') {
      playDigitalStartChirp(ctx);
    } else {
      playBoxingBellStrikes(ctx, 1);
    }
  } catch {
    // Ignore audio errors
  }
}

export function playRoundEndSound(style: TimerSoundStyle): void {
  try {
    stopCueNodes();
    stopAirHorn();
    if (style === 'airhorn') {
      playAirHornSound();
      return;
    }
    const ctx = getAudioContext();
    if (!ctx) return;
    if (style === 'digital') {
      playDigitalEndChime(ctx);
    } else {
      playBoxingBellStrikes(ctx, 3);
    }
  } catch {
    // Ignore audio errors
  }
}

export function stopAllTimerAudio(): void {
  stopWarningClap();
  stopAirHorn();
  stopCueNodes();
}

export function playCountdownTick(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 523.25, 0, 0.08, 'sine', 0.13);
  } catch {
    // Ignore audio errors
  }
}

export function playRestCompleteCue(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 659.25, 0, 0.14, 'triangle', 0.24);
    playTone(ctx, 880, 0.14, 0.22, 'triangle', 0.26);
  } catch {
    // Ignore audio errors
  }
}
