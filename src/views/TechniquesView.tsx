import React, { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Layers,
  Plus,
  PlusCircle,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomSelect } from '../components/CustomSelect';
import { MobileHeaderActions } from '../components/MobileHeaderActions';
import { Modal } from '../components/Modal';
import { SegmentedControl } from '../components/SegmentedControl';
import { SmoothCollapse } from '../components/SmoothCollapse';
import { TechniqueRow } from '../components/techniques/TechniqueRow';
import {
  useTrainingActions,
  useTrainingData,
  useTrainingPreferences,
} from '../context/TrainingContext';

const TechniqueDetailModal = lazy(() =>
  import('../components/TechniqueDetailModal').then((m) => ({ default: m.TechniqueDetailModal }))
);
const AddTechniqueModal = lazy(() =>
  import('../components/techniques/AddTechniqueModal').then((m) => ({
    default: m.AddTechniqueModal,
  }))
);
const ManageTopicsModal = lazy(() =>
  import('../components/techniques/ManageTopicsModal').then((m) => ({
    default: m.ManageTopicsModal,
  }))
);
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
import { closeSharedDetailTransition, openSharedDetailTransition } from '../utils/motion';
import { getAllRelatedTechniqueIds, getTechniqueStanceView, STANCES } from '../utils/stance';

interface TechniquesViewProps {
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  embedded?: boolean;
}

type SortKey = 'rusty' | 'most' | 'proficiency' | 'name';
type StatusFilter = 'all' | 'focus' | 'rusty' | 'elite' | 'unpracticed';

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

const STATUS_TABS: StatusFilter[] = ['all', 'focus', 'rusty', 'elite', 'unpracticed'];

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
      parsed.statusFilter === 'elite' ||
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

export const TechniquesView: React.FC<TechniquesViewProps> = ({
  onQuickLog,
  embedded = false,
}) => {
  const { data, techMap } = useTrainingData();
  const preferences = useTrainingPreferences();
  const {
    addTechnique,
    deleteTechnique,
    toggleFocusTechnique,
    addTopic,
    updateTopic,
    deleteTopic,
  } = useTrainingActions();

  const initialFilters = useMemo(() => loadSavedTechniquesState(), []);
  const [search, setSearch] = useState(initialFilters.search);
  const deferredSearch = useDeferredValue(search);
  const [topicFilter, setTopicFilter] = useState<string>(initialFilters.topicFilter);
  const [proficiencyFilter, setProficiencyFilter] = useState<ProficiencyLevel | 'all'>(
    initialFilters.proficiencyFilter
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialFilters.statusFilter);
  const [sortBy, setSortBy] = useState<SortKey>(initialFilters.sortBy);
  const [activeStance, setActiveStance] = useState<Stance>(() => loadSavedActiveStance());
  const [stanceOverrides, setStanceOverrides] = useState<Record<string, Stance>>({});
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(() => new Set());
  const [collapsedInFilter, setCollapsedInFilter] = useState<Set<string>>(() => new Set());

  // Modals / Drawers
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [addTechOpen, setAddTechOpen] = useState(false);
  const [addTechMounted, setAddTechMounted] = useState(false);
  const [manageTopicsOpen, setManageTopicsOpen] = useState(false);
  const [manageTopicsMounted, setManageTopicsMounted] = useState(false);
  const [detailTechId, setDetailTechId] = useState<string | null>(null);
  const [renderedDetailTechId, setRenderedDetailTechId] = useState<string | null>(null);

  const handleOpenTechDetail = useCallback((techId: string, sourceEl?: HTMLElement | null) => {
    openSharedDetailTransition(`tech:${techId}`, sourceEl ?? null, () => {
      setRenderedDetailTechId(techId);
      setDetailTechId(techId);
    });
  }, []);

  const handleCloseTechDetail = useCallback(() => {
    const key = detailTechId ? `tech:${detailTechId}` : '';
    closeSharedDetailTransition(key, () => {
      setDetailTechId(null);
    });
  }, [detailTechId]);

  useEffect(() => {
    if (addTechOpen) setAddTechMounted(true);
  }, [addTechOpen]);

  useEffect(() => {
    if (manageTopicsOpen) setManageTopicsMounted(true);
  }, [manageTopicsOpen]);

  useEffect(() => {
    if (detailTechId) setRenderedDetailTechId(detailTechId);
  }, [detailTechId]);

  // Confirm delete topic / technique
  const [topicToDelete, setTopicToDelete] = useState<Topic | null>(null);
  const [reassignTopicId, setReassignTopicId] = useState<string>('');
  const [techToDelete, setTechToDelete] = useState<Technique | null>(null);
  const statusTabRefs = useRef<Map<StatusFilter, HTMLButtonElement | null>>(new Map());

  const effectiveTopicFilter =
    topicFilter !== 'all' && data.topics.some((t) => t.id === topicFilter) ? topicFilter : 'all';

  useEffect(() => {
    if (topicFilter !== 'all' && !data.topics.some((t) => t.id === topicFilter)) {
      setTopicFilter('all');
    }
  }, [topicFilter, data.topics]);

  useEffect(() => {
    const tid = window.setTimeout(() => {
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
    }, 200);
    return () => window.clearTimeout(tid);
  }, [search, topicFilter, proficiencyFilter, statusFilter, sortBy]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_STANCE_KEY, activeStance);
    } catch {
      // Ignore storage errors
    }
  }, [activeStance]);

  useEffect(() => {
    setCollapsedInFilter(new Set());
  }, [search, topicFilter, proficiencyFilter, statusFilter]);

  const stats = useMemo(
    () => getTechniqueStats(data.sessions, data.sessions, data.techniques, data.topics),
    [data.sessions, data.techniques, data.topics]
  );

  const focusSet = useMemo(
    () => new Set(preferences.focusTechniqueIds),
    [preferences.focusTechniqueIds]
  );

  const searchHaystackMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tech of data.techniques) {
      const stanceView = getTechniqueStanceView(tech, stanceOverrides[tech.id] ?? activeStance);
      map.set(
        tech.id,
        `${tech.name} ${tech.positionTag ?? ''} ${stanceView.notes}`.toLowerCase()
      );
    }
    return map;
  }, [data.techniques, activeStance, stanceOverrides]);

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
        (t) => getTechniqueStanceView(t, stanceOverrides[t.id] ?? activeStance).proficiency === 'go_to'
      ).length,
    [data.techniques, activeStance, stanceOverrides]
  );

  const detailTechnique = useMemo(
    () => (renderedDetailTechId ? techMap.get(renderedDetailTechId) ?? null : null),
    [renderedDetailTechId, techMap]
  );

  const drawerFilterCount =
    (topicFilter !== 'all' ? 1 : 0) +
    (proficiencyFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'rusty' ? 1 : 0);

  const hasActiveFilters =
    search.trim() !== '' ||
    topicFilter !== 'all' ||
    proficiencyFilter !== 'all' ||
    statusFilter !== 'all' ||
    sortBy !== 'rusty';

  const clearFilters = () => {
    setSearch('');
    setTopicFilter('all');
    setProficiencyFilter('all');
    setStatusFilter('all');
    setSortBy('rusty');
  };

  const filteredStats = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const list = stats.filter((item) => {
      const stanceView = getTechniqueStanceView(
        item.technique,
        stanceOverrides[item.technique.id] ?? activeStance
      );
      if (effectiveTopicFilter !== 'all' && item.technique.topicId !== effectiveTopicFilter) {
        return false;
      }
      if (proficiencyFilter !== 'all' && stanceView.proficiency !== proficiencyFilter) {
        return false;
      }
      if (statusFilter === 'focus' && !focusSet.has(item.technique.id)) return false;
      if (statusFilter === 'rusty' && !item.isRusty) return false;
      if (statusFilter === 'elite' && stanceView.proficiency !== 'go_to') return false;
      if (statusFilter === 'unpracticed' && item.daysSinceLastPracticed !== null) return false;
      if (q) {
        const hay = searchHaystackMap.get(item.technique.id) ?? '';
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'most') {
        return b.totalCount - a.totalCount || a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      if (sortBy === 'proficiency') {
        const aProf =
          PROFICIENCY_ORDER[
            getTechniqueStanceView(a.technique, stanceOverrides[a.technique.id] ?? activeStance)
              .proficiency
          ];
        const bProf =
          PROFICIENCY_ORDER[
            getTechniqueStanceView(b.technique, stanceOverrides[b.technique.id] ?? activeStance)
              .proficiency
          ];
        return bProf - aProf || b.totalCount - a.totalCount;
      }
      if (sortBy === 'name') {
        return a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      const aDays = a.daysSinceLastPracticed ?? -1;
      const bDays = b.daysSinceLastPracticed ?? -1;
      return bDays - aDays || b.totalCount - a.totalCount;
    });
  }, [stats, deferredSearch, effectiveTopicFilter, proficiencyFilter, statusFilter, focusSet, sortBy, activeStance, stanceOverrides, searchHaystackMap]);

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
    if (hasActiveFilters) {
      setCollapsedInFilter((prev) => {
        const next = new Set(prev);
        if (next.has(topicId)) next.delete(topicId);
        else next.add(topicId);
        return next;
      });
      return;
    }
    setExpandedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };

  const handleAddTechnique = useCallback(
    (
      name: string,
      topicId: string,
      proficiency: ProficiencyLevel,
      notes: string,
      extra?: Partial<Pick<Technique, 'stanceAware' | 'stances'>>
    ) => {
      addTechnique(name, topicId, proficiency, notes, extra);
      setExpandedTopics((prev) => {
        if (prev.has(topicId)) return prev;
        const next = new Set(prev);
        next.add(topicId);
        return next;
      });
    },
    [addTechnique]
  );

  const handleGlobalStanceChange = useCallback((nextStance: Stance) => {
    setActiveStance(nextStance);
    setStanceOverrides({});
  }, []);

  const handleToggleRowStance = useCallback(
    (techId: string) => {
      setStanceOverrides((prev) => {
        const current = prev[techId] ?? activeStance;
        return {
          ...prev,
          [techId]: current === 'orthodox' ? 'southpaw' : 'orthodox',
        };
      });
    },
    [activeStance]
  );

  const handleStatusTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % STATUS_TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + STATUS_TABS.length) % STATUS_TABS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = STATUS_TABS.length - 1;
    }
    if (nextIdx === null) return;
    e.preventDefault();
    const nextKey = STATUS_TABS[nextIdx];
    setStatusFilter(nextKey);
    statusTabRefs.current.get(nextKey)?.focus();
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

  const defaultAddTopicId =
    effectiveTopicFilter !== 'all' ? effectiveTopicFilter : data.topics[0]?.id ?? '';

  const kpiItems: {
    key: StatusFilter;
    label: string;
    count: number;
    toneClass?: string;
    ariaLabel?: string;
  }[] = [
    { key: 'all', label: 'Kaikki', count: data.techniques.length, ariaLabel: 'Kaikki' },
    { key: 'focus', label: 'Focus', count: focusedCount, toneClass: focusedCount > 0 ? 'is-amber' : '' },
    { key: 'rusty', label: 'Ruostumassa', count: rustyCount, toneClass: rustyCount > 0 ? 'is-crimson' : '' },
    { key: 'elite', label: 'Eliitti', count: eliteCount, toneClass: eliteCount > 0 ? 'is-amber' : '' },
    { key: 'unpracticed', label: 'Kokeilematta', count: unpracticedCount },
  ];

  return (
    <div className={embedded ? 'stack-sm' : 'page-narrow stack-sm'}>
      {embedded ? (
        <div className="tech-embedded-toolbar">
          <SegmentedControl
            role="tablist"
            ariaLabel="Otteluasento"
            size="sm"
            layoutGroupId="tech-stance-tab"
            value={activeStance}
            onChange={handleGlobalStanceChange}
            options={STANCES.map((s) => ({ value: s, label: STANCE_LABELS[s] }))}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-label="Uusi tekniikka"
            title="Uusi tekniikka"
            onClick={() => setAddTechOpen(true)}
          >
            <Plus size={15} />
            <span>Uusi tekniikka</span>
          </button>
        </div>
      ) : (
        <div className="page-header page-header-tight">
          <div className="tech-title-cluster">
            <h1 className="page-title">Tekniikat</h1>
            <SegmentedControl
              role="tablist"
              ariaLabel="Otteluasento"
              size="sm"
              layoutGroupId="tech-stance-tab"
              value={activeStance}
              onChange={handleGlobalStanceChange}
              options={STANCES.map((s) => ({ value: s, label: STANCE_LABELS[s] }))}
            />
          </div>

          <div className="page-header-actions">
            <button
              type="button"
              className="mobile-icon-btn tech-add-icon-btn"
              aria-label="Uusi tekniikka"
              title="Uusi tekniikka"
              onClick={() => setAddTechOpen(true)}
            >
              <Plus size={18} />
            </button>
            <MobileHeaderActions />
          </div>
        </div>
      )}

      {/* Merged Horizontal Swipeable KPI-Filter Strip */}
      <section className="tech-kpi-strip" aria-label="Tekniikkakirjaston yhteenveto">
        <div
          className="tech-kpi-tablist"
          role="tablist"
          aria-label="Tekniikoiden tilasuodatin"
        >
          {kpiItems.map((item, idx) => {
            const isSelected = statusFilter === item.key;
            return (
              <button
                key={item.key}
                ref={(el) => {
                  if (el) statusTabRefs.current.set(item.key, el);
                  else statusTabRefs.current.delete(item.key);
                }}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={item.ariaLabel}
                className={`tech-kpi-pill ${isSelected ? 'active' : ''}`}
                onClick={() => setStatusFilter(item.key)}
                onKeyDown={(e) => handleStatusTabKeyDown(e, idx)}
              >
                {isSelected && (
                  <span
                    className="tech-kpi-pill-indicator"
                    aria-hidden="true"
                  />
                )}
                <span className="tech-kpi-pill-content">
                  <span className={`tech-kpi-count tabular-nums ${item.toneClass ?? ''}`}>
                    {item.count}
                  </span>
                  <span className="tech-kpi-label">{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Single-Row Search + Suodata Drawer Trigger */}
      <div className="tech-search-row">
        <div className="input-clear-wrap flex-1 min-w-0">
          <Search size={15} className="input-search-icon" />
          <input
            type="text"
            className="input input-has-search-icon"
            aria-label="Hae tekniikkaa"
            placeholder="Hae tekniikkaa"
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

        <button
          type="button"
          className={`btn btn-secondary btn-sm tech-filter-drawer-btn ${
            drawerFilterCount > 0 ? 'has-filters' : ''
          }`}
          onClick={() => setFilterDrawerOpen(true)}
          aria-expanded={filterDrawerOpen}
        >
          <SlidersHorizontal size={14} />
          <span>Suodata</span>
          {drawerFilterCount > 0 && (
            <span className="filter-count-badge tabular-nums">{drawerFilterCount}</span>
          )}
        </button>
      </div>

      {/* Topic-Grouped Canvas Lists (Hairline Dividers, Zero Outer Card Box) */}
      {topicGroups.length > 0 ? (
        <div className="tech-canvas-groups">
          {topicGroups.map((group) => {
            const isCollapsed = hasActiveFilters
              ? collapsedInFilter.has(group.id)
              : !expandedTopics.has(group.id);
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

                <SmoothCollapse open={!isCollapsed}>
                  <div className="tech-canvas-list">
                    {group.items.map((stat) => (
                      <TechniqueRow
                        key={stat.technique.id}
                        stat={stat}
                        activeStance={stanceOverrides[stat.technique.id] ?? activeStance}
                        isFocused={focusSet.has(stat.technique.id)}
                        onOpenDetail={handleOpenTechDetail}
                        onToggleFocus={toggleFocusTechnique}
                        onToggleStance={handleToggleRowStance}
                        onQuickLog={onQuickLog}
                      />
                    ))}
                  </div>
                </SmoothCollapse>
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

      {/* Suodata Bottom Sheet Drawer */}
      <Modal
        open={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
        labelledBy="tech-filter-sheet-title"
        backdropClassName="modal-backdrop-sheet"
        cardClassName="modal-card-sheet"
      >
        <div className="quicklog-sheet-header">
          <div className="sheet-drag-handle" aria-hidden="true" />
          <div className="quicklog-sheet-header-row">
            <h2 id="tech-filter-sheet-title" className="quicklog-sheet-title">
              Suodata ja järjestä
            </h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setFilterDrawerOpen(false)}
              aria-label="Sulje suodatin"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="quicklog-sheet-body form-stack form-stack-compact">
          <div>
            <span className="field-label">Aihealue</span>
            <div className="pill-group filter-chip-group" role="group" aria-label="Aihealue">
              <button
                type="button"
                aria-pressed={topicFilter === 'all'}
                className={`pill-btn pill-btn-compact ${topicFilter === 'all' ? 'active' : ''}`}
                onClick={() => setTopicFilter('all')}
              >
                Kaikki
              </button>
              {data.topics.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  aria-pressed={topicFilter === topic.id}
                  className={`pill-btn pill-btn-compact pill-btn-topic ${topicFilter === topic.id ? 'active' : ''}`}
                  style={{ '--pill-color': topic.color } as React.CSSProperties}
                  onClick={() => setTopicFilter(topic.id)}
                >
                  <span className="dot" style={{ backgroundColor: topic.color }} aria-hidden="true" />
                  <span>{topic.name}</span>
                  <span className="filter-chip-count tabular-nums">
                    {topicTechCounts.get(topic.id) ?? 0}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="field-label">Taitotaso</span>
            <div className="pill-group filter-chip-group" role="group" aria-label="Taitotaso">
              <button
                type="button"
                aria-pressed={proficiencyFilter === 'all'}
                className={`pill-btn pill-btn-compact ${proficiencyFilter === 'all' ? 'active' : ''}`}
                onClick={() => setProficiencyFilter('all')}
              >
                Kaikki
              </button>
              {PROFICIENCY_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={proficiencyFilter === lvl}
                  className={`pill-btn pill-btn-compact ${proficiencyFilter === lvl ? 'active' : ''}`}
                  onClick={() => setProficiencyFilter(lvl)}
                >
                  {PROFICIENCY_LABELS[lvl]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="field-label">Järjestys</span>
            <div className="pill-group filter-chip-group" role="group" aria-label="Järjestys">
              {(
                [
                  { value: 'rusty', label: 'Kauimmin tauolla' },
                  { value: 'most', label: 'Eniten treenattu' },
                  { value: 'proficiency', label: 'Taitotaso' },
                  { value: 'name', label: 'Nimi A–Ö' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={sortBy === opt.value}
                  className={`pill-btn pill-btn-compact ${sortBy === opt.value ? 'active' : ''}`}
                  onClick={() => setSortBy(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="tech-drawer-manage-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm full-width"
              onClick={() => {
                setFilterDrawerOpen(false);
                setManageTopicsOpen(true);
              }}
            >
              <Layers size={14} />
              Hallitse aihealueita ({data.topics.length})
            </button>
          </div>
        </div>

        <div className="quicklog-sheet-footer">
          <div className="inline-row row-between">
            {hasActiveFilters ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                <X size={14} />
                Tyhjennä
              </button>
            ) : (
              <span className="muted-note tabular-nums">
                {filteredStats.length} / {data.techniques.length} tekniikkaa
              </span>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setFilterDrawerOpen(false)}
            >
              Valmis
            </button>
          </div>
        </div>
      </Modal>

      {addTechMounted && (
        <Suspense fallback={null}>
          <AddTechniqueModal
            open={addTechOpen}
            topics={data.topics}
            defaultTopicId={defaultAddTopicId}
            initialStance={activeStance}
            onClose={() => setAddTechOpen(false)}
            onAfterClose={() => setAddTechMounted(false)}
            onAdd={handleAddTechnique}
          />
        </Suspense>
      )}

      {manageTopicsMounted && (
        <Suspense fallback={null}>
          <ManageTopicsModal
            open={manageTopicsOpen}
            topics={data.topics}
            topicTechCounts={topicTechCounts}
            onClose={() => setManageTopicsOpen(false)}
            onAfterClose={() => setManageTopicsMounted(false)}
            onAddTopic={addTopic}
            onUpdateTopic={updateTopic}
            onRequestDeleteTopic={openDeleteTopicDialog}
          />
        </Suspense>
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
            <CustomSelect
              id="reassign-topic-select"
              sheetTitle="Tekniikoiden käsittely"
              value={reassignTopicId}
              onChange={setReassignTopicId}
              options={[
                ...topicDeleteImpact.alternatives.map((alt) => ({
                  value: alt.id,
                  label: `Siirrä tekniikat aiheeseen: ${alt.name}`,
                  colorDot: alt.color,
                })),
                {
                  value: '',
                  label: `Poista myös kaikki ${topicDeleteImpact.techCount} tekniikkaa`,
                  tone: 'danger' as const,
                },
              ]}
            />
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

      {detailTechnique && (
        <Suspense fallback={null}>
          <TechniqueDetailModal
            technique={detailTechnique}
            open={Boolean(detailTechId)}
            initialStance={
              renderedDetailTechId
                ? (stanceOverrides[renderedDetailTechId] ?? activeStance)
                : activeStance
            }
            onClose={handleCloseTechDetail}
            onAfterClose={() => setRenderedDetailTechId(null)}
            onSelectTechnique={(nextId) => setDetailTechId(nextId)}
            onDelete={handleRequestDeleteTech}
          />
        </Suspense>
      )}
    </div>
  );
};
export default TechniquesView;
