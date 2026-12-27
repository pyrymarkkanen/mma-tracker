import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  playCountdownTick,
  playRestCompleteCue,
  playRoundEndSound,
  playRoundStartSound,
  playWarningClap,
  stopAllTimerAudio,
  stopWarningClap,
  unlockAudio,
} from './timerAudio';

interface FakeBufferSource {
  buffer: AudioBuffer | null;
  startedAt: number | null;
  stopped: boolean;
  disconnected: boolean;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

function createFakeAudioContext(sampleRate = 48000) {
  const sources: FakeBufferSource[] = [];
  let createBufferCalls = 0;

  const makeParam = () => ({
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });

  const ctx = {
    state: 'running' as AudioContextState,
    sampleRate,
    currentTime: 1.0,
    destination: {} as AudioDestinationNode,
    resume: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(() => ({
      gain: makeParam(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createDynamicsCompressor: vi.fn(() => ({
      threshold: makeParam(),
      knee: makeParam(),
      ratio: makeParam(),
      attack: makeParam(),
      release: makeParam(),
      connect: vi.fn(),
    })),
    createBuffer: vi.fn((channels: number, length: number, rate: number) => {
      createBufferCalls += 1;
      const channelArrays = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate: rate,
        duration: length / rate,
        getChannelData: (ch: number) => channelArrays[ch],
      } as unknown as AudioBuffer;
    }),
    createBufferSource: vi.fn(() => {
      const src: FakeBufferSource = {
        buffer: null,
        startedAt: null,
        stopped: false,
        disconnected: false,
        connect: vi.fn(),
        start: vi.fn((when = 0) => {
          src.startedAt = when;
        }),
        stop: vi.fn(() => {
          src.stopped = true;
        }),
        disconnect: vi.fn(() => {
          src.disconnected = true;
        }),
      };
      sources.push(src);
      return src;
    }),
  };

  return {
    ctx,
    sources,
    getCreateBufferCalls: () => createBufferCalls,
  };
}

function windowRms(samples: Float32Array, sampleRate: number, startSec: number, endSec: number): number {
  const i0 = Math.max(0, Math.floor(startSec * sampleRate));
  const i1 = Math.min(samples.length, Math.floor(endSec * sampleRate));
  if (i1 <= i0) return 0;
  let sumSq = 0;
  for (let i = i0; i < i1; i += 1) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / (i1 - i0));
}

function assertCleanStereoBuffer(
  buf: AudioBuffer,
  minPeak = 0.5
): { left: Float32Array; right: Float32Array; peak: number } {
  expect(buf.numberOfChannels).toBe(2);
  const left = buf.getChannelData(0);
  const right = buf.getChannelData(1);
  expect(left.length).toBeGreaterThan(1000);
  expect(right.length).toBe(left.length);

  let peak = 0;
  let diffEnergy = 0;
  let hasNonFinite = false;
  for (let i = 0; i < left.length; i += 1) {
    const l = left[i];
    const r = right[i];
    if (!Number.isFinite(l) || !Number.isFinite(r)) {
      hasNonFinite = true;
      break;
    }
    const al = Math.abs(l);
    const ar = Math.abs(r);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
    diffEnergy += Math.abs(l - r);
  }

  expect(hasNonFinite).toBe(false);

  expect(peak).toBeGreaterThan(minPeak);
  expect(peak).toBeLessThanOrEqual(0.99);
  expect(diffEnergy).toBeGreaterThan(1);
  return { left, right, peak };
}

describe('timerAudio physical & overdrive synthesis', () => {
  const originalAudioContext = window.AudioContext;
  let harness: ReturnType<typeof createFakeAudioContext>;

  beforeEach(() => {
    harness = createFakeAudioContext(48000);
    // Reset any previous shared context by marking closed if needed, and install fresh constructor
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      writable: true,
      value: vi.fn(function FakeAudioCtx() {
        return harness.ctx;
      }),
    });
  });

  afterEach(() => {
    stopAllTimerAudio();
    (harness.ctx as { state: string }).state = 'closed';
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      writable: true,
      value: originalAudioContext,
    });
    vi.restoreAllMocks();
  });

  it('synthesizes realistic 1-strike and 3-strike cast-brass boxing bells with buffer caching', () => {
    playRoundStartSound('bell');
    expect(harness.sources).toHaveLength(1);
    const bell1Buf = harness.sources[0].buffer!;
    const { left: bell1Left } = assertCleanStereoBuffer(bell1Buf);

    // Sharp strike transient in first 30ms, natural decay over >1.4s
    const strikeRms = windowRms(bell1Left, 48000, 0.003, 0.035);
    const midRms = windowRms(bell1Left, 48000, 0.4, 0.6);
    const tailRms = windowRms(bell1Left, 48000, 1.45, 1.7);
    expect(strikeRms).toBeGreaterThan(midRms);
    expect(midRms).toBeGreaterThan(tailRms);

    // Second call reuses cached buffer without re-synthesizing
    const callsAfterFirst = harness.getCreateBufferCalls();
    playRoundStartSound('bell');
    expect(harness.getCreateBufferCalls()).toBe(callsAfterFirst);
    expect(harness.sources[0].stopped).toBe(true);

    // 3-strike round-end bell builds energy across strikes at ~0.004s, ~0.166s, ~0.334s
    playRoundEndSound('bell');
    const bell3Buf = harness.sources[harness.sources.length - 1].buffer!;
    const { left: bell3Left } = assertCleanStereoBuffer(bell3Buf);
    expect(bell3Buf.duration).toBeGreaterThan(bell1Buf.duration);

    const hit1 = windowRms(bell3Left, 48000, 0.004, 0.045);
    const preHit2 = windowRms(bell3Left, 48000, 0.12, 0.16);
    const hit2 = windowRms(bell3Left, 48000, 0.166, 0.21);
    const preHit3 = windowRms(bell3Left, 48000, 0.29, 0.33);
    const hit3 = windowRms(bell3Left, 48000, 0.334, 0.38);

    expect(hit1).toBeGreaterThan(preHit2);
    expect(hit2).toBeGreaterThan(preHit2);
    expect(hit3).toBeGreaterThan(preHit3);
  });

  it('synthesizes synchronous 3-hit hardwood 10-second clapper with dry separation and clean stop', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    playWarningClap();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(harness.sources).toHaveLength(1);

    const clapperSource = harness.sources[0];
    const { left } = assertCleanStereoBuffer(clapperSource.buffer!);

    // Verify 3 distinct heavy-wood thuds (~0.005s, ~0.265s, ~0.530s) with arena reverb tail
    const clap1 = windowRms(left, 48000, 0.005, 0.055);
    const gap1 = windowRms(left, 48000, 0.185, 0.255);
    const clap2 = windowRms(left, 48000, 0.265, 0.315);
    const gap2 = windowRms(left, 48000, 0.445, 0.52);
    const clap3 = windowRms(left, 48000, 0.53, 0.585);
    const tail = windowRms(left, 48000, 0.7, 0.95);

    expect(clap1).toBeGreaterThan(gap1 * 3);
    expect(clap2).toBeGreaterThan(gap1 * 3);
    expect(clap2).toBeGreaterThan(gap2 * 3);
    expect(clap3).toBeGreaterThan(gap2 * 3);
    expect(tail).toBeGreaterThan(0.012);
    expect(tail).toBeLessThan(clap3 * 0.45);

    stopWarningClap();
    expect(clapperSource.stopped).toBe(true);
    expect(clapperSource.disconnected).toBe(true);
  });

  it('synthesizes precision digital start, end, countdown tick, and rest-complete cues', () => {
    playRoundStartSound('digital');
    const startBuf = harness.sources[harness.sources.length - 1].buffer!;
    const { left: startLeft } = assertCleanStereoBuffer(startBuf);
    // Clean, immediate onset
    expect(windowRms(startLeft, 48000, 0.004, 0.05)).toBeGreaterThan(0.1);

    playRoundEndSound('digital');
    const endBuf = harness.sources[harness.sources.length - 1].buffer!;
    const { left: endLeft } = assertCleanStereoBuffer(endBuf);
    expect(endBuf.duration).toBeGreaterThan(startBuf.duration);
    // Composed two-step end resolution (~0.004s and ~0.165s)
    const step1 = windowRms(endLeft, 48000, 0.006, 0.09);
    const resolve = windowRms(endLeft, 48000, 0.17, 0.38);
    expect(step1).toBeGreaterThan(0.15);
    expect(resolve).toBeGreaterThan(0.15);

    playCountdownTick();
    const tickBuf = harness.sources[harness.sources.length - 1].buffer!;
    assertCleanStereoBuffer(tickBuf, 0.25);
    expect(tickBuf.duration).toBeLessThan(0.15);

    playRestCompleteCue();
    const restBuf = harness.sources[harness.sources.length - 1].buffer!;
    assertCleanStereoBuffer(restBuf);
  });

  it('adapts safely to lower sample rates (22050 Hz Nyquist guard) without NaN or aliasing', () => {
    (harness.ctx as { state: string }).state = 'closed';
    harness = createFakeAudioContext(22050);
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      writable: true,
      value: vi.fn(function FakeAudioCtx22k() {
        return harness.ctx;
      }),
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false } as Response);
    unlockAudio();
    playRoundStartSound('bell');
    playWarningClap();
    playRoundEndSound('digital');

    for (const src of harness.sources) {
      if (src.buffer && src.buffer.numberOfChannels === 2) {
        assertCleanStereoBuffer(src.buffer);
      }
    }
  });
});
