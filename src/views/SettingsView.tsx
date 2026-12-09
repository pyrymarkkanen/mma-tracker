import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';
import { AppData, WeeklyGoalMode } from '../types/training';
import { toISODate } from '../utils/analytics';
import { DEFAULT_SESSION_DURATION, DEFAULT_SESSION_RPE } from '../utils/preferences';
import { exportAppDataJson, exportSessionsCsv, importAppDataJson } from '../utils/storage';

interface SettingsViewProps {
  onOpenAuth: () => void;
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

export const SettingsView: React.FC<SettingsViewProps> = ({ onOpenAuth }) => {
  const { user, isConfigured, signOut } = useAuth();
  const {
    data,
    preferences,
    updatePreferences,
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

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    jsonText: string;
    preview: AppData;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaultDuration = preferences.defaultDurationMinutes ?? DEFAULT_SESSION_DURATION;
  const defaultRpe = preferences.defaultRpe ?? DEFAULT_SESSION_RPE;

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
    const json = exportAppDataJson(data, preferences);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reflexion-varmuuskopio-${toISODate(new Date())}.json`;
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
    a.download = `reflexion-treenit-${toISODate(new Date())}.csv`;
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

  return (
    <div className="stack-md">
      <div className="page-header page-header-tight">
        <div>
          <h1 className="page-title">Asetukset</h1>
          <p className="page-subtitle">Synkronointi, harjoitusoletukset ja datan hallinta</p>
        </div>
      </div>

      {/* Cloud Sync Card */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Cloud size={18} color="var(--info)" />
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
          <p className="card-subtitle modal-subtitle-reset">
            Paikallinen tallennus — treenit ja tekniikat säilyvät tässä selaimessa. Voit ottaa
            varmuuskopion JSON-tiedostona alta.
          </p>
        ) : !user ? (
          <div className="stack-sm">
            <div className="inline-row">
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
                <LogIn size={15} />
                Kirjaudu / Luo tili
              </button>
              <span className="muted-note">
                Nykyiset paikalliset treenit yhdistetään tilillesi kirjautuessa.
              </span>
            </div>
            {lastSyncedUserId && (
              <p className="card-subtitle modal-subtitle-reset">
                Huomio: tämä laite on ollut aiemmin yhdistettynä pilvitiliin. Toiselle tilille
                kirjautuminen korvaa paikallisen välimuistin kyseisen tilin tiedoilla.
              </p>
            )}
          </div>
        ) : (
          <div className="stack-sm">
            <div className="inline-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void syncNow({ forceFull: true })}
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
                <span className="muted-note">
                  Viimeksi synkronoitu: {formatSyncTimestamp(lastSyncedAt)}
                </span>
              )}
            </div>
            {hasPendingChanges && syncStatus !== 'syncing' && (
              <div className="text-warn">Paikallisia muutoksia odottaa synkronointia pilveen.</div>
            )}
            {syncStatus === 'offline' && (
              <div className="sync-offline-note">
                <CloudOff size={14} />
                <span>
                  Ei verkkoyhteyttä — muutokset tallennetaan paikallisesti ja synkronoidaan heti
                  yhteyden palattua.
                </span>
              </div>
            )}
            {syncError && (
              <div className="auth-alert auth-alert-error sync-error-banner" role="alert">
                <span>{syncError}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void syncNow({ forceFull: true })}
                >
                  Yritä uudelleen
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Training Preferences & Local Summary Card */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <SlidersHorizontal size={18} color="var(--accent)" />
              Harjoitusasetukset &amp; tiedot
            </h2>
            <p className="card-subtitle">Viikkotavoite ja uuden kirjauksen oletusarvot</p>
          </div>
        </div>

        <div className="cards-grid-2">
          <div>
            <label className="field-label" htmlFor="settings-goal-mode">
              Viikkotavoite
            </label>
            <div className="inline-row">
              <select
                id="settings-goal-mode"
                className="select goal-mode-select"
                value={preferences.weeklyGoalMode}
                onChange={(e) =>
                  updatePreferences({ weeklyGoalMode: e.target.value as WeeklyGoalMode })
                }
              >
                <option value="sessions">Treenit / vko</option>
                <option value="minutes">Minuutit / vko</option>
              </select>
              <input
                type="number"
                inputMode="numeric"
                aria-label="Viikkotavoitteen arvo"
                className="input tabular-nums goal-value-input"
                min={preferences.weeklyGoalMode === 'sessions' ? 1 : 15}
                max={preferences.weeklyGoalMode === 'sessions' ? 21 : 2400}
                value={
                  preferences.weeklyGoalMode === 'sessions'
                    ? preferences.weeklyGoalSessions
                    : preferences.weeklyGoalMinutes
                }
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  if (preferences.weeklyGoalMode === 'sessions') {
                    updatePreferences({ weeklyGoalSessions: Math.max(1, Math.min(21, val)) });
                  } else {
                    updatePreferences({ weeklyGoalMinutes: Math.max(15, Math.min(2400, val)) });
                  }
                }}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="settings-default-duration">
              Uuden treenin oletuskesto &amp; RPE
            </label>
            <div className="inline-row">
              <select
                id="settings-default-duration"
                className="select flex-1"
                value={defaultDuration}
                onChange={(e) => updatePreferences({ defaultDurationMinutes: Number(e.target.value) })}
              >
                {[30, 45, 60, 75, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
              <select
                aria-label="Uuden treenin oletus-RPE"
                className="select flex-1"
                value={defaultRpe}
                onChange={(e) => updatePreferences({ defaultRpe: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                  <option key={val} value={val}>
                    RPE {val}/10
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="settings-summary-pills tabular-nums">
          <span className="badge">{data.sessions.length} treeniä</span>
          <span className="badge">{data.techniques.length} tekniikkaa</span>
          <span className="badge">{data.topics.length} aihealuetta</span>
          <span className="badge">{preferences.templates.length} treenipohjaa</span>
        </div>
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
            className="sr-only-file-input"
            aria-hidden="true"
            tabIndex={-1}
            onChange={handleImportFile}
          />
        </div>
      </div>

      {/* Danger Zone Card */}
      <div className="card danger-zone-card">
        <div className="card-header">
          <div>
            <h2 className="card-title danger-zone-title">
              <AlertTriangle size={17} color="var(--accent)" />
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
            className={`btn btn-sm ${data.sessions.length > 0 ? 'btn-danger' : 'btn-secondary'}`}
            onClick={() => setConfirmDemoOpen(true)}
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
        <div className="stack-xs">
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
              <div className="import-mode-title">Yhdistä nykyisiin (suositeltu)</div>
              <div className="import-mode-desc">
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
              <div className="import-mode-title import-mode-title-danger">Korvaa kaikki</div>
              <div className="import-mode-desc">
                Poistaa nykyiset treenit (
                {importDiffSummary ? `${importDiffSummary.removedSessionsOnReplace} treeniä` : 'kaikki'}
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

export default SettingsView;
