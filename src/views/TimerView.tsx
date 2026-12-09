import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookmarkPlus,
  Minus,
  Pause,
  Play,
  Plus,
  PlusCircle,
  RotateCcw,
  SkipForward,
  Sun,
  Target,
  Timer as TimerIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { formatClock, useTimer } from '../context/TimerContext';
import { useTraining } from '../context/TrainingContext';
import { SessionType, TimerPreset } from '../types/training';
import { playBellSound, playWarningClap, unlockAudio } from '../utils/timerAudio';
import type { QuickLogPreselect } from './DashboardView';

interface TimerViewProps {
  onLogFromTimer: (preselect: QuickLogPreselect) => void;
}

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
    toggleSound,
    buildQuickLogPreselect,
  } = useTimer();

  const [roundsInput, setRoundsInput] = useState(String(rounds));
  const [workInput, setWorkInput] = useState(String(workSeconds));
  const [restInput, setRestInput] = useState(String(restSeconds));

  const [showSavePreset, setShowSavePreset] = useState(false);
  const [presetLabelDraft, setPresetLabelDraft] = useState('');

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    action: () => void;
  } | null>(null);

  useEffect(() => {
    setRoundsInput(String(rounds));
  }, [rounds]);

  useEffect(() => {
    setWorkInput(String(workSeconds));
  }, [workSeconds]);

  useEffect(() => {
    setRestInput(String(restSeconds));
  }, [restSeconds]);

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
  const focusTechniques = useMemo(
    () =>
      preferences.focusTechniqueIds
        .map((id) => data.techniques.find((t) => t.id === id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [preferences.focusTechniqueIds, data.techniques]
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
    });
    applyPreset(created);
    setPresetLabelDraft('');
    setShowSavePreset(false);
  };

  const handleLogSession = () => {
    onLogFromTimer(buildQuickLogPreselect());
  };

  return (
    <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Eräajastin</h1>
        </div>

        <div className="inline-row">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              unlockAudio();
              playBellSound();
            }}
            title="Testaa eräkellon ääni ja äänenvoimakkuus"
          >
            <Bell size={15} />
            Testaa kello
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              unlockAudio();
              playWarningClap();
            }}
            title="Testaa 10 sekunnin puuklapperi (ten second clapper)"
          >
            10 s clapper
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
      <div className="pill-group" role="group" aria-label="Ajastimen esiasetukset">
        {allPresets.map((preset) => {
          const isMatched =
            activePresetId === preset.id ||
            (activePresetId !== 'custom' &&
              rounds === preset.rounds &&
              workSeconds === preset.workSeconds &&
              restSeconds === preset.restSeconds);
          if (preset.isCustom) {
            return (
              <div key={preset.id} className="template-pill">
                <button
                  type="button"
                  aria-pressed={isMatched}
                  className={`template-pill-apply ${isMatched ? 'active' : ''}`}
                  style={
                    isMatched
                      ? { backgroundColor: 'var(--accent-soft)', color: '#fda4af' }
                      : undefined
                  }
                  onClick={() => handleRequestPreset(preset)}
                >
                  <TimerIcon size={13} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                  {preset.label}
                </button>
                <button
                  type="button"
                  className="template-pill-remove"
                  aria-label={`Poista ajastinpohja ${preset.label}`}
                  onClick={() => deleteTimerPreset(preset.id)}
                >
                  <X size={12} />
                </button>
              </div>
            );
          }
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isMatched}
              className={`pill-btn ${isMatched ? 'active' : ''}`}
              onClick={() => handleRequestPreset(preset)}
            >
              <TimerIcon size={14} />
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Main Clock Card */}
      <div className={`card timer-display-card ${phaseClass}`}>
        <div className="timer-phase-badge">{phaseLabel}</div>
        <div className="timer-clock" aria-live="off">
          {phase === 'idle' ? formatClock(workSeconds) : formatClock(remainingSeconds)}
        </div>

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

        <div className="breakdown-track" style={{ height: 10, maxWidth: 420, margin: '0 auto 20px' }}>
          <div
            className="breakdown-fill"
            style={{
              width: `${progressPercent}%`,
              backgroundColor:
                phase === 'rest'
                  ? '#38bdf8'
                  : phase === 'prep'
                    ? '#f59e0b'
                    : phase === 'finished'
                      ? '#10b981'
                      : 'var(--accent)',
            }}
          />
        </div>

        <div className="inline-row" style={{ justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-primary timer-primary-btn"
            onClick={startOrPause}
          >
            {running ? <Pause size={18} /> : <Play size={18} />}
            {running
              ? 'Tauko'
              : phase === 'idle' || phase === 'finished'
                ? 'Käynnistä'
                : 'Jatka'}
          </button>

          {phase !== 'idle' && phase !== 'finished' && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => advancePhase(false, false)}
            >
              <SkipForward size={16} />
              Ohita vaihe
            </button>
          )}

          <button type="button" className="btn btn-ghost" onClick={handleRequestReset}>
            <RotateCcw size={16} />
            Nollaa
          </button>
        </div>

        {focusTechniques.length > 0 && (
          <div className="timer-focus-strip" aria-label="Treenin fokustekniikat">
            <span className="timer-focus-strip-label">
              <Target size={13} color="var(--accent)" />
              Fokustekniikat:
            </span>
            <div className="pill-group" style={{ justifyContent: 'center' }}>
              {focusTechniques.map((tech) => {
                const topic = topicMap.get(tech.topicId);
                return (
                  <span key={tech.id} className="badge">
                    <span
                      className="color-dot"
                      style={{ backgroundColor: topic?.color ?? '#94a3b8' }}
                    />
                    {tech.name}
                    {tech.positionTag ? ` (${tech.positionTag})` : ''}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {(phase === 'finished' || completedRounds > 0) && (
          <div style={{ marginTop: 18 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogSession}>
              <PlusCircle size={15} />
              Kirjaa treeni tästä ({completedRounds > 0 ? completedRounds : rounds} erää)
            </button>
          </div>
        )}
      </div>

      {/* Custom Parameters */}
      <div className="card">
        <div className="card-header" style={{ marginBottom: 14 }}>
          <h2 className="card-title">Mukauta aikoja</h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowSavePreset((v) => !v)}
          >
            <BookmarkPlus size={14} />
            Tallenna omaksi pohjaksi
          </button>
        </div>

        {showSavePreset && (
          <div className="inline-row" style={{ marginBottom: 14 }}>
            <input
              type="text"
              className="input"
              style={{ flex: '1 1 200px', minWidth: 0 }}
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

        <div className="cards-grid-2">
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

          <div>
            <label className="field-label" htmlFor="timer-work">
              Erän kesto (sekuntia) &mdash;{' '}
              <span className="tabular-nums">{formatClock(workSeconds)}</span>
            </label>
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
              <input
                id="timer-work"
                type="number"
                inputMode="numeric"
                min={5}
                max={900}
                step={1}
                className="input tabular-nums"
                disabled={running}
                value={workInput}
                onChange={(e) => {
                  setWorkInput(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 5 && n <= 900) {
                    setWorkSeconds(Math.round(n));
                  }
                }}
                onBlur={() => setWorkSeconds(Number(workInput) || 60)}
              />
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
          </div>

          <div>
            <label className="field-label" htmlFor="timer-rest">
              Lepoaika (sekuntia) &mdash;{' '}
              <span className="tabular-nums">{formatClock(restSeconds)}</span>
            </label>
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
              <input
                id="timer-rest"
                type="number"
                inputMode="numeric"
                min={0}
                max={300}
                step={5}
                className="input tabular-nums"
                disabled={running}
                value={restInput}
                onChange={(e) => {
                  setRestInput(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 0 && n <= 300) {
                    setRestSeconds(Math.round(n));
                  }
                }}
                onBlur={() => setRestSeconds(Number(restInput) || 0)}
              />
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
          </div>
        </div>
      </div>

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
    </div>
  );
};
export default TimerView;
