import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  CloudOff,
  PlusCircle,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { MobileHeaderActions } from '../components/MobileHeaderActions';
import { Modal } from '../components/Modal';
import { SegmentedControl } from '../components/SegmentedControl';
import { SessionCard } from '../components/SessionCard';
import { SmoothCollapse } from '../components/SmoothCollapse';
import { useAuth } from '../context/AuthContext';
import { useGymWorkoutState } from '../context/GymWorkoutContext';
import {
  useSyncStatus,
  useTrainingActions,
  useTrainingData,
} from '../context/TrainingContext';
import { useTabDirection } from '../hooks/useTabDirection';
import {
  QuickLogPreselect,
  SESSION_TYPE_LABELS,
  SessionType,
  TrainingSession,
} from '../types/training';
import {
  addDays,
  filterSessionsByRange,
  formatDurationHours,
  formatFiDate,
  groupSessionsByWeek,
  parseISODate,
  toISODate,
} from '../utils/analytics';
import { isGymSession, isMmaSession } from '../utils/gymAnalytics';
import { shouldSkipMotion } from '../utils/motion';
import { compareSessionsDesc } from '../utils/sessionIndex';

interface HistoryViewProps {
  onEditSession: (session: TrainingSession) => void;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onOpenSettings: () => void;
  onOpenExerciseDetail: (exerciseId: string, sourceEl?: HTMLElement | null) => void;
}

type HistoryQuickRange = 'all' | '30d' | '90d';
type HistoryCategory = 'all' | 'mma' | 'strength';

const PAGE_SIZE = 25;
const HISTORY_STATE_KEY = 'reflexion_history_filters_v1';

interface SavedHistoryState {
  search: string;
  topicFilter: string;
  typeFilter: SessionType | 'all';
  quickRange: HistoryQuickRange;
  categoryFilter: HistoryCategory;
  visibleLimit: number;
}

function loadSavedHistoryState(): SavedHistoryState {
  try {
    const raw = window.sessionStorage.getItem(HISTORY_STATE_KEY);
    if (!raw) {
      return {
        search: '',
        topicFilter: 'all',
        typeFilter: 'all',
        quickRange: 'all',
        categoryFilter: 'all',
        visibleLimit: PAGE_SIZE,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedHistoryState>;
    const quickRange: HistoryQuickRange =
      parsed.quickRange === '30d' || parsed.quickRange === '90d' ? parsed.quickRange : 'all';
    const categoryFilter: HistoryCategory =
      parsed.categoryFilter === 'mma' || parsed.categoryFilter === 'strength'
        ? parsed.categoryFilter
        : 'all';
    return {
      search: typeof parsed.search === 'string' ? parsed.search : '',
      topicFilter: typeof parsed.topicFilter === 'string' ? parsed.topicFilter : 'all',
      typeFilter:
        parsed.typeFilter && (parsed.typeFilter === 'all' || parsed.typeFilter in SESSION_TYPE_LABELS)
          ? parsed.typeFilter
          : 'all',
      quickRange,
      categoryFilter,
      visibleLimit:
        typeof parsed.visibleLimit === 'number' && parsed.visibleLimit >= PAGE_SIZE
          ? parsed.visibleLimit
          : PAGE_SIZE,
    };
  } catch {
    return {
      search: '',
      topicFilter: 'all',
      typeFilter: 'all',
      quickRange: 'all',
      categoryFilter: 'all',
      visibleLimit: PAGE_SIZE,
    };
  }
}

function formatSearchDate(dateStr: string): string {
  return formatFiDate(dateStr, true);
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  onEditSession,
  onQuickLog,
  onOpenSettings,
  onOpenExerciseDetail,
}) => {
  const { user } = useAuth();
  const { data, topicMap, techMap } = useTrainingData();
  const { deleteSession } = useTrainingActions();
  const { syncStatus, hasPendingChanges, syncNow } = useSyncStatus();
  const { activeWorkout, startCopyFromSession } = useGymWorkoutState();

  const initialFilters = useMemo(() => loadSavedHistoryState(), []);
  const [search, setSearch] = useState(initialFilters.search);
  const deferredSearch = useDeferredValue(search);
  const [topicFilter, setTopicFilter] = useState<string>(initialFilters.topicFilter);
  const [typeFilter, setTypeFilter] = useState<SessionType | 'all'>(initialFilters.typeFilter);
  const [quickRange, setQuickRange] = useState<HistoryQuickRange>(initialFilters.quickRange);
  const [categoryFilter, setCategoryFilter] = useState<HistoryCategory>(
    initialFilters.categoryFilter
  );
  const categoryDir = useTabDirection(categoryFilter, ['all', 'mma', 'strength'] as const);
  const [visibleLimit, setVisibleLimit] = useState(initialFilters.visibleLimit);
  const [topicDrawerOpen, setTopicDrawerOpen] = useState(false);
  const [expandedSessionIds, setExpandedSessionIds] = useState<Set<string>>(() => new Set());
  const [collapsedWeeks, setCollapsedWeeks] = useState<Set<string>>(() => new Set());
  const [exitingSessionIds, setExitingSessionIds] = useState<Set<string>>(() => new Set());
  const [pendingGymCopySession, setPendingGymCopySession] = useState<TrainingSession | null>(null);
  const deleteTimersRef = useRef<Map<string, number>>(new Map());
  const deleteSessionRef = useRef(deleteSession);
  deleteSessionRef.current = deleteSession;

  useEffect(() => {
    const timers = deleteTimersRef.current;
    return () => {
      const pendingIds = Array.from(timers.keys());
      timers.forEach((tid) => window.clearTimeout(tid));
      timers.clear();
      for (const id of pendingIds) {
        deleteSessionRef.current(id);
      }
    };
  }, []);

  const toggleRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const [todayKey, setTodayKey] = useState(() => toISODate(new Date()));
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const next = toISODate(new Date());
        setTodayKey((prev) => (prev === next ? prev : next));
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);
  const todayStr = todayKey;
  const yesterdayStr = useMemo(() => toISODate(addDays(parseISODate(todayKey), -1)), [todayKey]);
  const currentYear = useMemo(() => parseISODate(todayKey).getFullYear(), [todayKey]);

  const toggleSetEntry = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSessionExpanded = useCallback(
    (id: string) => toggleSetEntry(setExpandedSessionIds, id),
    []
  );
  const toggleWeekCollapsed = useCallback(
    (weekStart: string) => toggleSetEntry(setCollapsedWeeks, weekStart),
    []
  );

  const filterKeyRef = useRef(`${search}|${topicFilter}|${typeFilter}|${quickRange}|${categoryFilter}`);

  useEffect(() => {
    const nextKey = `${search}|${topicFilter}|${typeFilter}|${quickRange}|${categoryFilter}`;
    if (filterKeyRef.current !== nextKey) {
      filterKeyRef.current = nextKey;
      setVisibleLimit(PAGE_SIZE);
    }
  }, [search, topicFilter, typeFilter, quickRange, categoryFilter]);

  useEffect(() => {
    const tid = window.setTimeout(() => {
      try {
        const payload: SavedHistoryState = {
          search,
          topicFilter,
          typeFilter,
          quickRange,
          categoryFilter,
          visibleLimit,
        };
        window.sessionStorage.setItem(HISTORY_STATE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage errors
      }
    }, 200);
    return () => window.clearTimeout(tid);
  }, [search, topicFilter, typeFilter, quickRange, categoryFilter, visibleLimit]);

  const effectiveTopicFilter =
    topicFilter !== 'all' && topicMap.has(topicFilter) ? topicFilter : 'all';

  useEffect(() => {
    if (topicFilter !== 'all' && !topicMap.has(topicFilter)) {
      setTopicFilter('all');
    }
  }, [topicFilter, topicMap]);

  const hasActiveFilters =
    search.trim() !== '' ||
    effectiveTopicFilter !== 'all' ||
    typeFilter !== 'all' ||
    quickRange !== 'all' ||
    categoryFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setTopicFilter('all');
    setTypeFilter('all');
    setQuickRange('all');
    setCategoryFilter('all');
    setVisibleLimit(PAGE_SIZE);
  };

  const dateLabelCache = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data.sessions) {
      if (!map.has(s.date)) {
        map.set(s.date, formatSearchDate(s.date).toLowerCase());
      }
    }
    return map;
  }, [data.sessions]);

  const registerToggleRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    if (el) toggleRefs.current.set(id, el);
    else toggleRefs.current.delete(id);
  }, []);

  const searchHaystackMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data.sessions) {
      const topicNames = s.topicIds
        .map((id) => topicMap.get(id)?.name ?? '')
        .join(' ')
        .toLowerCase();
      const techNames = s.techniqueIds
        .map((id) => techMap.get(id)?.name ?? '')
        .join(' ')
        .toLowerCase();
      const typeNames = s.sessionTypes
        .map((st) => SESSION_TYPE_LABELS[st] ?? '')
        .join(' ')
        .toLowerCase();
      const gymText = s.gymWorkout
        ? `${s.gymWorkout.name} ${s.gymWorkout.exercises.map((ex) => ex.exerciseName).join(' ')}`.toLowerCase()
        : '';
      const formattedDate = dateLabelCache.get(s.date) ?? '';
      map.set(
        s.id,
        `${s.notes.toLowerCase()} ${(s.nextFocus ?? '').toLowerCase()} ${topicNames} ${techNames} ${typeNames} ${gymText} ${s.date} ${formattedDate}`
      );
    }
    return map;
  }, [data.sessions, topicMap, techMap, dateLabelCache]);

  const filteredSessions = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const ranged = filterSessionsByRange(data.sessions, quickRange, parseISODate(todayKey));
    return ranged
      .filter((s) => {
        if (categoryFilter === 'mma' && !isMmaSession(s)) return false;
        if (categoryFilter === 'strength' && !isGymSession(s)) return false;
        if (effectiveTopicFilter !== 'all' && !s.topicIds.includes(effectiveTopicFilter)) return false;
        if (typeFilter !== 'all' && !s.sessionTypes.includes(typeFilter)) return false;
        if (q) {
          const hay = searchHaystackMap.get(s.id) ?? '';
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(compareSessionsDesc);
  }, [
    data.sessions,
    deferredSearch,
    todayKey,
    effectiveTopicFilter,
    typeFilter,
    quickRange,
    categoryFilter,
    searchHaystackMap,
  ]);

  const allWeeklyGroups = useMemo(
    () => groupSessionsByWeek(filteredSessions),
    [filteredSessions]
  );

  const { weeklyGroups, visibleSessionCount } = useMemo(() => {
    const groups: typeof allWeeklyGroups = [];
    let count = 0;
    for (const group of allWeeklyGroups) {
      if (groups.length > 0 && count >= visibleLimit) break;
      groups.push(group);
      count += group.sessions.length;
    }
    return { weeklyGroups: groups, visibleSessionCount: count };
  }, [allWeeklyGroups, visibleLimit]);

  const remainingCount = Math.max(0, filteredSessions.length - visibleSessionCount);

  const visibleOrderIds = useMemo(
    () =>
      weeklyGroups.flatMap((g) =>
        collapsedWeeks.has(g.weekStart) ? [] : g.sessions.map((s) => s.id)
      ),
    [weeklyGroups, collapsedWeeks]
  );

  const handleRepeatSession = useCallback(
    (session: TrainingSession) => {
      if (isGymSession(session) && session.gymWorkout) {
        if (activeWorkout) {
          setPendingGymCopySession(session);
          return;
        }
        startCopyFromSession(session);
        return;
      }
      onQuickLog({
        date: toISODate(new Date()),
        durationMinutes: session.durationMinutes,
        rpe: session.rpe,
        sessionTypes: session.sessionTypes,
        topicIds: session.topicIds,
        techniqueIds: session.techniqueIds,
        sparringRounds: session.sparringRounds,
        roundDurationMinutes: session.roundDurationMinutes,
      });
    },
    [activeWorkout, onQuickLog, startCopyFromSession]
  );

  const handleDeleteSession = useCallback(
    (sessionId: string) => {
      const performDelete = () => {
        const idx = visibleOrderIds.indexOf(sessionId);
        const nextTargetId =
          idx !== -1 ? visibleOrderIds[idx + 1] ?? visibleOrderIds[idx - 1] ?? null : null;

        deleteSession(sessionId);

        requestAnimationFrame(() => {
          if (nextTargetId && toggleRefs.current.get(nextTargetId)) {
            toggleRefs.current.get(nextTargetId)?.focus();
          } else {
            document.getElementById('main-content')?.focus();
          }
        });
      };

      if (shouldSkipMotion()) {
        performDelete();
        return;
      }

      if (deleteTimersRef.current.has(sessionId)) return;
      setExitingSessionIds((prev) => new Set(prev).add(sessionId));
      const tid = window.setTimeout(() => {
        deleteTimersRef.current.delete(sessionId);
        performDelete();
        setExitingSessionIds((prev) => {
          const next = new Set(prev);
          next.delete(sessionId);
          return next;
        });
      }, 200);
      deleteTimersRef.current.set(sessionId, tid);
    },
    [visibleOrderIds, deleteSession]
  );

  const sessionCountLabel = hasActiveFilters
    ? `${filteredSessions.length} / ${data.sessions.length} treeniä`
    : data.sessions.length === 1
      ? '1 treeni'
      : `${data.sessions.length} treeniä`;

  const selectedTopicName =
    effectiveTopicFilter !== 'all' ? topicMap.get(effectiveTopicFilter)?.name : null;

  return (
    <div className="page-narrow stack-md">
      <div className="page-header page-header-tight">
        <div>
          <h1 className="page-title">Historia</h1>
          <p className="page-subtitle tabular-nums">{sessionCountLabel}</p>
        </div>

        <div className="page-header-actions">
          <SegmentedControl<HistoryQuickRange>
            role="group"
            ariaLabel="Aikaväli"
            size="sm"
            layoutGroupId="history-range-tab"
            value={quickRange}
            onChange={setQuickRange}
            options={[
              { value: 'all', label: 'Kaikki' },
              { value: '30d', label: '30 pv' },
              { value: '90d', label: '90 pv' },
            ]}
          />
          <MobileHeaderActions />
        </div>
      </div>

      {user && (syncStatus === 'error' || syncStatus === 'offline' || hasPendingChanges) && (
        <div
          role="status"
          className={`card sync-banner ${
            syncStatus === 'error' ? 'sync-banner--error' : 'sync-banner--warn'
          }`}
        >
          <span className="sync-banner-text">
            {syncStatus === 'error' ? <AlertCircle size={15} /> : <CloudOff size={15} />}
            <span>
              {syncStatus === 'error'
                ? 'Pilvisynkronoinnissa tapahtui virhe.'
                : syncStatus === 'offline'
                  ? 'Offline-tila. Muutokset synkronoidaan yhteyden palattua.'
                  : 'Paikallisia muutoksia odottaa synkronointia.'}
            </span>
          </span>
          <div className="inline-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void syncNow()}
              disabled={syncStatus === 'syncing'}
            >
              <RefreshCw size={14} className={syncStatus === 'syncing' ? 'spin' : ''} />
              Synkronoi
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
              Asetukset
            </button>
          </div>
        </div>
      )}

      {/* Consolidated Category Switcher + Search + Topic Drawer Trigger + Single Horizontal Chip Row */}
      <div className="history-filter-bar">
        <div className="history-category-row">
          <SegmentedControl<HistoryCategory>
            role="tablist"
            ariaLabel="Treenikategoria"
            size="sm"
            layoutGroupId="history-category-tab"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              { value: 'all', label: 'Kaikki' },
              { value: 'mma', label: 'Laji' },
              { value: 'strength', label: 'Voima' },
            ]}
          />
        </div>

        <div className="mono-filter-controls">
          <div className="input-clear-wrap flex-1 min-w-0">
            <Search size={15} className="input-search-icon" />
            <input
              type="text"
              className="input input-has-search-icon"
              aria-label="Hae treeneistä"
              placeholder="Hae treeneistä"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="input-clear-btn"
                aria-label="Tyhjennä haku"
                onClick={() => setSearch('')}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <button
            type="button"
            className={`btn btn-secondary btn-sm tech-filter-drawer-btn ${
              topicFilter !== 'all' ? 'has-filters' : ''
            }`}
            aria-label={
              selectedTopicName
                ? `Suodata aihealueen mukaan (${selectedTopicName})`
                : 'Suodata aihealueen mukaan'
            }
            aria-expanded={topicDrawerOpen}
            onClick={() => setTopicDrawerOpen(true)}
          >
            <SlidersHorizontal size={14} />
            {selectedTopicName && <span className="history-topic-chip-label">{selectedTopicName}</span>}
            {topicFilter !== 'all' && <span className="filter-dot-indicator" aria-hidden="true" />}
          </button>

          {hasActiveFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
              <X size={14} />
              Tyhjennä
            </button>
          )}
        </div>

        <div className="mono-filter-pills" role="group" aria-label="Suodata treenityypin mukaan">
          <button
            type="button"
            aria-label="Kaikki treenityypit"
            aria-pressed={typeFilter === 'all'}
            className={`mono-filter-pill ${typeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setTypeFilter('all')}
          >
            Kaikki
          </button>
          {(Object.keys(SESSION_TYPE_LABELS) as SessionType[]).map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={typeFilter === type}
              className={`mono-filter-pill ${typeFilter === type ? 'active' : ''}`}
              onClick={() => setTypeFilter((prev) => (prev === type ? 'all' : type))}
            >
              {SESSION_TYPE_LABELS[type]}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Session List */}
      <div
        key={categoryFilter}
        className={`stack-lg tab-panel-slide ${
          categoryDir !== 'none' ? `is-dir-${categoryDir}` : ''
        }`}
      >
        {weeklyGroups.map((group) => {
          const isWeekCollapsed = collapsedWeeks.has(group.weekStart);
          const groupYear = parseISODate(group.weekStart).getFullYear();
          const yearSuffix = groupYear !== currentYear ? ` ${groupYear}` : '';

          return (
            <section key={group.weekStart} className="stack-sm history-week-section">
              <button
                type="button"
                className="week-group-mono"
                aria-expanded={!isWeekCollapsed}
                onClick={() => toggleWeekCollapsed(group.weekStart)}
              >
                <span className="week-group-mono-title">
                  <ChevronDown
                    size={15}
                    className={`week-group-chevron ${isWeekCollapsed ? 'collapsed' : ''}`}
                  />
                  <span className="week-group-mono-code tabular-nums">VKO {group.weekNumber}</span>
                  <span className="week-group-mono-range">
                    &middot; {group.rangeLabel}
                    {yearSuffix}
                  </span>
                </span>
                <span className="week-group-mono-summary">
                  {group.sessions.length === 1 ? '1 treeni' : `${group.sessions.length} treeniä`} &middot;{' '}
                  {formatDurationHours(group.totalMinutes)} &middot; Kuorma{' '}
                  {group.totalLoad.toLocaleString('fi-FI')}
                </span>
              </button>

              <SmoothCollapse open={!isWeekCollapsed}>
                <div className="timeline-list-mono">
                  {group.sessions.map((session, sIdx) => (
                    <SessionCard
                      key={session.id}
                      session={session}
                      topicMap={topicMap}
                      techMap={techMap}
                      isExpanded={expandedSessionIds.has(session.id)}
                      isExiting={exitingSessionIds.has(session.id)}
                      staggerIndex={sIdx}
                      todayStr={todayStr}
                      yesterdayStr={yesterdayStr}
                      currentYear={currentYear}
                      onRegisterToggleRef={registerToggleRef}
                      onToggleExpand={toggleSessionExpanded}
                      onRepeat={handleRepeatSession}
                      onEdit={onEditSession}
                      onDelete={handleDeleteSession}
                      onOpenExerciseDetail={onOpenExerciseDetail}
                    />
                  ))}
                </div>
              </SmoothCollapse>
            </section>
          );
        })}

        {remainingCount > 0 && (
          <div className="center-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
            >
              Näytä lisää treenejä ({remainingCount} jäljellä)
            </button>
          </div>
        )}

        {filteredSessions.length === 0 && (
          <div className="card empty-state">
            <p className="empty-state-text">
              {data.sessions.length === 0
                ? 'Et ole vielä kirjannut yhtään treeniä.'
                : 'Ei hakuehtoja vastaavia treenejä.'}
            </p>
            {data.sessions.length === 0 ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onQuickLog()}>
                <PlusCircle size={15} />
                Kirjaa ensimmäinen treeni
              </button>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                <X size={14} />
                Tyhjennä suodattimet
              </button>
            )}
          </div>
        )}
      </div>

      {/* Topic Filter Bottom Sheet */}
      <Modal
        open={topicDrawerOpen}
        onClose={() => setTopicDrawerOpen(false)}
        labelledBy="history-topic-sheet-title"
        backdropClassName="modal-backdrop-sheet"
        cardClassName="modal-card-sheet"
      >
        <div className="quicklog-sheet-header">
          <div className="sheet-drag-handle" aria-hidden="true" />
          <div className="quicklog-sheet-header-row">
            <h2 id="history-topic-sheet-title" className="quicklog-sheet-title">
              Suodata aihealueella
            </h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setTopicDrawerOpen(false)}
              aria-label="Sulje aihealuesuodatin"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="quicklog-sheet-body">
          <div className="modal-list-group">
            <button
              type="button"
              className={`modal-list-row-btn ${topicFilter === 'all' ? 'is-selected' : ''}`}
              onClick={() => {
                setTopicFilter('all');
                setTopicDrawerOpen(false);
              }}
            >
              <span className="modal-list-row-title">Kaikki aihealueet</span>
              {topicFilter === 'all' && <Check size={15} />}
            </button>
            {data.topics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className={`modal-list-row-btn ${topicFilter === topic.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setTopicFilter(topic.id);
                  setTopicDrawerOpen(false);
                }}
              >
                <span className="modal-list-row-title">{topic.name}</span>
                {topicFilter === topic.id && <Check size={15} />}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingGymCopySession)}
        title="Hylätäänkö keskeneräinen salitreeni?"
        description="Sinulla on käynnissä oleva salitreeni. Uuden salitreenin kopioiminen korvaa nykyisen keskeneräisen treenin."
        confirmLabel="Korvaa treeni"
        cancelLabel="Peruuta"
        confirmVariant="danger"
        onCancel={() => setPendingGymCopySession(null)}
        onConfirm={() => {
          const target = pendingGymCopySession;
          setPendingGymCopySession(null);
          if (target) {
            startCopyFromSession(target);
          }
        }}
      />
    </div>
  );
};
export default HistoryView;
