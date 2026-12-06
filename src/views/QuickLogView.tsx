import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Check, Copy, Plus, RotateCcw, Save, Search, X } from 'lucide-react';
import { useTraining } from '../context/TrainingContext';
import {
  RPE_LABELS,
  SESSION_TYPE_LABELS,
  SessionType,
  TOPIC_COLOR_PRESETS,
  TopicCategory,
  TrainingSession,
  TrainingTemplate,
  UserPreferences,
} from '../types/training';
import { toISODate } from '../utils/analytics';
import { loadPreferences, savePreferences } from '../utils/preferences';
import type { QuickLogPreselect } from './DashboardView';

interface QuickLogViewProps {
  editingSession: TrainingSession | null;
  preselect?: QuickLogPreselect | null;
  onFinish: () => void;
}

const DRAFT_STORAGE_KEY = 'matlog_draft_session_v1';
const DURATION_PRESETS = [30, 45, 60, 75, 90, 120];
const SESSION_TYPES: SessionType[] = ['technique', 'drill', 'sparring', 'conditioning', 'other'];
const ROUND_PRESETS = [
  { rounds: 3, minutes: 3, label: '3×3 min' },
  { rounds: 5, minutes: 5, label: '5×5 min' },
  { rounds: 6, minutes: 3, label: '6×3 min' },
  { rounds: 6, minutes: 5, label: '6×5 min' },
];

interface DraftSession {
  date: string;
  durationInput: string;
  rpe: number;
  sessionTypes: SessionType[];
  topicIds: string[];
  techniqueIds: string[];
  notes: string;
  sparringRoundsInput: string;
  roundDurationInput: string;
}

function loadDraftSession(): DraftSession | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DraftSession>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      date: typeof parsed.date === 'string' && parsed.date ? parsed.date : toISODate(new Date()),
      durationInput: typeof parsed.durationInput === 'string' ? parsed.durationInput : '60',
      rpe: typeof parsed.rpe === 'number' ? parsed.rpe : 7,
      sessionTypes:
        Array.isArray(parsed.sessionTypes) && parsed.sessionTypes.length > 0
          ? parsed.sessionTypes
          : ['technique', 'drill'],
      topicIds: Array.isArray(parsed.topicIds) ? parsed.topicIds : [],
      techniqueIds: Array.isArray(parsed.techniqueIds) ? parsed.techniqueIds : [],
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      sparringRoundsInput:
        typeof parsed.sparringRoundsInput === 'string' ? parsed.sparringRoundsInput : '',
      roundDurationInput:
        typeof parsed.roundDurationInput === 'string' ? parsed.roundDurationInput : '',
    };
  } catch {
    return null;
  }
}

function clearDraftSession(): void {
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const QuickLogView: React.FC<QuickLogViewProps> = ({
  editingSession,
  preselect,
  onFinish,
}) => {
  const { data, addSession, updateSession, addTopic, addTechnique, showToast } = useTraining();
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());

  const initialDraft = useMemo(() => {
    if (editingSession || preselect) return null;
    return loadDraftSession();
  }, [editingSession, preselect]);

  const [date, setDate] = useState<string>(
    () => editingSession?.date ?? preselect?.date ?? initialDraft?.date ?? toISODate(new Date())
  );
  const [durationInput, setDurationInput] = useState<string>(() =>
    String(
      editingSession?.durationMinutes ??
        preselect?.durationMinutes ??
        initialDraft?.durationInput ??
        60
    )
  );
  const [rpe, setRpe] = useState<number>(() => editingSession?.rpe ?? initialDraft?.rpe ?? 7);
  const [sessionTypes, setSessionTypes] = useState<SessionType[]>(
    () =>
      editingSession?.sessionTypes ??
      preselect?.sessionTypes ??
      initialDraft?.sessionTypes ?? ['technique', 'drill']
  );
  const [topicIds, setTopicIds] = useState<string[]>(() => {
    if (editingSession) return editingSession.topicIds;
    if (preselect?.topicId) return [preselect.topicId];
    return initialDraft?.topicIds ?? [];
  });
  const [techniqueIds, setTechniqueIds] = useState<string[]>(() => {
    if (editingSession) return editingSession.techniqueIds;
    if (preselect?.techniqueId) return [preselect.techniqueId];
    return initialDraft?.techniqueIds ?? [];
  });
  const [notes, setNotes] = useState<string>(() => editingSession?.notes ?? initialDraft?.notes ?? '');
  const [sparringRoundsInput, setSparringRoundsInput] = useState<string>(() => {
    const val = editingSession?.sparringRounds ?? preselect?.sparringRounds;
    if (val !== undefined) return String(val);
    return initialDraft?.sparringRoundsInput ?? '';
  });
  const [roundDurationInput, setRoundDurationInput] = useState<string>(() => {
    const val = editingSession?.roundDurationMinutes ?? preselect?.roundDurationMinutes;
    if (val !== undefined) return String(val);
    return initialDraft?.roundDurationInput ?? '';
  });

  const [techSearch, setTechSearch] = useState('');

  // Save template inline
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');

  // Inline new topic form
  const [showNewTopic, setShowNewTopic] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicColor, setNewTopicColor] = useState(TOPIC_COLOR_PRESETS[3]);
  const [newTopicCategory, setNewTopicCategory] = useState<TopicCategory>('other');

  // Inline new technique form
  const [showNewTech, setShowNewTech] = useState(false);
  const [newTechName, setNewTechName] = useState('');
  const [newTechTopicId, setNewTechTopicId] = useState<string>(
    () => topicIds[0] ?? data.topics[0]?.id ?? ''
  );

  useEffect(() => {
    if (editingSession) {
      setDate(editingSession.date);
      setDurationInput(String(editingSession.durationMinutes));
      setRpe(editingSession.rpe);
      setSessionTypes(editingSession.sessionTypes);
      setTopicIds(editingSession.topicIds);
      setTechniqueIds(editingSession.techniqueIds);
      setNotes(editingSession.notes);
      setSparringRoundsInput(
        editingSession.sparringRounds !== undefined ? String(editingSession.sparringRounds) : ''
      );
      setRoundDurationInput(
        editingSession.roundDurationMinutes !== undefined
          ? String(editingSession.roundDurationMinutes)
          : ''
      );
    } else if (preselect) {
      if (preselect.date) setDate(preselect.date);
      if (preselect.durationMinutes) setDurationInput(String(preselect.durationMinutes));
      if (preselect.sessionTypes) setSessionTypes(preselect.sessionTypes);
      if (preselect.topicId) setTopicIds([preselect.topicId]);
      if (preselect.techniqueId) setTechniqueIds([preselect.techniqueId]);
      if (preselect.sparringRounds !== undefined) {
        setSparringRoundsInput(String(preselect.sparringRounds));
      }
      if (preselect.roundDurationMinutes !== undefined) {
        setRoundDurationInput(String(preselect.roundDurationMinutes));
      }
    }
  }, [editingSession, preselect]);

  // Persist draft for new sessions
  useEffect(() => {
    if (editingSession) return;
    try {
      const draft: DraftSession = {
        date,
        durationInput,
        rpe,
        sessionTypes,
        topicIds,
        techniqueIds,
        notes,
        sparringRoundsInput,
        roundDurationInput,
      };
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage errors
    }
  }, [
    editingSession,
    date,
    durationInput,
    rpe,
    sessionTypes,
    topicIds,
    techniqueIds,
    notes,
    sparringRoundsInput,
    roundDurationInput,
  ]);

  useEffect(() => {
    if (topicIds.length > 0 && !topicIds.includes(newTechTopicId)) {
      setNewTechTopicId(topicIds[0]);
    }
  }, [topicIds, newTechTopicId]);

  const parsedDuration = useMemo(() => {
    const num = Number(durationInput);
    if (!Number.isFinite(num) || num <= 0) return 60;
    return Math.min(480, Math.max(5, Math.round(num)));
  }, [durationInput]);

  const showRoundsSection =
    sessionTypes.includes('sparring') ||
    sessionTypes.includes('drill') ||
    sparringRoundsInput.trim() !== '';

  const toggleSessionType = (type: SessionType) => {
    setSessionTypes((prev) =>
      prev.includes(type) ? (prev.length > 1 ? prev.filter((t) => t !== type) : prev) : [...prev, type]
    );
  };

  const toggleTopic = (id: string) => {
    setTopicIds((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  };

  const toggleTechnique = (techId: string, techTopicId: string) => {
    setTechniqueIds((prev) => {
      const adding = !prev.includes(techId);
      if (adding && !topicIds.includes(techTopicId)) {
        setTopicIds((tPrev) => [...tPrev, techTopicId]);
      }
      return adding ? [...prev, techId] : prev.filter((id) => id !== techId);
    });
  };

  const visibleTechniques = useMemo(() => {
    const query = techSearch.trim().toLowerCase();
    return data.techniques.filter((tech) => {
      if (query) {
        return tech.name.toLowerCase().includes(query);
      }
      if (topicIds.length > 0) {
        return topicIds.includes(tech.topicId) || techniqueIds.includes(tech.id);
      }
      return true;
    });
  }, [data.techniques, topicIds, techniqueIds, techSearch]);

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);

  const applyTemplate = (tpl: TrainingTemplate) => {
    const validTopicIds = tpl.topicIds.filter((id) => topicMap.has(id));
    setDurationInput(String(tpl.durationMinutes));
    setRpe(tpl.rpe);
    setSessionTypes(tpl.sessionTypes.length > 0 ? tpl.sessionTypes : ['technique']);
    setTopicIds(validTopicIds);
    setSparringRoundsInput(tpl.sparringRounds !== undefined ? String(tpl.sparringRounds) : '');
    setRoundDurationInput(
      tpl.roundDurationMinutes !== undefined ? String(tpl.roundDurationMinutes) : ''
    );
    showToast(`Pohja "${tpl.name}" ladattu.`, 'info');
  };

  const handleCopyPrevious = () => {
    const latest = [...data.sessions].sort((a, b) =>
      b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
    )[0];
    if (!latest) return;
    setDurationInput(String(latest.durationMinutes));
    setRpe(latest.rpe);
    setSessionTypes(latest.sessionTypes);
    setTopicIds(latest.topicIds.filter((id) => topicMap.has(id)));
    setTechniqueIds(
      latest.techniqueIds.filter((id) => data.techniques.some((t) => t.id === id))
    );
    setSparringRoundsInput(
      latest.sparringRounds !== undefined ? String(latest.sparringRounds) : ''
    );
    setRoundDurationInput(
      latest.roundDurationMinutes !== undefined ? String(latest.roundDurationMinutes) : ''
    );
    showToast('Edellisen treenin tiedot kopioitu.', 'info');
  };

  const handleSaveTemplate = () => {
    const trimmed = templateName.trim();
    if (!trimmed) return;
    const roundsNum = Number(sparringRoundsInput);
    const roundDurNum = Number(roundDurationInput);

    const created: TrainingTemplate = {
      id: `tpl-${Date.now()}`,
      name: trimmed,
      durationMinutes: parsedDuration,
      rpe,
      sessionTypes: [...sessionTypes],
      topicIds: [...topicIds],
      ...(Number.isFinite(roundsNum) && roundsNum >= 1
        ? { sparringRounds: Math.min(100, Math.round(roundsNum)) }
        : {}),
      ...(Number.isFinite(roundDurNum) && roundDurNum >= 0.5
        ? { roundDurationMinutes: Math.min(60, Math.round(roundDurNum * 10) / 10) }
        : {}),
    };

    const nextPrefs: UserPreferences = {
      ...prefs,
      templates: [created, ...prefs.templates],
    };
    savePreferences(nextPrefs);
    setPrefs(nextPrefs);
    setTemplateName('');
    setShowSaveTemplate(false);
    showToast(`Treenipohja "${created.name}" tallennettu.`);
  };

  const handleDeleteTemplate = (tplId: string) => {
    const nextPrefs: UserPreferences = {
      ...prefs,
      templates: prefs.templates.filter((t) => t.id !== tplId),
    };
    savePreferences(nextPrefs);
    setPrefs(nextPrefs);
  };

  const handleResetForm = () => {
    clearDraftSession();
    setDate(toISODate(new Date()));
    setDurationInput('60');
    setRpe(7);
    setSessionTypes(['technique', 'drill']);
    setTopicIds([]);
    setTechniqueIds([]);
    setNotes('');
    setSparringRoundsInput('');
    setRoundDurationInput('');
    showToast('Lomake tyhjennetty.', 'info');
  };

  const handleCreateTopic = () => {
    if (!newTopicName.trim()) return;
    const created = addTopic(newTopicName, newTopicColor, newTopicCategory);
    setTopicIds((prev) => [...prev, created.id]);
    setNewTopicName('');
    setShowNewTopic(false);
  };

  const handleCreateTechnique = () => {
    if (!newTechName.trim() || !newTechTopicId) return;
    const created = addTechnique(newTechName, newTechTopicId, 'learning', '');
    setTechniqueIds((prev) => [...prev, created.id]);
    if (!topicIds.includes(newTechTopicId)) {
      setTopicIds((prev) => [...prev, newTechTopicId]);
    }
    setNewTechName('');
    setShowNewTech(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (topicIds.length === 0 && techniqueIds.length === 0) {
      showToast('Valitse vähintään yksi aihealue tai tekniikka.', 'error');
      return;
    }

    const rawRounds = Number(sparringRoundsInput);
    const sparringRounds =
      sparringRoundsInput.trim() !== '' && Number.isFinite(rawRounds) && rawRounds >= 1
        ? Math.min(100, Math.round(rawRounds))
        : undefined;

    const rawRoundDur = Number(roundDurationInput);
    const roundDurationMinutes =
      sparringRounds !== undefined &&
      roundDurationInput.trim() !== '' &&
      Number.isFinite(rawRoundDur) &&
      rawRoundDur >= 0.5
        ? Math.min(60, Math.round(rawRoundDur * 10) / 10)
        : undefined;

    const payload = {
      date,
      durationMinutes: parsedDuration,
      rpe,
      sessionTypes,
      topicIds,
      techniqueIds,
      notes: notes.trim(),
      sparringRounds,
      roundDurationMinutes,
    };

    if (editingSession) {
      updateSession(editingSession.id, payload);
    } else {
      addSession(payload);
      clearDraftSession();
    }
    onFinish();
  };

  const rpeInfo = RPE_LABELS[rpe] ?? RPE_LABELS[7];

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {editingSession ? 'Muokkaa treeniä' : 'Kirjaa treeni'}
          </h1>
          <p className="page-subtitle">
            Valitse tyypit, aihealueet ja harjoitellut tekniikat nopeasti
          </p>
        </div>
        {editingSession ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onFinish}>
            <X size={16} />
            Peruuta
          </button>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetForm}>
            <RotateCcw size={14} />
            Tyhjennä lomake
          </button>
        )}
      </div>

      {!editingSession && (
        <div className="card" style={{ marginBottom: 16, padding: 14 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <span className="field-label" style={{ marginBottom: 0 }}>
              Pikavalinta &amp; treenipohjat
            </span>
            <div className="inline-row">
              {data.sessions.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyPrevious}
                >
                  <Copy size={13} />
                  Kopioi edellinen
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowSaveTemplate((v) => !v)}
              >
                <BookmarkPlus size={14} />
                Tallenna pohjaksi
              </button>
            </div>
          </div>

          {showSaveTemplate && (
            <div className="inline-row" style={{ marginBottom: 10 }}>
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Pohjan nimi, esim. Tiistain sparri..."
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveTemplate}
              >
                Tallenna
              </button>
            </div>
          )}

          <div className="pill-group">
            {prefs.templates.map((tpl) => (
              <div key={tpl.id} className="template-pill">
                <button
                  type="button"
                  className="template-pill-apply"
                  onClick={() => applyTemplate(tpl)}
                >
                  {tpl.name}
                </button>
                <button
                  type="button"
                  className="template-pill-remove"
                  aria-label={`Poista pohja ${tpl.name}`}
                  onClick={() => handleDeleteTemplate(tpl.id)}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card form-stack">
        {/* Date & Duration */}
        <div className="cards-grid-2">
          <div>
            <label className="field-label" htmlFor="session-date">
              Päivämäärä
            </label>
            <input
              id="session-date"
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="session-duration">
              Kesto (minuuttia)
            </label>
            <div className="inline-row">
              <div className="pill-group" style={{ flex: 1 }}>
                {DURATION_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    className={`pill-btn ${durationInput === String(mins) ? 'active' : ''}`}
                    style={{ padding: '6px 10px' }}
                    onClick={() => setDurationInput(String(mins))}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
              <input
                id="session-duration"
                type="number"
                min={5}
                max={480}
                className="input"
                style={{ width: 88 }}
                value={durationInput}
                onChange={(e) => setDurationInput(e.target.value)}
                onBlur={() => setDurationInput(String(parsedDuration))}
              />
            </div>
          </div>
        </div>

        {/* Session Types */}
        <div>
          <span className="field-label">Treenityyppi</span>
          <div className="pill-group">
            {SESSION_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={`pill-btn ${sessionTypes.includes(type) ? 'active' : ''}`}
                onClick={() => toggleSessionType(type)}
              >
                {sessionTypes.includes(type) && <Check size={14} />}
                {SESSION_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
        </div>

        {/* Sparring Rounds (optional) */}
        {showRoundsSection && (
          <div className="rounds-box">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <span className="field-label" style={{ marginBottom: 0 }}>
                Sparri- / drillierät (valinnainen)
              </span>
              <div className="pill-group">
                {ROUND_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className={`pill-btn ${
                      sparringRoundsInput === String(p.rounds) &&
                      roundDurationInput === String(p.minutes)
                        ? 'active'
                        : ''
                    }`}
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      setSparringRoundsInput(String(p.rounds));
                      setRoundDurationInput(String(p.minutes));
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="inline-row">
              <div style={{ flex: 1, minWidth: 130 }}>
                <label className="field-label" htmlFor="sparring-rounds" style={{ fontSize: 12 }}>
                  Erien määrä
                </label>
                <input
                  id="sparring-rounds"
                  type="number"
                  min={1}
                  max={100}
                  className="input"
                  placeholder="Esim. 5"
                  value={sparringRoundsInput}
                  onChange={(e) => setSparringRoundsInput(e.target.value)}
                />
              </div>
              <div style={{ flex: 1, minWidth: 130 }}>
                <label className="field-label" htmlFor="round-duration" style={{ fontSize: 12 }}>
                  Erän pituus (min)
                </label>
                <input
                  id="round-duration"
                  type="number"
                  min={0.5}
                  max={60}
                  step={0.5}
                  className="input"
                  placeholder="Esim. 5"
                  value={roundDurationInput}
                  onChange={(e) => setRoundDurationInput(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {/* RPE Slider */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <label className="field-label" htmlFor="rpe-slider" style={{ marginBottom: 0 }}>
              Rasitus (RPE 1–10)
            </label>
            <span style={{ fontWeight: 700, fontSize: 14, color: rpeInfo.color }}>
              {rpe}/10 &mdash; {rpeInfo.label}
            </span>
          </div>
          <input
            id="rpe-slider"
            type="range"
            min={1}
            max={10}
            value={rpe}
            onChange={(e) => setRpe(Number(e.target.value))}
            className="range-slider"
          />
        </div>

        {/* Topics */}
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <span className="field-label" style={{ marginBottom: 0 }}>
              Aihealueet / Lajit
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowNewTopic((v) => !v)}
            >
              <Plus size={14} />
              Uusi aihe / laji
            </button>
          </div>

          {showNewTopic && (
            <div
              style={{
                padding: 12,
                marginBottom: 12,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div className="inline-row">
                <input
                  type="text"
                  className="input"
                  style={{ flex: 1, minWidth: 160 }}
                  placeholder="Esim. Juoksu, Voimaharjoittelu, Paini..."
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                />
                <select
                  className="select"
                  style={{ width: 140 }}
                  value={newTopicCategory}
                  onChange={(e) => setNewTopicCategory(e.target.value as TopicCategory)}
                >
                  <option value="mma">MMA / Kamppailu</option>
                  <option value="other">Muu urheilu</option>
                </select>
              </div>
              <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                <div className="inline-row">
                  {TOPIC_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Valitse väri ${c}`}
                      onClick={() => setNewTopicColor(c)}
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        backgroundColor: c,
                        border: newTopicColor === c ? '2px solid #fff' : '2px solid transparent',
                      }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleCreateTopic}
                >
                  Lisää aihe
                </button>
              </div>
            </div>
          )}

          <div className="pill-group">
            {data.topics.map((topic) => {
              const selected = topicIds.includes(topic.id);
              return (
                <button
                  key={topic.id}
                  type="button"
                  className={`pill-btn ${selected ? 'active' : ''}`}
                  style={
                    selected
                      ? {
                          borderColor: topic.color,
                          backgroundColor: `${topic.color}24`,
                        }
                      : undefined
                  }
                  onClick={() => toggleTopic(topic.id)}
                >
                  <span className="color-dot" style={{ backgroundColor: topic.color }} />
                  {topic.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Techniques */}
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <span className="field-label" style={{ marginBottom: 0 }}>
              Harjoitellut tekniikat ({techniqueIds.length} valittu)
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowNewTech((v) => !v)}
            >
              <Plus size={14} />
              Lisää tekniikka
            </button>
          </div>

          {showNewTech && (
            <div
              style={{
                padding: 12,
                marginBottom: 12,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: 160 }}
                placeholder="Tekniikan nimi, esim. Calf Kick, D'Arce..."
                value={newTechName}
                onChange={(e) => setNewTechName(e.target.value)}
              />
              <select
                className="select"
                style={{ width: 190 }}
                value={newTechTopicId}
                onChange={(e) => setNewTechTopicId(e.target.value)}
              >
                {data.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleCreateTechnique}
              >
                Lisää
              </button>
            </div>
          )}

          <div style={{ position: 'relative', marginBottom: 10 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 36 }}
              placeholder={
                topicIds.length > 0
                  ? 'Hae kaikkien tekniikoiden joukosta...'
                  : 'Suodata tekniikoita tai valitse aihe ylhäältä...'
              }
              value={techSearch}
              onChange={(e) => setTechSearch(e.target.value)}
            />
          </div>

          <div className="pill-group" style={{ maxHeight: 220, overflowY: 'auto', padding: 2 }}>
            {visibleTechniques.map((tech) => {
              const selected = techniqueIds.includes(tech.id);
              const topic = topicMap.get(tech.topicId);
              return (
                <button
                  key={tech.id}
                  type="button"
                  className={`pill-btn ${selected ? 'active' : ''}`}
                  onClick={() => toggleTechnique(tech.id, tech.topicId)}
                >
                  <span
                    className="color-dot"
                    style={{ backgroundColor: topic?.color ?? '#94a3b8' }}
                  />
                  {tech.name}
                </button>
              );
            })}
            {visibleTechniques.length === 0 && (
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Ei hakua vastaavia tekniikoita. Lisää uusi yllä olevasta napista!
              </span>
            )}
          </div>
        </div>

        {/* Notes */}
        <div>
          <label className="field-label" htmlFor="session-notes">
            Muistiinpanot &amp; huomiot
          </label>
          <textarea
            id="session-notes"
            className="textarea"
            placeholder="Mikä toimi sparrissa? Mitä täytyy hioa seuraavaksi?"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          {editingSession && (
            <button type="button" className="btn btn-secondary" onClick={onFinish}>
              Peruuta
            </button>
          )}
          <button type="submit" className="btn btn-primary">
            <Save size={17} />
            {editingSession ? 'Tallenna muutokset' : 'Tallenna treeni'}
          </button>
        </div>
      </form>
    </div>
  );
};
export default QuickLogView;
