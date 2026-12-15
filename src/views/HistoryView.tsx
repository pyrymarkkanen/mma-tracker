import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { MobileHeaderActions } from '../components/MobileHeaderActions';
import { Modal } from '../components/Modal';
import { SegmentedControl } from '../components/SegmentedControl';
import { SessionCard } from '../components/SessionCard';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';
import {
  QuickLogPreselect,
  SESSION_TYPE_LABELS,
  SessionType,
  TrainingSession,
} from '../types/training';
import {
  addDays,
  calculateKpis,
  filterSessionsByRange,
  formatDecimalFi,
  formatDurationHours,
  getSparringStats,
  groupSessionsByWeek,
  parseISODate,
  toISODate,
} from '../utils/analytics';

interface HistoryViewProps {
  onEditSession: (session: TrainingSession) => void;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onOpenSettings: () => void;
}

type HistoryQuickRange = 'all' | '30d' | '90d';

const PAGE_SIZE = 25;
const HISTORY_STATE_KEY = 'reflexion_history_filters_v1';

interface SavedHistoryState {
  search: string;
  topicFilter: string;
  typeFilter: SessionType | 'all';
  quickRange: HistoryQuickRange;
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
        visibleLimit: PAGE_SIZE,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedHistoryState>;
    const quickRange: HistoryQuickRange =
      parsed.quickRange === '30d' || parsed.quickRange === '90d' ? parsed.quickRange : 'all';
    return {
      search: typeof parsed.search === 'string' ? parsed.search : '',
      topicFilter: typeof parsed.topicFilter === 'string' ? parsed.topicFilter : 'all',
      typeFilter:
        parsed.typeFilter && (parsed.typeFilter === 'all' || parsed.typeFilter in SESSION_TYPE_LABELS)
          ? parsed.typeFilter
          : 'all',
      quickRange,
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
      visibleLimit: PAGE_SIZE,
    };
  }
}

function formatSearchDate(dateStr: string): string {
  return parseISODate(dateStr).toLocaleDateString('fi-FI', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
}

function getAvgRpeDescriptor(avgRpe: number): string {
  if (avgRpe <= 0) return 'Ei arvioita';
  if (avgRpe < 4.5) return 'Kevyt';
  if (avgRpe < 6.5) return 'Kohtalainen';
  if (avgRpe < 8.0) return 'Reipas';
  if (avgRpe < 9.0) return 'Kova';
  return 'Maksimaalinen';
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  onEditSession,
  onQuickLog,
  onOpenSettings,
}) => {
  const { user } = useAuth();
  const { data, deleteSession, syncStatus, hasPendingChanges, syncNow } = useTraining();

  const initialFilters = useMemo(() => loadSavedHistoryState(), []);
  const [search, setSearch] = useState(initialFilters.search);
  const [topicFilter, setTopicFilter] = useState<string>(initialFilters.topicFilter);
  const [typeFilter, setTypeFilter] = useState<SessionType | 'all'>(initialFilters.typeFilter);
  const [quickRange, setQuickRange] = useState<HistoryQuickRange>(initialFilters.quickRange);
  const [visibleLimit, setVisibleLimit] = useState(initialFilters.visibleLimit);
  const [topicDrawerOpen, setTopicDrawerOpen] = useState(false);
  const [expandedSessionIds, setExpandedSessionIds] = useState<Set<string>>(() => new Set());
  const [collapsedWeeks, setCollapsedWeeks] = useState<Set<string>>(() => new Set());

  const toggleRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const todayStr = useMemo(() => toISODate(new Date()), []);
  const yesterdayStr = useMemo(() => toISODate(addDays(new Date(), -1)), []);
  const currentYear = useMemo(() => new Date().getFullYear(), []);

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

  const filterKeyRef = useRef(`${search}|${topicFilter}|${typeFilter}|${quickRange}`);

  useEffect(() => {
    const nextKey = `${search}|${topicFilter}|${typeFilter}|${quickRange}`;
    if (filterKeyRef.current !== nextKey) {
      filterKeyRef.current = nextKey;
      setVisibleLimit(PAGE_SIZE);
    }
  }, [search, topicFilter, typeFilter, quickRange]);

  useEffect(() => {
    try {
      const payload: SavedHistoryState = {
        search,
        topicFilter,
        typeFilter,
        quickRange,
        visibleLimit,
      };
      window.sessionStorage.setItem(HISTORY_STATE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [search, topicFilter, typeFilter, quickRange, visibleLimit]);

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
  const techMap = useMemo(() => new Map(data.techniques.map((t) => [t.id, t])), [data.techniques]);

  const hasActiveFilters =
    search.trim() !== '' || topicFilter !== 'all' || typeFilter !== 'all' || quickRange !== 'all';

  const clearFilters = () => {
    setSearch('');
    setTopicFilter('all');
    setTypeFilter('all');
    setQuickRange('all');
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

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const ranged = filterSessionsByRange(data.sessions, quickRange, new Date());
    return ranged
      .filter((s) => {
        if (topicFilter !== 'all' && !s.topicIds.includes(topicFilter)) return false;
        if (typeFilter !== 'all' && !s.sessionTypes.includes(typeFilter)) return false;
        if (q) {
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
          const formattedDate = dateLabelCache.get(s.date) ?? '';
          const hay = `${s.notes.toLowerCase()} ${(s.nextFocus ?? '').toLowerCase()} ${topicNames} ${techNames} ${typeNames} ${s.date} ${formattedDate}`;
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
      );
  }, [data.sessions, search, topicFilter, typeFilter, quickRange, topicMap, techMap, dateLabelCache]);

  const historyKpis = useMemo(
    () => calculateKpis(filteredSessions, data.sessions),
    [filteredSessions, data.sessions]
  );

  const sparringStats = useMemo(() => getSparringStats(filteredSessions), [filteredSessions]);

  const avgDuration =
    historyKpis.sessionCount > 0
      ? Math.round(historyKpis.totalMinutes / historyKpis.sessionCount)
      : 0;
  const avgLoad =
    historyKpis.sessionCount > 0
      ? Math.round(historyKpis.totalLoad / historyKpis.sessionCount)
      : 0;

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
    [onQuickLog]
  );

  const handleDeleteSession = useCallback(
    (sessionId: string) => {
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
    },
    [visibleOrderIds, deleteSession]
  );

  const eyebrowLabel = hasActiveFilters
    ? `LOKI · ${filteredSessions.length} / ${data.sessions.length} TREENIÄ`
    : data.sessions.length === 1
      ? 'LOKI · 1 TREENI'
      : `LOKI · ${data.sessions.length} TREENIÄ`;

  const selectedTopicName = topicFilter !== 'all' ? topicMap.get(topicFilter)?.name : null;

  return (
    <div className="page-narrow stack-md">
      <div className="page-header page-header-tight">
        <div>
          <div className="home-date-eyebrow">{eyebrowLabel}</div>
          <h1 className="page-title">Historia</h1>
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
                  ? 'Offline-tila — muutokset synkronoidaan yhteyden palattua.'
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

      {/* Tightened 2x2 / 4x1 Metric Grid (no faint decorative corner icons) */}
      <section className="card telemetry-strip" aria-label="Historian tunnusluvut">
        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Treenit</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{historyKpis.sessionCount}</div>
          </div>
          <div className="telemetry-cell-sub">
            {sparringStats.totalRounds > 0
              ? `${sparringStats.totalRounds} sparrierää`
              : hasActiveFilters
                ? 'Suodatettu näkymä'
                : 'Koko historia'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Treeniaika</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              {historyKpis.totalMinutes > 0
                ? formatDurationHours(historyKpis.totalMinutes)
                : '0 min'}
            </div>
          </div>
          <div className="telemetry-cell-sub">
            {avgDuration > 0 ? `ka. ${avgDuration} min / treeni` : 'Ei treenejä'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Kuorma</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              {historyKpis.totalLoad.toLocaleString('fi-FI')}
            </div>
          </div>
          <div className="telemetry-cell-sub">
            {avgLoad > 0 ? `ka. ${avgLoad.toLocaleString('fi-FI')} / treeni` : 'Kesto × RPE'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Keskim. RPE</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              {historyKpis.avgRpe > 0 ? formatDecimalFi(historyKpis.avgRpe, 1) : '—'}
            </div>
          </div>
          <div className="telemetry-cell-sub">{getAvgRpeDescriptor(historyKpis.avgRpe)}</div>
        </div>
      </section>

      {/* Consolidated Search + Topic Drawer Trigger + Single Horizontal Chip Row */}
      <div className="history-filter-bar">
        <div className="mono-filter-controls">
          <div className="input-clear-wrap flex-1 min-w-0">
            <Search size={15} className="input-search-icon" />
            <input
              type="text"
              className="input input-has-search-icon"
              aria-label="Hae treeneistä"
              placeholder="Hae muistiinpanoista, aiheista, tekniikoista..."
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
      <div className="stack-lg">
        {weeklyGroups.map((group) => {
          const isWeekCollapsed = collapsedWeeks.has(group.weekStart);
          const groupYear = parseISODate(group.weekStart).getFullYear();
          const yearSuffix = groupYear !== currentYear ? ` ${groupYear}` : '';

          return (
            <section key={group.weekStart} className="stack-sm">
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

              {!isWeekCollapsed && (
                <div className="timeline-list-mono">
                  {group.sessions.map((session) => (
                    <SessionCard
                      key={session.id}
                      session={session}
                      topicMap={topicMap}
                      techMap={techMap}
                      isExpanded={expandedSessionIds.has(session.id)}
                      todayStr={todayStr}
                      yesterdayStr={yesterdayStr}
                      currentYear={currentYear}
                      toggleBtnRef={(el) => {
                        if (el) toggleRefs.current.set(session.id, el);
                        else toggleRefs.current.delete(session.id);
                      }}
                      onToggleExpand={toggleSessionExpanded}
                      onRepeat={handleRepeatSession}
                      onEdit={onEditSession}
                      onDelete={handleDeleteSession}
                    />
                  ))}
                </div>
              )}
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
    </div>
  );
};
export default HistoryView;
