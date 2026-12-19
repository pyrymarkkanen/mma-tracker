import React, { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Layout, NavTab } from './components/Layout';
import { Modal } from './components/Modal';
import { GymStartSheet } from './components/gym/GymStartSheet';
import { WorkoutTypePickerModal } from './components/gym/WorkoutTypePickerModal';
import { AuthProvider } from './context/AuthContext';
import { GymWorkoutProvider, useGymWorkoutState } from './context/GymWorkoutContext';
import { TimerProvider } from './context/TimerContext';
import { TrainingProvider } from './context/TrainingContext';
import { QuickLogPreselect, TrainingSession } from './types/training';
import { isGymSession } from './utils/gymAnalytics';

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

type HomeSubView = 'today' | 'trends';

const HOME_SUBVIEW_KEY = 'reflexion_home_subview_v1';
const VALID_TABS = new Set<NavTab>(['today', 'library', 'timer', 'history', 'settings']);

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

class ViewErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="card empty-state" role="alert">
          <p className="error-boundary-title">
            Jokin meni pieleen näkymää ladattaessa.
          </p>
          <p className="error-boundary-desc">
            Treenitietosi ovat tallessa. Lataa sovellus uudelleen tai vaihda näkymää jatkaaksesi.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => window.location.reload()}
          >
            Lataa uudelleen
          </button>
        </div>
      );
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
  if (!raw || raw === 'today' || raw === 'dashboard') {
    return { tab: 'today', subView: readSavedHomeSubView(), quickLog: false };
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
  const { activeWorkout, displayMode, expand: expandGymWorkout, startEditSession } =
    useGymWorkoutState();
  const [initialRoute] = useState<ParsedRoute>(() => parseRouteFromHash('today'));
  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute.tab);
  const [homeSubView, setHomeSubView] = useState<HomeSubView>(
    () => initialRoute.subView ?? readSavedHomeSubView()
  );
  const [quickLogOpen, setQuickLogOpen] = useState<boolean>(initialRoute.quickLog);
  const [editingSession, setEditingSession] = useState<TrainingSession | null>(null);
  const [preselect, setPreselect] = useState<QuickLogPreselect | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [workoutTypePickerOpen, setWorkoutTypePickerOpen] = useState(false);
  const [gymStartSheetOpen, setGymStartSheetOpen] = useState(false);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);

  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;
  const quickLogBeforeCloseRef = useRef<(() => boolean) | null>(null);

  useEffect(() => {
    saveHomeSubView(homeSubView);
  }, [homeSubView]);

  useEffect(() => {
    const handleHashChange = () => {
      const next = parseRouteFromHash(activeTabRef.current);
      setActiveTab(next.tab);
      if (next.subView !== undefined) {
        setHomeSubView(next.subView);
      }
      setQuickLogOpen(next.quickLog);
      if (!next.quickLog) {
        setEditingSession(null);
        setPreselect(null);
      }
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
    setQuickLogOpen(false);
    setEditingSession(null);
    setPreselect(null);
    setActiveTab(tab);
    setHashSilentlyIfNeeded(hashForTab(tab, homeSubView));
  };

  const handleOpenQuickLog = (opts?: QuickLogPreselect) => {
    setEditingSession(null);
    setPreselect(opts ?? null);
    setQuickLogOpen(true);
    setHashSilentlyIfNeeded('#log');
  };

  const handleEditSession = (session: TrainingSession) => {
    if (isGymSession(session) && session.gymWorkout) {
      startEditSession(session);
      return;
    }
    setPreselect(null);
    setEditingSession(session);
    setQuickLogOpen(true);
    setHashSilentlyIfNeeded('#log');
  };

  const handleCloseQuickLog = () => {
    setQuickLogOpen(false);
    setEditingSession(null);
    setPreselect(null);
    setHashSilentlyIfNeeded(hashForTab(activeTab, homeSubView));
  };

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

  const openAuthModal = useCallback(() => setAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  return (
    <>
      <Layout
        activeTab={activeTab}
        quickLogOpen={quickLogOpen || workoutTypePickerOpen || gymStartSheetOpen}
        onTabChange={handleTabChange}
        onOpenQuickLog={() => setWorkoutTypePickerOpen(true)}
        onOpenAuth={openAuthModal}
        onOpenSyncSettings={handleOpenSettings}
      >
        <ViewErrorBoundary key={activeTab}>
          <Suspense fallback={<ViewSkeleton />}>
            {activeTab === 'today' && (
              <DashboardView
                subView={homeSubView}
                onChangeSubView={handleChangeHomeSubView}
                onQuickLog={handleOpenQuickLog}
                onEditSession={handleEditSession}
                onOpenTechniques={() => handleTabChange('library')}
                onOpenExerciseDetail={setSelectedExerciseId}
              />
            )}
            {activeTab === 'library' && (
              <LibraryView
                onQuickLog={handleOpenQuickLog}
                onOpenExerciseDetail={setSelectedExerciseId}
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
                onOpenExerciseDetail={setSelectedExerciseId}
              />
            )}
            {activeTab === 'settings' && <SettingsView onOpenAuth={openAuthModal} />}
          </Suspense>
        </ViewErrorBoundary>
      </Layout>

      <WorkoutTypePickerModal
        open={workoutTypePickerOpen}
        onClose={() => setWorkoutTypePickerOpen(false)}
        onSelectMma={() => handleOpenQuickLog()}
        onSelectGym={() => {
          if (activeWorkout) {
            expandGymWorkout();
          } else {
            setGymStartSheetOpen(true);
          }
        }}
      />

      <GymStartSheet
        open={gymStartSheetOpen}
        onClose={() => setGymStartSheetOpen(false)}
      />

      {activeWorkout && displayMode === 'expanded' && (
        <Suspense fallback={null}>
          <GymWorkoutOverlay onOpenExerciseDetail={setSelectedExerciseId} />
        </Suspense>
      )}

      {selectedExerciseId && (
        <Suspense fallback={null}>
          <ExerciseDetailModal
            exerciseId={selectedExerciseId}
            onClose={() => setSelectedExerciseId(null)}
          />
        </Suspense>
      )}

      {quickLogOpen && (
        <Modal
          open={quickLogOpen}
          onClose={handleRequestCloseQuickLog}
          labelledBy="quicklog-overlay-title"
          backdropClassName="modal-backdrop-sheet"
          cardClassName="modal-card-sheet"
          autoFocusDesktopOnly
        >
          <span id="quicklog-overlay-title" className="sr-only">
            {editingSession ? 'Muokkaa treeniä' : 'Kirjaa treeni'}
          </span>
          <div className="quicklog-sheet-scroll">
            <ViewErrorBoundary key={`quicklog-${editingSession?.id ?? 'new'}`}>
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

      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal open={authModalOpen} onClose={closeAuthModal} />
        </Suspense>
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
