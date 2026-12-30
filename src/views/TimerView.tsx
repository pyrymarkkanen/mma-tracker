import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BookmarkPlus,
  Maximize2,
  Megaphone,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  PlusCircle,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Target,
  Timer as TimerIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ChronographRing, ChronographTone } from '../components/ChronographRing';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { hasOpenModal } from '../components/Modal';
import { MobileHeaderActions } from '../components/MobileHeaderActions';
import { Modal } from '../components/Modal';
import { RollingNumber } from '../components/RollingNumber';
import { SegmentedControl } from '../components/SegmentedControl';
import { formatClock, TimerPhase, useTimerClock, useTimerState } from '../context/TimerContext';
import {
  useTrainingActions,
  useTrainingData,
  useTrainingPreferences,
} from '../context/TrainingContext';
import { QuickLogPreselect, SessionType, TimerPreset, TimerSoundStyle } from '../types/training';
import { getActiveFocusNote } from '../utils/analytics';
import { shouldSkipMotion } from '../utils/motion';
import {
  playRoundEndSound,
  playRoundStartSound,
  playWarningClap,
  unlockAudio,
} from '../utils/timerAudio';

interface TimerViewProps {
  onLogFromTimer: (preselect: QuickLogPreselect) => void;
}

const WORK_DURATION_PRESETS = [
  { label: '1:00', seconds: 60 },
  { label: '2:00', seconds: 120 },
  { label: '3:00', seconds: 180 },
  { label: '5:00', seconds: 300 },
  { label: '6:00', seconds: 360 },
];

const REST_DURATION_PRESETS = [
  { label: '0:30', seconds: 30 },
  { label: '1:00', seconds: 60 },
  { label: '1:30', seconds: 90 },
  { label: '2:00', seconds: 120 },
];

interface TimerClockStageProps {
  phase: TimerPhase;
  currentRound: number;
  rounds: number;
  workSeconds: number;
  running: boolean;
}

const TimerClockStage: React.FC<TimerClockStageProps> = React.memo(
  ({ phase, currentRound, rounds, workSeconds, running }) => {
    const { remainingSeconds, progressPercent, phaseLabel } = useTimerClock();

    const isWarning =
      phase === 'work' &&
      running &&
      workSeconds > 10 &&
      remainingSeconds <= 10 &&
      remainingSeconds > 0;

    const finalCountdownSecond: 1 | 2 | 3 | null =
      running &&
      (phase === 'prep' || phase === 'work' || phase === 'rest') &&
      remainingSeconds >= 1 &&
      remainingSeconds <= 3
        ? (remainingSeconds as 1 | 2 | 3)
        : null;

    const chronoTone: ChronographTone = isWarning
      ? 'warning'
      : phase === 'rest'
        ? 'rest'
        : phase === 'prep'
          ? 'prep'
          : phase === 'finished'
            ? 'finished'
            : phase === 'work'
              ? 'work'
              : 'idle';

    const displayClock =
      phase === 'idle' ? formatClock(workSeconds) : formatClock(remainingSeconds);
    const ringProgress =
      phase === 'idle'
        ? 1
        : phase === 'finished'
          ? 0
          : Math.max(0, Math.min(1, 1 - progressPercent / 100));

    return (
      <ChronographRing
        progress={ringProgress}
        tone={chronoTone}
        pulse={isWarning}
        sweepKey={`${phase}-${currentRound}`}
        finalCountdownSecond={finalCountdownSecond}
        className="timer-hero-ring"
        ariaLabel="Eräajastimen edistyminen"
        valueNow={Math.round(ringProgress * 100)}
        valueText={`${phaseLabel}, ${displayClock}`}
      >
        <div className="timer-phase-label">{phaseLabel}</div>
        <div
          key={
            finalCountdownSecond !== null
              ? `clap-${phase}-${currentRound}-${finalCountdownSecond}`
              : 'steady'
          }
          className={`timer-clock tabular-nums${isWarning ? ' is-warning-tick' : ''}${
            finalCountdownSecond !== null ? ' is-clapper-punch' : ''
          }`}
          aria-live="off"
        >
          <RollingNumber value={displayClock} />
        </div>
        <div className="timer-ring-round-label tabular-nums">
          Erä {currentRound} / {rounds}
        </div>
      </ChronographRing>
    );
  }
);
TimerClockStage.displayName = 'TimerClockStage';

const TimerMetaStrip: React.FC<{ wakeLockActive: boolean }> = React.memo(({ wakeLockActive }) => {
  const { nextPhaseText, totalRemainingWorkoutSeconds } = useTimerClock();
  return (
    <div className="timer-meta-strip">
      <span className="timer-meta-item">
        Seuraavaksi: <strong>{nextPhaseText}</strong>
      </span>
      <span className="timer-meta-item">
        Kokonaisaika:{' '}
        <strong className="tabular-nums">{formatClock(totalRemainingWorkoutSeconds)}</strong>
      </span>
      {wakeLockActive && (
        <span className="badge badge-success">
          <Sun size={11} />
          Näyttö päällä
        </span>
      )}
    </div>
  );
});
TimerMetaStrip.displayName = 'TimerMetaStrip';

export const TimerView: React.FC<TimerViewProps> = ({ onLogFromTimer }) => {
  const { data, topicMap } = useTrainingData();
  const preferences = useTrainingPreferences();
  const { saveTimerPreset, deleteTimerPreset } = useTrainingActions();
  const {
    allPresets,
    activePresetId,
    rounds,
    workSeconds,
    restSeconds,
    prepSeconds,
    soundEnabled,
    soundStyle,
    phase,
    currentRound,
    running,
    completedRounds,
    wakeLockActive,
    isSessionInProgress,
    isWarningActive,
    phaseClass,
    startOrPause,
    advancePhase,
    reset,
    applyPreset,
    selectPresetIdWithoutReset,
    setRounds,
    setWorkSeconds,
    setRestSeconds,
    setPrepSeconds,
    setSoundStyle,
    toggleSound,
    buildQuickLogPreselect,
  } = useTimerState();

  const [roundsInput, setRoundsInput] = useState(String(rounds));
  const [workMinsInput, setWorkMinsInput] = useState(String(Math.floor(workSeconds / 60)));
  const [workSecsInput, setWorkSecsInput] = useState(String(workSeconds % 60));
  const [restMinsInput, setRestMinsInput] = useState(String(Math.floor(restSeconds / 60)));
  const [restSecsInput, setRestSecsInput] = useState(String(restSeconds % 60));

  const [focusMode, setFocusMode] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [presetLabelDraft, setPresetLabelDraft] = useState('');
  const [presetToDelete, setPresetToDelete] = useState<TimerPreset | null>(null);

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    action: () => void;
  } | null>(null);

  const prevPhaseRef = useRef(phase);
  const [edgeFlashTone, setEdgeFlashTone] = useState<'work' | 'rest' | 'finished' | null>(null);

  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;
    if (prev === phase || shouldSkipMotion()) return undefined;
    if (
      (prev === 'prep' && phase === 'work') ||
      (prev === 'rest' && phase === 'work') ||
      (prev === 'work' && phase === 'rest') ||
      (prev === 'work' && phase === 'finished')
    ) {
      const tone = phase === 'finished' ? 'finished' : phase === 'rest' ? 'rest' : 'work';
      setEdgeFlashTone(tone);
      const tid = window.setTimeout(() => setEdgeFlashTone(null), 500);
      return () => window.clearTimeout(tid);
    }
    return undefined;
  }, [phase]);

  useEffect(() => {
    setRoundsInput(String(rounds));
  }, [rounds]);

  useEffect(() => {
    setWorkMinsInput(String(Math.floor(workSeconds / 60)));
    setWorkSecsInput(String(workSeconds % 60));
  }, [workSeconds]);

  useEffect(() => {
    setRestMinsInput(String(Math.floor(restSeconds / 60)));
    setRestSecsInput(String(restSeconds % 60));
  }, [restSeconds]);

  useEffect(() => {
    if (!focusMode) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingConfirm || presetToDelete || showCustomize) return;
        e.preventDefault();
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [focusMode, pendingConfirm, presetToDelete, showCustomize]);

  useEffect(() => {
    const handleSpace = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.isContentEditable ||
          Boolean(target.closest('[role="button"], [role="tab"], [role="menuitem"]')))
      ) {
        return;
      }
      if (hasOpenModal() || document.querySelector('.gym-overlay-root:not(.is-closing)')) return;
      if (pendingConfirm || presetToDelete || showCustomize) return;
      e.preventDefault();
      startOrPause();
    };
    window.addEventListener('keydown', handleSpace);
    return () => window.removeEventListener('keydown', handleSpace);
  }, [startOrPause, pendingConfirm, presetToDelete, showCustomize]);

  const focusTechniques = useMemo(
    () =>
      preferences.focusTechniqueIds
        .map((id) => data.techniques.find((t) => t.id === id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [preferences.focusTechniqueIds, data.techniques]
  );

  const activeFocus = useMemo(
    () => getActiveFocusNote(data.sessions, preferences),
    [data.sessions, preferences]
  );

  const handleRequestReset = () => {
    if (isSessionInProgress) {
      setPendingConfirm({
        title: 'Nollataanko käynnissä oleva ajastin?',
        description: `Olet menossa erässä ${currentRound}/${rounds}. Nollaus keskeyttää ajastimen ja tyhjentää kuluvan harjoituksen erät.`,
        action: reset,
      });
      return;
    }
    reset();
  };

  const handleRequestPreset = (preset: TimerPreset) => {
    if (isSessionInProgress) {
      setPendingConfirm({
        title: `Vaihdetaanko esiasetukseen "${preset.label}"?`,
        description: 'Käynnissä oleva ajastin pysähtyy ja nollataan uuteen esiasetukseen.',
        action: () => applyPreset(preset),
      });
      return;
    }
    applyPreset(preset);
  };

  const handleSaveCustomPreset = () => {
    const trimmed = presetLabelDraft.trim();
    if (!trimmed) return;
    const isConditioning = workSeconds <= 45;
    const sessionTypes: SessionType[] = isConditioning ? ['conditioning'] : ['sparring'];
    const created = saveTimerPreset({
      label: trimmed,
      rounds,
      workSeconds,
      restSeconds,
      prepSeconds,
      sessionTypes,
      suggestedTopicId: isConditioning ? 'topic-conditioning' : 'topic-boxing',
      soundStyle,
    });
    if (isSessionInProgress) {
      selectPresetIdWithoutReset(created.id);
    } else {
      applyPreset(created);
    }
    setPresetLabelDraft('');
    setShowSavePreset(false);
  };

  const commitRounds = (raw: string) => {
    const clamped = Math.max(1, Math.min(30, Math.round(Number(raw) || 1)));
    setRounds(clamped);
    setRoundsInput(String(clamped));
  };

  const commitWorkMinSec = (minsRaw: string, secsRaw: string) => {
    const m = Math.max(0, Math.min(15, Math.floor(Number(minsRaw) || 0)));
    const s = Math.max(0, Math.min(59, Math.floor(Number(secsRaw) || 0)));
    const total = Math.max(5, Math.min(900, m * 60 + s));
    setWorkSeconds(total);
    setWorkMinsInput(String(Math.floor(total / 60)));
    setWorkSecsInput(String(total % 60));
  };

  const commitRestMinSec = (minsRaw: string, secsRaw: string) => {
    const m = Math.max(0, Math.min(5, Math.floor(Number(minsRaw) || 0)));
    const s = Math.max(0, Math.min(59, Math.floor(Number(secsRaw) || 0)));
    const total = Math.max(0, Math.min(300, m * 60 + s));
    setRestSeconds(total);
    setRestMinsInput(String(Math.floor(total / 60)));
    setRestSecsInput(String(total % 60));
  };

  const handleLogSession = () => {
    setFocusMode(false);
    onLogFromTimer(buildQuickLogPreselect());
  };

  const edgeFlash = edgeFlashTone ? (
    <div
      key={`flash-${phase}-${currentRound}`}
      className={`timer-edge-flash timer-edge-flash-${edgeFlashTone}`}
      aria-hidden="true"
    />
  ) : null;

  const timerInstrument = (
    <div
      className={`timer-instrument ${phaseClass} ${
        isWarningActive ? 'timer-phase-warning' : ''
      } ${isSessionInProgress ? 'is-session-active' : ''} ${
        focusMode ? 'timer-focus-mode' : 'stagger-item'
      }`}
      style={!focusMode ? ({ '--stagger-i': 1 } as React.CSSProperties) : undefined}
    >
      <div className="timer-ambient-aura" aria-hidden="true" />
        {focusMode && (
          <div className="timer-focus-top-controls">
            <button
              type="button"
              className="mobile-icon-btn"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Mykistä äänet' : 'Ota äänet käyttöön'}
            >
              {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-pressed={focusMode}
              aria-label="Poistu koko näytön salitilasta"
              onClick={() => setFocusMode(false)}
            >
              <Minimize2 size={17} />
              <span>Poistu</span>
            </button>
          </div>
        )}

        <TimerClockStage
          phase={phase}
          currentRound={currentRound}
          rounds={rounds}
          workSeconds={workSeconds}
          running={running}
        />

        {/* Horizontal Calibration Round Dashes */}
        {rounds <= 15 && (
          <div className="round-dashes" aria-label={`Erä ${currentRound} / ${rounds}`}>
            {Array.from({ length: rounds }, (_, idx) => {
              const roundNum = idx + 1;
              const isDone =
                phase === 'finished' ||
                roundNum <= completedRounds ||
                (phase === 'rest' && roundNum <= currentRound);
              const isActive =
                (phase === 'work' || phase === 'prep') && roundNum === currentRound;
              return (
                <span
                  key={roundNum}
                  className={`round-dash ${
                    isActive ? 'is-active' : isDone ? 'is-done' : ''
                  }`}
                />
              );
            })}
          </div>
        )}

        <TimerMetaStrip wakeLockActive={wakeLockActive} />

        <div className="timer-controls-row">
          <button
            type="button"
            className="btn btn-primary timer-primary-btn"
            onClick={startOrPause}
          >
            {running ? <Pause size={20} /> : <Play size={20} />}
            {running
              ? 'Tauko'
              : phase === 'idle' || phase === 'finished'
                ? 'Käynnistä'
                : 'Jatka'}
          </button>

          {phase !== 'idle' && phase !== 'finished' && (
            <button
              type="button"
              className="btn btn-secondary timer-secondary-btn"
              onClick={() => advancePhase(false, false)}
            >
              <SkipForward size={16} />
              Ohita vaihe
            </button>
          )}

          <button
            type="button"
            className="btn btn-ghost timer-secondary-btn"
            onClick={handleRequestReset}
          >
            <RotateCcw size={16} />
            Nollaa
          </button>
        </div>

        {!focusMode && (
          <>
            <div className="timer-utility-bar" role="group" aria-label="Ajastimen asetukset">
              <button
                type="button"
                className={`timer-utility-btn ${showCustomize ? 'active' : ''}`}
                aria-expanded={showCustomize}
                aria-label="Mukauta aikoja"
                title="Mukauta aikoja"
                onClick={() => setShowCustomize(true)}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>Mukauta</span>
              </button>
              <button
                type="button"
                className={`timer-utility-btn ${!soundEnabled ? 'is-muted' : ''}`}
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? 'Mykistä äänet' : 'Ota äänet käyttöön'}
                title={soundEnabled ? 'Äänet päällä' : 'Äänet pois'}
              >
                {soundEnabled ? (
                  <Volume2 size={14} aria-hidden="true" />
                ) : (
                  <VolumeX size={14} aria-hidden="true" />
                )}
                <span>{soundEnabled ? 'Äänet' : 'Mykistetty'}</span>
              </button>
              <button
                type="button"
                className="timer-utility-btn"
                aria-pressed={focusMode}
                aria-label="Avaa koko näytön salitila"
                title="Salitila"
                onClick={() => setFocusMode(true)}
              >
                <Maximize2 size={14} aria-hidden="true" />
                <span>Salitila</span>
              </button>
            </div>
            <div className="timer-shortcut-hint">
              <kbd className="keycap">Space</kbd>
              <span>Käynnistä / tauko</span>
            </div>
          </>
        )}

        {(activeFocus !== null || focusTechniques.length > 0) && (
          <div className="timer-focus-strip" aria-label="Treenin focus">
            {activeFocus && (
              <div className="timer-focus-note">
                <Target size={14} strokeWidth={1.6} className="timer-focus-icon" />
                <span>
                  <strong>Focus:</strong> {activeFocus.text}
                </span>
              </div>
            )}
            {focusTechniques.length > 0 && (
              <>
                <span className="timer-focus-strip-label">
                  <Target size={13} strokeWidth={1.6} className="timer-focus-icon" />
                  Focustekniikat:
                </span>
                <div className="pill-group pill-group-center">
                  {focusTechniques.map((tech) => {
                    const topic = topicMap.get(tech.topicId);
                    return (
                      <span key={tech.id} className="badge">
                        <span
                          className="color-dot"
                          style={{ backgroundColor: topic?.color ?? 'var(--text-muted)' }}
                        />
                        {tech.name}
                        {tech.positionTag ? ` (${tech.positionTag})` : ''}
                      </span>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {completedRounds > 0 && (
          <div className="mt-md">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogSession}>
              <PlusCircle size={15} />
              Kirjaa treeni tästä ({completedRounds > 0 ? completedRounds : rounds} erää)
            </button>
          </div>
        )}
      </div>
  );

  return (
    <div className="page-narrow stack-sm">
      <div className="page-header page-header-tight">
        <div>
          <h1 className="page-title">Eräajastin</h1>
        </div>

        <div className="page-header-actions">
          <MobileHeaderActions />
        </div>
      </div>

      {/* Presets */}
      <div
        className="pill-group pill-row-scroll timer-presets-row stagger-item"
        style={{ '--stagger-i': 0 } as React.CSSProperties}
        role="group"
        aria-label="Ajastimen esiasetukset"
      >
        {allPresets.map((preset) => {
          const isCustomPresetActive = allPresets.some(
            (p) => Boolean(p.isCustom) && p.id === activePresetId
          );
          const isMatched =
            activePresetId === preset.id ||
            (!isCustomPresetActive &&
              activePresetId !== 'custom' &&
              rounds === preset.rounds &&
              workSeconds === preset.workSeconds &&
              restSeconds === preset.restSeconds);
          if (preset.isCustom) {
            return (
              <div
                key={preset.id}
                className={`timer-preset-custom ${isMatched ? 'active' : ''}`}
              >
                <button
                  type="button"
                  aria-pressed={isMatched}
                  className="timer-preset-apply"
                  onClick={() => handleRequestPreset(preset)}
                >
                  <TimerIcon size={14} />
                  <span>{preset.label}</span>
                </button>
                <button
                  type="button"
                  className="timer-preset-remove"
                  aria-label={`Poista ajastinpohja ${preset.label}`}
                  onClick={() => setPresetToDelete(preset)}
                >
                  &times;
                </button>
              </div>
            );
          }
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isMatched}
              className={`pill-btn timer-preset-btn ${isMatched ? 'active' : ''}`}
              onClick={() => handleRequestPreset(preset)}
            >
              <TimerIcon size={14} />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Full-Bleed Chronograph Instrument */}
      {edgeFlash &&
        (typeof document !== 'undefined' ? createPortal(edgeFlash, document.body) : edgeFlash)}
      {focusMode && typeof document !== 'undefined'
        ? createPortal(timerInstrument, document.body)
        : timerInstrument}

      {/* Custom Parameters Sheet Drawer */}
      <Modal
        open={showCustomize}
        onClose={() => setShowCustomize(false)}
        labelledBy="timer-customize-title"
        backdropClassName="modal-backdrop-sheet"
        cardClassName="modal-card-sheet"
      >
        <div className="quicklog-sheet-header">
          <div className="sheet-drag-handle" aria-hidden="true" />
          <div className="quicklog-sheet-header-row">
            <h2 id="timer-customize-title" className="quicklog-sheet-title">
              Mukauta aikoja
            </h2>
            <div className="inline-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-expanded={showSavePreset}
                onClick={() => setShowSavePreset((v) => !v)}
              >
                <BookmarkPlus size={14} />
                Tallenna pohja
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Sulje mukautus"
                onClick={() => setShowCustomize(false)}
              >
                <X size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="quicklog-sheet-body">
          {showSavePreset && (
            <div className="inline-row mb-sm">
              <input
                type="text"
                className="input flex-1-wide min-w-0"
                aria-label="Ajastinpohjan nimi"
                placeholder="Pohjan nimi, esim. Kevyt drilli (4 × 4 min)..."
                value={presetLabelDraft}
                onChange={(e) => setPresetLabelDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCustomPreset();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveCustomPreset}
              >
                Tallenna
              </button>
            </div>
          )}

          <div className="cards-grid-2 timer-params-grid">
            <div>
              <label className="field-label" htmlFor="timer-rounds">
                Erien määrä (1–30)
              </label>
              <div className="timer-stepper">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={isSessionInProgress || rounds <= 1}
                  aria-label="Vähennä erää"
                  onClick={() => setRounds(rounds - 1)}
                >
                  <Minus size={15} />
                </button>
                <input
                  id="timer-rounds"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={30}
                  className="input tabular-nums"
                  disabled={isSessionInProgress}
                  value={roundsInput}
                  onChange={(e) => {
                    setRoundsInput(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1 && n <= 30) {
                      setRounds(Math.round(n));
                    }
                  }}
                  onBlur={() => commitRounds(roundsInput)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitRounds(roundsInput);
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={isSessionInProgress || rounds >= 30}
                  aria-label="Lisää erä"
                  onClick={() => setRounds(rounds + 1)}
                >
                  <Plus size={15} />
                </button>
              </div>
            </div>

            <div>
              <span className="field-label">Valmistautuminen</span>
              <div className="pill-group" role="group" aria-label="Valmistautuminen">
                {[0, 5, 10, 15, 30].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={isSessionInProgress}
                    aria-pressed={prepSeconds === sec}
                    aria-label={sec === 0 ? 'Ei valmistautumista (0 s)' : `${sec} sekuntia`}
                    className={`pill-btn pill-btn-compact tabular-nums ${prepSeconds === sec ? 'active' : ''}`}
                    onClick={() => setPrepSeconds(sec)}
                  >
                    {sec} s
                  </button>
                ))}
              </div>
            </div>

            <div className="timer-param-col">
              <span className="field-label">
                Erän kesto &middot; <span className="tabular-nums">{formatClock(workSeconds)}</span>
              </span>
              <div className="timer-stepper">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={isSessionInProgress || workSeconds <= 5}
                  aria-label="Vähennä 15 sekuntia"
                  onClick={() => setWorkSeconds(workSeconds - 15)}
                >
                  -15s
                </button>
                <div className="timer-minsec-group">
                  <input
                    id="timer-work-min"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={15}
                    aria-label="Erän kesto minuutteina"
                    className="input tabular-nums timer-minsec-input"
                    disabled={isSessionInProgress}
                    value={workMinsInput}
                    onChange={(e) => setWorkMinsInput(e.target.value)}
                    onBlur={() => commitWorkMinSec(workMinsInput, workSecsInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitWorkMinSec(workMinsInput, workSecsInput);
                      }
                    }}
                  />
                  <span className="timer-minsec-sep">:</span>
                  <input
                    id="timer-work-sec"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={59}
                    aria-label="Erän kesto sekunteina"
                    className="input tabular-nums timer-minsec-input"
                    disabled={isSessionInProgress}
                    value={workSecsInput}
                    onChange={(e) => setWorkSecsInput(e.target.value)}
                    onBlur={() => commitWorkMinSec(workMinsInput, workSecsInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitWorkMinSec(workMinsInput, workSecsInput);
                      }
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={isSessionInProgress || workSeconds >= 900}
                  aria-label="Lisää 15 sekuntia"
                  onClick={() => setWorkSeconds(workSeconds + 15)}
                >
                  +15s
                </button>
              </div>
              <div className="mt-sm">
                <SegmentedControl<string>
                  role="group"
                  size="sm"
                  ariaLabel="Eräajan pikavalinnat"
                  className="timer-duration-presets-seg"
                  value={String(workSeconds)}
                  onChange={(val) => {
                    if (!isSessionInProgress) setWorkSeconds(Number(val));
                  }}
                  options={WORK_DURATION_PRESETS.map((p) => ({
                    value: String(p.seconds),
                    label: p.label,
                    disabled: isSessionInProgress,
                  }))}
                />
              </div>
            </div>

            <div className="timer-param-col">
              <span className="field-label">
                Lepoaika: <span className="tabular-nums">{formatClock(restSeconds)}</span>
              </span>
              <div className="timer-stepper">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={isSessionInProgress || restSeconds <= 0}
                  aria-label="Vähennä 10 sekuntia"
                  onClick={() => setRestSeconds(restSeconds - 10)}
                >
                  -10s
                </button>
                <div className="timer-minsec-group">
                  <input
                    id="timer-rest-min"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={5}
                    aria-label="Lepoaika minuutteina"
                    className="input tabular-nums timer-minsec-input"
                    disabled={isSessionInProgress}
                    value={restMinsInput}
                    onChange={(e) => setRestMinsInput(e.target.value)}
                    onBlur={() => commitRestMinSec(restMinsInput, restSecsInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitRestMinSec(restMinsInput, restSecsInput);
                      }
                    }}
                  />
                  <span className="timer-minsec-sep">:</span>
                  <input
                    id="timer-rest-sec"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={59}
                    aria-label="Lepoaika sekunteina"
                    className="input tabular-nums timer-minsec-input"
                    disabled={isSessionInProgress}
                    value={restSecsInput}
                    onChange={(e) => setRestSecsInput(e.target.value)}
                    onBlur={() => commitRestMinSec(restMinsInput, restSecsInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitRestMinSec(restMinsInput, restSecsInput);
                      }
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={isSessionInProgress || restSeconds >= 300}
                  aria-label="Lisää 10 sekuntia"
                  onClick={() => setRestSeconds(restSeconds + 10)}
                >
                  +10s
                </button>
              </div>
              <div className="mt-sm">
                <SegmentedControl<string>
                  role="group"
                  size="sm"
                  ariaLabel="Lepoajan pikavalinnat"
                  className="timer-duration-presets-seg"
                  value={String(restSeconds)}
                  onChange={(val) => {
                    if (!isSessionInProgress) setRestSeconds(Number(val));
                  }}
                  options={REST_DURATION_PRESETS.map((p) => ({
                    value: String(p.seconds),
                    label: p.label,
                    disabled: isSessionInProgress,
                  }))}
                />
              </div>
            </div>
          </div>

          <div className="timer-audio-row">
            <span className="muted-note">Äänityyli</span>
            <SegmentedControl<TimerSoundStyle>
              role="group"
              ariaLabel="Äänityyli"
              size="sm"
              layoutGroupId="timer-sound-style"
              value={soundStyle}
              onChange={setSoundStyle}
              options={[
                { value: 'digital', label: 'Digitaalinen' },
                {
                  value: 'bell',
                  label: (
                    <>
                      <Bell size={13} />
                      Kello
                    </>
                  ),
                },
                {
                  value: 'airhorn',
                  label: (
                    <>
                      <Megaphone size={13} />
                      Ilmatorvi
                    </>
                  ),
                },
              ]}
            />
          </div>

          <div className="timer-audio-row timer-audio-row-tight">
            <span className="muted-note">Äänitesti</span>
            <div className="inline-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  unlockAudio();
                  playRoundStartSound(soundStyle);
                }}
                title="Testaa valitun tyylin erän alkuääni"
              >
                {soundStyle === 'digital' ? <Volume2 size={14} /> : <Bell size={14} />}
                Alkuääni
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  unlockAudio();
                  playWarningClap();
                }}
                title="Testaa 10 sekunnin puuklapperi"
              >
                10 s varoitus
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  unlockAudio();
                  playRoundEndSound(soundStyle);
                }}
                title="Testaa valitun tyylin erän lopetusääni"
              >
                {soundStyle === 'airhorn' ? (
                  <Megaphone size={14} />
                ) : soundStyle === 'bell' ? (
                  <Bell size={14} />
                ) : (
                  <Volume2 size={14} />
                )}
                Lopetusääni
              </button>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel="Kyllä, nollaa"
        confirmVariant="danger"
        onConfirm={() => {
          const action = pendingConfirm?.action;
          setPendingConfirm(null);
          action?.();
        }}
        onCancel={() => setPendingConfirm(null)}
      />

      <ConfirmDialog
        open={Boolean(presetToDelete)}
        title={`Poistetaanko ajastinpohja "${presetToDelete?.label ?? ''}"?`}
        description="Voit perua poiston hetken aikaa Kumoa-napilla."
        confirmLabel="Poista pohja"
        confirmVariant="danger"
        onConfirm={() => {
          if (presetToDelete) {
            deleteTimerPreset(presetToDelete.id);
            setPresetToDelete(null);
          }
        }}
        onCancel={() => setPresetToDelete(null)}
      />
    </div>
  );
};
export default TimerView;
