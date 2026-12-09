import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Edit3,
  ExternalLink,
  Link2,
  Plus,
  PlusCircle,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TechniqueDetailModal } from '../components/TechniqueDetailModal';
import { useTraining } from '../context/TrainingContext';
import {
  PROFICIENCY_LABELS,
  PROFICIENCY_ORDER,
  ProficiencyLevel,
  TOPIC_COLOR_PRESETS,
  Technique,
  Topic,
  TopicCategory,
} from '../types/training';
import { getTechniqueStats } from '../utils/analytics';
import type { QuickLogPreselect } from './DashboardView';

interface TechniquesViewProps {
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}

type SortKey = 'rusty' | 'unpracticed' | 'most' | 'proficiency' | 'name';

const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
];

function nextProficiency(current: ProficiencyLevel): ProficiencyLevel {
  const idx = PROFICIENCY_LEVELS.indexOf(current);
  return PROFICIENCY_LEVELS[(idx + 1) % PROFICIENCY_LEVELS.length];
}

export const TechniquesView: React.FC<TechniquesViewProps> = ({ onQuickLog }) => {
  const {
    data,
    preferences,
    addTechnique,
    updateTechnique,
    deleteTechnique,
    toggleFocusTechnique,
    addTopic,
    updateTopic,
    deleteTopic,
    showToast,
  } = useTraining();

  const [search, setSearch] = useState('');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [proficiencyFilter, setProficiencyFilter] = useState<ProficiencyLevel | 'all'>('all');
  const [onlyRusty, setOnlyRusty] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('rusty');

  // Add technique form
  const [showAddTech, setShowAddTech] = useState(false);
  const [newTechName, setNewTechName] = useState('');
  const [newTechTopicId, setNewTechTopicId] = useState<string>(data.topics[0]?.id ?? '');
  const [newTechProficiency, setNewTechProficiency] = useState<ProficiencyLevel>('learning');
  const [newTechNotes, setNewTechNotes] = useState('');

  // Manage topics
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicColor, setNewTopicColor] = useState(TOPIC_COLOR_PRESETS[4]);
  const [newTopicCategory, setNewTopicCategory] = useState<TopicCategory>('other');

  // Edit topic inline
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [editTopicName, setEditTopicName] = useState('');
  const [editTopicColor, setEditTopicColor] = useState(TOPIC_COLOR_PRESETS[0]);
  const [editTopicCategory, setEditTopicCategory] = useState<TopicCategory>('mma');

  // Confirm delete topic / technique
  const [topicToDelete, setTopicToDelete] = useState<Topic | null>(null);
  const [reassignTopicId, setReassignTopicId] = useState<string>('');
  const [techToDelete, setTechToDelete] = useState<Technique | null>(null);

  // Technique detail modal
  const [detailTechId, setDetailTechId] = useState<string | null>(null);

  const stats = useMemo(
    () => getTechniqueStats(data.sessions, data.sessions, data.techniques, data.topics),
    [data.sessions, data.techniques, data.topics]
  );

  const techMap = useMemo(() => new Map(data.techniques.map((t) => [t.id, t])), [data.techniques]);

  const topicTechCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tech of data.techniques) {
      counts.set(tech.topicId, (counts.get(tech.topicId) ?? 0) + 1);
    }
    return counts;
  }, [data.techniques]);

  const rustyCount = useMemo(() => stats.filter((s) => s.isRusty).length, [stats]);

  const detailTechnique = useMemo(
    () => (detailTechId ? techMap.get(detailTechId) ?? null : null),
    [detailTechId, techMap]
  );

  const hasActiveFilters =
    search.trim() !== '' || topicFilter !== 'all' || proficiencyFilter !== 'all' || onlyRusty;

  const clearFilters = () => {
    setSearch('');
    setTopicFilter('all');
    setProficiencyFilter('all');
    setOnlyRusty(false);
  };

  const filteredStats = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = stats.filter((item) => {
      if (topicFilter !== 'all' && item.technique.topicId !== topicFilter) return false;
      if (proficiencyFilter !== 'all' && item.technique.proficiency !== proficiencyFilter) {
        return false;
      }
      if (onlyRusty && !item.isRusty) return false;
      if (sortBy === 'unpracticed' && item.daysSinceLastPracticed !== null) return false;
      if (q) {
        const hay = `${item.technique.name} ${item.technique.positionTag ?? ''} ${item.technique.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'most') {
        return b.totalCount - a.totalCount || a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      if (sortBy === 'proficiency') {
        return b.proficiencyScore - a.proficiencyScore || b.totalCount - a.totalCount;
      }
      if (sortBy === 'name' || sortBy === 'unpracticed') {
        return a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      const aDays = a.daysSinceLastPracticed ?? -1;
      const bDays = b.daysSinceLastPracticed ?? -1;
      return bDays - aDays || b.totalCount - a.totalCount;
    });
  }, [stats, search, topicFilter, proficiencyFilter, onlyRusty, sortBy]);

  const topicDeleteImpact = useMemo(() => {
    if (!topicToDelete) return { techCount: 0, sessionCount: 0, alternatives: [] as Topic[] };
    const techCount = data.techniques.filter((t) => t.topicId === topicToDelete.id).length;
    const sessionCount = data.sessions.filter((s) => s.topicIds.includes(topicToDelete.id)).length;
    const alternatives = data.topics.filter((t) => t.id !== topicToDelete.id);
    return { techCount, sessionCount, alternatives };
  }, [topicToDelete, data.techniques, data.sessions, data.topics]);

  const techDeleteImpact = useMemo(() => {
    if (!techToDelete) return { sessionCount: 0, linkCount: 0 };
    const sessionCount = data.sessions.filter((s) => s.techniqueIds.includes(techToDelete.id)).length;
    const linkCount =
      (techToDelete.relatedTechniqueIds?.length ?? 0) +
      data.techniques.filter(
        (t) => t.id !== techToDelete.id && t.relatedTechniqueIds?.includes(techToDelete.id)
      ).length;
    return { sessionCount, linkCount };
  }, [techToDelete, data.sessions, data.techniques]);

  const handleToggleAddTopic = () => {
    setShowAddTopic((prev) => {
      const next = !prev;
      if (next) setShowAddTech(false);
      return next;
    });
  };

  const handleToggleAddTech = () => {
    setShowAddTech((prev) => {
      const next = !prev;
      if (next) {
        setShowAddTopic(false);
        if (topicFilter !== 'all') {
          setNewTechTopicId(topicFilter);
        } else if (!newTechTopicId && data.topics[0]) {
          setNewTechTopicId(data.topics[0].id);
        }
      }
      return next;
    });
  };

  const handleAddTechnique = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTechName.trim() || !newTechTopicId) return;
    addTechnique(newTechName, newTechTopicId, newTechProficiency, newTechNotes);
    setNewTechName('');
    setNewTechNotes('');
    setShowAddTech(false);
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicName.trim()) return;
    addTopic(newTopicName, newTopicColor, newTopicCategory);
    setNewTopicName('');
    setShowAddTopic(false);
  };

  const startEditTopic = (topic: Topic) => {
    setEditingTopic(topic);
    setEditTopicName(topic.name);
    setEditTopicColor(topic.color);
    setEditTopicCategory(topic.category);
  };

  const handleSaveEditTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTopic || !editTopicName.trim()) return;
    updateTopic(editingTopic.id, {
      name: editTopicName.trim(),
      color: editTopicColor,
      category: editTopicCategory,
    });
    setEditingTopic(null);
  };

  const openDeleteTopicDialog = (topic: Topic) => {
    const firstAlt = data.topics.find((t) => t.id !== topic.id)?.id ?? '';
    const hasTechs = data.techniques.some((t) => t.topicId === topic.id);
    setReassignTopicId(hasTechs ? firstAlt : '');
    setTopicToDelete(topic);
  };

  const handleRequestDeleteTech = (tech: Technique) => {
    const hasSessions = data.sessions.some((s) => s.techniqueIds.includes(tech.id));
    const hasLinks =
      (tech.relatedTechniqueIds?.length ?? 0) > 0 ||
      data.techniques.some((t) => t.id !== tech.id && t.relatedTechniqueIds?.includes(tech.id));
    if (hasSessions || hasLinks) {
      setTechToDelete(tech);
    } else {
      deleteTechnique(tech.id);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tekniikat &amp; Aihealueet</h1>
        </div>

        <div className="inline-row">
          <button
            type="button"
            className={`btn btn-sm ${showAddTopic ? 'btn-primary' : 'btn-secondary'}`}
            onClick={handleToggleAddTopic}
          >
            <Plus size={15} />
            Aihealueet ({data.topics.length})
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleToggleAddTech}
          >
            <PlusCircle size={15} />
            Uusi tekniikka
          </button>
        </div>
      </div>

      {showAddTopic && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">
            <h2 className="card-title">Hallitse aihealueita ja lajeja</h2>
          </div>

          <form
            onSubmit={handleAddTopic}
            style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}
          >
            <div className="inline-row">
              <input
                type="text"
                className="input"
                style={{ flex: '1 1 180px', minWidth: 0 }}
                placeholder="Uusi aihe tai laji (esim. Juoksu, Sali, Lukkopaini)"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                required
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
                    aria-label={`Väri ${c}`}
                    aria-pressed={newTopicColor === c}
                    className={`color-swatch-btn ${newTopicColor === c ? 'active' : ''}`}
                    onClick={() => setNewTopicColor(c)}
                    style={{ backgroundColor: c }}
                  >
                    {newTopicColor === c && <Check size={14} />}
                  </button>
                ))}
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Lisää aihe
              </button>
            </div>
          </form>

          {editingTopic && (
            <form
              onSubmit={handleSaveEditTopic}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                marginBottom: 16,
                padding: 12,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-elevated)',
              }}
            >
              <div className="inline-row">
                <input
                  type="text"
                  className="input"
                  aria-label="Aihealueen nimi"
                  style={{ flex: '1 1 180px', minWidth: 0 }}
                  value={editTopicName}
                  onChange={(e) => setEditTopicName(e.target.value)}
                  required
                />
                <select
                  className="select filter-select"
                  aria-label="Aihealueen kategoria"
                  value={editTopicCategory}
                  onChange={(e) => setEditTopicCategory(e.target.value as TopicCategory)}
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
                      aria-pressed={editTopicColor === c}
                      className={`color-swatch-btn ${editTopicColor === c ? 'active' : ''}`}
                      onClick={() => setEditTopicColor(c)}
                      style={{ backgroundColor: c }}
                    >
                      {editTopicColor === c && <Check size={14} />}
                    </button>
                  ))}
                </div>
                <div className="inline-row">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setEditingTopic(null)}
                  >
                    Peruuta
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Check size={14} />
                    Tallenna
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="cards-grid-2">
            {data.topics.map((topic) => (
              <div key={topic.id} className="topic-manage-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span className="color-dot" style={{ backgroundColor: topic.color }} />
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{topic.name}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {topic.category === 'mma' ? 'MMA' : 'Muu'} &bull;{' '}
                    {topicTechCounts.get(topic.id) ?? 0} kpl
                  </span>
                </div>
                <div className="inline-row" style={{ gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-label={`Muokkaa aihetta ${topic.name}`}
                    onClick={() => startEditTopic(topic)}
                  >
                    <Edit3 size={15} />
                  </button>
                  {data.topics.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-ghost-danger btn-sm"
                      aria-label={`Poista aihe ${topic.name}`}
                      onClick={() => openDeleteTopicDialog(topic)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showAddTech && (
        <form onSubmit={handleAddTechnique} className="card form-stack" style={{ marginBottom: 16 }}>
          <h2 className="card-title">
            <BookOpen size={17} color="var(--accent)" />
            Lisää uusi tekniikka
          </h2>
          <div className="cards-grid-2">
            <div>
              <label className="field-label" htmlFor="new-tech-name">
                Tekniikan nimi
              </label>
              <input
                id="new-tech-name"
                type="text"
                className="input"
                placeholder="Esim. Calf Kick, Heel Hook, D'Arce"
                value={newTechName}
                onChange={(e) => setNewTechName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="field-label" htmlFor="new-tech-topic">
                Aihealue
              </label>
              <select
                id="new-tech-topic"
                className="select"
                value={newTechTopicId}
                onChange={(e) => setNewTechTopicId(e.target.value)}
              >
                {data.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="field-label">Lähtötaso</span>
            <div className="pill-group">
              {PROFICIENCY_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={newTechProficiency === lvl}
                  className={`pill-btn ${newTechProficiency === lvl ? 'active' : ''}`}
                  onClick={() => setNewTechProficiency(lvl)}
                >
                  {PROFICIENCY_LABELS[lvl]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="new-tech-notes">
              Muistiinpanot / Avainpointit
            </label>
            <input
              id="new-tech-notes"
              type="text"
              className="input"
              placeholder="Mikä yksityiskohta tekee tekniikasta toimivan?"
              value={newTechNotes}
              onChange={(e) => setNewTechNotes(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowAddTech(false)}
            >
              Peruuta
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Tallenna tekniikka
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="inline-row" style={{ marginBottom: 12 }}>
          <div className="input-clear-wrap" style={{ flex: '1 1 200px' }}>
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
              style={{ paddingLeft: 36, paddingRight: search ? 38 : 12 }}
              placeholder="Hae tekniikkaa nimellä, positiolla tai muistiinpanoilla..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="input-clear-btn"
                aria-label="Tyhjennä tekniikkahaku"
                onClick={() => setSearch('')}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <select
            className="select filter-select"
            aria-label="Suodata taitotason mukaan"
            value={proficiencyFilter}
            onChange={(e) => setProficiencyFilter(e.target.value as ProficiencyLevel | 'all')}
          >
            <option value="all">Kaikki taitotasot</option>
            {PROFICIENCY_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {PROFICIENCY_LABELS[lvl]}
              </option>
            ))}
          </select>

          <select
            className="select filter-select"
            aria-label="Järjestys"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
          >
            <option value="rusty">Kauimmin tauolla</option>
            <option value="unpracticed">Ei vielä harjoiteltu</option>
            <option value="most">Eniten treenattu</option>
            <option value="proficiency">Taitotaso</option>
            <option value="name">Nimi A–Ö</option>
          </select>
        </div>

        <div className="pill-group">
          <button
            type="button"
            aria-pressed={topicFilter === 'all' && !onlyRusty}
            className={`pill-btn ${topicFilter === 'all' && !onlyRusty ? 'active' : ''}`}
            onClick={() => {
              setTopicFilter('all');
              setOnlyRusty(false);
            }}
          >
            Kaikki ({data.techniques.length})
          </button>
          <button
            type="button"
            aria-pressed={onlyRusty}
            className={`pill-btn ${onlyRusty ? 'active' : ''}`}
            onClick={() => setOnlyRusty((v) => !v)}
          >
            <AlertTriangle size={13} color="#f59e0b" />
            Ruostumassa ({rustyCount})
          </button>
          {data.topics.map((topic) => (
            <button
              key={topic.id}
              type="button"
              aria-pressed={topicFilter === topic.id}
              className={`pill-btn pill-btn-topic ${topicFilter === topic.id ? 'active' : ''}`}
              style={{ '--pill-color': topic.color } as React.CSSProperties}
              onClick={() => setTopicFilter(topic.id)}
            >
              {topic.name} ({topicTechCounts.get(topic.id) ?? 0})
            </button>
          ))}
          {hasActiveFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
              <X size={14} />
              Tyhjennä
            </button>
          )}
        </div>
      </div>

      {/* Lightweight Technique Cards */}
      <div className="cards-grid-2">
        {filteredStats.map((stat) => {
          const { technique, topic } = stat;
          const relatedCount = technique.relatedTechniqueIds?.length ?? 0;
          return (
            <article
              key={technique.id}
              className="card tech-card"
              style={{ '--tech-cat-color': topic?.color ?? '#71717a' } as React.CSSProperties}
              aria-label={topic ? `${technique.name}, ${topic.name}` : technique.name}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('button, a')) return;
                setDetailTechId(technique.id);
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  className="tech-card-title-btn"
                  onClick={() => setDetailTechId(technique.id)}
                >
                  {technique.name}
                </button>

                <div className="tech-card-corner">
                  <button
                    type="button"
                    aria-pressed={preferences.focusTechniqueIds.includes(technique.id)}
                    aria-label={
                      preferences.focusTechniqueIds.includes(technique.id)
                        ? `Poista ${technique.name} treenifokuksesta`
                        : `Kiinnitä ${technique.name} seuraavan treenin fokukseen`
                    }
                    title={
                      preferences.focusTechniqueIds.includes(technique.id)
                        ? 'Kiinnitetty seuraavan treenin fokukseen'
                        : 'Kiinnitä seuraavan treenin fokukseen'
                    }
                    className={`btn btn-sm ${
                      preferences.focusTechniqueIds.includes(technique.id)
                        ? 'btn-primary'
                        : 'btn-ghost'
                    }`}
                    onClick={() => toggleFocusTechnique(technique.id)}
                  >
                    <Target size={14} />
                  </button>
                  <span
                    className="tech-count-badge tabular-nums"
                    title={stat.totalCount === 1 ? '1 treeni' : `${stat.totalCount} treeniä`}
                    aria-label={stat.totalCount === 1 ? '1 treeni' : `${stat.totalCount} treeniä`}
                  >
                    {stat.totalCount}
                  </span>
                  <button
                    type="button"
                    aria-label={`Poista ${technique.name}`}
                    className="btn btn-ghost-danger btn-sm"
                    onClick={() => handleRequestDeleteTech(technique)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <div className="inline-row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className={`proficiency-pill proficiency-${technique.proficiency}`}
                  title="Klikkaa vaihtaaksesi taitotasoa"
                  aria-label={`Taitotaso ${PROFICIENCY_LABELS[technique.proficiency]} — klikkaa vaihtaaksesi`}
                  onClick={() => {
                    const next = nextProficiency(technique.proficiency);
                    updateTechnique(technique.id, { proficiency: next });
                    showToast(`${technique.name}: ${PROFICIENCY_LABELS[next]}`, 'info');
                  }}
                >
                  <span className="proficiency-bars" aria-hidden="true">
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={i <= PROFICIENCY_ORDER[technique.proficiency] ? 'filled' : ''}
                      />
                    ))}
                  </span>
                  <span>{PROFICIENCY_LABELS[technique.proficiency]}</span>
                </button>
                {technique.positionTag && (
                  <span className="badge badge-info">{technique.positionTag}</span>
                )}
                {stat.daysSinceLastPracticed !== null ? (
                  <span className={`badge ${stat.isRusty ? 'badge-warn' : 'badge-success'}`}>
                    {stat.daysSinceLastPracticed === 0
                      ? 'Tänään'
                      : `${stat.daysSinceLastPracticed} pv sitten`}
                  </span>
                ) : (
                  <span className="badge">Ei vielä</span>
                )}
                {relatedCount > 0 && (
                  <span className="badge" title="Linkitetyt jatkotekniikat">
                    <Link2 size={11} />
                    {relatedCount} jatkoa
                  </span>
                )}
                {technique.videoUrl && (
                  <a
                    href={technique.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="badge"
                    style={{ textDecoration: 'none' }}
                    title="Avaa opetusvideo"
                  >
                    <ExternalLink size={11} />
                    Video
                  </a>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    onQuickLog({
                      topicId: technique.topicId,
                      techniqueId: technique.id,
                    })
                  }
                >
                  <PlusCircle size={14} />
                  Kirjaa treeni tästä
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filteredStats.length === 0 && (
        <div className="card empty-state">
          <p style={{ margin: '0 0 10px' }}>Ei hakuehtoja vastaavia tekniikoita.</p>
          {hasActiveFilters && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
              <X size={14} />
              Tyhjennä suodattimet
            </button>
          )}
        </div>
      )}

      {/* Confirm Topic Deletion */}
      <ConfirmDialog
        open={Boolean(topicToDelete)}
        title={`Poistetaanko aihealue "${topicToDelete?.name ?? ''}"?`}
        description={`Aihealueeseen kuuluu ${topicDeleteImpact.techCount} tekniikkaa ja se on merkittynä ${topicDeleteImpact.sessionCount} treenissä.`}
        confirmLabel="Poista aihealue"
        confirmVariant="danger"
        onConfirm={() => {
          if (topicToDelete) {
            deleteTopic(topicToDelete.id, reassignTopicId || undefined);
            if (topicFilter === topicToDelete.id) {
              setTopicFilter('all');
            }
            setTopicToDelete(null);
          }
        }}
        onCancel={() => setTopicToDelete(null)}
      >
        {topicDeleteImpact.techCount > 0 && topicDeleteImpact.alternatives.length > 0 && (
          <div>
            <label className="field-label" htmlFor="reassign-topic-select">
              Mitä tehdään tämän aihealueen tekniikoille?
            </label>
            <select
              id="reassign-topic-select"
              className="select"
              value={reassignTopicId}
              onChange={(e) => setReassignTopicId(e.target.value)}
            >
              {topicDeleteImpact.alternatives.map((alt) => (
                <option key={alt.id} value={alt.id}>
                  Siirrä tekniikat aiheeseen: {alt.name}
                </option>
              ))}
              <option value="">Poista myös kaikki {topicDeleteImpact.techCount} tekniikkaa</option>
            </select>
          </div>
        )}
      </ConfirmDialog>

      {/* Confirm Linked Technique Deletion */}
      <ConfirmDialog
        open={Boolean(techToDelete)}
        title={`Poistetaanko tekniikka "${techToDelete?.name ?? ''}"?`}
        description={`Tekniikka on merkittynä ${techDeleteImpact.sessionCount} treenissä ja sillä on ${techDeleteImpact.linkCount} Gameplan-ketjulinkkiä. Voit perua poiston hetken aikaa Kumoa-napilla.`}
        confirmLabel="Poista tekniikka"
        confirmVariant="danger"
        onConfirm={() => {
          if (techToDelete) {
            deleteTechnique(techToDelete.id);
            setTechToDelete(null);
          }
        }}
        onCancel={() => setTechToDelete(null)}
      />

      <TechniqueDetailModal
        technique={detailTechnique}
        onClose={() => setDetailTechId(null)}
        onSelectTechnique={(nextId) => setDetailTechId(nextId)}
      />
    </div>
  );
};
export default TechniquesView;
