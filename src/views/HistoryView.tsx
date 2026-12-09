import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Edit3,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';
import {
  SESSION_TYPE_COLORS,
  SESSION_TYPE_LABELS,
  SessionType,
  TrainingSession,
} from '../types/training';
import { diffDays, groupSessionsByWeek, parseISODate, toISODate } from '../utils/analytics';
import type { QuickLogPreselect } from './DashboardView';

interface HistoryViewProps {
  onEditSession: (session: TrainingSession) => void;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onOpenSettings: () => void;
}

const PAGE_SIZE = 25;
const HISTORY_STATE_KEY = 'matlog_history_filters_v1';

interface SavedHistoryState {
  search: string;
  topicFilter: string;
  typeFilter: SessionType | 'all';
  quickRange: 'all' | '30d';
  visibleLimit: number;
}

function loadSavedHistoryState(): SavedHistoryState {
  try {
    const raw = window.sessionStorage.getItem(HISTORY_STATE_KEY);
    if (!raw) {
      return { search: '', topicFilter: 'all', typeFilter: 'all', quickRange: 'all', visibleLimit: PAGE_SIZE };
    }
    const parsed = JSON.parse(raw) as Partial<SavedHistoryState>;
    return {
      search: typeof parsed.search === 'string' ? parsed.search : '',
      topicFilter: typeof parsed.topicFilter === 'string' ? parsed.topicFilter : 'all',
      typeFilter:
        parsed.typeFilter && (parsed.typeFilter === 'all' || parsed.typeFilter in SESSION_TYPE_LABELS)
          ? parsed.typeFilter
          : 'all',
      quickRange: parsed.quickRange === '30d' ? '30d' : 'all',
      visibleLimit:
        typeof parsed.visibleLimit === 'number' && parsed.visibleLimit >= PAGE_SIZE
          ? parsed.visibleLimit
          : PAGE_SIZE,
    };
  } catch {
    return { search: '', topicFilter: 'all', typeFilter: 'all', quickRange: 'all', visibleLimit: PAGE_SIZE };
  }
}

function formatSessionDate(dateStr: string): string {
  return parseISODate(dateStr).toLocaleDateString('fi-FI', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  onEditSession,
  onQuickLog,
  onOpenSettings,
}) => {
  const { user } = useAuth();
  const {
    data,
    deleteSession,
    syncStatus,
    hasPendingChanges,
    syncNow,
  } = useTraining();

  const initialFilters = useMemo(() => loadSavedHistoryState(), []);
  const [search, setSearch] = useState(initialFilters.search);
  const [topicFilter, setTopicFilter] = useState<string>(initialFilters.topicFilter);
  const [typeFilter, setTypeFilter] = useState<SessionType | 'all'>(initialFilters.typeFilter);
  const [quickRange, setQuickRange] = useState<'all' | '30d'>(initialFilters.quickRange);
  const [visibleLimit, setVisibleLimit] = useState(initialFilters.visibleLimit);
  const [expandedSessionIds, setExpandedSessionIds] = useState<Set<string>>(() => new Set());
  const [collapsedWeeks, setCollapsedWeeks] = useState<Set<string>>(() => new Set());

  const toggleSetEntry = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSessionExpanded = (id: string) => toggleSetEntry(setExpandedSessionIds, id);
  const toggleWeekCollapsed = (weekStart: string) => toggleSetEntry(setCollapsedWeeks, weekStart);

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

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    return [...data.sessions]
      .filter((s) => {
        if (topicFilter !== 'all' && !s.topicIds.includes(topicFilter)) return false;
        if (typeFilter !== 'all' && !s.sessionTypes.includes(typeFilter)) return false;
        if (quickRange === '30d') {
          const daysAgo = diffDays(s.date, now);
          if (daysAgo < 0 || daysAgo > 29) return false;
        }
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
          const formattedDate = formatSessionDate(s.date).toLowerCase();
          const hay = `${s.notes.toLowerCase()} ${(s.nextFocus ?? '').toLowerCase()} ${topicNames} ${techNames} ${typeNames} ${s.date} ${formattedDate}`;
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
      );
  }, [data.sessions, search, topicFilter, typeFilter, quickRange, topicMap, techMap]);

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

  const handleRepeatSession = (session: TrainingSession) => {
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
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Historia</h1>
          <p className="page-subtitle">
            {data.sessions.length === 1
              ? '1 harjoitus'
              : `${data.sessions.length} harjoitusta`}
          </p>
        </div>
      </div>

      {user && (syncStatus === 'error' || syncStatus === 'offline' || hasPendingChanges) && (
        <div
          className="card"
          style={{
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 13, color: syncStatus === 'error' ? '#fda4af' : '#fbbf24' }}>
            {syncStatus === 'error'
              ? 'Pilvisynkronoinnissa tapahtui virhe.'
              : syncStatus === 'offline'
                ? 'Offline-tila — muutokset synkronoidaan yhteyden palattua.'
                : 'Paikallisia muutoksia odottaa synkronointia.'}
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
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onOpenSettings}
            >
              Asetukset
            </button>
          </div>
        </div>
      )}

          {/* Filters */}
          <div className="card">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="inline-row">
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
                    placeholder="Hae muistiinpanoista, aiheista, tekniikoista tai päivästä..."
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

                <select
                  className="select filter-select"
                  aria-label="Suodata aihealueen mukaan"
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                >
                  <option value="all">Kaikki aiheet</option>
                  {data.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                <div className="pill-group">
                  {(Object.keys(SESSION_TYPE_LABELS) as SessionType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={typeFilter === type}
                      className={`pill-btn pill-btn-type ${typeFilter === type ? 'active' : ''}`}
                      style={{ '--pill-color': SESSION_TYPE_COLORS[type] } as React.CSSProperties}
                      onClick={() => setTypeFilter((prev) => (prev === type ? 'all' : type))}
                    >
                      {SESSION_TYPE_LABELS[type]}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={quickRange === '30d'}
                    className={`pill-btn ${quickRange === '30d' ? 'active' : ''}`}
                    onClick={() => setQuickRange((prev) => (prev === '30d' ? 'all' : '30d'))}
                  >
                    Viimeiset 30 pv
                  </button>
                </div>

                {hasActiveFilters && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                    <X size={14} />
                    Tyhjennä suodattimet
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Grouped Session List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {weeklyGroups.map((group) => {
              const isWeekCollapsed = collapsedWeeks.has(group.weekStart);

              return (
                <section
                  key={group.weekStart}
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <button
                    type="button"
                    className="week-group-header"
                    aria-expanded={!isWeekCollapsed}
                    onClick={() => toggleWeekCollapsed(group.weekStart)}
                  >
                    <span className="week-group-title">
                      <ChevronDown
                        size={15}
                        className={`week-group-chevron ${isWeekCollapsed ? 'collapsed' : ''}`}
                      />
                      <span>Viikko {group.weekNumber}</span>
                    </span>
                    <span className="week-group-count tabular-nums">
                      {group.sessions.length === 1 ? '1 treeni' : `${group.sessions.length} treeniä`}
                    </span>
                  </button>

                  {!isWeekCollapsed &&
                    group.sessions.map((session) => {
                      const validTechNames = session.techniqueIds
                        .map((id) => techMap.get(id)?.name)
                        .filter((name): name is string => Boolean(name));
                      const isExpanded = expandedSessionIds.has(session.id);

                      return (
                        <article
                          key={session.id}
                          className={`session-item ${isExpanded ? 'expanded' : ''}`}
                          onClick={(e) => {
                            if ((e.target as HTMLElement).closest('button, a')) return;
                            toggleSessionExpanded(session.id);
                          }}
                        >
                          <div className="session-item-header">
                            <button
                              type="button"
                              className="session-item-toggle"
                              aria-expanded={isExpanded}
                              aria-label={`${formatSessionDate(session.date)}, ${session.durationMinutes} min — ${
                                isExpanded ? 'piilota tiedot' : 'näytä tiedot'
                              }`}
                              onClick={() => toggleSessionExpanded(session.id)}
                            >
                              <ChevronDown
                                size={16}
                                className={`session-chevron ${isExpanded ? 'open' : ''}`}
                              />
                              <span className="session-date">{formatSessionDate(session.date)}</span>
                              <span className="session-duration tabular-nums">
                                {session.durationMinutes} min
                              </span>
                            </button>

                            <div className="session-item-actions">
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                aria-label="Kopioi treeni tänään"
                                title="Kirjaa samanlainen treeni tänään"
                                onClick={() => handleRepeatSession(session)}
                              >
                                <Copy size={14} />
                                Kopioi
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                aria-label="Muokkaa treeniä"
                                onClick={() => onEditSession(session)}
                              >
                                <Edit3 size={15} />
                                Muokkaa
                              </button>
                            </div>
                          </div>

                          <div className="inline-row" style={{ gap: 6 }}>
                            {session.sessionTypes.map((st) => (
                              <span
                                key={st}
                                className="badge badge-tinted"
                                style={{ '--pill-color': SESSION_TYPE_COLORS[st] } as React.CSSProperties}
                              >
                                {SESSION_TYPE_LABELS[st]}
                              </span>
                            ))}
                            {session.topicIds.map((tid) => {
                              const topic = topicMap.get(tid);
                              if (!topic) return null;
                              return (
                                <span
                                  key={tid}
                                  className="badge badge-tinted"
                                  style={{ '--pill-color': topic.color } as React.CSSProperties}
                                >
                                  {topic.name}
                                </span>
                              );
                            })}
                          </div>

                          {isExpanded && (
                            <div className="session-item-details">
                              <div className="session-details-metrics tabular-nums">
                                <span className="badge">RPE {session.rpe}/10</span>
                                <span className="badge">
                                  Kuorma {(session.durationMinutes * session.rpe).toLocaleString('fi-FI')}
                                </span>
                                {session.sparringRounds && (
                                  <span
                                    className="badge badge-tinted"
                                    style={{
                                      '--pill-color': SESSION_TYPE_COLORS.sparring,
                                    } as React.CSSProperties}
                                  >
                                    {session.sparringRounds}
                                    {session.roundDurationMinutes
                                      ? ` × ${session.roundDurationMinutes} min sparria`
                                      : ' sparrierää'}
                                  </span>
                                )}
                              </div>

                              {validTechNames.length > 0 && (
                                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                                  <strong style={{ color: 'var(--text-primary)' }}>Tekniikat:</strong>{' '}
                                  {validTechNames.join(', ')}
                                </div>
                              )}

                              {session.notes && <p className="session-notes">{session.notes}</p>}

                              {session.nextFocus && (
                                <div className="session-next-focus">
                                  <strong>Seuraava fokus:</strong> {session.nextFocus}
                                </div>
                              )}

                              <div className="session-details-footer">
                                <button
                                  type="button"
                                  className="btn btn-ghost-danger btn-sm"
                                  aria-label="Poista treeni"
                                  onClick={() => deleteSession(session.id)}
                                >
                                  <Trash2 size={14} />
                                  Poista
                                </button>
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                </section>
              );
            })}

            {remainingCount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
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
                <p style={{ margin: '0 0 14px' }}>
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
    </div>
  );
};
export default HistoryView;
