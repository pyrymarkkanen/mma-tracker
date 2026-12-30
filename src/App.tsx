import React, { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Layout, NavTab } from './components/Layout';
import { Modal } from './components/Modal';
import { WorkoutTypePickerModal } from './components/gym/WorkoutTypePickerModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GymWorkoutProvider, useGymWorkoutState } from './context/GymWorkoutContext';
import { TimerProvider } from './context/TimerContext';
import { TrainingProvider } from './context/TrainingContext';
import { useTabDirection } from './hooks/useTabDirection';
import { QuickLogPreselect, TrainingSession } from './types/training';
import { isGymSession } from './utils/gymAnalytics';
import { closeSharedDetailTransition, openSharedDetailTransition, runViewTransition } from './utils/motion';

const DashboardView = lazy(() => import('./views/DashboardView'));
const QuickLogView = lazy(() => import('./views/QuickLogView'));
const LibraryView = lazy(() => import('./views/LibraryView'));
const TimerView = lazy(() => import('./views/TimerView'));
const HistoryView = lazy(() => import('./views/HistoryView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const GymWorkoutOverlay = lazy(() =>
  import('./components/gym/GymWorkoutOverlay').then((m) => ({ default: m.GymWorkoutOverlay }))
);
const ExerciseDetailModal = lazy(() =>
  import('./components/gym/ExerciseDetailModal').then((m) => ({ default: m.ExerciseDetailModal }))
);
const GymStartSheet = lazy(() =>
  import('./components/gym/GymStartSheet').then((m) => ({ default: m.GymStartSheet }))
);

type HomeSubView = 'today' | 'trends';

const HOME_SUBVIEW_KEY = 'reflexion_home_subview_v1';
const VALID_TABS = new Set<NavTab>(['today', 'library', 'timer', 'history', 'settings']);
const TAB_ORDER: readonly NavTab[] = ['today', 'library', 'timer', 'history', 'settings'];

const TAB_TITLES: Record<NavTab, string> = {
  today: 'Tänään — Reflexion',
  library: 'Kirjasto — Reflexion',
  timer: 'Eräajastin — Reflexion',
  history: 'Treenihistoria — Reflexion',
  settings: 'Asetukset — Reflexion',
};

const ViewSkeleton: React.FC = () => (
  <div className="view-skeleton" aria-busy="true" aria-label="Ladataan näkymää">
    <div className="skeleton-header" />
    <div className="skeleton-card skeleton-card-brief" />
    <div className="kpi-grid">
      <div className="skeleton-card" />
      <div className="skeleton-card" />
      <div className="skeleton-card" />
      <div className="skeleton-card" />
    </div>
    <div className="skeleton-card skeleton-card-tall" />
  </div>
);

interface ErrorBoundaryState {
  hasError: boolean;
}

interface ViewErrorBoundaryProps {
  children: React.ReactNode;
  onDismiss?: () => void;
  asModal?: boolean;
}

class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  private handleDismiss = () => {
    this.setState({ hasError: false });
    this.props.onDismiss?.();
  };

  render() {
    if (this.state.hasError) {
      const content = (
        <div className={this.props.asModal ? 'empty-state' : 'card empty-state'} role="alert">
          <p
            id={this.props.asModal ? 'error-boundary-modal-title' : undefined}
            className="error-boundary-title"
          >
            Jokin meni pieleen näkymää ladattaessa.
          </p>
          <p className="error-boundary-desc">
            Treenitietosi ovat tallessa. Lataa sovellus uudelleen tai vaihda näkymää jatkaaksesi.
          </p>
          <div className="inline-row">
            {this.props.onDismiss && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={this.handleDismiss}
              >
                Sulje
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => window.location.reload()}
            >
              Lataa uudelleen
            </button>
          </div>
        </div>
      );

      if (this.props.asModal) {
        return (
          <Modal
            open
            onClose={this.handleDismiss}
            labelledBy="error-boundary-modal-title"
            cardClassName="modal-card-compact"
          >
            {content}
          </Modal>
        );
      }

      return content;
    }
    return this.props.children;
  }
}

function readSavedHomeSubView(): HomeSubView {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage.getItem(HOME_SUBVIEW_KEY) === 'trends') {
      return 'trends';
    }
  } catch {
    // Ignore storage errors
  }
  return 'today';
}

function saveHomeSubView(subView: HomeSubView): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(HOME_SUBVIEW_KEY, subView);
    }
  } catch {
    // Ignore storage errors
  }
}

interface ParsedRoute {
  tab: NavTab;
  subView?: HomeSubView;
  quickLog: boolean;
}

function parseRouteFromHash(currentTab: NavTab = 'today'): ParsedRoute {
  if (typeof window === 'undefined') {
    return { tab: 'today', subView: 'today', quickLog: false };
  }
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw || raw === 'dashboard') {
    return { tab: 'today', subView: readSavedHomeSubView(), quickLog: false };
  }
  if (raw === 'today') {
    return { tab: 'today', subView: 'today', quickLog: false };
  }
  if (raw === 'trends') {
    return { tab: 'today', subView: 'trends', quickLog: false };
  }
  if (raw === 'log') {
    return { tab: currentTab, quickLog: true };
  }
  if (raw === 'techniques') {
    return { tab: 'library', quickLog: false };
  }
  if (VALID_TABS.has(raw as NavTab)) {
    return { tab: raw as NavTab, quickLog: false };
  }
  return { tab: 'today', subView: readSavedHomeSubView(), quickLog: false };
}

function hashForTab(tab: NavTab, subView: HomeSubView): string {
  if (tab === 'today' && subView === 'trends') return '#trends';
  return `#${tab}`;
}

const AppContent: React.FC = () => {
  const { isPasswordRecovery } = useAuth();
  const {
    activeWorkout,
    displayMode,
    expand: expandGymWorkout,
    minimize: minimizeGymWorkout,
    startEditSession,
  } = useGymWorkoutState();
  const [initialRoute] = useState<ParsedRoute>(() => parseRouteFromHash('today'));
  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute.tab);
  const [homeSubView, setHomeSubView] = useState<HomeSubView>(
    () => initialRoute.subView ?? readSavedHomeSubView()
  );
  const [quickLogOpen, setQuickLogOpen] = useState<boolean>(initialRoute.quickLog);
  const [quickLogMounted, setQuickLogMounted] = useState<boolean>(initialRoute.quickLog);
  const [quickLogSessionKey, setQuickLogSessionKey] = useState(0);
  const [editingSession, setEditingSession] = useState<TrainingSession | null>(null);
  const [preselect, setPreselect] = useState<QuickLogPreselect | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMounted, setAuthModalMounted] = useState(false);
  const [workoutTypePickerOpen, setWorkoutTypePickerOpen] = useState(false);
  const [gymStartSheetOpen, setGymStartSheetOpen] = useState(false);
  const [gymStartSheetMounted, setGymStartSheetMounted] = useState(false);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [renderedExerciseId, setRenderedExerciseId] = useState<string | null>(null);
  const [pendingGymEditSession, setPendingGymEditSession] = useState<TrainingSession | null>(null);

  const tabDir = useTabDirection(activeTab, TAB_ORDER);

  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;
  const quickLogBeforeCloseRef = useRef<(() => boolean) | null>(null);
  const quickLogOpenRef = useRef(quickLogOpen);
  quickLogOpenRef.current = quickLogOpen;
  const pushedLogHashRef = useRef(false);

  useEffect(() => {
    if (quickLogOpen) setQuickLogMounted(true);
  }, [quickLogOpen]);

  useEffect(() => {
    if (selectedExerciseId) setRenderedExerciseId(selectedExerciseId);
  }, [selectedExerciseId]);

  useEffect(() => {
    if (authModalOpen) setAuthModalMounted(true);
  }, [authModalOpen]);

  useEffect(() => {
    if (gymStartSheetOpen) setGymStartSheetMounted(true);
  }, [gymStartSheetOpen]);

  // Idle-prefetch adjacent view chunks after first paint (skipped in jsdom / Data Saver mode)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (/jsdom/i.test(navigator.userAgent ?? '')) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;

    const prefetch = () => {
      void import('./views/QuickLogView');
      void import('./components/dashboard/TrendsPanel');
      void import('./views/TimerView');
      void import('./views/HistoryView');
      void import('./views/LibraryView');
      void import('./components/gym/ExerciseDetailModal');
      void import('./components/TechniqueDetailModal');
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(prefetch, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const tid = window.setTimeout(prefetch, 1500);
    return () => window.clearTimeout(tid);
  }, []);

  useEffect(() => {
    if (isPasswordRecovery) {
      setAuthModalMounted(true);
      setAuthModalOpen(true);
    }
  }, [isPasswordRecovery]);

  useEffect(() => {
    saveHomeSubView(homeSubView);
  }, [homeSubView]);

  useEffect(() => {
    const handleHashChange = () => {
      const raw = window.location.hash.replace(/^#\/?/, '').trim();
      if (raw === 'main-content') {
        return;
      }
      const next = parseRouteFromHash(activeTabRef.current);
      if (quickLogOpenRef.current && !next.quickLog && quickLogBeforeCloseRef.current) {
        if (!quickLogBeforeCloseRef.current()) {
          window.history.pushState(null, '', '#log');
          return;
        }
      }
      setActiveTab(next.tab);
      if (next.subView !== undefined) {
        setHomeSubView(next.subView);
      }
      setQuickLogOpen(next.quickLog);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (quickLogOpen) {
        document.title = editingSession ? 'Muokkaa treeniä — Reflexion' : 'Kirjaa treeni — Reflexion';
      } else if (activeTab === 'today' && homeSubView === 'trends') {
        document.title = 'Trendit — Reflexion';
      } else {
        document.title = TAB_TITLES[activeTab];
      }
    }
  }, [activeTab, homeSubView, quickLogOpen, editingSession]);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      if (!/jsdom/i.test(navigator.userAgent ?? '')) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    }
  }, [activeTab]);

  const setHashSilentlyIfNeeded = (nextHash: string) => {
    if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  const handleTabChange = (tab: NavTab) => {
    if (
      quickLogOpen &&
      quickLogBeforeCloseRef.current &&
      !quickLogBeforeCloseRef.current()
    ) {
      return;
    }
    setQuickLogOpen(false);
    pushedLogHashRef.current = false;
    setActiveTab(tab);
    setHashSilentlyIfNeeded(hashForTab(tab, homeSubView));
  };

  const handleOpenQuickLog = (opts?: QuickLogPreselect) => {
    setEditingSession(null);
    setPreselect(opts ?? null);
    setQuickLogSessionKey((k) => k + 1);
    setQuickLogMounted(true);
    setQuickLogOpen(true);
    if (typeof window !== 'undefined' && window.location.hash !== '#log') {
      pushedLogHashRef.current = true;
    }
    setHashSilentlyIfNeeded('#log');
  };

  const handleEditSession = (session: TrainingSession) => {
    if (isGymSession(session) && session.gymWorkout) {
      if (activeWorkout) {
        setPendingGymEditSession(session);
        return;
      }
      startEditSession(session);
      return;
    }
    setPreselect(null);
    setEditingSession(session);
    setQuickLogSessionKey((k) => k + 1);
    setQuickLogMounted(true);
    setQuickLogOpen(true);
    if (typeof window !== 'undefined' && window.location.hash !== '#log') {
      pushedLogHashRef.current = true;
    }
    setHashSilentlyIfNeeded('#log');
  };

  const handleCloseQuickLog = () => {
    setQuickLogOpen(false);
    if (typeof window !== 'undefined' && window.location.hash === '#log') {
      if (pushedLogHashRef.current) {
        pushedLogHashRef.current = false;
        window.history.back();
      } else {
        window.history.replaceState(null, '', hashForTab(activeTab, homeSubView));
      }
    }
  };

  const handleAfterCloseQuickLog = useCallback(() => {
    setQuickLogMounted(false);
    setEditingSession(null);
    setPreselect(null);
  }, []);

  const handleRequestCloseQuickLog = () => {
    if (quickLogBeforeCloseRef.current && !quickLogBeforeCloseRef.current()) {
      return;
    }
    handleCloseQuickLog();
  };

  const handleOpenSettings = () => {
    handleTabChange('settings');
  };

  const handleChangeHomeSubView = useCallback((nextSubView: HomeSubView) => {
    setHomeSubView(nextSubView);
    setHashSilentlyIfNeeded(hashForTab('today', nextSubView));
  }, []);

  const openAuthModal = useCallback(() => {
    setAuthModalMounted(true);
    setAuthModalOpen(true);
  }, []);
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);
  const handleAfterCloseAuth = useCallback(() => setAuthModalMounted(false), []);
  const handleAfterCloseExercise = useCallback(() => setRenderedExerciseId(null), []);
  const handleOpenExerciseDetail = useCallback(
    (exerciseId: string, sourceEl?: HTMLElement | null) => {
      openSharedDetailTransition(`exercise:${exerciseId}`, sourceEl ?? null, () => {
        setRenderedExerciseId(exerciseId);
        setSelectedExerciseId(exerciseId);
      });
    },
    []
  );
  const handleCloseExerciseDetail = useCallback(() => {
    const key = selectedExerciseId ? `exercise:${selectedExerciseId}` : '';
    closeSharedDetailTransition(key, () => {
      setSelectedExerciseId(null);
    });
  }, [selectedExerciseId]);

  const isOverlayCovering =
    quickLogOpen ||
    workoutTypePickerOpen ||
    gymStartSheetOpen ||
    Boolean(activeWorkout && displayMode === 'expanded');

  return (
    <>
      <Layout
        activeTab={activeTab}
        quickLogOpen={quickLogOpen || workoutTypePickerOpen || gymStartSheetOpen}
        onTabChange={handleTabChange}
        onOpenQuickLog={() => setWorkoutTypePickerOpen(true)}
        onOpenSyncSettings={handleOpenSettings}
      >
        <div
          key={activeTab}
          className={`tab-view-stage ${tabDir !== 'none' ? `is-dir-${tabDir}` : ''}`}
        >
          <ViewErrorBoundary key={activeTab}>
            <Suspense fallback={<ViewSkeleton />}>
              {activeTab === 'today' && (
                <DashboardView
                  subView={homeSubView}
                  isOverlayCovering={isOverlayCovering}
                  onChangeSubView={handleChangeHomeSubView}
                  onQuickLog={handleOpenQuickLog}
                  onEditSession={handleEditSession}
                  onOpenTechniques={() => handleTabChange('library')}
                  onOpenExerciseDetail={handleOpenExerciseDetail}
                />
              )}
              {activeTab === 'library' && (
                <LibraryView
                  onQuickLog={handleOpenQuickLog}
                  onOpenExerciseDetail={handleOpenExerciseDetail}
                />
              )}
              {activeTab === 'timer' && (
                <TimerView onLogFromTimer={(opts) => handleOpenQuickLog(opts)} />
              )}
              {activeTab === 'history' && (
                <HistoryView
                  onEditSession={handleEditSession}
                  onQuickLog={handleOpenQuickLog}
                  onOpenSettings={handleOpenSettings}
                  onOpenExerciseDetail={handleOpenExerciseDetail}
                />
              )}
              {activeTab === 'settings' && <SettingsView onOpenAuth={openAuthModal} />}
            </Suspense>
          </ViewErrorBoundary>
        </div>
      </Layout>

      <WorkoutTypePickerModal
        open={workoutTypePickerOpen}
        onClose={() => setWorkoutTypePickerOpen(false)}
        onSelectMma={() => handleOpenQuickLog()}
        onSelectGym={() => {
          if (activeWorkout) {
            runViewTransition(expandGymWorkout);
          } else {
            setGymStartSheetMounted(true);
            setGymStartSheetOpen(true);
          }
        }}
      />

      {gymStartSheetMounted && (
        <ViewErrorBoundary
          asModal
          onDismiss={() => {
            setGymStartSheetOpen(false);
            setGymStartSheetMounted(false);
          }}
        >
          <Suspense fallback={null}>
            <GymStartSheet
              open={gymStartSheetOpen}
              onClose={() => setGymStartSheetOpen(false)}
              onAfterClose={() => setGymStartSheetMounted(false)}
            />
          </Suspense>
        </ViewErrorBoundary>
      )}

      <ConfirmDialog
        open={Boolean(pendingGymEditSession)}
        title="Hylätäänkö keskeneräinen salitreeni?"
        description="Sinulla on käynnissä oleva salitreeni. Vanhan salitreenin avaaminen muokattavaksi korvaa nykyisen keskeneräisen treenin."
        confirmLabel="Korvaa treeni"
        cancelLabel="Peruuta"
        confirmVariant="danger"
        onCancel={() => setPendingGymEditSession(null)}
        onConfirm={() => {
          const target = pendingGymEditSession;
          setPendingGymEditSession(null);
          if (target) {
            startEditSession(target);
          }
        }}
      />

      {activeWorkout && (
        <ViewErrorBoundary asModal onDismiss={minimizeGymWorkout}>
          <Suspense fallback={null}>
            <GymWorkoutOverlay onOpenExerciseDetail={handleOpenExerciseDetail} />
          </Suspense>
        </ViewErrorBoundary>
      )}

      {renderedExerciseId && (
        <ViewErrorBoundary
          asModal
          onDismiss={() => {
            setSelectedExerciseId(null);
            setRenderedExerciseId(null);
          }}
        >
          <Suspense fallback={null}>
            <ExerciseDetailModal
              exerciseId={renderedExerciseId}
              open={Boolean(selectedExerciseId)}
              onClose={handleCloseExerciseDetail}
              onAfterClose={handleAfterCloseExercise}
            />
          </Suspense>
        </ViewErrorBoundary>
      )}

      {quickLogMounted && (
        <Modal
          open={quickLogOpen}
          onClose={handleRequestCloseQuickLog}
          onAfterClose={handleAfterCloseQuickLog}
          labelledBy="quicklog-overlay-title"
          backdropClassName="modal-backdrop-sheet"
          cardClassName="modal-card-sheet"
          autoFocusDesktopOnly
        >
          <span id="quicklog-overlay-title" className="sr-only">
            {editingSession ? 'Muokkaa treeniä' : 'Kirjaa treeni'}
          </span>
          <div className="quicklog-sheet-scroll">
            <ViewErrorBoundary key={`quicklog-${quickLogSessionKey}-${editingSession?.id ?? 'new'}`}>
              <Suspense fallback={<ViewSkeleton />}>
                <QuickLogView
                  editingSession={editingSession}
                  preselect={preselect}
                  beforeCloseRef={quickLogBeforeCloseRef}
                  onFinish={handleCloseQuickLog}
                  onCancel={handleCloseQuickLog}
                />
              </Suspense>
            </ViewErrorBoundary>
          </div>
        </Modal>
      )}

      {authModalMounted && (
        <ViewErrorBoundary
          asModal
          onDismiss={() => {
            closeAuthModal();
            setAuthModalMounted(false);
          }}
        >
          <Suspense fallback={null}>
            <AuthModal
              open={authModalOpen}
              onClose={closeAuthModal}
              onAfterClose={handleAfterCloseAuth}
            />
          </Suspense>
        </ViewErrorBoundary>
      )}
    </>
  );
};

export const App: React.FC = () => (
  <AuthProvider>
    <TrainingProvider>
      <TimerProvider>
        <GymWorkoutProvider>
          <AppContent />
        </GymWorkoutProvider>
      </TimerProvider>
    </TrainingProvider>
  </AuthProvider>
);

export default App;
