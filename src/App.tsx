import React, { Suspense, lazy, useEffect, useState } from 'react';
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

  const openAuthModal = () => setAuthModalOpen(true);

  return (
    <>
      <Layout activeTab={activeTab} onTabChange={handleTabChange} onOpenAuth={openAuthModal}>
        <Suspense fallback={<div className="card empty-state">Ladataan näkymää…</div>}>
          {activeTab === 'dashboard' && (
            <DashboardView
              onQuickLog={handleOpenQuickLog}
              onEditSession={handleEditSession}
            />
          )}
          {activeTab === 'log' && (
            <QuickLogView
              editingSession={editingSession}
              preselect={preselect}
              onFinish={() => {
                const target = editingSession ? returnTab : 'dashboard';
                setEditingSession(null);
                setPreselect(null);
                navigateToTab(target);
              }}
            />
          )}
          {activeTab === 'techniques' && <TechniquesView onQuickLog={handleOpenQuickLog} />}
          {activeTab === 'timer' && (
            <TimerView onLogFromTimer={(opts) => handleOpenQuickLog(opts)} />
          )}
          {activeTab === 'history' && (
            <HistoryView onEditSession={handleEditSession} onOpenAuth={openAuthModal} />
          )}
        </Suspense>
      </Layout>

      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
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
