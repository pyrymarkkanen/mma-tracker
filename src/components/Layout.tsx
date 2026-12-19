import React, { useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudOff,
  Info,
  LucideIcon,
  Plus,
  RefreshCw,
  Settings,
  Timer,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGymWorkout } from '../context/GymWorkoutContext';
import { useTimer } from '../context/TimerContext';
import { useTraining } from '../context/TrainingContext';
import { useElasticOverscroll } from '../hooks/useElasticOverscroll';
import { triggerHaptic } from '../utils/haptics';
import { GymMiniBar } from './gym/GymMiniBar';
import { HeaderActionsContext, MobileHeaderSyncPill } from './MobileHeaderActions';
import { ReflexionLogo } from './ReflexionLogo';
import { TimerMiniBar } from './TimerMiniBar';

export type NavTab = 'today' | 'library' | 'timer' | 'history' | 'settings';

interface LayoutProps {
  activeTab: NavTab;
  quickLogOpen: boolean;
  onTabChange: (tab: NavTab) => void;
  onOpenQuickLog: () => void;
  onOpenAuth: () => void;
  onOpenSyncSettings?: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV_ITEMS: { id: Exclude<NavTab, 'settings'>; label: string; icon: LucideIcon }[] = [
  { id: 'today', label: 'Tänään', icon: Activity },
  { id: 'library', label: 'Kirjasto', icon: BookOpen },
  { id: 'timer', label: 'Ajastin', icon: Timer },
  { id: 'history', label: 'Historia', icon: CalendarDays },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  quickLogOpen,
  onTabChange,
  onOpenQuickLog,
  onOpenSyncSettings,
  children,
}) => {
  const { user, isConfigured } = useAuth();
  const { isSessionInProgress } = useTimer();
  const { activeWorkout, displayMode } = useGymWorkout();
  const {
    toast,
    dismissToast,
    setToastPaused,
    syncStatus,
    syncError,
    hasPendingChanges,
    syncNow,
  } = useTraining();

  const mainContentRef = useRef<HTMLElement>(null);
  useElasticOverscroll({
    scrollContainer: 'window',
    contentRef: mainContentRef,
    resetKey: activeTab,
  });

  const showTimerBar = (activeTab !== 'timer' || quickLogOpen) && isSessionInProgress;
  const showGymBar = Boolean(activeWorkout && displayMode === 'minimized');
  const floatingBarCount = (showTimerBar ? 1 : 0) + (showGymBar ? 1 : 0);

  // Dynamic sync alert: hidden when healthy or local-only; shown only when syncing, pending, offline, or error.
  const dynamicSyncAlert: MobileHeaderSyncPill | null = useMemo(() => {
    if (!user) return null;
    if (syncStatus === 'syncing') {
      return {
        label: 'Synkronoidaan…',
        shortLabel: 'Synkronoi…',
        pillClass: 'mobile-sync-pill-info',
        icon: <RefreshCw size={14} className="spin" />,
      };
    }
    if (syncStatus === 'error') {
      return {
        label: 'Synkronointivirhe',
        shortLabel: 'Virhe',
        pillClass: 'mobile-sync-pill-error',
        icon: <AlertCircle size={14} />,
      };
    }
    if (syncStatus === 'offline') {
      return {
        label: 'Offline (jonossa)',
        shortLabel: 'Offline',
        pillClass: 'mobile-sync-pill-warn',
        icon: <CloudOff size={14} />,
      };
    }
    if (hasPendingChanges) {
      return {
        label: 'Muutoksia jonossa',
        shortLabel: 'Jonossa',
        pillClass: 'mobile-sync-pill-warn',
        icon: <Cloud size={14} />,
      };
    }
    return null;
  }, [user, syncStatus, hasPendingChanges]);

  const headerActionsCtx = useMemo(
    () => ({
      isSettingsActive: activeTab === 'settings',
      onOpenSettings: () => onTabChange('settings'),
      onOpenSyncSettings: () =>
        onOpenSyncSettings ? onOpenSyncSettings() : onTabChange('settings'),
      syncPill: dynamicSyncAlert,
    }),
    [activeTab, onTabChange, onOpenSyncSettings, dynamicSyncAlert]
  );

  const showSidebarSyncCard = Boolean(user && isConfigured && (dynamicSyncAlert || syncError));

  return (
    <HeaderActionsContext.Provider value={headerActionsCtx}>
      <div
        className={`app-shell ${floatingBarCount >= 1 ? 'has-timer-bar' : ''} ${
          floatingBarCount >= 2 ? 'has-dual-bars' : ''
        }`}
      >
        <a href="#main-content" className="skip-link">
          Siirry sisältöön
        </a>

        <aside className="sidebar">
          <div className="sidebar-top">
            <div className="brand-lockup">
              <ReflexionLogo size={24} />
              <div className="brand-title brand-wordmark">
                Reflexion
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenQuickLog}
              aria-expanded={quickLogOpen}
              aria-haspopup="dialog"
              className={`btn btn-primary sidebar-cta-btn ${quickLogOpen ? 'active' : ''}`}
            >
              <Plus size={16} strokeWidth={1.75} />
              <span>Kirjaa treeni</span>
            </button>

            <nav className="sidebar-nav" aria-label="Päänavigaatio">
              <p className="sidebar-nav-section-label">Valikko</p>
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    aria-current={activeTab === item.id ? 'page' : undefined}
                    className={`sidebar-nav-btn ${activeTab === item.id ? 'active' : ''}`}
                  >
                    <Icon size={16} strokeWidth={1.6} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="sidebar-bottom">
            <button
              type="button"
              onClick={() => onTabChange('settings')}
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`sidebar-nav-btn sidebar-settings-btn ${activeTab === 'settings' ? 'active' : ''}`}
            >
              <Settings size={16} strokeWidth={1.6} />
              <span>Asetukset</span>
            </button>

            {showSidebarSyncCard && dynamicSyncAlert && (
              <div className="sidebar-footer sync-card-footer">
                <div className="sync-header-row">
                  <span className="sync-status-label">
                    {dynamicSyncAlert.icon}
                    {dynamicSyncAlert.label}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm sync-refresh-btn"
                    onClick={() => void syncNow()}
                    disabled={syncStatus === 'syncing'}
                    title="Synkronoi nyt"
                    aria-label="Synkronoi nyt"
                  >
                    <RefreshCw size={13} className={syncStatus === 'syncing' ? 'spin' : ''} />
                  </button>
                </div>

                {syncError && (
                  <div className="sync-error-box">
                    <div className="sync-error-text">{syncError}</div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm full-width"
                      onClick={() => void syncNow()}
                    >
                      <RefreshCw size={13} />
                      Yritä uudelleen
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        <main id="main-content" ref={mainContentRef} tabIndex={-1} className="main-content">
          {children}
        </main>

        {floatingBarCount > 0 && (
          <div className="floating-bars-stack">
            <GymMiniBar />
            <TimerMiniBar
              activeTab={activeTab}
              quickLogOpen={quickLogOpen}
              onOpenTimer={() => onTabChange('timer')}
            />
          </div>
        )}

        <nav className="bottom-nav" aria-label="Mobiilinavigaatio">
          {PRIMARY_NAV_ITEMS.slice(0, 2).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onTabChange(item.id);
                }}
                aria-current={activeTab === item.id ? 'page' : undefined}
                className={`bottom-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onOpenQuickLog();
            }}
            aria-label="Kirjaa treeni"
            aria-expanded={quickLogOpen}
            aria-haspopup="dialog"
            className={`bottom-nav-btn bottom-nav-btn-primary ${quickLogOpen ? 'active' : ''}`}
          >
            <motion.span
              className="bottom-nav-fab"
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              aria-hidden="true"
            >
              <Plus size={20} strokeWidth={1.75} />
            </motion.span>
          </button>

          {PRIMARY_NAV_ITEMS.slice(2).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onTabChange(item.id);
                }}
                aria-current={activeTab === item.id ? 'page' : undefined}
                className={`bottom-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {toast && (
          <div
            key={toast.id}
            role={toast.variant === 'error' ? 'alert' : 'status'}
            aria-live={toast.variant === 'error' ? 'assertive' : 'polite'}
            className={`toast ${
              toast.variant === 'error'
                ? 'toast-error'
                : toast.variant === 'success'
                  ? 'toast-success'
                  : 'toast-info'
            }`}
            onMouseEnter={() => setToastPaused(true)}
            onMouseLeave={() => setToastPaused(false)}
            onFocus={() => setToastPaused(true)}
            onBlur={() => setToastPaused(false)}
          >
            <div className="toast-content">
              {toast.variant === 'success' && (
                <CheckCircle2 size={16} strokeWidth={1.6} className="toast-icon-success" />
              )}
              {toast.variant === 'error' && (
                <AlertCircle size={16} strokeWidth={1.6} className="toast-icon-error" />
              )}
              {toast.variant === 'info' && (
                <Info size={16} strokeWidth={1.6} className="toast-icon-info" />
              )}
              <span>{toast.text}</span>
            </div>
            <div className="toast-actions">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm toast-action-btn"
                  onClick={toast.onAction}
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                className="toast-close-btn"
                onClick={dismissToast}
                aria-label="Sulje ilmoitus"
              >
                <X size={15} />
              </button>
            </div>
            {toast.actionLabel && (
              <div
                className="toast-progress"
                style={{ animationDuration: `${toast.durationMs}ms` }}
              />
            )}
          </div>
        )}
      </div>
    </HeaderActionsContext.Provider>
  );
};
