import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Save, Search, X } from 'lucide-react';
import { useTraining } from '../context/TrainingContext';
import {
  RPE_LABELS,
  SESSION_TYPE_LABELS,
  SessionType,
  TOPIC_COLOR_PRESETS,
  TopicCategory,
  TrainingSession,
} from '../types/training';
import { toISODate } from '../utils/analytics';

interface QuickLogViewProps {
  editingSession: TrainingSession | null;
  preselect?: { topicId?: string; techniqueId?: string } | null;
  onFinish: () => void;
}

const DURATION_PRESETS = [30, 45, 60, 75, 90, 120];
const SESSION_TYPES: SessionType[] = ['technique', 'drill', 'sparring', 'conditioning', 'other'];

export const QuickLogView: React.FC<QuickLogViewProps> = ({
  editingSession,
  preselect,
  onFinish,
}) => {
  const { data, addSession, updateSession, addTopic, addTechnique, showToast } = useTraining();

  const [date, setDate] = useState<string>(() => editingSession?.date ?? toISODate(new Date()));
  const [durationMinutes, setDurationMinutes] = useState<number>(
    () => editingSession?.durationMinutes ?? 60
  );
  const [rpe, setRpe] = useState<number>(() => editingSession?.rpe ?? 7);
  const [sessionTypes, setSessionTypes] = useState<SessionType[]>(
    () => editingSession?.sessionTypes ?? ['technique', 'drill']
  );
  const [topicIds, setTopicIds] = useState<string[]>(() => {
    if (editingSession) return editingSession.topicIds;
    if (preselect?.topicId) return [preselect.topicId];
    return [];
  });
  const [techniqueIds, setTechniqueIds] = useState<string[]>(() => {
    if (editingSession) return editingSession.techniqueIds;
    if (preselect?.techniqueId) return [preselect.techniqueId];
    return [];
  });
  const [notes, setNotes] = useState<string>(() => editingSession?.notes ?? '');
  const [techSearch, setTechSearch] = useState('');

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
      setDurationMinutes(editingSession.durationMinutes);
      setRpe(editingSession.rpe);
      setSessionTypes(editingSession.sessionTypes);
      setTopicIds(editingSession.topicIds);
      setTechniqueIds(editingSession.techniqueIds);
      setNotes(editingSession.notes);
    } else if (preselect) {
      if (preselect.topicId) setTopicIds([preselect.topicId]);
      if (preselect.techniqueId) setTechniqueIds([preselect.techniqueId]);
    }
  }, [editingSession, preselect]);

  useEffect(() => {
    if (topicIds.length > 0 && !topicIds.includes(newTechTopicId)) {
      setNewTechTopicId(topicIds[0]);
    }
  }, [topicIds, newTechTopicId]);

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
    const list = data.techniques.filter((tech) => {
      if (query) {
        return tech.name.toLowerCase().includes(query);
      }
      if (topicIds.length > 0) {
        return topicIds.includes(tech.topicId) || techniqueIds.includes(tech.id);
      }
      return true;
    });
    return list;
  }, [data.techniques, topicIds, techniqueIds, techSearch]);

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);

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

    const payload = {
      date,
      durationMinutes: Math.max(5, Number(durationMinutes) || 60),
      rpe,
      sessionTypes,
      topicIds,
      techniqueIds,
      notes: notes.trim(),
    };

    if (editingSession) {
      updateSession(editingSession.id, payload);
    } else {
      addSession(payload);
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
        {editingSession && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onFinish}>
            <X size={16} />
            Peruuta
          </button>
        )}
      </div>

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
                    className={`pill-btn ${durationMinutes === mins ? 'active' : ''}`}
                    style={{ padding: '6px 10px' }}
                    onClick={() => setDurationMinutes(mins)}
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
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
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
