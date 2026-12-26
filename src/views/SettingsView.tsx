import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudOff,
  Database,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomSelect } from '../components/CustomSelect';
import { MobileHeaderActions } from '../components/MobileHeaderActions';
import { SegmentedControl } from '../components/SegmentedControl';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';
import { AppData, WeeklyGoalMode } from '../types/training';
import { toISODate } from '../utils/analytics';
import { triggerHaptic } from '../utils/haptics';
import { DEFAULT_SESSION_DURATION, DEFAULT_SESSION_RPE } from '../utils/preferences';
import {
  exportAppDataJson,
  exportSessionsCsv,
  importAppDataJson,
  MAX_IMPORT_FILE_BYTES,
} from '../utils/storage';
import { AppTheme, useTheme } from '../utils/theme';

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
  const [theme, setTheme] = useTheme();
  const { user, isConfigured, signOut } = useAuth();
  const {
    data,
    preferences,
    updatePreferences,
    loadDemoData,
    importData,
    resetData,
    clearLocalCache,
    showToast,
    syncStatus,
    lastSyncedAt,
    lastSyncedUserId,
    syncError,
    syncSchemaWarning,
    hasPendingChanges,
    syncNow,
  } = useTraining();

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [signOutDialogMode, setSignOutDialogMode] = useState<'confirm' | 'unsynced' | null>(null);
  const [clearLocalOnSignOut, setClearLocalOnSignOut] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    jsonText: string;
    preview: AppData;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaultDuration = preferences.defaultDurationMinutes ?? DEFAULT_SESSION_DURATION;
  const defaultRpe = preferences.defaultRpe ?? DEFAULT_SESSION_RPE;

  const [goalInput, setGoalInput] = useState<string>(() =>
    String(
      preferences.weeklyGoalMode === 'sessions'
        ? preferences.weeklyGoalSessions
        : preferences.weeklyGoalMinutes
    )
  );

  useEffect(() => {
    setGoalInput(
      String(
        preferences.weeklyGoalMode === 'sessions'
          ? preferences.weeklyGoalSessions
          : preferences.weeklyGoalMinutes
      )
    );
  }, [
    preferences.weeklyGoalMode,
    preferences.weeklyGoalSessions,
    preferences.weeklyGoalMinutes,
  ]);

  const commitGoalInput = () => {
    const isSessions = preferences.weeklyGoalMode === 'sessions';
    const min = isSessions ? 1 : 15;
    const max = isSessions ? 21 : 2400;
    const fallback = isSessions ? preferences.weeklyGoalSessions : preferences.weeklyGoalMinutes;
    const trimmed = goalInput.trim();
    const parsed = Number(trimmed);
    const clamped =
      trimmed !== '' && Number.isFinite(parsed)
        ? Math.max(min, Math.min(max, Math.round(parsed)))
        : fallback;
    setGoalInput(String(clamped));
    if (isSessions) {
      if (clamped !== preferences.weeklyGoalSessions) {
        updatePreferences({ weeklyGoalSessions: clamped });
      }
    } else if (clamped !== preferences.weeklyGoalMinutes) {
      updatePreferences({ weeklyGoalMinutes: clamped });
    }
  };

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
      if (file.size > MAX_IMPORT_FILE_BYTES) {
        throw new Error('Varmuuskopiotiedosto on liian suuri (enintään 5 Mt).');
      }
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

  const performSignOut = async (shouldClearLocal: boolean) => {
    await signOut();
    if (shouldClearLocal) {
      clearLocalCache?.();
      showToast('Kirjauduttu ulos ja paikallinen välimuisti tyhjennetty.', 'info');
    } else {
      showToast('Kirjauduttu ulos. Data säilyy paikallisesti.', 'info');
    }
  };

  const handleConfirmSignOut = async () => {
    const mode = signOutDialogMode;
    const shouldClearLocal = clearLocalOnSignOut;
    setSignOutDialogMode(null);
    if (mode === 'confirm' && hasPendingChanges) {
      setIsSigningOut(true);
      try {
        const synced = await syncNow();
        if (!synced) {
          setSignOutDialogMode('unsynced');
          return;
        }
      } finally {
        setIsSigningOut(false);
      }
    }
    setIsSigningOut(true);
    try {
      await performSignOut(shouldClearLocal);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Uloskirjautuminen epäonnistui.';
      showToast(message, 'error');
    } finally {
      setClearLocalOnSignOut(false);
      setIsSigningOut(false);
    }
  };

  return (
    <div className="page-narrow stack-md">
      <div className="page-header page-header-tight">
        <div>
          <h1 className="page-title">Asetukset</h1>
          <p className="page-subtitle">Synkronointi, ulkoasu, harjoitusoletukset ja datan hallinta</p>
        </div>
        <div className="page-header-actions">
          <MobileHeaderActions hideSettings />
        </div>
      </div>

      {/* Cloud Sync Group */}
      <section className="settings-section" aria-label="Pilvisynkronointi">
        <h2 className="settings-section-label">Pilvisynkronointi</h2>
        <div className="settings-group">
          <div className="settings-row">
            <div className="settings-row-info">
              <div className="settings-row-title-row">
                <div className="settings-row-title">
                  {user ? user.email : 'Pilvitili'}
                </div>
                {user && (
                  <span
                    className={`badge ${
                      syncStatus === 'synced'
                        ? 'badge-success'
                        : syncStatus === 'syncing'
                          ? 'badge-info'
                          : syncStatus === 'error'
                            ? 'badge-danger'
                            : syncStatus === 'offline'
                              ? 'badge-warn'
                              : ''
                    }`}
                  >
                    {syncStatus === 'synced' && 'Synkronoitu'}
                    {syncStatus === 'syncing' && 'Synkronoidaan…'}
                    {syncStatus === 'offline' && 'Offline — jonossa'}
                    {syncStatus === 'error' && 'Synkronointivirhe'}
                    {syncStatus === 'local' && 'Paikallinen'}
                  </span>
                )}
              </div>
              <div className="settings-row-desc">
                {!isConfigured
                  ? 'Paikallinen tallennus — treenit ja tekniikat säilyvät tässä selaimessa.'
                  : user
                    ? lastSyncedAt
                      ? `Viimeksi synkronoitu ${formatSyncTimestamp(lastSyncedAt)}`
                      : 'Tili yhdistetty pilvisynkronointiin.'
                    : 'Synkronoi treenit, tekniikat ja aihealueet turvallisesti laitteiden välillä.'}
              </div>
            </div>

            <div className="settings-row-control">
              {isConfigured && !user && (
                <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
                  <LogIn size={15} />
                  Kirjaudu / Luo tili
                </button>
              )}

              {user && (
                <>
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
                    onClick={() => {
                      setClearLocalOnSignOut(false);
                      setSignOutDialogMode('confirm');
                    }}
                    disabled={isSigningOut}
                  >
                    <LogOut size={15} />
                    Kirjaudu ulos
                  </button>
                </>
              )}
            </div>
          </div>

          {isConfigured && !user && (
            <div className="settings-row">
              <p className="card-subtitle modal-subtitle-reset">
                Nykyiset paikalliset treenit yhdistetään tilillesi kirjautuessa.
                {lastSyncedUserId
                  ? ' Huomio: tämä laite on ollut aiemmin yhdistettynä pilvitiliin — toiselle tilille kirjautuminen korvaa paikallisen välimuistin.'
                  : ''}
              </p>
            </div>
          )}

          {user && hasPendingChanges && syncStatus !== 'syncing' && (
            <div className="settings-row">
              <div className="text-warn">Paikallisia muutoksia odottaa synkronointia pilveen.</div>
            </div>
          )}

          {user && syncStatus === 'offline' && (
            <div className="settings-row">
              <div className="sync-offline-note">
                <CloudOff size={14} />
                <span>
                  Ei verkkoyhteyttä — muutokset tallennetaan paikallisesti ja synkronoidaan heti
                  yhteyden palattua.
                </span>
              </div>
            </div>
          )}

          {user && syncSchemaWarning && (
            <div className="settings-row">
              <div className="text-warn" role="status">
                {syncSchemaWarning}
              </div>
            </div>
          )}

          {user && syncError && (
            <div className="settings-row">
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
            </div>
          )}
        </div>
      </section>

      {/* Appearance Group */}
      <section className="settings-section" aria-label="Ulkoasu">
        <h2 className="settings-section-label">Ulkoasu</h2>
        <div className="settings-group">
          <div className="settings-row">
            <div className="settings-row-info">
              <div className="settings-row-title">Teema</div>
              <div className="settings-row-desc">
                AMOLED käyttää täysin mustaa taustaa OLED-näytöille
              </div>
            </div>
            <div className="settings-row-control">
              <SegmentedControl<AppTheme>
                role="group"
                size="sm"
                ariaLabel="Teema"
                value={theme}
                onChange={(nextTheme) => {
                  triggerHaptic('tap');
                  setTheme(nextTheme);
                }}
                options={[
                  { value: 'default', label: 'Grafiitti' },
                  { value: 'amoled', label: 'AMOLED' },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Training Preferences Group */}
      <section className="settings-section" aria-label="Harjoitusasetukset">
        <h2 className="settings-section-label">Harjoitusasetukset</h2>
        <div className="settings-group">
          <div className="settings-row">
            <div className="settings-row-info">
              <label className="settings-row-title" htmlFor="settings-goal-value">
                Viikkotavoite
              </label>
              <div className="settings-row-desc">Viikkotavoite Tänään-näkymässä</div>
            </div>
            <div className="settings-row-control">
              <SegmentedControl<WeeklyGoalMode>
                role="group"
                size="sm"
                ariaLabel="Viikkotavoitteen yksikkö"
                value={preferences.weeklyGoalMode}
                onChange={(mode) => updatePreferences({ weeklyGoalMode: mode })}
                options={[
                  { value: 'sessions', label: 'Treenit' },
                  { value: 'minutes', label: 'Minuutit' },
                ]}
              />
              <input
                id="settings-goal-value"
                type="number"
                inputMode="numeric"
                aria-label="Viikkotavoitteen arvo"
                className="input tabular-nums goal-value-input"
                min={preferences.weeklyGoalMode === 'sessions' ? 1 : 15}
                max={preferences.weeklyGoalMode === 'sessions' ? 21 : 2400}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                onBlur={commitGoalInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitGoalInput();
                  }
                }}
              />
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label className="settings-row-title" htmlFor="settings-default-duration">
                Oletuskesto
              </label>
              <div className="settings-row-desc">Uuden treenikirjauksen esitäytetty kesto</div>
            </div>
            <div className="settings-row-control">
              <CustomSelect
                id="settings-default-duration"
                variant="compact"
                sheetTitle="Oletuskesto"
                value={String(defaultDuration)}
                onChange={(val) => updatePreferences({ defaultDurationMinutes: Number(val) })}
                options={[30, 45, 60, 75, 90, 120].map((m) => ({
                  value: String(m),
                  label: `${m} min`,
                }))}
              />
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label className="settings-row-title" htmlFor="settings-default-rpe">
                Oletus-RPE
              </label>
              <div className="settings-row-desc">Oletusrasitus uudelle treenikirjaukselle</div>
            </div>
            <div className="settings-row-control">
              <CustomSelect
                id="settings-default-rpe"
                variant="compact"
                ariaLabel="Uuden treenin oletus-RPE"
                sheetTitle="Oletus-RPE"
                value={String(defaultRpe)}
                onChange={(val) => updatePreferences({ defaultRpe: Number(val) })}
                options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => ({
                  value: String(val),
                  label: `RPE ${val}/10`,
                }))}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Saved Data & Backup Group */}
      <section className="settings-section" aria-label="Tallennetut tiedot ja varmuuskopiointi">
        <h2 className="settings-section-label">Tallennetut tiedot &amp; varmuuskopiointi</h2>
        <div className="settings-group">
          <div className="settings-row">
            <div className="settings-summary-pills tabular-nums">
              <span className="badge">{data.sessions.length} treeniä</span>
              <span className="badge">{data.techniques.length} tekniikkaa</span>
              <span className="badge">{data.topics.length} aihealuetta</span>
              <span className="badge">{preferences.templates.length} treenipohjaa</span>
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <div className="settings-row-title">Täysi JSON-varmuuskopio</div>
              <div className="settings-row-desc">
                Sisältää kaikki treenit, tekniikat, aihealueet ja asetukset
              </div>
            </div>
            <div className="settings-row-control">
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportJson}>
                <Download size={15} />
                Vie JSON
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <div className="settings-row-title">Treenihistoria CSV-muodossa</div>
              <div className="settings-row-desc">Taulukkolaskentaan tai ulkoiseen analyysiin</div>
            </div>
            <div className="settings-row-control">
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
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <div className="settings-row-title">Tuo varmuuskopio</div>
              <div className="settings-row-desc">Yhdistä nykyisiin tietoihin tai korvaa kaikki</div>
            </div>
            <div className="settings-row-control">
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
        </div>
      </section>

      {/* Danger Zone Group */}
      <section className="settings-section" aria-label="Vaaravyöhyke">
        <h2 className="settings-section-label settings-section-label-danger">Vaaravyöhyke</h2>
        <div className="settings-group settings-group-danger">
          <div className="settings-row">
            <div className="settings-row-info">
              <div className="settings-row-title">Lataa esimerkkidata</div>
              <div className="settings-row-desc">
                Korvaa nykyiset treenit ja tekniikat esimerkkiharjoituksilla
              </div>
            </div>
            <div className="settings-row-control">
              <button
                type="button"
                className={`btn btn-sm ${data.sessions.length > 0 ? 'btn-danger' : 'btn-secondary'}`}
                onClick={() => setConfirmDemoOpen(true)}
              >
                <Database size={15} strokeWidth={1.6} />
                Lataa esimerkkidata
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <div className="settings-row-title">Nollaa data</div>
              <div className="settings-row-desc">
                Poistaa kaikki kirjatut treenit, omat tekniikat ja aihealueet pysyvästi
              </div>
            </div>
            <div className="settings-row-control">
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
        </div>
      </section>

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

      {/* Confirm Sign Out / Unsynced Changes Warning */}
      <ConfirmDialog
        open={signOutDialogMode !== null}
        title={
          signOutDialogMode === 'unsynced'
            ? 'Synkronoimattomia muutoksia'
            : 'Kirjaudutaanko ulos?'
        }
        description={
          signOutDialogMode === 'unsynced'
            ? 'Viimeisimpiä paikallisia muutoksia ei saatu lähetettyä pilveen (offline tai synkronointivirhe). Tiedot säilyvät tässä selaimessa, mutta eivät vielä näy muilla laitteillasi. Haluatko silti kirjautua ulos?'
            : `Oletko varma, että haluat kirjautua ulos${
                user?.email ? ` tililtä ${user.email}` : ''
              }? Treenitietosi säilyvät paikallisesti tässä selaimessa.${
                hasPendingChanges
                  ? ' Odottavat muutokset pyritään synkronoimaan pilveen ennen uloskirjautumista.'
                  : ''
              }`
        }
        confirmLabel={
          signOutDialogMode === 'unsynced' ? 'Kirjaudu ulos silti' : 'Kirjaudu ulos'
        }
        confirmVariant="danger"
        onConfirm={() => void handleConfirmSignOut()}
        onCancel={() => {
          setClearLocalOnSignOut(false);
          setSignOutDialogMode(null);
        }}
      >
        <label className="import-mode-option">
          <input
            type="checkbox"
            checked={clearLocalOnSignOut}
            onChange={(e) => setClearLocalOnSignOut(e.target.checked)}
          />
          <div>
            <div className="import-mode-title">Tyhjennä paikalliset tiedot tältä laitteelta</div>
            <div className="import-mode-desc">
              Suositeltu yhteiskäyttölaitteella. Pilvitilillä olevat tiedot säilyvät tallessa.
            </div>
          </div>
        </label>
      </ConfirmDialog>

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
