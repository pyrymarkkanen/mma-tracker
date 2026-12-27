import airHornSampleUrl from '../assets/airhorn.mp3';
import { TimerSoundStyle } from '../types/training';

const MASTER_VOLUME_BOOST = 1.35;

let sharedAudioCtx: AudioContext | null = null;
let sharedOutputCtx: AudioContext | null = null;
let sharedOutputNode: AudioNode | null = null;
let cachedAirHornBuffer: AudioBuffer | null = null;
let airHornLoadPromise: Promise<AudioBuffer | null> | null = null;

type CueKey =
  | 'bell1'
  | 'bell3'
  | 'clapper'
  | 'digitalStart'
  | 'digitalEnd'
  | 'countdownTick'
  | 'restComplete';

let cachedCueSampleRate = 0;
const cachedCueBuffers = new Map<CueKey, AudioBuffer>();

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
    limiter.attack.setValueAtTime(0.003, ctx.currentTime);
    limiter.release.setValueAtTime(0.09, ctx.currentTime);
    masterGain.connect(limiter);
    limiter.connect(ctx.destination);
  } else {
    masterGain.connect(ctx.destination);
  }

  sharedOutputCtx = ctx;
  sharedOutputNode = masterGain;
  return masterGain;
}

function playFallbackTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'triangle',
  gainPeak: number = 0.22
): OscillatorNode | null {
  if (typeof ctx.createOscillator !== 'function') return null;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime + startOffsetSec;

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  osc.connect(gain);
  gain.connect(getAudioOutput(ctx));

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
  return osc;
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
    // Pre-warm lightweight countdown tick immediately and start airhorn fetch
    getOrBuildCueBuffer(ctx, 'countdownTick');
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

// ============================================================================
// DSP PRIMITIVES FOR PHYSICAL & OVERDRIVE SYNTHESIS
// ============================================================================

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

function fastTanh(x: number): number {
  if (x > 3) return 1;
  if (x < -3) return -1;
  const x2 = x * x;
  return (x * (27 + x2)) / (27 + 9 * x2);
}

function finalizeStereo(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  drive = 1.24,
  ceiling = 0.95,
  attackSec = 0.0028
): void {
  const n = left.length;
  let env = 0;
  const attack = Math.exp(-1 / (sampleRate * attackSec));
  const release = Math.exp(-1 / (sampleRate * 0.06));

  for (let i = 0; i < n; i += 1) {
    let l = fastTanh(left[i] * drive);
    let r = fastTanh(right[i] * drive);
    const al = Math.abs(l);
    const ar = Math.abs(r);
    const peak = al > ar ? al : ar;
    env = peak > env ? attack * env + (1 - attack) * peak : release * env + (1 - release) * peak;
    if (env > ceiling) {
      const g = ceiling / env;
      l *= g;
      r *= g;
    } else if (env < 1e-20) {
      env = 0;
    }
    if (l > 0.98) l = 0.98;
    else if (l < -0.98) l = -0.98;
    if (r > 0.98) r = 0.98;
    else if (r < -0.98) r = -0.98;
    left[i] = l;
    right[i] = r;
  }
}

function addRingsideEarlyReflections(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  wet = 0.16,
  damp = 0.48
): void {
  const n = left.length;
  const dL0 = Math.floor(0.0093 * sampleRate);
  const dL1 = Math.floor(0.0184 * sampleRate);
  const dL2 = Math.floor(0.0311 * sampleRate);
  const dL3 = Math.floor(0.0479 * sampleRate);

  const dR0 = Math.floor(0.0117 * sampleRate);
  const dR1 = Math.floor(0.0219 * sampleRate);
  const dR2 = Math.floor(0.0354 * sampleRate);
  const dR3 = Math.floor(0.0528 * sampleRate);

  const dryL = Float32Array.from(left);
  const dryR = Float32Array.from(right);
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < n; i += 1) {
    let refL = 0;
    let refR = 0;
    if (i >= dL0) refL += dryR[i - dL0] * 0.46;
    if (i >= dL1) refL -= dryR[i - dL1] * 0.31;
    if (i >= dL2) refL += dryR[i - dL2] * 0.22;
    if (i >= dL3) refL += dryR[i - dL3] * 0.13;

    if (i >= dR0) refR += dryL[i - dR0] * 0.44;
    if (i >= dR1) refR -= dryL[i - dR1] * 0.29;
    if (i >= dR2) refR += dryL[i - dR2] * 0.21;
    if (i >= dR3) refR += dryL[i - dR3] * 0.12;

    lpL += damp * (refL - lpL);
    lpR += damp * (refR - lpR);
    if (Math.abs(lpL) < 1e-18) lpL = 0;
    if (Math.abs(lpR) < 1e-18) lpR = 0;
    left[i] = dryL[i] + lpL * wet;
    right[i] = dryR[i] + lpR * wet;
  }
}

function createCombFilter(
  delaySamples: number,
  feedback: number,
  damp: number
): (input: number) => number {
  const buf = new Float32Array(delaySamples);
  let idx = 0;
  let filterStore = 0;
  return (input: number) => {
    const out = buf[idx];
    filterStore = out * (1 - damp) + filterStore * damp;
    if (Math.abs(filterStore) < 1e-15) filterStore = 0;
    let next = input + filterStore * feedback;
    if (Math.abs(next) < 1e-15) next = 0;
    buf[idx] = next;
    idx += 1;
    if (idx >= delaySamples) idx = 0;
    return out;
  };
}

function createAllpassFilter(delaySamples: number, g = 0.5): (input: number) => number {
  const buf = new Float32Array(delaySamples);
  let idx = 0;
  return (input: number) => {
    const bufOut = buf[idx];
    const out = -input + bufOut;
    let next = input + bufOut * g;
    if (Math.abs(next) < 1e-15) next = 0;
    buf[idx] = next;
    idx += 1;
    if (idx >= delaySamples) idx = 0;
    return out;
  };
}

function addArenaReverb(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  earlyWet = 0.18,
  tailWet = 0.28,
  feedback = 0.68,
  damp = 0.42
): void {
  const n = left.length;
  const dL0 = Math.floor(0.0112 * sampleRate);
  const dL1 = Math.floor(0.0245 * sampleRate);
  const dL2 = Math.floor(0.0431 * sampleRate);
  const dL3 = Math.floor(0.0684 * sampleRate);

  const dR0 = Math.floor(0.0143 * sampleRate);
  const dR1 = Math.floor(0.0289 * sampleRate);
  const dR2 = Math.floor(0.0487 * sampleRate);
  const dR3 = Math.floor(0.0752 * sampleRate);

  const combsL = [0.0297, 0.0371, 0.0411, 0.0437].map((sec) =>
    createCombFilter(Math.max(8, Math.floor(sec * sampleRate)), feedback, damp)
  );
  const combsR = [0.0313, 0.0389, 0.0426, 0.0459].map((sec) =>
    createCombFilter(Math.max(8, Math.floor(sec * sampleRate)), feedback, damp)
  );
  const apL1 = createAllpassFilter(Math.max(4, Math.floor(0.005 * sampleRate)), 0.5);
  const apL2 = createAllpassFilter(Math.max(4, Math.floor(0.0017 * sampleRate)), 0.5);
  const apR1 = createAllpassFilter(Math.max(4, Math.floor(0.0053 * sampleRate)), 0.5);
  const apR2 = createAllpassFilter(Math.max(4, Math.floor(0.0019 * sampleRate)), 0.5);

  const dryL = Float32Array.from(left);
  const dryR = Float32Array.from(right);
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < n; i += 1) {
    let refL = 0;
    let refR = 0;
    if (i >= dL0) refL += dryR[i - dL0] * 0.45;
    if (i >= dL1) refL -= dryR[i - dL1] * 0.30;
    if (i >= dL2) refL += dryR[i - dL2] * 0.22;
    if (i >= dL3) refL += dryR[i - dL3] * 0.14;

    if (i >= dR0) refR += dryL[i - dR0] * 0.43;
    if (i >= dR1) refR -= dryL[i - dR1] * 0.29;
    if (i >= dR2) refR += dryL[i - dR2] * 0.21;
    if (i >= dR3) refR += dryL[i - dR3] * 0.13;

    lpL += 0.38 * (refL - lpL);
    lpR += 0.38 * (refR - lpR);
    if (Math.abs(lpL) < 1e-18) lpL = 0;
    if (Math.abs(lpR) < 1e-18) lpR = 0;

    const revInL = (dryL[i] + dryR[i] * 0.25 + lpL * 0.5) * 0.28;
    const revInR = (dryR[i] + dryL[i] * 0.25 + lpR * 0.5) * 0.28;

    let sumL = 0;
    let sumR = 0;
    for (let c = 0; c < 4; c += 1) {
      sumL += combsL[c](revInL);
      sumR += combsR[c](revInR);
    }
    const diffL = apL2(apL1(sumL));
    const diffR = apR2(apR1(sumR));

    left[i] = dryL[i] + lpL * earlyWet + diffL * tailWet;
    right[i] = dryR[i] + lpR * earlyWet + diffR * tailWet;
  }

  const fadeSamples = Math.min(n, Math.floor(0.025 * sampleRate));
  for (let k = 0; k < fadeSamples; k += 1) {
    const g = k / fadeSamples;
    const idx = n - 1 - k;
    left[idx] *= g;
    right[idx] *= g;
  }
}

// ============================================================================
// 1. PHYSICAL RINGSIDE CAST-BRASS BOXING BELL (10.5" Flanged Fight Gong)
// ============================================================================
// De-harmonized Chladni circular flanged-plate modes with degenerate doublet
// beating (ombak), continuous nonlinear displacement-coupled brass shimmer,
// half-sine steel striker contact & 6.2ms spring micro-chatter, center-post
// mechanical thud, and multi-strike hot-plate energy accumulation.
interface BellModeSpec {
  readonly freq: number;
  readonly amp: number;
  readonly decay: number;
  readonly pm: number;
  readonly pan: number;
}

const FIGHT_BELL_MODES: ReadonlyArray<BellModeSpec> = [
  { freq: 343.0, amp: 0.10, decay: 1.02, pm: 0.12, pan: -0.14 },
  { freq: 347.4, amp: 0.07, decay: 0.95, pm: 0.12, pan: 0.16 },
  { freq: 581.0, amp: 0.17, decay: 1.18, pm: 0.30, pan: 0.20 },
  { freq: 587.1, amp: 0.12, decay: 1.08, pm: 0.30, pan: -0.18 },
  // Primary Ringside Fight-Bell Clang Cluster (inharmonic circular plate modes)
  { freq: 819.0, amp: 0.46, decay: 1.52, pm: 0.60, pan: -0.15 },
  { freq: 825.8, amp: 0.33, decay: 1.42, pm: 0.60, pan: 0.18 },
  { freq: 1079.0, amp: 0.54, decay: 1.35, pm: 0.90, pan: 0.24 },
  { freq: 1087.6, amp: 0.37, decay: 1.24, pm: 0.90, pan: -0.22 },
  { freq: 1371.0, amp: 0.43, decay: 1.06, pm: 1.20, pan: -0.28 },
  { freq: 1382.4, amp: 0.28, decay: 0.96, pm: 1.20, pan: 0.26 },
  { freq: 1583.0, amp: 0.35, decay: 0.88, pm: 1.40, pan: 0.22 },
  // Upper Brass Rim Projection & Sizzle Cluster
  { freq: 1898.0, amp: 0.35, decay: 0.74, pm: 1.65, pan: -0.25 },
  { freq: 1912.5, amp: 0.22, decay: 0.66, pm: 1.65, pan: 0.25 },
  { freq: 2249.0, amp: 0.32, decay: 0.58, pm: 1.90, pan: 0.20 },
  { freq: 2578.0, amp: 0.28, decay: 0.46, pm: 2.10, pan: -0.22 },
  { freq: 2946.0, amp: 0.25, decay: 0.37, pm: 2.30, pan: 0.18 },
  { freq: 3358.0, amp: 0.22, decay: 0.29, pm: 2.50, pan: -0.18 },
  { freq: 3829.0, amp: 0.19, decay: 0.22, pm: 2.70, pan: 0.15 },
  { freq: 4374.0, amp: 0.16, decay: 0.16, pm: 2.90, pan: -0.14 },
  { freq: 4998.0, amp: 0.13, decay: 0.11, pm: 3.05, pan: 0.12 },
  { freq: 5725.0, amp: 0.10, decay: 0.08, pm: 3.15, pan: -0.10 },
  { freq: 6595.0, amp: 0.08, decay: 0.055, pm: 3.25, pan: 0.10 },
  { freq: 7610.0, amp: 0.06, decay: 0.038, pm: 3.35, pan: -0.08 },
];

function renderBoxingBellStereo(
  sampleRate: number,
  strikes: 1 | 3
): { left: Float32Array; right: Float32Array } {
  const strikeEvents =
    strikes === 1
      ? [{ timeSec: 0.004, velocity: 1.0 }]
      : [
          { timeSec: 0.004, velocity: 0.92 },
          { timeSec: 0.166, velocity: 0.98 },
          { timeSec: 0.334, velocity: 1.10 },
        ];

  const tailSec = 1.72;
  const totalSec = strikeEvents[strikeEvents.length - 1].timeSec + tailSec;
  const n = Math.max(1, Math.ceil(totalSec * sampleRate));
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rng = createRng(strikes === 1 ? 0xb07301 : 0xb07303);

  const nyquistGuard = sampleRate * 0.46;
  const activeModes = FIGHT_BELL_MODES.filter((m) => m.freq < nyquistGuard);
  const numModes = activeModes.length;

  const re = new Float64Array(numModes);
  const im = new Float64Array(numModes);
  const cosW = new Float64Array(numModes);
  const sinW = new Float64Array(numModes);
  const gainL = new Float64Array(numModes);
  const gainR = new Float64Array(numModes);
  const pms = new Float64Array(numModes);
  const ampsInit = new Float64Array(numModes);

  for (let m = 0; m < numModes; m += 1) {
    const mode = activeModes[m];
    const w = (2 * Math.PI * mode.freq) / sampleRate;
    const r = Math.exp(-6.907755 / (mode.decay * sampleRate));
    cosW[m] = r * Math.cos(w);
    sinW[m] = r * Math.sin(w);
    const angle = ((mode.pan + 1) * Math.PI) / 4;
    gainL[m] = Math.cos(angle);
    gainR[m] = Math.sin(angle);
    pms[m] = mode.pm;
    ampsInit[m] = mode.amp;
  }

  const strikeMap = strikeEvents.map((ev, idx) => ({
    sample: Math.floor(ev.timeSec * sampleRate),
    velocity: ev.velocity,
    index: idx,
  }));
  let nextStrike = 0;

  let tensionGlide = 0;
  let impactFmEnv = 0;
  let postThunkEnv = 0;
  let postThunkPhase = 0;
  let chatterSample = -1;
  let contactCounter = 0;
  const contactLen = Math.max(3, Math.floor(0.00065 * sampleRate));
  let contactPeak = 0;

  const fClink1 = Math.min(nyquistGuard, 3420);
  const fClink2 = Math.min(nyquistGuard, 5390);
  const fClink3 = Math.min(nyquistGuard, 8120);
  let c1Re = 0;
  let c1Im = 0;
  let c2Re = 0;
  let c2Im = 0;
  let c3Re = 0;
  let c3Im = 0;
  const c1R = Math.exp(-1 / (sampleRate * 0.0065));
  const c2R = Math.exp(-1 / (sampleRate * 0.0045));
  const c3R = Math.exp(-1 / (sampleRate * 0.0028));
  const c1Cos = c1R * Math.cos((2 * Math.PI * fClink1) / sampleRate);
  const c1Sin = c1R * Math.sin((2 * Math.PI * fClink1) / sampleRate);
  const c2Cos = c2R * Math.cos((2 * Math.PI * fClink2) / sampleRate);
  const c2Sin = c2R * Math.sin((2 * Math.PI * fClink2) / sampleRate);
  const c3Cos = c3R * Math.cos((2 * Math.PI * fClink3) / sampleRate);
  const c3Sin = c3R * Math.sin((2 * Math.PI * fClink3) / sampleRate);

  let noiseHpPrev = 0;
  let strikeNoiseEnv = 0;
  const strikeNoiseDecay = Math.exp(-1 / (sampleRate * 0.0024));
  const tensionDecay = Math.exp(-1 / (sampleRate * 0.026));
  const impactFmDecay = Math.exp(-1 / (sampleRate * 0.145));
  const thunkDecay = Math.exp(-1 / (sampleRate * 0.011));

  let prevDriver1 = 0;
  let prevDriver2 = 0;

  for (let i = 0; i < n; i += 1) {
    if (nextStrike < strikeMap.length && i === strikeMap[nextStrike].sample) {
      const ev = strikeMap[nextStrike];
      nextStrike += 1;
      const hotFactor = ev.index > 0 ? 1 + ev.index * 0.2 : 1.0;

      // Steel hammer touching moving brass rim damps existing oscillation slightly before re-exciting
      for (let m = 0; m < numModes; m += 1) {
        re[m] = re[m] * 0.48 + ampsInit[m] * ev.velocity;
        im[m] *= 0.48;
      }

      tensionGlide = Math.min(0.036, tensionGlide * 0.25 + 0.021 * ev.velocity * hotFactor);
      impactFmEnv = Math.min(1.85, impactFmEnv * 0.35 + 0.95 * ev.velocity * hotFactor);

      c1Re += 0.62 * ev.velocity;
      c2Re += 0.48 * ev.velocity;
      c3Re += 0.36 * ev.velocity;
      strikeNoiseEnv = 0.72 * ev.velocity;
      postThunkEnv = 0.15 * ev.velocity;
      postThunkPhase = 0;
      contactCounter = contactLen;
      contactPeak = 0.85 * ev.velocity;
      chatterSample = i + Math.floor(0.0062 * sampleRate);
    }

    if (i === chatterSample) {
      c1Re += 0.22;
      c2Re += 0.20;
      c3Re += 0.15;
      strikeNoiseEnv += 0.26;
    }

    let sumL = 0;
    let sumR = 0;
    let driver1 = 0;
    let driver2 = 0;
    const modDepth = impactFmEnv * 0.34 + 0.07;
    const glideEps = tensionGlide * 0.095;

    for (let m = 0; m < numModes; m += 1) {
      const rVal = re[m];
      const iVal = im[m];
      if (rVal * rVal + iVal * iVal < 1e-11) {
        re[m] = 0;
        im[m] = 0;
        continue;
      }

      const d = modDepth * pms[m] * ((m & 1) === 0 ? prevDriver1 : prevDriver2);
      const dClamped = d > 1.35 ? 1.35 : d < -1.35 ? -1.35 : d;
      const d2 = dClamped * dClamped;
      const s = iVal * (1 - 0.42 * d2) + rVal * dClamped * (1 - 0.14 * d2);

      if (m >= 2 && m <= 5) driver1 += s;
      else if (m >= 6 && m <= 9) driver2 += s;

      sumL += s * gainL[m];
      sumR += s * gainR[m];

      let nr = rVal * cosW[m] - iVal * sinW[m];
      let ni = rVal * sinW[m] + iVal * cosW[m];
      if (glideEps > 1e-5) {
        const gStep = glideEps * (1 + m * 0.11);
        const tr = nr - ni * gStep;
        ni += nr * gStep;
        nr = tr;
      }
      re[m] = nr;
      im[m] = ni;
    }
    prevDriver1 = driver1 * 0.36;
    prevDriver2 = driver2 * 0.28;

    if (contactCounter > 0) {
      const u = 1 - contactCounter / contactLen;
      const imp = (1 - u) * contactPeak;
      sumL += imp * 0.55;
      sumR += imp * 0.52;
      contactCounter -= 1;
    }

    if (strikeNoiseEnv > 1e-5 || c1Re * c1Re + c1Im * c1Im > 1e-10) {
      const raw = rng();
      const hp = raw - noiseHpPrev;
      noiseHpPrev = raw;

      const n1r = c1Re * c1Cos - c1Im * c1Sin;
      c1Im = c1Re * c1Sin + c1Im * c1Cos;
      c1Re = n1r;

      const n2r = c2Re * c2Cos - c2Im * c2Sin;
      c2Im = c2Re * c2Sin + c2Im * c2Cos;
      c2Re = n2r;

      const n3r = c3Re * c3Cos - c3Im * c3Sin;
      c3Im = c3Re * c3Sin + c3Im * c3Cos;
      c3Re = n3r;

      const clink = c1Im + c2Im + c3Im + hp * 0.42 * strikeNoiseEnv;
      sumL += clink * 0.85;
      sumR += clink * 0.80;
      strikeNoiseEnv = strikeNoiseEnv > 1e-5 ? strikeNoiseEnv * strikeNoiseDecay : 0;
    } else {
      c1Re = 0;
      c1Im = 0;
      c2Re = 0;
      c2Im = 0;
      c3Re = 0;
      c3Im = 0;
    }

    if (postThunkEnv > 1e-4) {
      postThunkPhase += (2 * Math.PI * (128 + 65 * postThunkEnv)) / sampleRate;
      const th = Math.sin(postThunkPhase) * postThunkEnv;
      sumL += th;
      sumR += th;
      postThunkEnv *= thunkDecay;
    } else {
      postThunkEnv = 0;
    }

    tensionGlide = tensionGlide > 1e-6 ? tensionGlide * tensionDecay : 0;
    impactFmEnv = impactFmEnv > 1e-5 ? impactFmEnv * impactFmDecay : 0;

    left[i] = sumL * 0.50;
    right[i] = sumR * 0.50;
  }

  addRingsideEarlyReflections(left, right, sampleRate, 0.17, 0.48);
  finalizeStereo(left, right, sampleRate, 1.30, 0.95, 0.0035);
  return { left, right };
}

// ============================================================================
// 2. RINGSIDE 10-SECOND HEAVY HARDWOOD CLAPPER (Solid Oak Timber Blocks)
// ============================================================================
// Models two heavy solid hardwood blocks slamming squarely together 3 times
// ("THOCK - THOCK - THOCK"): deterministic Hertzian wood-on-wood collision
// shock (zero airy noise hiss) + dense kinetic mass thud (242 -> 112 Hz) driving
// 10 damped solid-oak modal resonators (185-2450 Hz) + stereo arena reverb tail.
const HARDWOOD_CLAPPER_MODES: ReadonlyArray<{
  readonly freq: number;
  readonly decay: number;
  readonly gain: number;
}> = [
  { freq: 185, decay: 0.048, gain: 0.54 },
  { freq: 305, decay: 0.064, gain: 0.78 },
  { freq: 445, decay: 0.074, gain: 0.90 },
  { freq: 565, decay: 0.078, gain: 0.96 },
  { freq: 760, decay: 0.082, gain: 1.14 },
  { freq: 945, decay: 0.076, gain: 1.24 },
  { freq: 1185, decay: 0.064, gain: 1.18 },
  { freq: 1490, decay: 0.050, gain: 0.98 },
  { freq: 1890, decay: 0.036, gain: 0.74 },
  { freq: 2450, decay: 0.024, gain: 0.48 },
];

function renderClapperStereo(sampleRate: number): { left: Float32Array; right: Float32Array } {
  const hits = [
    { timeSec: 0.005, vel: 0.95, pitch: 0.988, pan: -0.06 },
    { timeSec: 0.265, vel: 1.01, pitch: 1.014, pan: 0.06 },
    { timeSec: 0.530, vel: 1.10, pitch: 0.996, pan: 0.0 },
  ];

  const totalSec = 1.14;
  const n = Math.max(1, Math.ceil(totalSec * sampleRate));
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  const nyquistGuard = sampleRate * 0.46;
  const activeModes = HARDWOOD_CLAPPER_MODES.filter((m) => m.freq * 1.03 < nyquistGuard);
  const numModes = activeModes.length;

  const b0Arr = new Float64Array(numModes);
  const a1Arr = new Float64Array(numModes);
  const a2Arr = new Float64Array(numModes);
  const y1Arr = new Float64Array(numModes);
  const y2Arr = new Float64Array(numModes);

  for (const hit of hits) {
    const startSample = Math.floor(hit.timeSec * sampleRate);
    const durSamples = Math.floor(0.24 * sampleRate);

    for (let m = 0; m < numModes; m += 1) {
      const wm = activeModes[m];
      const r = Math.exp(-6.907755 / (wm.decay * sampleRate));
      const w = (2 * Math.PI * wm.freq * hit.pitch) / sampleRate;
      b0Arr[m] = wm.gain * (1 - r) * 1.85;
      a1Arr[m] = -2 * r * Math.cos(w);
      a2Arr[m] = r * r;
      y1Arr[m] = 0;
      y2Arr[m] = 0;
    }

    const angle = ((hit.pan + 1) * Math.PI) / 4;
    const gL = Math.cos(angle) * 1.414;
    const gR = Math.sin(angle) * 1.414;

    const mainPulseLen = Math.max(3, Math.floor(0.00042 * sampleRate));
    const microFlamSamples = Math.floor(0.0012 * sampleRate);
    const prePulseLen = Math.max(2, Math.floor(0.00022 * sampleRate));
    const reboundLen = Math.max(3, Math.floor(0.000125 * sampleRate));

    let thudPhase = 0;
    let thudEnv = 0.60 * hit.vel;
    const thudDecay = Math.exp(-1 / (sampleRate * 0.028));

    for (let k = 0; k < durSamples; k += 1) {
      const idx = startSample + k;
      if (idx >= n) break;

      let force = 0;
      if (k < prePulseLen) {
        force += Math.sin((Math.PI * k) / prePulseLen) * 0.65 * hit.vel;
      }
      const fk = k - microFlamSamples;
      if (fk >= 0 && fk < mainPulseLen) {
        const u = fk / mainPulseLen;
        force += Math.pow(Math.sin(Math.PI * u), 0.65) * 3.6 * hit.vel;
      } else if (fk >= mainPulseLen && fk < mainPulseLen + reboundLen) {
        force -= 0.75 * hit.vel;
      }

      let woodSum = 0;
      for (let m = 0; m < numModes; m += 1) {
        const y = b0Arr[m] * force - a1Arr[m] * y1Arr[m] - a2Arr[m] * y2Arr[m];
        y2Arr[m] = y1Arr[m];
        y1Arr[m] = Math.abs(y) > 1e-15 ? y : 0;
        woodSum += y;
      }

      let thud = 0;
      if (fk >= 0 && thudEnv > 1e-4) {
        const thudHz = 112 + 130 * thudEnv;
        thudPhase += (2 * Math.PI * thudHz) / sampleRate;
        thud = fastTanh(Math.sin(thudPhase) * 1.45) * thudEnv;
        thudEnv *= thudDecay;
      }

      const raw = woodSum * 0.92 + thud * 0.85 + force * 0.08;
      const shaped = fastTanh(raw * 1.38);

      left[idx] += shaped * gL * 0.84;
      right[idx] += shaped * gR * 0.84;
    }
  }

  addArenaReverb(left, right, sampleRate, 0.18, 0.28, 0.68, 0.42);
  finalizeStereo(left, right, sampleRate, 1.34, 0.96, 0.0038);
  return { left, right };
}

function addWarmStereoSpace(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  wet = 0.14,
  damp = 0.32
): void {
  const n = left.length;
  const dL0 = Math.floor(0.011 * sampleRate);
  const dL1 = Math.floor(0.023 * sampleRate);
  const dL2 = Math.floor(0.039 * sampleRate);
  const dL3 = Math.floor(0.059 * sampleRate);

  const dR0 = Math.floor(0.013 * sampleRate);
  const dR1 = Math.floor(0.027 * sampleRate);
  const dR2 = Math.floor(0.044 * sampleRate);
  const dR3 = Math.floor(0.065 * sampleRate);

  const dryL = Float32Array.from(left);
  const dryR = Float32Array.from(right);
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < n; i += 1) {
    let refL = 0;
    let refR = 0;
    if (i >= dL0) refL += dryR[i - dL0] * 0.44;
    if (i >= dL1) refL -= dryR[i - dL1] * 0.28;
    if (i >= dL2) refL += dryR[i - dL2] * 0.20;
    if (i >= dL3) refL += dryR[i - dL3] * 0.12;

    if (i >= dR0) refR += dryL[i - dR0] * 0.42;
    if (i >= dR1) refR -= dryL[i - dR1] * 0.26;
    if (i >= dR2) refR += dryL[i - dR2] * 0.19;
    if (i >= dR3) refR += dryL[i - dR3] * 0.11;

    lpL += damp * (refL - lpL);
    lpR += damp * (refR - lpR);
    if (Math.abs(lpL) < 1e-18) lpL = 0;
    if (Math.abs(lpR) < 1e-18) lpR = 0;
    left[i] = dryL[i] + lpL * wet;
    right[i] = dryR[i] + lpR * wet;
  }
}

function applyEndFade(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  fadeSec = 0.022
): void {
  const n = left.length;
  const fadeSamples = Math.min(n, Math.floor(fadeSec * sampleRate));
  for (let k = 0; k < fadeSamples; k += 1) {
    const g = k / fadeSamples;
    const idx = n - 1 - k;
    left[idx] *= g;
    right[idx] *= g;
  }
}

function softTriangle(phase01: number): number {
  return phase01 < 0.5 ? phase01 * 4 - 1 : 3 - phase01 * 4;
}

// ============================================================================
// 3. OBSIDIAN PRECISION DIGITAL ENGINE (Warm, Poised, Modern Telemetry)
// ============================================================================
// Fundamental sine + soft triangle + gentle decaying 2nd-harmonic FM shimmer
// and subtle ±6c stereo chorus through a silky 2-pole SVF lowpass (zero harsh
// sawtooth fizz, zero white-noise click, D-major/open-fifth mid register).
interface PrecisionVoiceOpts {
  startSec: number;
  durationSec: number;
  freq: number;
  startFreq?: number;
  glideTau?: number;
  amp?: number;
  attackSec?: number;
  holdSec?: number;
  releasePow?: number;
  cutoffStart?: number;
  cutoffEnd?: number;
  cutoffTau?: number;
  resonance?: number;
  fmRatio?: number;
  fmPeak?: number;
  fmFloor?: number;
  fmTau?: number;
  chorusMix?: number;
  detuneCents?: number;
  subMix?: number;
}

function renderPrecisionVoice(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  opts: PrecisionVoiceOpts
): void {
  const {
    startSec,
    durationSec,
    freq,
    startFreq = freq,
    glideTau = 0.018,
    amp = 0.32,
    attackSec = 0.006,
    holdSec = 0.06,
    releasePow = 2.1,
    cutoffStart = 2400,
    cutoffEnd = 680,
    cutoffTau = 0.18,
    resonance = 0.18,
    fmRatio = 2.0,
    fmPeak = 0.42,
    fmFloor = 0.08,
    fmTau = 0.055,
    chorusMix = 0.24,
    detuneCents = 6,
    subMix = 0.0,
  } = opts;

  const startSample = Math.floor(startSec * sampleRate);
  const totalSamples = Math.floor(durationSec * sampleRate);

  let corePhase = 0;
  let triPhase = 0;
  let fmPhase = 0;
  let subPhase = 0;
  let sideLPhase = 0.14;
  let sideRPhase = 0.62;
  const detUp = Math.pow(2, detuneCents / 1200);
  const detDn = Math.pow(2, -detuneCents / 1200);

  let ic1L = 0;
  let ic2L = 0;
  let ic1R = 0;
  let ic2R = 0;
  let a1 = 0;
  let a2 = 0;
  let a3 = 0;
  const kRes = 2 - 2 * Math.min(0.85, resonance);

  const glideDecay16 = Math.exp(-16 / (sampleRate * glideTau));
  const cutDecay16 = Math.exp(-16 / (sampleRate * cutoffTau));
  const fmDecay16 = Math.exp(-16 / (sampleRate * fmTau));
  let glideFactor = 1.0;
  let cutFactor = 1.0;
  let fmFactor = 1.0;
  let fNow = startFreq;
  let fmDepth = fmPeak;
  const maxCutoff = sampleRate * 0.44;

  for (let k = 0; k < totalSamples; k += 1) {
    const idx = startSample + k;
    if (idx >= left.length) break;
    const t = k / sampleRate;

    if ((k & 15) === 0) {
      const cutoff = cutoffEnd + (cutoffStart - cutoffEnd) * cutFactor;
      const fc = Math.max(80, Math.min(maxCutoff, cutoff));
      const g = Math.tan((Math.PI * fc) / sampleRate);
      a1 = 1 / (1 + g * (g + kRes));
      a2 = g * a1;
      a3 = g * a2;

      fNow = freq + (startFreq - freq) * glideFactor;
      fmDepth = fmFloor + (fmPeak - fmFloor) * fmFactor;

      glideFactor *= glideDecay16;
      cutFactor *= cutDecay16;
      fmFactor *= fmDecay16;
    }

    let env: number;
    if (t < attackSec) {
      env = Math.sin((t / attackSec) * (Math.PI * 0.5));
    } else if (t < attackSec + holdSec) {
      env = 1.0;
    } else {
      const u = (t - attackSec - holdSec) / Math.max(0.01, durationSec - attackSec - holdSec);
      const om = u >= 1 ? 0 : 1 - u;
      env = Math.pow(om, releasePow);
    }

    const dt = fNow / sampleRate;
    const w0 = 2 * Math.PI * dt;
    fmPhase += w0 * fmRatio;
    corePhase += w0;
    triPhase += dt;
    if (triPhase >= 1) triPhase -= 1;

    const fmSine = Math.sin(corePhase + Math.sin(fmPhase) * fmDepth);
    const tri = softTriangle(triPhase);
    const core = fmSine * 0.68 + tri * 0.22;

    sideLPhase += dt * detDn;
    if (sideLPhase >= 1) sideLPhase -= 1;
    sideRPhase += dt * detUp;
    if (sideRPhase >= 1) sideRPhase -= 1;

    const sideL = Math.sin(2 * Math.PI * sideLPhase) * 0.65 + softTriangle(sideLPhase) * 0.35;
    const sideR = Math.sin(2 * Math.PI * sideRPhase) * 0.65 + softTriangle(sideRPhase) * 0.35;

    const inL = core + sideL * chorusMix;
    const inR = core + sideR * chorusMix;

    const v3L = inL - ic2L;
    const v1L = a1 * ic1L + a2 * v3L;
    const v2L = ic2L + a2 * ic1L + a3 * v3L;
    ic1L = 2 * v1L - ic1L;
    ic2L = 2 * v2L - ic2L;
    if (Math.abs(ic1L) < 1e-15) ic1L = 0;
    if (Math.abs(ic2L) < 1e-15) ic2L = 0;

    const v3R = inR - ic2R;
    const v1R = a1 * ic1R + a2 * v3R;
    const v2R = ic2R + a2 * ic1R + a3 * v3R;
    ic1R = 2 * v1R - ic1R;
    ic2R = 2 * v2R - ic2R;
    if (Math.abs(ic1R) < 1e-15) ic1R = 0;
    if (Math.abs(ic2R) < 1e-15) ic2R = 0;

    let outL = v2L;
    let outR = v2R;

    if (subMix > 0) {
      subPhase += w0 * 0.5;
      const sub = Math.sin(subPhase) * subMix;
      outL += sub;
      outR += sub;
    }

    left[idx] += outL * amp * env;
    right[idx] += outR * amp * env;
  }
}

function renderWarmPulse(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  startSec: number,
  amp = 0.28,
  hiHz = 125,
  loHz = 58,
  durSec = 0.14
): void {
  const startSample = Math.floor(startSec * sampleRate);
  const totalSamples = Math.floor(durSec * sampleRate);
  let phase = 0;
  for (let k = 0; k < totalSamples; k += 1) {
    const idx = startSample + k;
    if (idx >= left.length) break;
    const t = k / sampleRate;
    const f = loHz + (hiHz - loHz) * Math.exp(-t / 0.022);
    phase += (2 * Math.PI * f) / sampleRate;
    const attack = t < 0.004 ? Math.sin((t / 0.004) * (Math.PI * 0.5)) : 1.0;
    const env = attack * Math.exp(-t / 0.055);
    const v = Math.sin(phase) * env * amp;
    left[idx] += v;
    right[idx] += v;
  }
}

function renderDigitalStartStereo(sampleRate: number): { left: Float32Array; right: Float32Array } {
  const totalSec = 0.64;
  const n = Math.max(1, Math.ceil(totalSec * sampleRate));
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  // Step 1 (0.004s): Poised prime pulse D5 (587.33 Hz) + A4 (440 Hz)
  renderWarmPulse(left, right, sampleRate, 0.004, 0.24, 130, 62, 0.12);
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.004,
    durationSec: 0.135,
    freq: 587.33,
    amp: 0.28,
    attackSec: 0.006,
    holdSec: 0.04,
    releasePow: 2.0,
    cutoffStart: 2300,
    cutoffEnd: 900,
    cutoffTau: 0.09,
    fmPeak: 0.36,
    fmFloor: 0.06,
    fmTau: 0.04,
    chorusMix: 0.20,
    detuneCents: 5,
  });
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.004,
    durationSec: 0.13,
    freq: 440.0,
    amp: 0.18,
    attackSec: 0.007,
    holdSec: 0.035,
    releasePow: 2.0,
    cutoffStart: 1900,
    cutoffEnd: 760,
    cutoffTau: 0.09,
    fmPeak: 0.22,
    fmFloor: 0.04,
    chorusMix: 0.18,
    detuneCents: 5,
  });

  // Step 2 (0.118s): Blooming open-fifth/octave resolution A5 + D5 + A4 + D3 bass swell
  renderWarmPulse(left, right, sampleRate, 0.118, 0.32, 128, 56, 0.18);
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.118,
    durationSec: 0.48,
    freq: 587.33,
    amp: 0.32,
    attackSec: 0.006,
    holdSec: 0.09,
    releasePow: 2.2,
    cutoffStart: 2800,
    cutoffEnd: 780,
    cutoffTau: 0.22,
    resonance: 0.20,
    fmPeak: 0.42,
    fmFloor: 0.08,
    fmTau: 0.06,
    chorusMix: 0.26,
    detuneCents: 6,
    subMix: 0.28,
  });
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.118,
    durationSec: 0.45,
    freq: 880.0,
    amp: 0.22,
    attackSec: 0.008,
    holdSec: 0.075,
    releasePow: 2.3,
    cutoffStart: 2600,
    cutoffEnd: 880,
    cutoffTau: 0.19,
    fmPeak: 0.30,
    fmFloor: 0.05,
    fmTau: 0.05,
    chorusMix: 0.24,
    detuneCents: 7,
  });
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.118,
    durationSec: 0.49,
    freq: 440.0,
    amp: 0.24,
    attackSec: 0.008,
    holdSec: 0.09,
    releasePow: 2.2,
    cutoffStart: 2200,
    cutoffEnd: 650,
    cutoffTau: 0.21,
    fmPeak: 0.24,
    fmFloor: 0.05,
    chorusMix: 0.22,
    detuneCents: 6,
  });
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.118,
    durationSec: 0.46,
    freq: 146.83,
    amp: 0.22,
    attackSec: 0.012,
    holdSec: 0.10,
    releasePow: 2.1,
    cutoffStart: 920,
    cutoffEnd: 340,
    cutoffTau: 0.20,
    fmPeak: 0.12,
    fmFloor: 0.02,
    chorusMix: 0.08,
  });

  addWarmStereoSpace(left, right, sampleRate, 0.14, 0.32);
  applyEndFade(left, right, sampleRate, 0.020);
  finalizeStereo(left, right, sampleRate, 1.08, 0.92, 0.004);
  return { left, right };
}

function renderDigitalEndStereo(sampleRate: number): { left: Float32Array; right: Float32Array } {
  const totalSec = 0.88;
  const n = Math.max(1, Math.ceil(totalSec * sampleRate));
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  // Step 1 (0.004s): Composed poised upper pair A4 (440 Hz) + E5 (659.25 Hz)
  renderWarmPulse(left, right, sampleRate, 0.004, 0.24, 122, 58, 0.14);
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.004,
    durationSec: 0.185,
    freq: 440.0,
    amp: 0.30,
    attackSec: 0.006,
    holdSec: 0.055,
    releasePow: 2.1,
    cutoffStart: 2200,
    cutoffEnd: 760,
    cutoffTau: 0.11,
    fmPeak: 0.36,
    fmFloor: 0.06,
    fmTau: 0.045,
    chorusMix: 0.22,
    detuneCents: 6,
    subMix: 0.22,
  });
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.004,
    durationSec: 0.175,
    freq: 659.25,
    amp: 0.19,
    attackSec: 0.007,
    holdSec: 0.048,
    releasePow: 2.1,
    cutoffStart: 2200,
    cutoffEnd: 820,
    cutoffTau: 0.10,
    fmPeak: 0.28,
    fmFloor: 0.05,
    chorusMix: 0.22,
    detuneCents: 6,
  });

  // Step 2 (0.165s): Deep relieving resolution D4 (293.66 Hz) + A4 (440 Hz) + D3 (146.83 Hz)
  renderWarmPulse(left, right, sampleRate, 0.165, 0.36, 115, 52, 0.22);
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.165,
    durationSec: 0.66,
    freq: 293.66,
    amp: 0.34,
    attackSec: 0.008,
    holdSec: 0.13,
    releasePow: 2.1,
    cutoffStart: 2100,
    cutoffEnd: 440,
    cutoffTau: 0.26,
    resonance: 0.18,
    fmPeak: 0.32,
    fmFloor: 0.06,
    fmTau: 0.06,
    chorusMix: 0.26,
    detuneCents: 6,
    subMix: 0.36,
  });
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.165,
    durationSec: 0.62,
    freq: 440.0,
    amp: 0.24,
    attackSec: 0.009,
    holdSec: 0.11,
    releasePow: 2.2,
    cutoffStart: 1950,
    cutoffEnd: 520,
    cutoffTau: 0.23,
    fmPeak: 0.22,
    fmFloor: 0.04,
    chorusMix: 0.24,
    detuneCents: 7,
  });
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.165,
    durationSec: 0.64,
    freq: 146.83,
    amp: 0.28,
    attackSec: 0.011,
    holdSec: 0.14,
    releasePow: 2.0,
    cutoffStart: 880,
    cutoffEnd: 280,
    cutoffTau: 0.25,
    fmPeak: 0.10,
    fmFloor: 0.02,
    chorusMix: 0.10,
  });

  addWarmStereoSpace(left, right, sampleRate, 0.16, 0.30);
  applyEndFade(left, right, sampleRate, 0.025);
  finalizeStereo(left, right, sampleRate, 1.08, 0.92, 0.004);
  return { left, right };
}

function renderCountdownTickStereo(sampleRate: number): { left: Float32Array; right: Float32Array } {
  const totalSec = 0.11;
  const n = Math.max(1, Math.ceil(totalSec * sampleRate));
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  renderWarmPulse(left, right, sampleRate, 0.002, 0.10, 140, 72, 0.06);
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.002,
    durationSec: 0.085,
    freq: 587.33,
    amp: 0.30,
    attackSec: 0.004,
    holdSec: 0.018,
    releasePow: 2.1,
    cutoffStart: 2100,
    cutoffEnd: 750,
    cutoffTau: 0.045,
    fmPeak: 0.32,
    fmFloor: 0.05,
    fmTau: 0.025,
    chorusMix: 0.16,
    detuneCents: 4,
  });

  applyEndFade(left, right, sampleRate, 0.012);
  finalizeStereo(left, right, sampleRate, 1.06, 0.88, 0.004);
  return { left, right };
}

function renderRestCompleteStereo(sampleRate: number): { left: Float32Array; right: Float32Array } {
  const totalSec = 0.50;
  const n = Math.max(1, Math.ceil(totalSec * sampleRate));
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  renderWarmPulse(left, right, sampleRate, 0.004, 0.16, 128, 62, 0.10);
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.004,
    durationSec: 0.15,
    freq: 587.33,
    amp: 0.28,
    attackSec: 0.006,
    holdSec: 0.04,
    releasePow: 2.1,
    cutoffStart: 2250,
    cutoffEnd: 820,
    cutoffTau: 0.085,
    fmPeak: 0.32,
    fmFloor: 0.05,
    chorusMix: 0.20,
    detuneCents: 5,
  });

  renderWarmPulse(left, right, sampleRate, 0.135, 0.22, 125, 58, 0.13);
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.135,
    durationSec: 0.33,
    freq: 880.0,
    amp: 0.24,
    attackSec: 0.007,
    holdSec: 0.07,
    releasePow: 2.2,
    cutoffStart: 2400,
    cutoffEnd: 820,
    cutoffTau: 0.16,
    fmPeak: 0.28,
    fmFloor: 0.05,
    chorusMix: 0.22,
    detuneCents: 6,
  });
  renderPrecisionVoice(left, right, sampleRate, {
    startSec: 0.135,
    durationSec: 0.34,
    freq: 587.33,
    amp: 0.26,
    attackSec: 0.007,
    holdSec: 0.075,
    releasePow: 2.2,
    cutoffStart: 2150,
    cutoffEnd: 720,
    cutoffTau: 0.17,
    fmPeak: 0.24,
    fmFloor: 0.05,
    chorusMix: 0.20,
    detuneCents: 5,
    subMix: 0.24,
  });

  addWarmStereoSpace(left, right, sampleRate, 0.12, 0.32);
  applyEndFade(left, right, sampleRate, 0.018);
  finalizeStereo(left, right, sampleRate, 1.07, 0.90, 0.004);
  return { left, right };
}

function getOrBuildCueBuffer(ctx: AudioContext, key: CueKey): AudioBuffer | null {
  if (typeof ctx.createBuffer !== 'function') return null;
  const rawRate = typeof ctx.sampleRate === 'number' && ctx.sampleRate > 0 ? ctx.sampleRate : 48000;
  const sampleRate = Math.max(22050, Math.min(96000, Math.round(rawRate)));

  if (cachedCueSampleRate !== sampleRate) {
    cachedCueBuffers.clear();
    cachedCueSampleRate = sampleRate;
  }

  const existing = cachedCueBuffers.get(key);
  if (existing) return existing;

  let rendered: { left: Float32Array; right: Float32Array };
  switch (key) {
    case 'bell1':
      rendered = renderBoxingBellStereo(sampleRate, 1);
      break;
    case 'bell3':
      rendered = renderBoxingBellStereo(sampleRate, 3);
      break;
    case 'clapper':
      rendered = renderClapperStereo(sampleRate);
      break;
    case 'digitalStart':
      rendered = renderDigitalStartStereo(sampleRate);
      break;
    case 'digitalEnd':
      rendered = renderDigitalEndStereo(sampleRate);
      break;
    case 'countdownTick':
      rendered = renderCountdownTickStereo(sampleRate);
      break;
    case 'restComplete':
      rendered = renderRestCompleteStereo(sampleRate);
      break;
  }

  const buffer = ctx.createBuffer(2, rendered.left.length, sampleRate);
  if (typeof buffer.getChannelData !== 'function') return null;
  buffer.getChannelData(0).set(rendered.left);
  buffer.getChannelData(1).set(rendered.right);
  cachedCueBuffers.set(key, buffer);
  return buffer;
}

function playCachedCue(
  ctx: AudioContext,
  key: CueKey,
  gainValue: number,
  bucket: AudioScheduledSourceNode[]
): boolean {
  const buffer = getOrBuildCueBuffer(ctx, key);
  if (!buffer || typeof ctx.createBufferSource !== 'function') return false;

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const gainNode = ctx.createGain();
  const startAt = ctx.currentTime + 0.004;
  gainNode.gain.setValueAtTime(gainValue, startAt);

  source.connect(gainNode);
  gainNode.connect(getAudioOutput(ctx));
  source.start(startAt);
  bucket.push(source);
  return true;
}

// ============================================================================
// PUBLIC TIMER AUDIO CONTROLLERS
// ============================================================================

let activeClapperNodes: AudioScheduledSourceNode[] = [];

export function stopWarningClap(): void {
  const nodes = activeClapperNodes;
  activeClapperNodes = [];
  stopScheduledNodes(nodes);
}

/**
 * Ringside 10-second heavy hardwood clapper (three distinct slams: THOCK - THOCK - THOCK)
 * synthesized via deterministic Hertzian wood-on-wood collision shock, dense timber mass thud,
 * solid-oak modal resonance, and stereo Schroeder arena reverb.
 */
export function playWarningClap(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    stopWarningClap();
    if (!playCachedCue(ctx, 'clapper', 0.96, activeClapperNodes)) {
      const n1 = playFallbackTone(ctx, 1180, 0, 0.045, 'triangle', 0.35);
      const n2 = playFallbackTone(ctx, 1210, 0.2, 0.045, 'triangle', 0.36);
      const n3 = playFallbackTone(ctx, 1190, 0.4, 0.05, 'triangle', 0.38);
      if (n1) activeClapperNodes.push(n1);
      if (n2) activeClapperNodes.push(n2);
      if (n3) activeClapperNodes.push(n3);
    }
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
 * using the airhorn sample with a synthesized dual-trumpet fallback.
 */
export function playAirHornSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    stopAirHorn();
    const runId = activeAirHornRunId;

    if (
      cachedAirHornBuffer &&
      cachedAirHornBuffer.sampleRate === ctx.sampleRate &&
      ctx.state === 'running'
    ) {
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

export function playRoundStartSound(style: TimerSoundStyle): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    stopCueNodes();
    if (style === 'digital') {
      if (!playCachedCue(ctx, 'digitalStart', 0.88, activeCueNodes)) {
        const n1 = playFallbackTone(ctx, 587.33, 0, 0.13, 'triangle', 0.22);
        const n2 = playFallbackTone(ctx, 880.0, 0.115, 0.42, 'sine', 0.26);
        if (n1) activeCueNodes.push(n1);
        if (n2) activeCueNodes.push(n2);
      }
    } else if (!playCachedCue(ctx, 'bell1', 0.94, activeCueNodes)) {
      const n1 = playFallbackTone(ctx, 819, 0, 0.95, 'sine', 0.28);
      const n2 = playFallbackTone(ctx, 1079, 0, 0.75, 'sine', 0.22);
      if (n1) activeCueNodes.push(n1);
      if (n2) activeCueNodes.push(n2);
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
      if (!playCachedCue(ctx, 'digitalEnd', 0.9, activeCueNodes)) {
        const n1 = playFallbackTone(ctx, 440.0, 0, 0.18, 'triangle', 0.22);
        const n2 = playFallbackTone(ctx, 293.66, 0.165, 0.56, 'sine', 0.26);
        if (n1) activeCueNodes.push(n1);
        if (n2) activeCueNodes.push(n2);
      }
    } else if (!playCachedCue(ctx, 'bell3', 0.94, activeCueNodes)) {
      for (const offset of [0, 0.166, 0.334]) {
        const n1 = playFallbackTone(ctx, 819, offset, 0.65, 'sine', 0.26);
        const n2 = playFallbackTone(ctx, 1079, offset, 0.55, 'sine', 0.2);
        if (n1) activeCueNodes.push(n1);
        if (n2) activeCueNodes.push(n2);
      }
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
    const scratchBucket: AudioScheduledSourceNode[] = [];
    if (!playCachedCue(ctx, 'countdownTick', 0.72, scratchBucket)) {
      playFallbackTone(ctx, 587.33, 0, 0.085, 'sine', 0.16);
    }
  } catch {
    // Ignore audio errors
  }
}

export function playRestCompleteCue(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const scratchBucket: AudioScheduledSourceNode[] = [];
    if (!playCachedCue(ctx, 'restComplete', 0.82, scratchBucket)) {
      playFallbackTone(ctx, 587.33, 0, 0.14, 'triangle', 0.2);
      playFallbackTone(ctx, 880, 0.135, 0.32, 'sine', 0.24);
    }
  } catch {
    // Ignore audio errors
  }
}
