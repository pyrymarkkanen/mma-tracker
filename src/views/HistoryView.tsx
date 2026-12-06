import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  Edit3,
  FileSpreadsheet,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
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
import { groupSessionsByWeek, parseISODate, toISODate } from '../utils/analytics';
import { exportAppDataJson, exportSessionsCsv, importAppDataJson } from '../utils/storage';

interface HistoryViewProps {
  onEditSession: (session: TrainingSession) => void;
  onOpenAuth: () => void;
}

const PAGE_SIZE = 25;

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

export const HistoryView: React.FC<HistoryViewProps> = ({ onEditSession, onOpenAuth }) => {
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
    syncError,
    hasPendingChanges,
    syncNow,
  } = useTraining();

  const [search, setSearch] = useState('');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<SessionType | 'all'>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    jsonText: string;
    preview: AppData;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [search, topicFilter, typeFilter]);

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
  const techMap = useMemo(() => new Map(data.techniques.map((t) => [t.id, t])), [data.techniques]);

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.sessions]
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
          const hay = `${s.notes.toLowerCase()} ${topicNames} ${techNames}`;
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
      );
  }, [data.sessions, search, topicFilter, typeFilter, topicMap, techMap]);

  const visibleSessions = useMemo(
    () => filteredSessions.slice(0, visibleLimit),
    [filteredSessions, visibleLimit]
  );

  const weeklyGroups = useMemo(() => groupSessionsByWeek(visibleSessions), [visibleSessions]);

  const remainingCount = Math.max(0, filteredSessions.length - visibleSessions.length);

  const handleExportJson = () => {
    const json = exportAppDataJson(data);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matlog-varmuuskopio-${toISODate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Varmuuskopio ladattu JSON-tiedostona.');
  };

  const handleExportCsv = () => {
    const csv = exportSessionsCsv(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matlog-treenit-${toISODate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Treenihistoria viety CSV-tiedostona.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const preview = importAppDataJson(text);
      if (data.sessions.length === 0) {
        importData(text, 'replace');
      } else {
        setImportMode('merge');
        setPendingImport({ jsonText: text, preview });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Tuonti epäonnistui.';
      showToast(message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleRequestDemoData = () => {
    if (data.sessions.length > 0) {
      setConfirmDemoOpen(true);
    } else {
      loadDemoData();
    }
  };

  const handleSignOut = async () => {
    if (hasPendingChanges) {
      await syncNow();
    }
    await signOut();
    showToast('Kirjauduttu ulos. Data säilyy paikallisesti.', 'info');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Treenihistoria &amp; Data</h1>
          <p className="page-subtitle">
            {data.sessions.length} kirjattua harjoitusta &bull; selaa, muokkaa tai ota varmuuskopio
          </p>
        </div>
      </div>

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
            Pilvisynkronoinnin ympäristömuuttujia ei ole määritetty. Sovellus toimii normaalisti paikallisella tallennuksella.
          </p>
        ) : !user ? (
          <div className="inline-row">
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
              <LogIn size={15} />
              Kirjaudu / Luo tili
            </button>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Nykyiset paikalliset treenit yhdistetään tiliisi automaattisesti.
            </span>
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
            {syncStatus === 'offline' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#fbbf24' }}>
                <CloudOff size={14} />
                Ei verkkoyhteyttä — muutokset tallennetaan paikallisesti ja synkronoidaan heti yhteyden palattua.
              </div>
            )}
            {syncError && (
              <div className="auth-alert auth-alert-error" style={{ padding: '8px 12px' }}>
                {syncError}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Data Management Card */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Varmuuskopiointi ja datan hallinta</h2>
            <p className="card-subtitle">
              Data tallentuu automaattisesti selaimeesi. Vie JSON varmuuskopioksi tai CSV taulukkolaskentaan.
            </p>
          </div>
        </div>

        <div className="inline-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportJson}>
            <Download size={15} />
            Vie JSON
          </button>

          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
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

          <button type="button" className="btn btn-secondary btn-sm" onClick={handleRequestDemoData}>
            <Sparkles size={15} />
            Lataa esimerkkidata
          </button>

          {!confirmReset ? (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw size={15} />
              Nollaa data
            </button>
          ) : (
            <div className="inline-row">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  resetData();
                  setConfirmReset(false);
                }}
              >
                Vahvista nollaus
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmReset(false)}
              >
                Peruuta
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="inline-row">
          <div style={{ position: 'relative', flex: 1, minWidth: 190 }}>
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
              placeholder="Hae muistiinpanoista, aiheista tai tekniikoista..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select"
            aria-label="Suodata aihealueen mukaan"
            style={{ width: 185 }}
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
            className="select"
            aria-label="Suodata treenityypin mukaan"
            style={{ width: 175 }}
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
      </div>

      {/* Grouped Session List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {weeklyGroups.map((group) => (
          <section key={group.weekStart} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="week-group-header">
              <span>
                <strong>Viikko {group.weekNumber}</strong> ({group.rangeLabel})
              </span>
              <span style={{ color: 'var(--text-secondary)' }}>
                {group.sessions.length} treeniä &bull; {formatDurationShort(group.totalMinutes)}{' '}
                &bull; Kuorma {group.totalLoad}
              </span>
            </div>

            {group.sessions.map((session) => (
              <article key={session.id} className="session-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15, fontFamily: 'var(--font-display)' }}>
                      {formatSessionDate(session.date)}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {session.durationMinutes} min &bull; RPE {session.rpe}/10 &bull; Kuorma{' '}
                      {session.durationMinutes * session.rpe}
                    </div>
                  </div>

                  <div className="inline-row">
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
                      className="btn btn-ghost btn-sm"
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
                        ? ` × ${session.roundDurationMinutes} min`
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
                        <span className="color-dot" style={{ backgroundColor: topic.color }} />
                        {topic.name}
                      </span>
                    );
                  })}
                </div>

                {session.techniqueIds.length > 0 && (
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    <strong>Tekniikat:</strong>{' '}
                    {session.techniqueIds
                      .map((id) => techMap.get(id)?.name)
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                )}

                {session.notes && (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.45 }}>
                    {session.notes}
                  </p>
                )}
              </article>
            ))}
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
            {data.sessions.length === 0
              ? 'Et ole vielä kirjannut yhtään treeniä.'
              : 'Ei hakuehtoja vastaavia treenejä.'}
          </div>
        )}
      </div>

      {/* Confirm Demo Data Overwrite */}
      <ConfirmDialog
        open={confirmDemoOpen}
        title="Korvataanko nykyiset treenit esimerkkidatalla?"
        description={`Sinulla on tällä hetkellä ${data.sessions.length} kirjattua treeniä. Esimerkkidatan lataaminen korvaa kaikki nykyiset treenit, tekniikat ja aiheet (myös pilvisynkronoinnissa).`}
        confirmLabel="Lataa esimerkkidata"
        confirmVariant="danger"
        onConfirm={() => {
          loadDemoData();
          setConfirmDemoOpen(false);
        }}
        onCancel={() => setConfirmDemoOpen(false)}
      />

      {/* Confirm JSON Import Mode */}
      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="Tuo varmuuskopio"
        description={
          pendingImport
            ? `Tiedosto sisältää ${pendingImport.preview.sessions.length} treeniä, ${pendingImport.preview.techniques.length} tekniikkaa ja ${pendingImport.preview.topics.length} aihealuetta. Valitse miten tiedot tuodaan:`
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
          <label className="import-mode-option">
            <input
              type="radio"
              name="import-mode"
              checked={importMode === 'merge'}
              onChange={() => setImportMode('merge')}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>Yhdistä nykyisiin (suositeltu)</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Lisää uudet merkinnät ja päivittää samalla ID:llä olevat; olemassa olevat treenit säilyvät.
              </div>
            </div>
          </label>
          <label className="import-mode-option">
            <input
              type="radio"
              name="import-mode"
              checked={importMode === 'replace'}
              onChange={() => setImportMode('replace')}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#fda4af' }}>Korvaa kaikki</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Poistaa kaikki nykyiset treenit ja korvaa ne tiedoston sisällöllä.
              </div>
            </div>
          </label>
        </div>
      </ConfirmDialog>
    </div>
  );
};
export default HistoryView;
