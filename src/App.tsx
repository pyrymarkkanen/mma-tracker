import React, { useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { Layout, NavTab } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { TrainingProvider } from './context/TrainingContext';
import { TrainingSession } from './types/training';
import { DashboardView } from './views/DashboardView';
import { HistoryView } from './views/HistoryView';
import { QuickLogView } from './views/QuickLogView';
import { TechniquesView } from './views/TechniquesView';

const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [editingSession, setEditingSession] = useState<TrainingSession | null>(null);
  const [preselect, setPreselect] = useState<{ topicId?: string; techniqueId?: string } | null>(
    null
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const handleOpenQuickLog = (opts?: { topicId?: string; techniqueId?: string }) => {
    setEditingSession(null);
    setPreselect(opts ?? null);
    setActiveTab('log');
  };

  const handleEditSession = (session: TrainingSession) => {
    setPreselect(null);
    setEditingSession(session);
    setActiveTab('log');
  };

  const handleTabChange = (tab: NavTab) => {
    if (tab !== 'log') {
      setEditingSession(null);
      setPreselect(null);
    }
    setActiveTab(tab);
  };

  const openAuthModal = () => setAuthModalOpen(true);

  return (
    <>
      <Layout activeTab={activeTab} onTabChange={handleTabChange} onOpenAuth={openAuthModal}>
        {activeTab === 'dashboard' && <DashboardView onQuickLog={handleOpenQuickLog} />}
        {activeTab === 'log' && (
          <QuickLogView
            editingSession={editingSession}
            preselect={preselect}
            onFinish={() => {
              setEditingSession(null);
              setPreselect(null);
              setActiveTab('dashboard');
            }}
          />
        )}
        {activeTab === 'techniques' && <TechniquesView onQuickLog={handleOpenQuickLog} />}
        {activeTab === 'history' && (
          <HistoryView onEditSession={handleEditSession} onOpenAuth={openAuthModal} />
        )}
      </Layout>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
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
