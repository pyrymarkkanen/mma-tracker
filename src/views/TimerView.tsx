import React, { useEffect, useMemo, useState } from 'react';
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
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TelemetryRing, TelemetryTone } from '../components/TelemetryRing';
import { formatClock, useTimer } from '../context/TimerContext';
import { useTraining } from '../context/TrainingContext';
import { QuickLogPreselect, SessionType, TimerPreset } from '../types/training';
import { getActiveFocusNote } from '../utils/analytics';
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

export const TimerView: React.FC<TimerViewProps> = ({ onLogFromTimer }) => {
  const { data, preferences, saveTimerPreset, deleteTimerPreset } = useTraining();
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
    remainingSeconds,
    running,
    completedRounds,
    wakeLockActive,
    isSessionInProgress,
    totalRemainingWorkoutSeconds,
    nextPhaseText,
    progressPercent,
    phaseLabel,
    phaseClass,
    startOrPause,
    advancePhase,
    reset,
    applyPreset,
    setRounds,
    setWorkSeconds,
    setRestSeconds,
    setPrepSeconds,
    setSoundStyle,
    toggleSound,
    buildQuickLogPreselect,
  } = useTimer();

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
        e.preventDefault();
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [focusMode]);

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
          target.isContentEditable)
      ) {
        return;
      }
      if (pendingConfirm || presetToDelete) return;
      e.preventDefault();
      startOrPause();
    };
    window.addEventListener('keydown', handleSpace);
    return () => window.removeEventListener('keydown', handleSpace);
  }, [startOrPause, pendingConfirm, presetToDelete]);

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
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
    applyPreset(created);
    setPresetLabelDraft('');
    setShowSavePreset(false);
  };

  const commitWorkMinSec = (minsRaw: string, secsRaw: string) => {
    const m = Math.max(0, Math.min(15, Math.floor(Number(minsRaw) || 0)));
    const s = Math.max(0, Math.min(59, Math.floor(Number(secsRaw) || 0)));
    const total = Math.max(5, Math.min(900, m * 60 + s));
    setWorkSeconds(total);
  };

  const commitRestMinSec = (minsRaw: string, secsRaw: string) => {
    const m = Math.max(0, Math.min(5, Math.floor(Number(minsRaw) || 0)));
    const s = Math.max(0, Math.min(59, Math.floor(Number(secsRaw) || 0)));
    const total = Math.max(0, Math.min(300, m * 60 + s));
    setRestSeconds(total);
  };

  const handleLogSession = () => {
    setFocusMode(false);
    onLogFromTimer(buildQuickLogPreselect());
  };

  const isWarning =
    phase === 'work' &&
    running &&
    workSeconds > 10 &&
    remainingSeconds <= 10 &&
    remainingSeconds > 0;

  const ringTone: TelemetryTone = isWarning
    ? 'gold'
    : phase === 'rest'
      ? 'slate'
      : phase === 'prep'
        ? 'amber'
        : phase === 'finished'
          ? 'emerald'
          : 'sapphire';

  const activePresetLabel =
    allPresets.find(
      (p) =>
        activePresetId === p.id ||
        (activePresetId !== 'custom' &&
          rounds === p.rounds &&
          workSeconds === p.workSeconds &&
          restSeconds === p.restSeconds)
    )?.label ?? 'Mukautettu';

  const displayClock =
    phase === 'idle' ? formatClock(workSeconds) : formatClock(remainingSeconds);
  const ringProgress = phase === 'idle' ? 1 : progressPercent / 100;

  return (
    <div className="page-narrow stack-md">
      <div className="page-header page-header-tight">
        <div>
          <h1 className="page-title">Eräajastin</h1>
        </div>

        <div className="inline-row">
          <button
            type="button"
            className={`btn btn-sm ${showCustomize ? 'btn-primary' : 'btn-secondary'}`}
            aria-expanded={showCustomize}
            onClick={() => setShowCustomize((v) => !v)}
          >
            <SlidersHorizontal size={15} />
            Mukauta aikoja
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={toggleSound}
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            {soundEnabled ? 'Äänet päällä' : 'Äänet pois'}
          </button>
        </div>
      </div>

      {/* Presets */}
      <div
        className="pill-group pill-row-scroll timer-presets-row"
        role="group"
        aria-label="Ajastimen esiasetukset"
      >
        {allPresets.map((preset) => {
          const isMatched =
            activePresetId === preset.id ||
            (activePresetId !== 'custom' &&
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

      {/* Main Clock Card */}
      <div
        className={`card timer-display-card ${phaseClass} ${
          isWarning ? 'timer-phase-warning' : ''
        } ${focusMode ? 'timer-focus-mode' : ''}`}
      >
        <div className="timer-card-top">
          <span className="badge timer-round-pill">{activePresetLabel}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm timer-fullscreen-btn"
            aria-pressed={focusMode}
            aria-label={focusMode ? 'Poistu koko näytön salitilasta' : 'Avaa koko näytön salitila'}
            title={focusMode ? 'Pienennä (Esc)' : 'Koko näytön salitila'}
            onClick={() => setFocusMode((v) => !v)}
          >
            {focusMode ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            <span>{focusMode ? 'Poistu' : 'Salitila'}</span>
          </button>
        </div>

        <TelemetryRing
          progress={ringProgress}
          tone={ringTone}
          strokeWidth={7}
          glow={phase !== 'idle'}
          pulse={isWarning}
          className="timer-hero-ring"
          ariaLabel="Eräajastimen edistyminen"
          valueNow={Math.round(phase === 'idle' ? 100 : progressPercent)}
          valueText={`${phaseLabel}, ${displayClock}`}
        >
          <div className="timer-phase-badge">{phaseLabel}</div>
          <div className="timer-clock" aria-live="off">
            {displayClock}
          </div>
          <div className="timer-ring-round-label tabular-nums">
            Erä {currentRound} / {rounds}
          </div>
        </TelemetryRing>

        {/* Round progress dots */}
        {rounds <= 15 && (
          <div className="round-dots" aria-label={`Erä ${currentRound} / ${rounds}`}>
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
                  className={`round-dot ${
                    isActive ? 'round-dot-active' : isDone ? 'round-dot-done' : ''
                  }`}
                >
                  {roundNum}
                </span>
              );
            })}
          </div>
        )}

        <div className="timer-meta-strip tabular-nums">
          <span>
            Seuraavaksi: <strong>{nextPhaseText}</strong>
          </span>
          <span>&bull;</span>
          <span>
            Kokonaisaika: <strong>{formatClock(totalRemainingWorkoutSeconds)}</strong>
          </span>
          {wakeLockActive && (
            <span className="badge badge-success">
              <Sun size={11} />
              Näyttö päällä
            </span>
          )}
        </div>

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

        {(activeFocus !== null || focusTechniques.length > 0) && (
          <div className="timer-focus-strip" aria-label="Treenin fokus">
            {activeFocus && (
              <div className="timer-focus-note">
                <Target size={14} color="var(--accent)" />
                <span>
                  <strong>Fokus:</strong> {activeFocus.text}
                </span>
              </div>
            )}
            {focusTechniques.length > 0 && (
              <>
                <span className="timer-focus-strip-label">
                  <Target size={13} color="var(--accent)" />
                  Fokustekniikat:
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

        {(phase === 'finished' || completedRounds > 0) && (
          <div className="mt-md">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogSession}>
              <PlusCircle size={15} />
              Kirjaa treeni tästä ({completedRounds > 0 ? completedRounds : rounds} erää)
            </button>
          </div>
        )}
      </div>

      {/* Custom Parameters Drawer */}
      {showCustomize && (
        <div className="card timer-customize-drawer">
          <div className="card-header">
            <h2 className="card-title">Mukauta aikoja</h2>
            <div className="inline-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-expanded={showSavePreset}
                onClick={() => setShowSavePreset((v) => !v)}
              >
                <BookmarkPlus size={14} />
                Tallenna omaksi pohjaksi
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Sulje mukautus"
                onClick={() => setShowCustomize(false)}
              >
                <X size={14} />
                Sulje
              </button>
            </div>
          </div>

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
                disabled={running || rounds <= 1}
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
                disabled={running}
                value={roundsInput}
                onChange={(e) => {
                  setRoundsInput(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1 && n <= 30) {
                    setRounds(Math.round(n));
                  }
                }}
                onBlur={() => setRounds(Number(roundsInput) || 1)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || rounds >= 30}
                aria-label="Lisää erä"
                onClick={() => setRounds(rounds + 1)}
              >
                <Plus size={15} />
              </button>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="timer-prep">
              Valmistautuminen
            </label>
            <select
              id="timer-prep"
              className="select"
              disabled={running}
              value={prepSeconds}
              onChange={(e) => setPrepSeconds(Number(e.target.value))}
            >
              <option value={0}>Ei valmistautumista (0 s)</option>
              <option value={5}>5 sekuntia</option>
              <option value={10}>10 sekuntia</option>
              <option value={15}>15 sekuntia</option>
              <option value={30}>30 sekuntia</option>
            </select>
          </div>

          <div className="timer-param-col">
            <span className="field-label">
              Erän kesto &mdash; <span className="tabular-nums">{formatClock(workSeconds)}</span>
            </span>
            <div className="timer-stepper">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || workSeconds <= 5}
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
                  disabled={running}
                  value={workMinsInput}
                  onChange={(e) => {
                    setWorkMinsInput(e.target.value);
                    commitWorkMinSec(e.target.value, workSecsInput);
                  }}
                  onBlur={() => commitWorkMinSec(workMinsInput, workSecsInput)}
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
                  disabled={running}
                  value={workSecsInput}
                  onChange={(e) => {
                    setWorkSecsInput(e.target.value);
                    commitWorkMinSec(workMinsInput, e.target.value);
                  }}
                  onBlur={() => commitWorkMinSec(workMinsInput, workSecsInput)}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || workSeconds >= 900}
                aria-label="Lisää 15 sekuntia"
                onClick={() => setWorkSeconds(workSeconds + 15)}
              >
                +15s
              </button>
            </div>
            <div className="pill-group mt-sm">
              {WORK_DURATION_PRESETS.map((p) => (
                <button
                  key={p.seconds}
                  type="button"
                  disabled={running}
                  aria-pressed={workSeconds === p.seconds}
                  className={`pill-btn pill-btn-compact ${
                    workSeconds === p.seconds ? 'active' : ''
                  }`}
                  onClick={() => setWorkSeconds(p.seconds)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="timer-param-col">
            <span className="field-label">
              Lepoaika &mdash; <span className="tabular-nums">{formatClock(restSeconds)}</span>
            </span>
            <div className="timer-stepper">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || restSeconds <= 0}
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
                  disabled={running}
                  value={restMinsInput}
                  onChange={(e) => {
                    setRestMinsInput(e.target.value);
                    commitRestMinSec(e.target.value, restSecsInput);
                  }}
                  onBlur={() => commitRestMinSec(restMinsInput, restSecsInput)}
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
                  disabled={running}
                  value={restSecsInput}
                  onChange={(e) => {
                    setRestSecsInput(e.target.value);
                    commitRestMinSec(restMinsInput, e.target.value);
                  }}
                  onBlur={() => commitRestMinSec(restMinsInput, restSecsInput)}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || restSeconds >= 300}
                aria-label="Lisää 10 sekuntia"
                onClick={() => setRestSeconds(restSeconds + 10)}
              >
                +10s
              </button>
            </div>
            <div className="pill-group mt-sm">
              {REST_DURATION_PRESETS.map((p) => (
                <button
                  key={p.seconds}
                  type="button"
                  disabled={running}
                  aria-pressed={restSeconds === p.seconds}
                  className={`pill-btn pill-btn-compact ${
                    restSeconds === p.seconds ? 'active' : ''
                  }`}
                  onClick={() => setRestSeconds(p.seconds)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="timer-audio-row">
          <span className="muted-note">Äänityyli</span>
          <div
            className="segmented-control segmented-control-sm"
            role="group"
            aria-label="Äänityyli"
          >
            <button
              type="button"
              className={`segmented-btn ${soundStyle === 'digital' ? 'active' : ''}`}
              aria-pressed={soundStyle === 'digital'}
              onClick={() => setSoundStyle('digital')}
            >
              Digitaalinen
            </button>
            <button
              type="button"
              className={`segmented-btn ${soundStyle === 'bell' ? 'active' : ''}`}
              aria-pressed={soundStyle === 'bell'}
              onClick={() => setSoundStyle('bell')}
            >
              <Bell size={13} />
              Kello
            </button>
            <button
              type="button"
              className={`segmented-btn ${soundStyle === 'airhorn' ? 'active' : ''}`}
              aria-pressed={soundStyle === 'airhorn'}
              onClick={() => setSoundStyle('airhorn')}
            >
              <Megaphone size={13} />
              Ilmatorvi
            </button>
          </div>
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
      )}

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
