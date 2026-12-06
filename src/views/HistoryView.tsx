import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  LogIn,
  LogOut,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';
import {
  AppData,
  SESSION_TYPE_LABELS,
  SessionType,
  TrainingSession,
} from '../types/training';
import { diffDays, groupSessionsByWeek, parseISODate, toISODate } from '../utils/analytics';
import { exportAppDataJson, exportSessionsCsv, importAppDataJson } from '../utils/storage';
import type { QuickLogPreselect } from './DashboardView';

interface HistoryViewProps {
  initialSubTab?: 'log' | 'sync';
  onEditSession: (session: TrainingSession) => void;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onOpenAuth: () => void;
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

function formatSyncTimestamp(iso: string): string {
  return new Date(iso).toLocaleString('fi-FI', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDurationShort(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  initialSubTab = 'log',
  onEditSession,
  onQuickLog,
  onOpenAuth,
}) => {
  const { user, isConfigured, signOut } = useAuth();
  const {
    data,
    deleteSession,
    loadDemoData,
    importData,
    resetData,
    showToast,
    syncStatus,
    lastSyncedAt,
    lastSyncedUserId,
    syncError,
    hasPendingChanges,
    syncNow,
  } = useTraining();

  const initialFilters = useMemo(() => loadSavedHistoryState(), []);
  const [subTab, setSubTab] = useState<'log' | 'sync'>(initialSubTab);
  const [search, setSearch] = useState(initialFilters.search);
  const [topicFilter, setTopicFilter] = useState<string>(initialFilters.topicFilter);
  const [typeFilter, setTypeFilter] = useState<SessionType | 'all'>(initialFilters.typeFilter);
  const [quickRange, setQuickRange] = useState<'all' | '30d'>(initialFilters.quickRange);
  const [visibleLimit, setVisibleLimit] = useState(initialFilters.visibleLimit);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    jsonText: string;
    preview: AppData;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const filterKeyRef = useRef(`${search}|${topicFilter}|${typeFilter}|${quickRange}`);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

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
          const hay = `${s.notes.toLowerCase()} ${topicNames} ${techNames} ${typeNames} ${s.date} ${formattedDate}`;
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

  const importDiffSummary = useMemo(() => {
    if (!pendingImport) return null;
    const existingSessionIds = new Set(data.sessions.map((s) => s.id));
    const existingTechIds = new Set(data.techniques.map((t) => t.id));
    const existingTopicIds = new Set(data.topics.map((t) => t.id));

    let newSessions = 0;
    let updatedSessions = 0;
    for (const s of pendingImport.preview.sessions) {
      if (existingSessionIds.has(s.id)) updatedSessions += 1;
      else newSessions += 1;
    }
    let newTechniques = 0;
    for (const t of pendingImport.preview.techniques) {
      if (!existingTechIds.has(t.id)) newTechniques += 1;
    }
    let newTopics = 0;
    for (const t of pendingImport.preview.topics) {
      if (!existingTopicIds.has(t.id)) newTopics += 1;
    }

    return {
      newSessions,
      updatedSessions,
      newTechniques,
      newTopics,
      removedSessionsOnReplace: Math.max(0, data.sessions.length - updatedSessions),
    };
  }, [pendingImport, data.sessions, data.techniques, data.topics]);

  const handleExportJson = () => {
    const json = exportAppDataJson(data);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matlog-varmuuskopio-${toISODate(new Date())}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Varmuuskopio ladattu JSON-tiedostona.');
  };

  const handleExportCsv = () => {
    if (data.sessions.length === 0) {
      showToast('Ei kirjattuja treenejä vietäväksi.', 'info');
      return;
    }
    const csv = exportSessionsCsv(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matlog-treenit-${toISODate(new Date())}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Treenihistoria viety CSV-tiedostona.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const preview = importAppDataJson(text);
      setImportMode('merge');
      setPendingImport({ jsonText: text, preview });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Tuonti epäonnistui.';
      showToast(message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleRequestDemoData = () => {
    setConfirmDemoOpen(true);
  };

  const performSignOut = async () => {
    await signOut();
    showToast('Kirjauduttu ulos. Data säilyy paikallisesti.', 'info');
  };

  const handleSignOut = async () => {
    if (hasPendingChanges) {
      const synced = await syncNow();
      if (!synced) {
        setConfirmSignOutOpen(true);
        return;
      }
    }
    await performSignOut();
  };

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
          <h1 className="page-title">Treenihistoria &amp; Data</h1>
          <p className="page-subtitle">
            {data.sessions.length === 1
              ? '1 kirjattu harjoitus'
              : `${data.sessions.length} kirjattua harjoitusta`}{' '}
            &bull; selaa, muokkaa tai hallitse varmuuskopioita
          </p>
        </div>

        <div className="segmented-control" role="group" aria-label="Historianäkymän osio">
          <button
            type="button"
            aria-pressed={subTab === 'log'}
            className={`segmented-btn ${subTab === 'log' ? 'active' : ''}`}
            onClick={() => setSubTab('log')}
          >
            Treeniloki ({data.sessions.length})
          </button>
          <button
            type="button"
            aria-pressed={subTab === 'sync'}
            className={`segmented-btn ${subTab === 'sync' ? 'active' : ''}`}
            onClick={() => setSubTab('sync')}
          >
            Synkronointi &amp; Data
          </button>
        </div>
      </div>

      {subTab === 'log' ? (
        <>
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
                  onClick={() => setSubTab('sync')}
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

                <select
                  className="select filter-select"
                  aria-label="Suodata treenityypin mukaan"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as SessionType | 'all')}
                >
                  <option value="all">Kaikki tyypit</option>
                  {(Object.keys(SESSION_TYPE_LABELS) as SessionType[]).map((type) => (
                    <option key={type} value={type}>
                      {SESSION_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                <div className="pill-group">
                  <button
                    type="button"
                    className={`pill-btn ${typeFilter === 'sparring' ? 'active' : ''}`}
                    onClick={() =>
                      setTypeFilter((prev) => (prev === 'sparring' ? 'all' : 'sparring'))
                    }
                  >
                    Vain sparrit
                  </button>
                  <button
                    type="button"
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {weeklyGroups.map((group) => (
              <section
                key={group.weekStart}
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div className="week-group-header">
                  <span>
                    <strong>Viikko {group.weekNumber}</strong> ({group.rangeLabel})
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }} className="tabular-nums">
                    {group.sessions.length === 1 ? '1 treeni' : `${group.sessions.length} treeniä`}{' '}
                    &bull; {formatDurationShort(group.totalMinutes)} &bull; Kuorma{' '}
                    {group.totalLoad.toLocaleString('fi-FI')}
                  </span>
                </div>

                {group.sessions.map((session) => {
                  const validTechNames = session.techniqueIds
                    .map((id) => techMap.get(id)?.name)
                    .filter((name): name is string => Boolean(name));

                  return (
                    <article key={session.id} className="session-item">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 15,
                              fontFamily: 'var(--font-display)',
                            }}
                          >
                            {formatSessionDate(session.date)}
                          </div>
                          <div
                            style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}
                            className="tabular-nums"
                          >
                            {session.durationMinutes} min &bull; RPE {session.rpe}/10 &bull; Kuorma{' '}
                            {(session.durationMinutes * session.rpe).toLocaleString('fi-FI')}
                          </div>
                        </div>

                        <div className="inline-row">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label="Toista treeni tänään"
                            title="Kirjaa samanlainen treeni tänään"
                            onClick={() => handleRepeatSession(session)}
                          >
                            <Copy size={14} />
                            Toista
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
                          <button
                            type="button"
                            className="btn btn-ghost-danger btn-sm"
                            aria-label="Poista treeni"
                            onClick={() => deleteSession(session.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      <div className="inline-row">
                        {session.sparringRounds && (
                          <span className="badge badge-warn">
                            {session.sparringRounds}
                            {session.roundDurationMinutes
                              ? ` × ${session.roundDurationMinutes} min sparria`
                              : ' sparrierää'}
                          </span>
                        )}
                        {session.sessionTypes.map((st) => (
                          <span key={st} className="badge badge-accent">
                            {SESSION_TYPE_LABELS[st]}
                          </span>
                        ))}
                        {session.topicIds.map((tid) => {
                          const topic = topicMap.get(tid);
                          if (!topic) return null;
                          return (
                            <span key={tid} className="badge">
                              <span
                                className="color-dot"
                                style={{ backgroundColor: topic.color }}
                              />
                              {topic.name}
                            </span>
                          );
                        })}
                      </div>

                      {validTechNames.length > 0 && (
                        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                          <strong>Tekniikat:</strong> {validTechNames.join(', ')}
                        </div>
                      )}

                      {session.notes && <p className="session-notes">{session.notes}</p>}
                    </article>
                  );
                })}
              </section>
            ))}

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
        </>
      ) : (
        <>
          {/* Cloud Sync Card */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Cloud size={18} color="#38bdf8" />
                  Pilvisynkronointi
                </h2>
                <p className="card-subtitle">
                  {user
                    ? `Kirjautunut: ${user.email}`
                    : 'Synkronoi treenit, tekniikat ja aihealueet turvallisesti laitteiden välillä.'}
                </p>
              </div>
              {user && (
                <span
                  className={`badge ${
                    syncStatus === 'synced'
                      ? 'badge-success'
                      : syncStatus === 'syncing'
                        ? 'badge-info'
                        : syncStatus === 'error'
                          ? 'badge-accent'
                          : syncStatus === 'offline'
                            ? 'badge-warn'
                            : ''
                  }`}
                >
                  {syncStatus === 'synced' && 'Synkronoitu'}
                  {syncStatus === 'syncing' && 'Synkronoidaan…'}
                  {syncStatus === 'offline' && 'Offline — muutokset jonossa'}
                  {syncStatus === 'error' && 'Synkronointivirhe'}
                  {syncStatus === 'local' && 'Paikallinen'}
                </span>
              )}
            </div>

            {!isConfigured ? (
              <p className="card-subtitle" style={{ margin: 0 }}>
                Paikallinen tallennus — treenit ja tekniikat säilyvät tässä selaimessa. Voit ottaa
                varmuuskopion JSON-tiedostona alta.
              </p>
            ) : !user ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="inline-row">
                  <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
                    <LogIn size={15} />
                    Kirjaudu / Luo tili
                  </button>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Nykyiset paikalliset treenit yhdistetään tilillesi kirjautuessa.
                  </span>
                </div>
                {lastSyncedUserId && (
                  <p className="card-subtitle" style={{ margin: 0 }}>
                    Huomio: tämä laite on ollut aiemmin yhdistettynä pilvitiliin. Toiselle tilille
                    kirjautuminen korvaa paikallisen välimuistin kyseisen tilin tiedoilla.
                  </p>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="inline-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void syncNow()}
                    disabled={syncStatus === 'syncing'}
                  >
                    <RefreshCw size={15} className={syncStatus === 'syncing' ? 'spin' : ''} />
                    {syncStatus === 'syncing' ? 'Synkronoidaan…' : 'Synkronoi nyt'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void handleSignOut()}
                  >
                    <LogOut size={15} />
                    Kirjaudu ulos
                  </button>
                  {lastSyncedAt && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Viimeksi synkronoitu: {formatSyncTimestamp(lastSyncedAt)}
                    </span>
                  )}
                </div>
                {hasPendingChanges && syncStatus !== 'syncing' && (
                  <div style={{ fontSize: 12, color: '#fbbf24' }}>
                    Paikallisia muutoksia odottaa synkronointia pilveen.
                  </div>
                )}
                {syncStatus === 'offline' && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      color: '#fbbf24',
                    }}
                  >
                    <CloudOff size={14} />
                    Ei verkkoyhteyttä — muutokset tallennetaan paikallisesti ja synkronoidaan heti
                    yhteyden palattua.
                  </div>
                )}
                {syncError && (
                  <div
                    className="auth-alert auth-alert-error"
                    role="alert"
                    style={{
                      padding: '8px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>{syncError}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void syncNow()}
                    >
                      Yritä uudelleen
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Backup & Import Card */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Varmuuskopiointi &amp; vienti</h2>
                <p className="card-subtitle">
                  Data tallentuu automaattisesti selaimeesi. Vie JSON varmuuskopioksi tai CSV
                  taulukkolaskentaan.
                </p>
              </div>
            </div>

            <div className="inline-row">
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportJson}>
                <Download size={15} />
                Vie JSON
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExportCsv}
                disabled={data.sessions.length === 0}
                title={
                  data.sessions.length === 0
                    ? 'Ei kirjattuja treenejä vietäväksi'
                    : 'Vie treenihistoria CSV-tiedostona'
                }
              >
                <FileSpreadsheet size={15} />
                Vie CSV
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} />
                Tuo JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={handleImportFile}
              />
            </div>
          </div>

          {/* Danger Zone Card */}
          <div className="card danger-zone-card">
            <div className="card-header">
              <div>
                <h2 className="card-title" style={{ color: '#fda4af' }}>
                  <AlertTriangle size={17} color="#f43f5e" />
                  Vaaravyöhyke
                </h2>
                <p className="card-subtitle">
                  Nämä toiminnot korvaavat tai poistavat nykyiset treenisi, omat tekniikkasi ja
                  aihealueesi.
                </p>
              </div>
            </div>

            <div className="inline-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleRequestDemoData}
              >
                <Sparkles size={15} />
                Lataa esimerkkidata
              </button>

              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmResetOpen(true)}
              >
                <RotateCcw size={15} />
                Nollaa data
              </button>
            </div>
          </div>
        </>
      )}

      {/* Confirm Demo Data Overwrite */}
      <ConfirmDialog
        open={confirmDemoOpen}
        title="Korvataanko nykyiset tiedot esimerkkidatalla?"
        description={`Sinulla on tällä hetkellä ${data.sessions.length} kirjattua treeniä, ${data.techniques.length} tekniikkaa ja ${data.topics.length} aihealuetta. Esimerkkidatan lataaminen korvaa kaikki nykyiset treenit, omat tekniikat ja aiheet${user ? ' (myös pilvisynkronoinnissa)' : ''}.`}
        confirmLabel="Lataa esimerkkidata"
        confirmVariant="danger"
        onConfirm={() => {
          loadDemoData();
          setConfirmDemoOpen(false);
        }}
        onCancel={() => setConfirmDemoOpen(false)}
      />

      {/* Confirm Full Data Reset */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="Nollataanko kaikki treenitiedot?"
        description={`Kaikki ${data.sessions.length} kirjattua treeniä sekä omat tekniikat ja aihealueet poistetaan ja sovellus palautetaan oletuspohjaan${user ? '. Poistot synkronoidaan myös pilvitilillesi.' : '.'}`}
        confirmLabel="Nollaa kaikki tiedot"
        confirmVariant="danger"
        onConfirm={() => {
          resetData();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* Confirm Sign Out With Unsynced Changes */}
      <ConfirmDialog
        open={confirmSignOutOpen}
        title="Synkronoimattomia muutoksia"
        description="Viimeisimpiä paikallisia muutoksia ei saatu lähetettyä pilveen (offline tai synkronointivirhe). Tiedot säilyvät tässä selaimessa, mutta eivät vielä näy muilla laitteillasi. Haluatko silti kirjautua ulos?"
        confirmLabel="Kirjaudu ulos silti"
        confirmVariant="danger"
        onConfirm={() => {
          setConfirmSignOutOpen(false);
          void performSignOut();
        }}
        onCancel={() => setConfirmSignOutOpen(false)}
      />

      {/* Confirm JSON Import Mode */}
      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="Tuo varmuuskopio"
        description={
          pendingImport && importDiffSummary
            ? `Tiedosto sisältää ${pendingImport.preview.sessions.length} treeniä (${importDiffSummary.newSessions} uutta, ${importDiffSummary.updatedSessions} päivittyvää), ${pendingImport.preview.techniques.length} tekniikkaa (+${importDiffSummary.newTechniques} uutta) ja ${pendingImport.preview.topics.length} aihealuetta (+${importDiffSummary.newTopics} uutta). Valitse tuontitapa:`
            : ''
        }
        confirmLabel={importMode === 'merge' ? 'Yhdistä nykyisiin' : 'Korvaa kaikki'}
        confirmVariant={importMode === 'merge' ? 'primary' : 'danger'}
        onConfirm={() => {
          if (pendingImport) {
            importData(pendingImport.jsonText, importMode);
            setPendingImport(null);
          }
        }}
        onCancel={() => setPendingImport(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label
            className={`import-mode-option ${importMode === 'merge' ? 'import-mode-option-active' : ''}`}
          >
            <input
              type="radio"
              name="import-mode"
              checked={importMode === 'merge'}
              onChange={() => setImportMode('merge')}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>Yhdistä nykyisiin (suositeltu)</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Lisää uudet merkinnät ja päivittää samalla ID:llä olevat; olemassa olevat treenit,
                aiheet ja tekniikat säilyvät.
              </div>
            </div>
          </label>
          <label
            className={`import-mode-option ${importMode === 'replace' ? 'import-mode-option-active import-mode-option-danger' : ''}`}
          >
            <input
              type="radio"
              name="import-mode"
              checked={importMode === 'replace'}
              onChange={() => setImportMode('replace')}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#fda4af' }}>Korvaa kaikki</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Poistaa nykyiset treenit (
                {importDiffSummary ? `${importDiffSummary.removedSessionsOnReplace} kpl` : 'kaikki'}
                ), omat aiheet ja tekniikat ja korvaa ne tiedostolla
                {user ? ' myös pilvisynkronoinnissa.' : '.'}
              </div>
            </div>
          </label>
        </div>
      </ConfirmDialog>
    </div>
  );
};
export default HistoryView;
