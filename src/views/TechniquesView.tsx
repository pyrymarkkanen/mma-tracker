import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  ChevronDown,
  Clock,
  ExternalLink,
  Layers,
  Plus,
  PlusCircle,
  Search,
  Target,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TechniqueDetailModal } from '../components/TechniqueDetailModal';
import { AddTechniqueModal } from '../components/techniques/AddTechniqueModal';
import { ManageTopicsModal } from '../components/techniques/ManageTopicsModal';
import { useTraining } from '../context/TrainingContext';
import {
  PROFICIENCY_LABELS,
  PROFICIENCY_ORDER,
  ProficiencyLevel,
  QuickLogPreselect,
  STANCE_LABELS,
  Stance,
  Technique,
  Topic,
} from '../types/training';
import { getTechniqueStats, TechniqueStat } from '../utils/analytics';
import {
  getAllRelatedTechniqueIds,
  getTechniqueStanceView,
  isStanceAware,
  STANCES,
} from '../utils/stance';
import { sanitizeSafeUrl } from '../utils/storage';

interface TechniquesViewProps {
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}

type SortKey = 'rusty' | 'most' | 'proficiency' | 'name';
type StatusFilter = 'all' | 'focus' | 'rusty' | 'unpracticed';

const TECHNIQUES_STATE_KEY = 'reflexion_techniques_filters_v1';
const ACTIVE_STANCE_KEY = 'reflexion_active_stance_v1';

function loadSavedActiveStance(): Stance {
  try {
    const raw = window.localStorage.getItem(ACTIVE_STANCE_KEY);
    return raw === 'southpaw' ? 'southpaw' : 'orthodox';
  } catch {
    return 'orthodox';
  }
}

const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
];

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'Kaikki' },
  { key: 'focus', label: 'Fokus' },
  { key: 'rusty', label: 'Ruostumassa' },
  { key: 'unpracticed', label: 'Kokeilematta' },
];

interface SavedTechniquesState {
  search: string;
  topicFilter: string;
  proficiencyFilter: ProficiencyLevel | 'all';
  statusFilter: StatusFilter;
  sortBy: SortKey;
  onlyRusty?: boolean;
  onlyUnpracticed?: boolean;
}

function loadSavedTechniquesState(): Omit<SavedTechniquesState, 'onlyRusty' | 'onlyUnpracticed'> {
  try {
    const raw = window.sessionStorage.getItem(TECHNIQUES_STATE_KEY);
    if (!raw) {
      return {
        search: '',
        topicFilter: 'all',
        proficiencyFilter: 'all',
        statusFilter: 'all',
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
    let statusFilter: StatusFilter = 'all';
    if (
      parsed.statusFilter === 'focus' ||
      parsed.statusFilter === 'rusty' ||
      parsed.statusFilter === 'unpracticed' ||
      parsed.statusFilter === 'all'
    ) {
      statusFilter = parsed.statusFilter;
    } else if (parsed.onlyRusty) {
      statusFilter = 'rusty';
    } else if (parsed.onlyUnpracticed) {
      statusFilter = 'unpracticed';
    }
    return {
      search: typeof parsed.search === 'string' ? parsed.search : '',
      topicFilter: typeof parsed.topicFilter === 'string' ? parsed.topicFilter : 'all',
      proficiencyFilter,
      statusFilter,
      sortBy,
    };
  } catch {
    return {
      search: '',
      topicFilter: 'all',
      proficiencyFilter: 'all',
      statusFilter: 'all',
      sortBy: 'rusty',
    };
  }
}

function formatFreshnessText(days: number | null, isRusty: boolean): { text: string; tone: 'rusty' | 'none' | 'normal' } {
  if (days === null) {
    return { text: 'Kokeilematta', tone: 'none' };
  }
  if (days === 0) {
    return { text: 'Tänään', tone: 'normal' };
  }
  if (isRusty) {
    return { text: `Ruostumassa · ${days} pv`, tone: 'rusty' };
  }
  return { text: `${days} pv`, tone: 'normal' };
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
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialFilters.statusFilter);
  const [sortBy, setSortBy] = useState<SortKey>(initialFilters.sortBy);
  const [activeStance, setActiveStance] = useState<Stance>(() => loadSavedActiveStance());
  const [collapsedTopics, setCollapsedTopics] = useState<Set<string>>(() => new Set());

  // Modals
  const [addTechOpen, setAddTechOpen] = useState(false);
  const [manageTopicsOpen, setManageTopicsOpen] = useState(false);
  const [detailTechId, setDetailTechId] = useState<string | null>(null);

  // Confirm delete topic / technique
  const [topicToDelete, setTopicToDelete] = useState<Topic | null>(null);
  const [reassignTopicId, setReassignTopicId] = useState<string>('');
  const [techToDelete, setTechToDelete] = useState<Technique | null>(null);

  useEffect(() => {
    try {
      const payload = {
        search,
        topicFilter,
        proficiencyFilter,
        statusFilter,
        sortBy,
      };
      window.sessionStorage.setItem(TECHNIQUES_STATE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [search, topicFilter, proficiencyFilter, statusFilter, sortBy]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_STANCE_KEY, activeStance);
    } catch {
      // Ignore storage errors
    }
  }, [activeStance]);

  const stats = useMemo(
    () => getTechniqueStats(data.sessions, data.sessions, data.techniques, data.topics),
    [data.sessions, data.techniques, data.topics]
  );

  const techMap = useMemo(() => new Map(data.techniques.map((t) => [t.id, t])), [data.techniques]);
  const focusSet = useMemo(
    () => new Set(preferences.focusTechniqueIds),
    [preferences.focusTechniqueIds]
  );

  const topicTechCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tech of data.techniques) {
      counts.set(tech.topicId, (counts.get(tech.topicId) ?? 0) + 1);
    }
    return counts;
  }, [data.techniques]);

  const focusedCount = useMemo(
    () => data.techniques.filter((t) => focusSet.has(t.id)).length,
    [data.techniques, focusSet]
  );
  const rustyCount = useMemo(() => stats.filter((s) => s.isRusty).length, [stats]);
  const unpracticedCount = useMemo(
    () => stats.filter((s) => s.daysSinceLastPracticed === null).length,
    [stats]
  );
  const eliteCount = useMemo(
    () =>
      data.techniques.filter(
        (t) => getTechniqueStanceView(t, activeStance).proficiency === 'go_to'
      ).length,
    [data.techniques, activeStance]
  );

  const detailTechnique = useMemo(
    () => (detailTechId ? techMap.get(detailTechId) ?? null : null),
    [detailTechId, techMap]
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    topicFilter !== 'all' ||
    proficiencyFilter !== 'all' ||
    statusFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setTopicFilter('all');
    setProficiencyFilter('all');
    setStatusFilter('all');
  };

  const filteredStats = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = stats.filter((item) => {
      const stanceView = getTechniqueStanceView(item.technique, activeStance);
      if (topicFilter !== 'all' && item.technique.topicId !== topicFilter) return false;
      if (proficiencyFilter !== 'all' && stanceView.proficiency !== proficiencyFilter) {
        return false;
      }
      if (statusFilter === 'focus' && !focusSet.has(item.technique.id)) return false;
      if (statusFilter === 'rusty' && !item.isRusty) return false;
      if (statusFilter === 'unpracticed' && item.daysSinceLastPracticed !== null) return false;
      if (q) {
        const hay = `${item.technique.name} ${item.technique.positionTag ?? ''} ${stanceView.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'most') {
        return b.totalCount - a.totalCount || a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      if (sortBy === 'proficiency') {
        const aProf = PROFICIENCY_ORDER[getTechniqueStanceView(a.technique, activeStance).proficiency];
        const bProf = PROFICIENCY_ORDER[getTechniqueStanceView(b.technique, activeStance).proficiency];
        return bProf - aProf || b.totalCount - a.totalCount;
      }
      if (sortBy === 'name') {
        return a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      const aDays = a.daysSinceLastPracticed ?? -1;
      const bDays = b.daysSinceLastPracticed ?? -1;
      return bDays - aDays || b.totalCount - a.totalCount;
    });
  }, [stats, search, topicFilter, proficiencyFilter, statusFilter, focusSet, sortBy, activeStance]);

  const topicGroups = useMemo(() => {
    const byTopic = new Map<string, TechniqueStat[]>();
    const orphans: TechniqueStat[] = [];

    for (const topic of data.topics) {
      byTopic.set(topic.id, []);
    }

    for (const item of filteredStats) {
      const bucket = byTopic.get(item.technique.topicId);
      if (bucket) {
        bucket.push(item);
      } else {
        orphans.push(item);
      }
    }

    const groups: { id: string; name: string; items: TechniqueStat[] }[] = [];
    for (const topic of data.topics) {
      const items = byTopic.get(topic.id);
      if (items && items.length > 0) {
        groups.push({ id: topic.id, name: topic.name, items });
      }
    }
    if (orphans.length > 0) {
      groups.push({ id: '__other__', name: 'Muut tekniikat', items: orphans });
    }
    return groups;
  }, [data.topics, filteredStats]);

  const toggleTopicCollapsed = (topicId: string) => {
    setCollapsedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };

  const handleStatusTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setStatusFilter(STATUS_TABS[(idx + 1) % STATUS_TABS.length].key);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setStatusFilter(STATUS_TABS[(idx - 1 + STATUS_TABS.length) % STATUS_TABS.length].key);
    }
  };

  const handleStanceTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveStance(STANCES[(idx + 1) % STANCES.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveStance(STANCES[(idx - 1 + STANCES.length) % STANCES.length]);
    }
  };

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
      getAllRelatedTechniqueIds(techToDelete).length +
      data.techniques.filter(
        (t) => t.id !== techToDelete.id && getAllRelatedTechniqueIds(t).includes(techToDelete.id)
      ).length;
    return { sessionCount, linkCount };
  }, [techToDelete, data.sessions, data.techniques]);

  const openDeleteTopicDialog = (topic: Topic) => {
    const firstAlt = data.topics.find((t) => t.id !== topic.id)?.id ?? '';
    const hasTechs = data.techniques.some((t) => t.topicId === topic.id);
    setReassignTopicId(hasTechs ? firstAlt : '');
    setTopicToDelete(topic);
  };

  const handleRequestDeleteTech = (tech: Technique) => {
    const hasSessions = data.sessions.some((s) => s.techniqueIds.includes(tech.id));
    const hasLinks =
      getAllRelatedTechniqueIds(tech).length > 0 ||
      data.techniques.some(
        (t) => t.id !== tech.id && getAllRelatedTechniqueIds(t).includes(tech.id)
      );
    if (hasSessions || hasLinks) {
      setTechToDelete(tech);
    } else {
      deleteTechnique(tech.id);
    }
  };

  const eyebrowLabel = hasActiveFilters
    ? `KIRJASTO · ${filteredStats.length} / ${data.techniques.length} TEKNIIKKAA`
    : `KIRJASTO · ${data.techniques.length} TEKNIIKKAA`;

  const defaultAddTopicId =
    topicFilter !== 'all' ? topicFilter : data.topics[0]?.id ?? '';

  return (
    <div className="page-narrow stack-md">
      <div className="page-header page-header-tight">
        <div>
          <div className="home-date-eyebrow tabular-nums">{eyebrowLabel}</div>
          <h1 className="page-title">Tekniikat</h1>
        </div>

        <div className="inline-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setManageTopicsOpen(true)}
          >
            Aihealueet ({data.topics.length})
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setAddTechOpen(true)}
          >
            <PlusCircle size={15} />
            Uusi tekniikka
          </button>
        </div>
      </div>

      {/* Stance Switcher */}
      <div className="tech-stance-bar">
        <span className="tech-stance-bar-label">Otteluasento</span>
        <div
          className="segmented-control segmented-control-sm"
          role="tablist"
          aria-label="Otteluasento"
        >
          {STANCES.map((stance, idx) => (
            <button
              key={stance}
              type="button"
              role="tab"
              aria-selected={activeStance === stance}
              className={`segmented-btn ${activeStance === stance ? 'active' : ''}`}
              onClick={() => setActiveStance(stance)}
              onKeyDown={(e) => handleStanceTabKeyDown(e, idx)}
            >
              {STANCE_LABELS[stance]}
            </button>
          ))}
        </div>
      </div>

      {/* Telemetry Strip */}
      <section className="card telemetry-strip" aria-label="Tekniikkakirjaston yhteenveto">
        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Tekniikat</span>
            <Layers size={14} className="telemetry-cell-icon" aria-hidden="true" />
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{data.techniques.length}</div>
          </div>
          <div className="telemetry-cell-sub tabular-nums">
            {data.topics.length === 1 ? '1 aihealue' : `${data.topics.length} aihealuetta`}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Fokus</span>
            <Target size={14} className="telemetry-cell-icon" aria-hidden="true" />
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{focusedCount}</div>
          </div>
          <div className="telemetry-cell-sub">Seuraavan treenin fokus</div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Ruostumassa</span>
            <Clock size={14} className="telemetry-cell-icon" aria-hidden="true" />
          </div>
          <div className="telemetry-cell-value-row">
            <div
              className={`telemetry-cell-value tabular-nums ${
                rustyCount > 0 ? 'mono-telemetry-value-rusty' : ''
              }`}
            >
              {rustyCount}
            </div>
          </div>
          <div className="telemetry-cell-sub">Yli 21 pv tauolla</div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Eliitti</span>
            <Award size={14} className="telemetry-cell-icon" aria-hidden="true" />
          </div>
          <div className="telemetry-cell-value-row">
            <div
              className={`telemetry-cell-value tabular-nums ${
                eliteCount > 0 ? 'mono-telemetry-value-gold' : ''
              }`}
            >
              {eliteCount}
            </div>
          </div>
          <div className="telemetry-cell-sub">Go-to -taso</div>
        </div>
      </section>

      {/* Filters & Status Tabs */}
      <div className="tech-filter-bar">
        <div className="tech-status-tabs">
          <div
            className="segmented-control segmented-control-sm"
            role="tablist"
            aria-label="Tekniikoiden tilasuodatin"
          >
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'all'}
              className={`segmented-btn ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
              onKeyDown={(e) => handleStatusTabKeyDown(e, 0)}
            >
              Kaikki
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'focus'}
              className={`segmented-btn ${statusFilter === 'focus' ? 'active' : ''}`}
              onClick={() => setStatusFilter('focus')}
              onKeyDown={(e) => handleStatusTabKeyDown(e, 1)}
            >
              Fokus ({focusedCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'rusty'}
              className={`segmented-btn ${statusFilter === 'rusty' ? 'active' : ''}`}
              onClick={() => setStatusFilter('rusty')}
              onKeyDown={(e) => handleStatusTabKeyDown(e, 2)}
            >
              Ruostumassa ({rustyCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'unpracticed'}
              className={`segmented-btn ${statusFilter === 'unpracticed' ? 'active' : ''}`}
              onClick={() => setStatusFilter('unpracticed')}
              onKeyDown={(e) => handleStatusTabKeyDown(e, 3)}
            >
              Kokeilematta ({unpracticedCount})
            </button>
          </div>
        </div>

        <div className="mono-filter-controls">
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
            aria-label="Suodata aihealueen mukaan"
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
          >
            <option value="all">Kaikki aihealueet</option>
            {data.topics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name} ({topicTechCounts.get(topic.id) ?? 0})
              </option>
            ))}
          </select>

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

          {hasActiveFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
              <X size={14} />
              Tyhjennä
            </button>
          )}
        </div>
      </div>

      {/* Topic-Grouped Obsidian Blocks */}
      {topicGroups.length > 0 ? (
        <div className="stack-lg">
          {topicGroups.map((group) => {
            const isCollapsed = collapsedTopics.has(group.id);
            return (
              <section
                key={group.id}
                className="tech-topic-section"
                aria-label={group.name}
              >
                <button
                  type="button"
                  className="tech-topic-header"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleTopicCollapsed(group.id)}
                >
                  <span className="tech-topic-header-left">
                    <ChevronDown
                      size={14}
                      className={`week-group-chevron ${isCollapsed ? 'collapsed' : ''}`}
                    />
                    <span className="tech-topic-header-name">{group.name}</span>
                  </span>
                  <span className="tech-topic-header-count tabular-nums">
                    {group.items.length === 1 ? '1 tekniikka' : `${group.items.length} tekniikkaa`}
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="tech-topic-group">
                    {group.items.map((stat) => {
                      const { technique } = stat;
                      const stanceView = getTechniqueStanceView(technique, activeStance);
                      const stanceAware = isStanceAware(technique);
                      const relatedCount = stanceView.relatedTechniqueIds.length;
                      const isFocused = focusSet.has(technique.id);
                      const freshness = formatFreshnessText(
                        stat.daysSinceLastPracticed,
                        stat.isRusty
                      );
                      const safeVideoUrl = technique.videoUrl
                        ? sanitizeSafeUrl(technique.videoUrl)
                        : undefined;
                      const subMetaItems: React.ReactNode[] = [];
                      if (stanceAware) {
                        subMetaItems.push(
                          <span
                            key="stance"
                            className="tech-row-stance-tag"
                            title="Asentokohtaiset tiedot (Orthodox / Southpaw)"
                          >
                            <ArrowLeftRight size={11} aria-hidden="true" />
                            {STANCE_LABELS[activeStance]}
                          </span>
                        );
                      }
                      if (technique.positionTag) {
                        subMetaItems.push(<span key="pos">{technique.positionTag}</span>);
                      }
                      if (relatedCount > 0) {
                        subMetaItems.push(
                          <span key="rel" className="tabular-nums">
                            {relatedCount} jatkoa
                          </span>
                        );
                      }
                      if (safeVideoUrl) {
                        subMetaItems.push(
                          <a
                            key="vid"
                            href={safeVideoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tech-row-link"
                            title="Avaa opetusvideo"
                          >
                            <ExternalLink size={11} />
                            Video
                          </a>
                        );
                      }

                      return (
                        <div
                          key={technique.id}
                          className="tech-row"
                          onClick={(e) => {
                            if ((e.target as HTMLElement).closest('button, a')) return;
                            setDetailTechId(technique.id);
                          }}
                        >
                          <div className="tech-row-main">
                            <button
                              type="button"
                              className="tech-row-title-btn"
                              onClick={() => setDetailTechId(technique.id)}
                            >
                              {technique.name}
                            </button>

                            {subMetaItems.length > 0 && (
                              <div className="tech-row-sub">
                                {subMetaItems.map((node, idx) => (
                                  <React.Fragment key={idx}>
                                    {idx > 0 && <span aria-hidden="true">&middot;</span>}
                                    {node}
                                  </React.Fragment>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="tech-row-right">
                            <div className="tech-row-status tabular-nums">
                              <span
                                className={`proficiency-bars ${
                                  stanceView.proficiency === 'go_to'
                                    ? 'proficiency-bars-gold'
                                    : 'proficiency-bars-mono'
                                }`}
                                title={PROFICIENCY_LABELS[stanceView.proficiency]}
                                aria-label={`Taitotaso: ${PROFICIENCY_LABELS[stanceView.proficiency]}`}
                              >
                                {[0, 1, 2, 3].map((i) => (
                                  <span
                                    key={i}
                                    className={
                                      i <= PROFICIENCY_ORDER[stanceView.proficiency] ? 'filled' : ''
                                    }
                                  />
                                ))}
                              </span>

                              <span
                                className={`tech-row-freshness ${
                                  freshness.tone === 'rusty'
                                    ? 'is-rusty'
                                    : freshness.tone === 'none'
                                      ? 'is-none'
                                      : ''
                                }`}
                              >
                                {stat.totalCount > 0
                                  ? `${stat.totalCount} krt · ${freshness.text}`
                                  : freshness.text}
                              </span>
                            </div>

                            <div className="tech-row-actions">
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
                                className={`tech-row-focus-btn ${isFocused ? 'is-focused' : ''}`}
                                onClick={() => toggleFocusTechnique(technique.id)}
                              >
                                <Target size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm tech-row-log-btn"
                                aria-label={`Kirjaa treeni tekniikalle ${technique.name}`}
                                onClick={() =>
                                  onQuickLog({
                                    topicId: technique.topicId,
                                    techniqueId: technique.id,
                                  })
                                }
                              >
                                <Plus size={13} />
                                Kirjaa
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card empty-state">
          <p className="empty-state-text">
            {data.techniques.length === 0
              ? 'Kirjastossa ei ole vielä yhtään tekniikkaa.'
              : 'Ei hakuehtoja vastaavia tekniikoita.'}
          </p>
          {data.techniques.length === 0 ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setAddTechOpen(true)}
            >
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

      <AddTechniqueModal
        open={addTechOpen}
        topics={data.topics}
        defaultTopicId={defaultAddTopicId}
        initialStance={activeStance}
        onClose={() => setAddTechOpen(false)}
        onAdd={addTechnique}
      />

      <ManageTopicsModal
        open={manageTopicsOpen}
        topics={data.topics}
        topicTechCounts={topicTechCounts}
        onClose={() => setManageTopicsOpen(false)}
        onAddTopic={addTopic}
        onUpdateTopic={updateTopic}
        onRequestDeleteTopic={openDeleteTopicDialog}
      />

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
        initialStance={activeStance}
        onClose={() => setDetailTechId(null)}
        onSelectTechnique={(nextId) => setDetailTechId(nextId)}
        onDelete={handleRequestDeleteTech}
      />
    </div>
  );
};
export default TechniquesView;