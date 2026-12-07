import React, { Component, Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Layout, NavTab } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { TrainingProvider } from './context/TrainingContext';
import { TrainingSession } from './types/training';
import type { QuickLogPreselect } from './views/DashboardView';

const DashboardView = lazy(() => import('./views/DashboardView'));
const QuickLogView = lazy(() => import('./views/QuickLogView'));
const TechniquesView = lazy(() => import('./views/TechniquesView'));
const TimerView = lazy(() => import('./views/TimerView'));
const HistoryView = lazy(() => import('./views/HistoryView'));
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);

const VALID_TABS = new Set<NavTab>(['dashboard', 'log', 'techniques', 'timer', 'history']);

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Statistiikat — Reflexion',
  log: 'Kirjaa treeni — Reflexion',
  techniques: 'Tekniikkakirjasto — Reflexion',
  timer: 'Eräajastin — Reflexion',
  history: 'Treenihistoria — Reflexion',
};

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
          <p style={{ margin: '0 0 12px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Jokin meni pieleen näkymää ladattaessa.
          </p>
          <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-muted)' }}>
            Treenitietosi ovat tallessa. Lataa sovellus uudelleen jatkaaksesi.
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
  const [historySubTab, setHistorySubTab] = useState<'log' | 'sync'>('log');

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
    if (tab === 'history') {
      setHistorySubTab('log');
    }
    navigateToTab(tab);
  };

  const handleOpenSyncSettings = () => {
    setEditingSession(null);
    setPreselect(null);
    setHistorySubTab('sync');
    navigateToTab('history');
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
        onOpenSyncSettings={handleOpenSyncSettings}
      >
        <ViewErrorBoundary>
          <Suspense fallback={<div className="card empty-state">Ladataan näkymää…</div>}>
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
                initialSubTab={historySubTab}
                onEditSession={handleEditSession}
                onQuickLog={handleOpenQuickLog}
                onOpenAuth={openAuthModal}
              />
            )}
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
      <AppContent />
    </TrainingProvider>
  </AuthProvider>
);

export default App;
