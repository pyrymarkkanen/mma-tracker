import React, { Component, Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Layout, NavTab } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { TimerProvider } from './context/TimerContext';
import { TrainingProvider } from './context/TrainingContext';
import { QuickLogPreselect, TrainingSession } from './types/training';

const DashboardView = lazy(() => import('./views/DashboardView'));
const QuickLogView = lazy(() => import('./views/QuickLogView'));
const TechniquesView = lazy(() => import('./views/TechniquesView'));
const TimerView = lazy(() => import('./views/TimerView'));
const HistoryView = lazy(() => import('./views/HistoryView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);

const VALID_TABS = new Set<NavTab>(['dashboard', 'log', 'techniques', 'timer', 'history', 'settings']);

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Tilastot — Reflexion',
  log: 'Kirjaa treeni — Reflexion',
  techniques: 'Tekniikkakirjasto — Reflexion',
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

function readTabFromHash(): NavTab {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as NavTab;
  return VALID_TABS.has(raw) ? raw : 'dashboard';
}

const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>(() => readTabFromHash());
  const [returnTab, setReturnTab] = useState<NavTab>('dashboard');
  const [editingSession, setEditingSession] = useState<TrainingSession | null>(null);
  const [preselect, setPreselect] = useState<QuickLogPreselect | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    const handleHashChange = () => {
      const next = readTabFromHash();
      setActiveTab((prev) => {
        if (prev === next) return prev;
        if (next !== 'log') {
          setEditingSession(null);
          setPreselect(null);
        }
        return next;
      });
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title =
        activeTab === 'log' && editingSession ? 'Muokkaa treeniä — Reflexion' : TAB_TITLES[activeTab];
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      if (!/jsdom/i.test(navigator.userAgent ?? '')) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    }
  }, [activeTab, editingSession]);

  const navigateToTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const nextHash = `#${tab}`;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    }
  };

  const handleOpenQuickLog = (opts?: QuickLogPreselect) => {
    setReturnTab(activeTab === 'log' ? 'dashboard' : activeTab);
    setEditingSession(null);
    setPreselect(opts ?? null);
    navigateToTab('log');
  };

  const handleEditSession = (session: TrainingSession) => {
    setReturnTab(activeTab === 'log' ? 'history' : activeTab);
    setPreselect(null);
    setEditingSession(session);
    navigateToTab('log');
  };

  const handleTabChange = (tab: NavTab) => {
    if (tab !== 'log') {
      setEditingSession(null);
      setPreselect(null);
    }
    navigateToTab(tab);
  };

  const handleOpenSettings = () => {
    setEditingSession(null);
    setPreselect(null);
    navigateToTab('settings');
  };

  const handleQuickLogDone = () => {
    const target = editingSession || preselect ? returnTab : 'dashboard';
    setEditingSession(null);
    setPreselect(null);
    navigateToTab(target);
  };

  const openAuthModal = useCallback(() => setAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  return (
    <>
      <Layout
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenAuth={openAuthModal}
        onOpenSyncSettings={handleOpenSettings}
      >
        <ViewErrorBoundary key={activeTab}>
          <Suspense fallback={<ViewSkeleton />}>
            {activeTab === 'dashboard' && (
              <DashboardView
                onQuickLog={handleOpenQuickLog}
                onEditSession={handleEditSession}
                onOpenTechniques={() => handleTabChange('techniques')}
              />
            )}
            {activeTab === 'log' && (
              <QuickLogView
                editingSession={editingSession}
                preselect={preselect}
                onFinish={handleQuickLogDone}
                onCancel={editingSession || preselect ? handleQuickLogDone : undefined}
              />
            )}
            {activeTab === 'techniques' && <TechniquesView onQuickLog={handleOpenQuickLog} />}
            {activeTab === 'timer' && (
              <TimerView onLogFromTimer={(opts) => handleOpenQuickLog(opts)} />
            )}
            {activeTab === 'history' && (
              <HistoryView
                onEditSession={handleEditSession}
                onQuickLog={handleOpenQuickLog}
                onOpenSettings={handleOpenSettings}
              />
            )}
            {activeTab === 'settings' && <SettingsView onOpenAuth={openAuthModal} />}
          </Suspense>
        </ViewErrorBoundary>
      </Layout>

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
        <AppContent />
      </TimerProvider>
    </TrainingProvider>
  </AuthProvider>
);

export default App;
