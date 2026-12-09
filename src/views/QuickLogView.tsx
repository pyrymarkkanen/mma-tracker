import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { useTraining } from '../context/TrainingContext';
import {
  RPE_LABELS,
  SESSION_TYPE_LABELS,
  SessionType,
  TOPIC_COLOR_PRESETS,
  TopicCategory,
  TrainingSession,
  TrainingTemplate,
} from '../types/training';
import { addDays, toISODate } from '../utils/analytics';
import type { QuickLogPreselect } from './DashboardView';

interface QuickLogViewProps {
  editingSession: TrainingSession | null;
  preselect?: QuickLogPreselect | null;
  onFinish: () => void;
  onCancel?: () => void;
}

const DRAFT_STORAGE_KEY = 'matlog_draft_session_v1';
const DURATION_PRESETS = [30, 45, 60, 75, 90, 120];
const SESSION_TYPES: SessionType[] = ['technique', 'drill', 'sparring', 'conditioning', 'other'];
const ROUND_PRESETS = [
  { rounds: 3, minutes: 3, label: '3×3 min' },
  { rounds: 5, minutes: 5, label: '5×5 min' },
  { rounds: 6, minutes: 3, label: '6×3 min' },
  { rounds: 6, minutes: 5, label: '6×5 min' },
  { rounds: 6, minutes: 6, label: '6×6 min' },
];
const RPE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const INITIAL_TECH_LIMIT = 14;

interface DraftSession {
  date: string;
  durationInput: string;
  rpe: number;
  sessionTypes: SessionType[];
  topicIds: string[];
  techniqueIds: string[];
  notes: string;
  nextFocus: string;
  sparringRoundsInput: string;
  roundDurationInput: string;
}

function isMeaningfulDraft(draft: DraftSession | null): boolean {
  if (!draft) return false;
  return (
    draft.topicIds.length > 0 ||
    draft.techniqueIds.length > 0 ||
    draft.notes.trim() !== '' ||
    draft.nextFocus.trim() !== '' ||
    draft.sparringRoundsInput.trim() !== '' ||
    draft.durationInput !== '60' ||
    draft.rpe !== 7
  );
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
      nextFocus: typeof parsed.nextFocus === 'string' ? parsed.nextFocus : '',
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
  onCancel,
}) => {
  const {
    data,
    preferences,
    addSession,
    updateSession,
    addTopic,
    addTechnique,
    saveTemplate,
    deleteTemplate,
    showToast,
  } = useTraining();

  const todayStr = useMemo(() => toISODate(new Date()), []);
  const yesterdayStr = useMemo(() => toISODate(addDays(new Date(), -1)), []);

  const initialDraft = useMemo(() => {
    if (editingSession || preselect) return null;
    return loadDraftSession();
  }, [editingSession, preselect]);

  const [showDraftBanner, setShowDraftBanner] = useState<boolean>(() =>
    isMeaningfulDraft(initialDraft)
  );

  const [date, setDate] = useState<string>(
    () => editingSession?.date ?? preselect?.date ?? initialDraft?.date ?? todayStr
  );
  const [durationInput, setDurationInput] = useState<string>(() =>
    String(
      editingSession?.durationMinutes ??
        preselect?.durationMinutes ??
        initialDraft?.durationInput ??
        60
    )
  );
  const [rpe, setRpe] = useState<number>(
    () => editingSession?.rpe ?? preselect?.rpe ?? initialDraft?.rpe ?? 7
  );
  const [sessionTypes, setSessionTypes] = useState<SessionType[]>(
    () =>
      editingSession?.sessionTypes ??
      preselect?.sessionTypes ??
      initialDraft?.sessionTypes ?? ['technique', 'drill']
  );
  const [topicIds, setTopicIds] = useState<string[]>(() => {
    if (editingSession) return editingSession.topicIds;
    if (preselect?.topicIds && preselect.topicIds.length > 0) return preselect.topicIds;
    if (preselect?.topicId) return [preselect.topicId];
    return initialDraft?.topicIds ?? [];
  });
  const [techniqueIds, setTechniqueIds] = useState<string[]>(() => {
    if (editingSession) return editingSession.techniqueIds;
    if (preselect?.techniqueIds && preselect.techniqueIds.length > 0) return preselect.techniqueIds;
    if (preselect?.techniqueId) return [preselect.techniqueId];
    return initialDraft?.techniqueIds ?? [];
  });
  const [notes, setNotes] = useState<string>(
    () => editingSession?.notes ?? preselect?.notes ?? initialDraft?.notes ?? ''
  );
  const [nextFocus, setNextFocus] = useState<string>(
    () => editingSession?.nextFocus ?? initialDraft?.nextFocus ?? ''
  );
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
  const [showAllTechs, setShowAllTechs] = useState(false);
  const [topicError, setTopicError] = useState(false);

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

  const topicsSectionRef = useRef<HTMLDivElement>(null);
  const notesTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editingSession) {
      setShowDraftBanner(false);
      setDate(editingSession.date);
      setDurationInput(String(editingSession.durationMinutes));
      setRpe(editingSession.rpe);
      setSessionTypes(editingSession.sessionTypes);
      setTopicIds(editingSession.topicIds);
      setTechniqueIds(editingSession.techniqueIds);
      setNotes(editingSession.notes);
      setNextFocus(editingSession.nextFocus ?? '');
      setSparringRoundsInput(
        editingSession.sparringRounds !== undefined ? String(editingSession.sparringRounds) : ''
      );
      setRoundDurationInput(
        editingSession.roundDurationMinutes !== undefined
          ? String(editingSession.roundDurationMinutes)
          : ''
      );
    } else if (preselect) {
      setShowDraftBanner(false);
      if (preselect.date) setDate(preselect.date);
      if (preselect.durationMinutes) setDurationInput(String(preselect.durationMinutes));
      if (preselect.rpe) setRpe(preselect.rpe);
      if (preselect.notes !== undefined) setNotes(preselect.notes);
      setNextFocus('');
      if (preselect.sessionTypes) setSessionTypes(preselect.sessionTypes);
      if (preselect.topicIds && preselect.topicIds.length > 0) {
        setTopicIds(preselect.topicIds);
      } else if (preselect.topicId) {
        setTopicIds([preselect.topicId]);
      }
      if (preselect.techniqueIds && preselect.techniqueIds.length > 0) {
        setTechniqueIds(preselect.techniqueIds);
      } else if (preselect.techniqueId) {
        setTechniqueIds([preselect.techniqueId]);
      }
      if (preselect.sparringRounds !== undefined) {
        setSparringRoundsInput(String(preselect.sparringRounds));
      }
      if (preselect.roundDurationMinutes !== undefined) {
        setRoundDurationInput(String(preselect.roundDurationMinutes));
      }
    }
  }, [editingSession, preselect]);

  // Persist draft for new sessions (do not overwrite existing draft when opened via preselect)
  useEffect(() => {
    if (editingSession || preselect) return;
    try {
      const draft: DraftSession = {
        date,
        durationInput,
        rpe,
        sessionTypes,
        topicIds,
        techniqueIds,
        notes,
        nextFocus,
        sparringRoundsInput,
        roundDurationInput,
      };
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage errors
    }
  }, [
    editingSession,
    preselect,
    date,
    durationInput,
    rpe,
    sessionTypes,
    topicIds,
    techniqueIds,
    notes,
    nextFocus,
    sparringRoundsInput,
    roundDurationInput,
  ]);

  useEffect(() => {
    if (topicIds.length > 0 && !topicIds.includes(newTechTopicId)) {
      setNewTechTopicId(topicIds[0]);
    }
  }, [topicIds, newTechTopicId]);

  useEffect(() => {
    if (topicIds.length > 0 || techniqueIds.length > 0) {
      setTopicError(false);
    }
  }, [topicIds.length, techniqueIds.length]);

  const parsedDuration = useMemo(() => {
    const num = Number(durationInput);
    if (!Number.isFinite(num) || num <= 0) return 60;
    return Math.min(480, Math.max(5, Math.round(num)));
  }, [durationInput]);

  const estimatedRoundMinutes = useMemo(() => {
    const r = Number(sparringRoundsInput);
    const d = Number(roundDurationInput);
    if (!Number.isFinite(r) || r < 1 || !Number.isFinite(d) || d < 0.5) return null;
    return Math.round(r * d * 10) / 10;
  }, [sparringRoundsInput, roundDurationInput]);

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
    const adding = !techniqueIds.includes(techId);
    setTechniqueIds((prev) =>
      adding ? (prev.includes(techId) ? prev : [...prev, techId]) : prev.filter((id) => id !== techId)
    );
    if (adding && !topicIds.includes(techTopicId)) {
      setTopicIds((tPrev) => (tPrev.includes(techTopicId) ? tPrev : [...tPrev, techTopicId]));
    }
  };

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
  const techMap = useMemo(() => new Map(data.techniques.map((t) => [t.id, t])), [data.techniques]);

  const visibleTechniques = useMemo(() => {
    const query = techSearch.trim().toLowerCase();
    return data.techniques.filter((tech) => {
      if (query) {
        const hay = `${tech.name} ${tech.positionTag ?? ''} ${topicMap.get(tech.topicId)?.name ?? ''}`.toLowerCase();
        return hay.includes(query);
      }
      if (topicIds.length > 0) {
        return topicIds.includes(tech.topicId) || techniqueIds.includes(tech.id);
      }
      return true;
    });
  }, [data.techniques, topicIds, techniqueIds, techSearch, topicMap]);

  const displayedTechniques = useMemo(() => {
    if (techSearch.trim() !== '' || showAllTechs) return visibleTechniques;
    return visibleTechniques.slice(0, INITIAL_TECH_LIMIT);
  }, [visibleTechniques, techSearch, showAllTechs]);

  const applyTemplate = (tpl: TrainingTemplate) => {
    const validTopicIds = tpl.topicIds.filter((id) => topicMap.has(id));
    const validTechIds = (tpl.techniqueIds ?? []).filter((id) => techMap.has(id));
    setDurationInput(String(tpl.durationMinutes));
    setRpe(tpl.rpe);
    setSessionTypes(tpl.sessionTypes.length > 0 ? tpl.sessionTypes : ['technique']);
    setTopicIds(validTopicIds);
    setTechniqueIds(validTechIds);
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

    saveTemplate({
      name: trimmed,
      durationMinutes: parsedDuration,
      rpe,
      sessionTypes: [...sessionTypes],
      topicIds: [...topicIds],
      ...(techniqueIds.length > 0 ? { techniqueIds: [...techniqueIds] } : {}),
      ...(Number.isFinite(roundsNum) && roundsNum >= 1
        ? { sparringRounds: Math.min(100, Math.round(roundsNum)) }
        : {}),
      ...(Number.isFinite(roundDurNum) && roundDurNum >= 0.5
        ? { roundDurationMinutes: Math.min(60, Math.round(roundDurNum * 10) / 10) }
        : {}),
    });

    setTemplateName('');
    setShowSaveTemplate(false);
  };

  const handleDeleteTemplate = (tplId: string) => {
    deleteTemplate(tplId);
  };

  const handleResetForm = () => {
    clearDraftSession();
    setShowDraftBanner(false);
    setTopicError(false);
    setDate(todayStr);
    setDurationInput('60');
    setRpe(7);
    setSessionTypes(['technique', 'drill']);
    setTopicIds([]);
    setTechniqueIds([]);
    setNotes('');
    setNextFocus('');
    setSparringRoundsInput('');
    setRoundDurationInput('');
    showToast('Lomake tyhjennetty.', 'info');
  };

  const appendNotePrompt = (prefix: string) => {
    setNotes((prev) => {
      const trimmedEnd = prev.trimEnd();
      if (!trimmedEnd) return `${prefix} `;
      return `${trimmedEnd}\n${prefix} `;
    });
    notesTextareaRef.current?.focus();
  };

  const handleCreateTopic = () => {
    const trimmed = newTopicName.trim();
    if (!trimmed) return;
    const existing = data.topics.find((t) => t.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (!topicIds.includes(existing.id)) {
        setTopicIds((prev) => [...prev, existing.id]);
      }
      setNewTopicName('');
      setShowNewTopic(false);
      showToast(`Aihealue "${existing.name}" oli jo olemassa ja valittiin.`, 'info');
      return;
    }
    const created = addTopic(trimmed, newTopicColor, newTopicCategory);
    setTopicIds((prev) => [...prev, created.id]);
    setNewTopicName('');
    setShowNewTopic(false);
  };

  const handleCreateTechnique = () => {
    const trimmed = newTechName.trim();
    if (!trimmed || !newTechTopicId) return;
    const existing = data.techniques.find(
      (t) =>
        t.topicId === newTechTopicId && t.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      if (!techniqueIds.includes(existing.id)) {
        setTechniqueIds((prev) => [...prev, existing.id]);
      }
      if (!topicIds.includes(existing.topicId)) {
        setTopicIds((prev) => [...prev, existing.topicId]);
      }
      setNewTechName('');
      setShowNewTech(false);
      showToast(`Tekniikka "${existing.name}" oli jo olemassa ja valittiin.`, 'info');
      return;
    }
    const created = addTechnique(trimmed, newTechTopicId, 'learning', '');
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
      setTopicError(true);
      showToast('Valitse vähintään yksi aihealue tai tekniikka.', 'error');
      if (
        topicsSectionRef.current &&
        typeof topicsSectionRef.current.scrollIntoView === 'function' &&
        !/jsdom/i.test(navigator.userAgent ?? '')
      ) {
        topicsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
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
      ...(nextFocus.trim() ? { nextFocus: nextFocus.trim() } : {}),
      sparringRounds,
      roundDurationMinutes,
    };

    if (editingSession) {
      updateSession(editingSession.id, payload);
    } else {
      addSession(payload);
      if (!preselect) {
        clearDraftSession();
      }
    }
    onFinish();
  };

  const rpeInfo = RPE_LABELS[rpe] ?? RPE_LABELS[7];
  const sessionLoad = parsedDuration * rpe;

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {editingSession ? 'Muokkaa treeniä' : 'Kirjaa treeni'}
          </h1>
        </div>
        {editingSession ? (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onCancel ?? onFinish}
          >
            <X size={16} />
            Peruuta
          </button>
        ) : (
          <div className="inline-row">
            {onCancel && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
                <ArrowLeft size={15} />
                Takaisin
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetForm}>
              <RotateCcw size={14} />
              Tyhjennä lomake
            </button>
          </div>
        )}
      </div>

      {!editingSession && !preselect && showDraftBanner && (
        <div className="draft-restored-bar" role="status">
          <span>Keskeneräinen luonnos palautettu.</span>
          <div className="inline-row">
            {date !== todayStr && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDate(todayStr)}
              >
                Vaihda tähän päivään
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetForm}>
              Aloita tyhjästä
            </button>
          </div>
        </div>
      )}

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
                style={{ flex: '1 1 180px', minWidth: 0 }}
                placeholder="Pohjan nimi, esim. Tiistain sparri..."
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSaveTemplate();
                  }
                }}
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
            {preferences.templates.map((tpl) => (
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
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <label className="field-label" htmlFor="session-date" style={{ marginBottom: 0 }}>
                Päivämäärä
              </label>
              <div className="inline-row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className={`pill-btn ${date === todayStr ? 'active' : ''}`}
                  style={{ minHeight: 30, padding: '4px 10px', fontSize: 12 }}
                  onClick={() => setDate(todayStr)}
                >
                  Tänään
                </button>
                <button
                  type="button"
                  className={`pill-btn ${date === yesterdayStr ? 'active' : ''}`}
                  style={{ minHeight: 30, padding: '4px 10px', fontSize: 12 }}
                  onClick={() => setDate(yesterdayStr)}
                >
                  Eilen
                </button>
              </div>
            </div>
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
                    onClick={() => setDurationInput(String(mins))}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
              <input
                id="session-duration"
                type="number"
                inputMode="numeric"
                min={5}
                max={480}
                className="input tabular-nums"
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
                aria-pressed={sessionTypes.includes(type)}
                className={`pill-btn ${sessionTypes.includes(type) ? 'active' : ''}`}
                onClick={() => toggleSessionType(type)}
              >
                {sessionTypes.includes(type) && <Check size={14} />}
                {SESSION_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
        </div>

        {/* Topics */}
        <div ref={topicsSectionRef} className={topicError ? 'field-error-box' : undefined}>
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
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div className="inline-row">
                <input
                  type="text"
                  className="input"
                  style={{ flex: '1 1 180px', minWidth: 0 }}
                  placeholder="Esim. Juoksu, Voimaharjoittelu, Paini..."
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleCreateTopic();
                    }
                  }}
                />
                <select
                  className="select filter-select"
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
                      aria-pressed={newTopicColor === c}
                      className={`color-swatch-btn ${newTopicColor === c ? 'active' : ''}`}
                      onClick={() => setNewTopicColor(c)}
                      style={{ backgroundColor: c }}
                    >
                      {newTopicColor === c && <Check size={14} />}
                    </button>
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
                  aria-pressed={selected}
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
          {topicError && (
            <p className="field-error-text" role="alert">
              Valitse vähintään yksi aihealue tai tekniikka ennen tallennusta.
            </p>
          )}
        </div>

        {/* RPE 1–10 Touch Buttons */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="field-label" style={{ marginBottom: 0 }}>
              Rasitus (RPE 1–10)
            </span>
            <span style={{ fontWeight: 700, fontSize: 14, color: rpeInfo.color }} className="tabular-nums">
              {rpe}/10 &mdash; {rpeInfo.label}
            </span>
          </div>
          <div className="rpe-grid" role="group" aria-label="Rasitus RPE 1–10">
            {RPE_VALUES.map((val) => {
              const info = RPE_LABELS[val];
              const isSelected = rpe === val;
              return (
                <button
                  key={val}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`RPE ${val}: ${info.label}`}
                  className={`rpe-btn ${isSelected ? 'active' : ''}`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: info.color,
                          borderColor: info.color,
                          boxShadow: `0 0 0 2px ${info.color}40`,
                        }
                      : undefined
                  }
                  onClick={() => setRpe(val)}
                >
                  {val}
                </button>
              );
            })}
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
                {estimatedRoundMinutes !== null && (
                  <span style={{ fontWeight: 500, color: 'var(--text-muted)', marginLeft: 8 }}>
                    ({sparringRoundsInput} × {roundDurationInput} min = {estimatedRoundMinutes} min)
                  </span>
                )}
              </span>
              {(sparringRoundsInput !== '' || roundDurationInput !== '') && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setSparringRoundsInput('');
                    setRoundDurationInput('');
                  }}
                >
                  <X size={13} />
                  Tyhjennä erät
                </button>
              )}
            </div>

            <div className="pill-group" style={{ marginBottom: 10 }}>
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
                  onClick={() => {
                    setSparringRoundsInput(String(p.rounds));
                    setRoundDurationInput(String(p.minutes));
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="inline-row">
              <div style={{ flex: 1, minWidth: 130 }}>
                <label className="field-label" htmlFor="sparring-rounds" style={{ fontSize: 12 }}>
                  Erien määrä
                </label>
                <input
                  id="sparring-rounds"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100}
                  className="input tabular-nums"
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
                  inputMode="decimal"
                  min={0.5}
                  max={60}
                  step={0.5}
                  className="input tabular-nums"
                  placeholder="Esim. 5"
                  value={roundDurationInput}
                  onChange={(e) => setRoundDurationInput(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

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

          {techniqueIds.length > 0 && (
            <div className="selected-tech-chips" aria-label="Valitut tekniikat">
              {techniqueIds.map((tid) => {
                const tech = techMap.get(tid);
                if (!tech) return null;
                return (
                  <button
                    key={tid}
                    type="button"
                    className="selected-tech-chip"
                    onClick={() => toggleTechnique(tech.id, tech.topicId)}
                    title={`Poista valinta: ${tech.name}`}
                  >
                    <span>{tech.name}</span>
                    <X size={12} />
                  </button>
                );
              })}
            </div>
          )}

          {showNewTech && (
            <div
              style={{
                padding: 12,
                marginBottom: 12,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-elevated)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <input
                type="text"
                className="input"
                style={{ flex: '1 1 180px', minWidth: 0 }}
                placeholder="Tekniikan nimi, esim. Calf Kick, D'Arce..."
                value={newTechName}
                onChange={(e) => setNewTechName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleCreateTechnique();
                  }
                }}
              />
              <select
                className="select filter-select"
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

          <div className="input-clear-wrap" style={{ marginBottom: 10 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 36, paddingRight: techSearch ? 38 : 12 }}
              placeholder={
                topicIds.length > 0
                  ? 'Hae tekniikkaa, positiota tai lajia...'
                  : 'Hae tekniikkaa/positiota tai valitse aihe ylhäältä...'
              }
              value={techSearch}
              onChange={(e) => setTechSearch(e.target.value)}
            />
            {techSearch && (
              <button
                type="button"
                className="input-clear-btn"
                aria-label="Tyhjennä tekniikkahaku"
                onClick={() => setTechSearch('')}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="pill-group">
            {displayedTechniques.map((tech) => {
              const selected = techniqueIds.includes(tech.id);
              const topic = topicMap.get(tech.topicId);
              return (
                <button
                  key={tech.id}
                  type="button"
                  aria-pressed={selected}
                  className={`pill-btn ${selected ? 'active' : ''}`}
                  onClick={() => toggleTechnique(tech.id, tech.topicId)}
                >
                  <span
                    className="color-dot"
                    style={{ backgroundColor: topic?.color ?? '#94a3b8' }}
                  />
                  {tech.name}
                  {tech.positionTag && (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      ({tech.positionTag})
                    </span>
                  )}
                </button>
              );
            })}
            {visibleTechniques.length === 0 && (
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Ei hakua vastaavia tekniikoita. Lisää uusi yllä olevasta napista!
              </span>
            )}
          </div>

          {techSearch.trim() === '' && visibleTechniques.length > INITIAL_TECH_LIMIT && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowAllTechs((v) => !v)}
              >
                {showAllTechs ? (
                  <>
                    <ChevronUp size={15} />
                    Näytä vähemmän
                  </>
                ) : (
                  <>
                    <ChevronDown size={15} />
                    Näytä kaikki ({visibleTechniques.length} tekniikkaa)
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Notes */}
        <div>
          <div className="notes-prompt-header">
            <label className="field-label" htmlFor="session-notes" style={{ marginBottom: 0 }}>
              Muistiinpanot &amp; huomiot
            </label>
            <div className="notes-prompt-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => appendNotePrompt('Onnistui:')}
              >
                + Onnistui:
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => appendNotePrompt('Kehitettävää:')}
              >
                + Kehitettävää:
              </button>
            </div>
          </div>
          <textarea
            ref={notesTextareaRef}
            id="session-notes"
            className="textarea"
            placeholder="Mikä toimi sparrissa? Mitä täytyy hioa seuraavaksi?"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {/* Next Focus */}
        <div>
          <label className="field-label" htmlFor="session-next-focus">
            Seuraavan treenin fokus (valinnainen)
          </label>
          <input
            id="session-next-focus"
            type="text"
            maxLength={280}
            className="input"
            placeholder="Esim. Pidä kädet ylhäällä irtautuessa, hio single-legin päättämistä..."
            value={nextFocus}
            onChange={(e) => setNextFocus(e.target.value)}
          />
        </div>

        {/* Sticky Summary & Save Bar */}
        <div className="sticky-action-bar">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 13, fontWeight: 700 }} className="tabular-nums">
              {parsedDuration} min &bull; RPE {rpe} &bull; Kuorma {sessionLoad.toLocaleString('fi-FI')}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {topicIds.length} aihetta &bull; {techniqueIds.length} tekniikkaa
            </span>
          </div>

          <div className="inline-row">
            {editingSession && (
              <button type="button" className="btn btn-secondary" onClick={onCancel ?? onFinish}>
                Peruuta
              </button>
            )}
            <button type="submit" className="btn btn-primary">
              <Save size={17} />
              {editingSession ? 'Tallenna muutokset' : 'Tallenna treeni'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
export default QuickLogView;
