import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  ExternalLink,
  Link2,
  Plus,
  PlusCircle,
  Search,
  Sparkles,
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
  QuickLogPreselect,
  TOPIC_COLOR_NAMES,
  TOPIC_COLOR_PRESETS,
  Technique,
  Topic,
  TopicCategory,
} from '../types/training';
import { getTechniqueStats } from '../utils/analytics';

interface TechniquesViewProps {
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}

type SortKey = 'rusty' | 'most' | 'proficiency' | 'name';

const TECHNIQUES_STATE_KEY = 'reflexion_techniques_filters_v1';

const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
];

function getFreshnessMeta(
  days: number | null,
  isRusty: boolean
): { pct: number; tone: 'none' | 'fresh' | 'fading' | 'rusty' | 'stale'; title: string } {
  if (days === null) {
    return { pct: 0, tone: 'none', title: 'Ei vielä harjoiteltu' };
  }
  if (days >= 35) {
    return {
      pct: 14,
      tone: 'stale',
      title: `Ruostunut: edellisestä treenistä ${days} pv`,
    };
  }
  if (isRusty) {
    const pct = Math.round(42 - ((days - 21) / 13) * 20);
    return {
      pct,
      tone: 'rusty',
      title: `Ruostumassa: edellisestä treenistä ${days} pv`,
    };
  }
  if (days >= 11) {
    const pct = Math.round(70 - (days - 10) * 2.5);
    return {
      pct,
      tone: 'fading',
      title: `Hiipumassa: edellisestä treenistä ${days} pv`,
    };
  }
  const pct = Math.round(100 - days * 2.5);
  return {
    pct,
    tone: 'fresh',
    title: days === 0 ? 'Harjoiteltu tänään' : `Tuore: harjoiteltu ${days} pv sitten`,
  };
}

interface SavedTechniquesState {
  search: string;
  topicFilter: string;
  proficiencyFilter: ProficiencyLevel | 'all';
  onlyRusty: boolean;
  onlyUnpracticed: boolean;
  sortBy: SortKey;
}

function loadSavedTechniquesState(): SavedTechniquesState {
  try {
    const raw = window.sessionStorage.getItem(TECHNIQUES_STATE_KEY);
    if (!raw) {
      return {
        search: '',
        topicFilter: 'all',
        proficiencyFilter: 'all',
        onlyRusty: false,
        onlyUnpracticed: false,
        sortBy: 'rusty',
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedTechniquesState>;
    const sortBy: SortKey =
      parsed.sortBy === 'most' ||
      parsed.sortBy === 'proficiency' ||
      parsed.sortBy === 'name' ||
      parsed.sortBy === 'rusty'
        ? parsed.sortBy
        : 'rusty';
    const proficiencyFilter: ProficiencyLevel | 'all' =
      parsed.proficiencyFilter && parsed.proficiencyFilter in PROFICIENCY_LABELS
        ? (parsed.proficiencyFilter as ProficiencyLevel)
        : 'all';
    return {
      search: typeof parsed.search === 'string' ? parsed.search : '',
      topicFilter: typeof parsed.topicFilter === 'string' ? parsed.topicFilter : 'all',
      proficiencyFilter,
      onlyRusty: Boolean(parsed.onlyRusty),
      onlyUnpracticed: Boolean(parsed.onlyUnpracticed),
      sortBy,
    };
  } catch {
    return {
      search: '',
      topicFilter: 'all',
      proficiencyFilter: 'all',
      onlyRusty: false,
      onlyUnpracticed: false,
      sortBy: 'rusty',
    };
  }
}

export const TechniquesView: React.FC<TechniquesViewProps> = ({ onQuickLog }) => {
  const {
    data,
    preferences,
    addTechnique,
    deleteTechnique,
    toggleFocusTechnique,
    addTopic,
    updateTopic,
    deleteTopic,
  } = useTraining();

  const initialFilters = useMemo(() => loadSavedTechniquesState(), []);
  const [search, setSearch] = useState(initialFilters.search);
  const [topicFilter, setTopicFilter] = useState<string>(initialFilters.topicFilter);
  const [proficiencyFilter, setProficiencyFilter] = useState<ProficiencyLevel | 'all'>(
    initialFilters.proficiencyFilter
  );
  const [onlyRusty, setOnlyRusty] = useState(initialFilters.onlyRusty);
  const [onlyUnpracticed, setOnlyUnpracticed] = useState(initialFilters.onlyUnpracticed);
  const [sortBy, setSortBy] = useState<SortKey>(initialFilters.sortBy);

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

  useEffect(() => {
    try {
      const payload: SavedTechniquesState = {
        search,
        topicFilter,
        proficiencyFilter,
        onlyRusty,
        onlyUnpracticed,
        sortBy,
      };
      window.sessionStorage.setItem(TECHNIQUES_STATE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [search, topicFilter, proficiencyFilter, onlyRusty, onlyUnpracticed, sortBy]);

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
  const unpracticedCount = useMemo(
    () => stats.filter((s) => s.daysSinceLastPracticed === null).length,
    [stats]
  );

  const detailTechnique = useMemo(
    () => (detailTechId ? techMap.get(detailTechId) ?? null : null),
    [detailTechId, techMap]
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    topicFilter !== 'all' ||
    proficiencyFilter !== 'all' ||
    onlyRusty ||
    onlyUnpracticed;

  const clearFilters = () => {
    setSearch('');
    setTopicFilter('all');
    setProficiencyFilter('all');
    setOnlyRusty(false);
    setOnlyUnpracticed(false);
  };

  const filteredStats = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = stats.filter((item) => {
      if (topicFilter !== 'all' && item.technique.topicId !== topicFilter) return false;
      if (proficiencyFilter !== 'all' && item.technique.proficiency !== proficiencyFilter) {
        return false;
      }
      if (onlyRusty && !item.isRusty) return false;
      if (onlyUnpracticed && item.daysSinceLastPracticed !== null) return false;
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
      if (sortBy === 'name') {
        return a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      const aDays = a.daysSinceLastPracticed ?? -1;
      const bDays = b.daysSinceLastPracticed ?? -1;
      return bDays - aDays || b.totalCount - a.totalCount;
    });
  }, [stats, search, topicFilter, proficiencyFilter, onlyRusty, onlyUnpracticed, sortBy]);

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
    <div className="stack-md">
      <div className="page-header page-header-tight">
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
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Hallitse aihealueita ja lajeja</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowAddTopic(false)}
            >
              <X size={14} />
              Sulje
            </button>
          </div>

          <form onSubmit={handleAddTopic} className="stack-sm mb-md">
            <div className="inline-row">
              <input
                type="text"
                className="input flex-1-wide min-w-0"
                aria-label="Uuden aihealueen nimi"
                placeholder="Uusi aihe tai laji (esim. Juoksu, Sali, Lukkopaini)"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                required
              />
              <select
                className="select filter-select"
                aria-label="Uuden aihealueen kategoria"
                value={newTopicCategory}
                onChange={(e) => setNewTopicCategory(e.target.value as TopicCategory)}
              >
                <option value="mma">MMA / Kamppailu</option>
                <option value="other">Muu urheilu</option>
              </select>
            </div>
            <div className="inline-row row-between">
              <div className="inline-row">
                {TOPIC_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Väri: ${TOPIC_COLOR_NAMES[c] ?? c}`}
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
            <form onSubmit={handleSaveEditTopic} className="inline-create-panel mb-md">
              <div className="inline-row">
                <input
                  type="text"
                  className="input flex-1-wide min-w-0"
                  aria-label="Aihealueen nimi"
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
              <div className="inline-row row-between">
                <div className="inline-row">
                  {TOPIC_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Väri: ${TOPIC_COLOR_NAMES[c] ?? c}`}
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
                <div className="topic-manage-info">
                  <span className="color-dot" style={{ backgroundColor: topic.color }} />
                  <span className="topic-manage-name">{topic.name}</span>
                  <span className="topic-manage-meta">
                    {topic.category === 'mma' ? 'MMA' : 'Muu'} &bull;{' '}
                    {topicTechCounts.get(topic.id) ?? 0} tekniikkaa
                  </span>
                </div>
                <div className="inline-row topic-manage-actions">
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
        <form onSubmit={handleAddTechnique} className="card form-stack">
          <div className="card-header card-header-compact">
            <h2 className="card-title">Lisää uusi tekniikka</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowAddTech(false)}
            >
              <X size={14} />
              Sulje
            </button>
          </div>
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
                  {newTechProficiency === lvl && <Check size={14} />}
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

          <div className="form-actions-end">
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
      <div className="card">
        <div className="inline-row mb-sm">
          <div className="input-clear-wrap flex-1-wide">
            <Search size={15} className="input-search-icon" />
            <input
              type="text"
              className="input input-has-search-icon"
              aria-label="Hae tekniikkaa"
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
            <option value="most">Eniten treenattu</option>
            <option value="proficiency">Taitotaso</option>
            <option value="name">Nimi A–Ö</option>
          </select>
        </div>

        <div className="pill-group pill-row-scroll">
          <button
            type="button"
            aria-pressed={topicFilter === 'all' && !onlyRusty && !onlyUnpracticed}
            className={`pill-btn ${
              topicFilter === 'all' && !onlyRusty && !onlyUnpracticed ? 'active' : ''
            }`}
            onClick={() => {
              setTopicFilter('all');
              setOnlyRusty(false);
              setOnlyUnpracticed(false);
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
            <AlertTriangle size={13} color="var(--warning)" />
            Ruostumassa ({rustyCount})
          </button>
          <button
            type="button"
            aria-pressed={onlyUnpracticed}
            className={`pill-btn ${onlyUnpracticed ? 'active' : ''}`}
            onClick={() => setOnlyUnpracticed((v) => !v)}
          >
            <Sparkles size={13} color="var(--info)" />
            Kokeilematta ({unpracticedCount})
          </button>
          {data.topics.length > 0 && <span className="pill-row-divider" aria-hidden="true" />}
          {data.topics.map((topic) => (
            <button
              key={topic.id}
              type="button"
              aria-pressed={topicFilter === topic.id}
              className={`pill-btn pill-btn-topic ${topicFilter === topic.id ? 'active' : ''}`}
              style={{ '--pill-color': topic.color } as React.CSSProperties}
              onClick={() => setTopicFilter((prev) => (prev === topic.id ? 'all' : topic.id))}
            >
              <span className="color-dot" style={{ backgroundColor: topic.color }} />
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

        <div className="tech-filter-count tabular-nums">
          Näytetään {filteredStats.length} / {data.techniques.length} tekniikkaa
        </div>
      </div>

      {/* Lightweight Technique Cards */}
      <div className="cards-grid-2">
        {filteredStats.map((stat) => {
          const { technique, topic } = stat;
          const relatedCount = technique.relatedTechniqueIds?.length ?? 0;
          const isFocused = preferences.focusTechniqueIds.includes(technique.id);
          const freshness = getFreshnessMeta(stat.daysSinceLastPracticed, stat.isRusty);
          return (
            <article
              key={technique.id}
              className="card tech-card"
              style={{ '--tech-cat-color': topic?.color ?? '#7C8798' } as React.CSSProperties}
              aria-label={topic ? `${technique.name}, ${topic.name}` : technique.name}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('button, a')) return;
                setDetailTechId(technique.id);
              }}
            >
              <div className="tech-freshness-bar" title={freshness.title} aria-hidden="true">
                {freshness.pct > 0 && (
                  <div
                    className={`tech-freshness-fill tech-freshness-${freshness.tone}`}
                    style={{ width: `${freshness.pct}%` }}
                  />
                )}
              </div>

              <div className="tech-card-top">
                <div className="tech-card-heading">
                  <button
                    type="button"
                    className="tech-card-title-btn"
                    onClick={() => setDetailTechId(technique.id)}
                  >
                    {technique.name}
                  </button>
                  {topic && (
                    <div className="tech-card-topic-label">
                      <span className="color-dot" style={{ backgroundColor: topic.color }} />
                      <span>{topic.name}</span>
                    </div>
                  )}
                </div>

                <div className="tech-card-corner">
                  <button
                    type="button"
                    aria-pressed={isFocused}
                    aria-label={
                      isFocused
                        ? `Poista ${technique.name} treenifokuksesta`
                        : `Kiinnitä ${technique.name} seuraavan treenin fokukseen`
                    }
                    title={
                      isFocused
                        ? 'Kiinnitetty seuraavan treenin fokukseen'
                        : 'Kiinnitä seuraavan treenin fokukseen'
                    }
                    className={`btn btn-sm tech-focus-btn ${isFocused ? 'btn-primary' : 'btn-ghost'}`}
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
                </div>
              </div>

              <div className="tech-card-meta-line">
                <span
                  className="tech-meta-proficiency"
                  title="Taitotaso — avaa kortti muokataksesi"
                >
                  <span
                    className={`proficiency-bars ${
                      technique.proficiency === 'go_to'
                        ? 'proficiency-bars-gold'
                        : 'proficiency-bars-sapphire'
                    }`}
                    aria-hidden="true"
                  >
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={i <= PROFICIENCY_ORDER[technique.proficiency] ? 'filled' : ''}
                      />
                    ))}
                  </span>
                  <span>{PROFICIENCY_LABELS[technique.proficiency]}</span>
                </span>
                {technique.positionTag && (
                  <>
                    <span className="tech-meta-sep" aria-hidden="true">
                      &middot;
                    </span>
                    <span>{technique.positionTag}</span>
                  </>
                )}
                {stat.daysSinceLastPracticed !== null ? (
                  <span
                    className={`tech-freshness-pill tabular-nums ${
                      stat.isRusty
                        ? 'tech-freshness-pill-rusty'
                        : stat.daysSinceLastPracticed <= 10
                          ? 'tech-freshness-pill-fresh'
                          : 'tech-freshness-pill-age'
                    }`}
                  >
                    {stat.daysSinceLastPracticed === 0
                      ? 'Tänään'
                      : stat.isRusty
                        ? `Ruostumassa · ${stat.daysSinceLastPracticed} pv`
                        : `${stat.daysSinceLastPracticed} pv`}
                  </span>
                ) : (
                  <span className="tech-freshness-pill tech-freshness-pill-none">Kokeilematta</span>
                )}
              </div>

              <div className="tech-card-footer">
                {(relatedCount > 0 || technique.videoUrl) && (
                  <div className="tech-card-footer-links">
                    {relatedCount > 0 && (
                      <span className="tech-card-meta-item" title="Linkitetyt jatkotekniikat">
                        <Link2 size={12} />
                        {relatedCount} jatkoa
                      </span>
                    )}
                    {technique.videoUrl && (
                      <a
                        href={technique.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tech-card-link"
                        title="Avaa opetusvideo"
                      >
                        <ExternalLink size={12} />
                        Video
                      </a>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm tech-card-log-btn"
                  aria-label={`Kirjaa treeni tekniikalle ${technique.name}`}
                  onClick={() =>
                    onQuickLog({
                      topicId: technique.topicId,
                      techniqueId: technique.id,
                    })
                  }
                >
                  <Plus size={14} />
                  Kirjaa
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filteredStats.length === 0 && (
        <div className="card empty-state">
          <p className="empty-state-text">
            {data.techniques.length === 0
              ? 'Kirjastossa ei ole vielä yhtään tekniikkaa.'
              : 'Ei hakuehtoja vastaavia tekniikoita.'}
          </p>
          {data.techniques.length === 0 ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleToggleAddTech}>
              <PlusCircle size={14} />
              Lisää ensimmäinen tekniikka
            </button>
          ) : (
            hasActiveFilters && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                <X size={14} />
                Tyhjennä suodattimet
              </button>
            )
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
        onDelete={handleRequestDeleteTech}
      />
    </div>
  );
};
export default TechniquesView;
