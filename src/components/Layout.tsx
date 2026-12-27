import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { useGymWorkoutState } from '../context/GymWorkoutContext';
import { useTimerSessionActive } from '../context/TimerContext';
import { useSyncStatus, useToast } from '../context/TrainingContext';
import { useElasticOverscroll } from '../hooks/useElasticOverscroll';
import { triggerHaptic } from '../utils/haptics';
import { runViewTransition } from '../utils/motion';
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
  onOpenSyncSettings?: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV_ITEMS: { id: Exclude<NavTab, 'settings'>; label: string; icon: LucideIcon }[] = [
  { id: 'today', label: 'Tänään', icon: Activity },
  { id: 'library', label: 'Kirjasto', icon: BookOpen },
  { id: 'timer', label: 'Ajastin', icon: Timer },
  { id: 'history', label: 'Historia', icon: CalendarDays },
];

const ToastHost: React.FC = React.memo(() => {
  const { toast, dismissToast, setToastPaused } = useToast();
  if (!toast) return null;

  return (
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
  );
});
ToastHost.displayName = 'ToastHost';

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  quickLogOpen,
  onTabChange,
  onOpenQuickLog,
  onOpenSyncSettings,
  children,
}) => {
  const { user, isConfigured } = useAuth();
  const isSessionInProgress = useTimerSessionActive();
  const { activeWorkout, displayMode } = useGymWorkoutState();
  const {
    syncStatus,
    syncError,
    hasPendingChanges,
    syncNow,
  } = useSyncStatus();

  const mainContentRef = useRef<HTMLElement>(null);
  useElasticOverscroll({
    scrollContainer: 'window',
    contentRef: mainContentRef,
    resetKey: activeTab,
  });

  const sidebarNavRef = useRef<HTMLElement>(null);
  const sidebarBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [sidebarIndicator, setSidebarIndicator] = useState<{ top: number; height: number } | null>(
    null
  );
  const sidebarHasMeasuredRef = useRef(false);

  const measureSidebarIndicator = useCallback(() => {
    if (activeTab === 'settings') return;
    const btn = sidebarBtnRefs.current.get(activeTab);
    if (!btn) {
      setSidebarIndicator(null);
      return;
    }
    const next = { top: btn.offsetTop, height: btn.offsetHeight };
    setSidebarIndicator((prev) =>
      prev && prev.top === next.top && prev.height === next.height ? prev : next
    );
  }, [activeTab]);

  useLayoutEffect(() => {
    measureSidebarIndicator();
  }, [measureSidebarIndicator]);

  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const nav = sidebarNavRef.current;
    if (!nav) return;
    const observer = new ResizeObserver(() => {
      measureSidebarIndicator();
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [measureSidebarIndicator]);

  const hasSidebarIndicator = Boolean(sidebarIndicator && sidebarIndicator.height > 0);
  const animateSidebarIndicator = sidebarHasMeasuredRef.current;
  if (hasSidebarIndicator && !sidebarHasMeasuredRef.current) {
    sidebarHasMeasuredRef.current = true;
  }

  const bottomNavRef = useRef<HTMLElement>(null);
  const bottomBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [bottomIndicator, setBottomIndicator] = useState<{ left: number; width: number } | null>(
    null
  );
  const bottomHasMeasuredRef = useRef(false);

  const measureBottomIndicator = useCallback(() => {
    if (activeTab === 'settings') return;
    const btn = bottomBtnRefs.current.get(activeTab);
    if (!btn) {
      setBottomIndicator(null);
      return;
    }
    const next = { left: btn.offsetLeft, width: btn.offsetWidth };
    setBottomIndicator((prev) =>
      prev && prev.left === next.left && prev.width === next.width ? prev : next
    );
  }, [activeTab]);

  useLayoutEffect(() => {
    measureBottomIndicator();
  }, [measureBottomIndicator]);

  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const nav = bottomNavRef.current;
    if (!nav) return;
    const observer = new ResizeObserver(() => {
      measureBottomIndicator();
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [measureBottomIndicator]);

  const hasBottomIndicator = Boolean(bottomIndicator && bottomIndicator.width > 0);
  const animateBottomIndicator = bottomHasMeasuredRef.current;
  if (hasBottomIndicator && !bottomHasMeasuredRef.current) {
    bottomHasMeasuredRef.current = true;
  }

  const handleNavigateTab = useCallback(
    (nextTab: NavTab) => {
      if (
        isSessionInProgress &&
        !quickLogOpen &&
        nextTab !== activeTab &&
        (nextTab === 'timer' || activeTab === 'timer')
      ) {
        runViewTransition(() => onTabChange(nextTab));
      } else {
        onTabChange(nextTab);
      }
    },
    [activeTab, isSessionInProgress, quickLogOpen, onTabChange]
  );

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
      onOpenSettings: () => handleNavigateTab('settings'),
      onOpenSyncSettings: () =>
        onOpenSyncSettings ? onOpenSyncSettings() : handleNavigateTab('settings'),
      syncPill: dynamicSyncAlert,
    }),
    [activeTab, handleNavigateTab, onOpenSyncSettings, dynamicSyncAlert]
  );

  const showSidebarSyncCard = Boolean(user && isConfigured && (dynamicSyncAlert || syncError));

  return (
    <HeaderActionsContext.Provider value={headerActionsCtx}>
      <div
        className={`app-shell ${floatingBarCount >= 1 ? 'has-timer-bar' : ''} ${
          floatingBarCount >= 2 ? 'has-dual-bars' : ''
        } ${showTimerBar ? 'has-live-timer-mini' : ''}`}
      >
        <a
          href="#main-content"
          className="skip-link"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('main-content')?.focus();
          }}
        >
          Siirry sisältöön
        </a>

        <aside className="sidebar">
          <div className="sidebar-top">
            <div className="brand-lockup" aria-label="Reflexion">
              <ReflexionLogo size={38} className="brand-lockup-logo" />
              <span className="brand-wordmark" aria-hidden="true">
                EFLEXION
              </span>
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

            <nav
              ref={sidebarNavRef}
              className={`sidebar-nav ${hasSidebarIndicator ? 'has-indicator' : ''}`}
              aria-label="Päänavigaatio"
            >
              {hasSidebarIndicator && sidebarIndicator && (
                <span
                  className={`sidebar-nav-indicator ${
                    animateSidebarIndicator ? 'is-animated' : ''
                  } ${activeTab === 'settings' ? 'is-hidden' : ''}`}
                  style={{
                    transform: `translate3d(0, ${sidebarIndicator.top}px, 0)`,
                    height: sidebarIndicator.height,
                  }}
                  aria-hidden="true"
                />
              )}
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      if (el) sidebarBtnRefs.current.set(item.id, el);
                      else sidebarBtnRefs.current.delete(item.id);
                    }}
                    type="button"
                    onClick={() => handleNavigateTab(item.id)}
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
              onClick={() => handleNavigateTab('settings')}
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
            {showGymBar && <GymMiniBar />}
            {showTimerBar && (
              <TimerMiniBar
                activeTab={activeTab}
                quickLogOpen={quickLogOpen}
                onOpenTimer={() => {
                  if (isSessionInProgress && activeTab !== 'timer') {
                    runViewTransition(() => onTabChange('timer'));
                  } else {
                    onTabChange('timer');
                  }
                }}
              />
            )}
          </div>
        )}

        <nav ref={bottomNavRef} className="bottom-nav" aria-label="Mobiilinavigaatio">
          {hasBottomIndicator && bottomIndicator && (
            <span
              className={`bottom-nav-indicator ${
                animateBottomIndicator ? 'is-animated' : ''
              } ${activeTab === 'settings' ? 'is-hidden' : ''}`}
              style={{
                transform: `translate3d(${bottomIndicator.left}px, 0, 0)`,
                width: bottomIndicator.width,
              }}
              aria-hidden="true"
            />
          )}
          {PRIMARY_NAV_ITEMS.slice(0, 2).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  if (el) bottomBtnRefs.current.set(item.id, el);
                  else bottomBtnRefs.current.delete(item.id);
                }}
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  handleNavigateTab(item.id);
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
            <span className="bottom-nav-fab" aria-hidden="true">
              <Plus size={20} strokeWidth={1.75} />
            </span>
          </button>

          {PRIMARY_NAV_ITEMS.slice(2).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  if (el) bottomBtnRefs.current.set(item.id, el);
                  else bottomBtnRefs.current.delete(item.id);
                }}
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  handleNavigateTab(item.id);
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

        {typeof document !== 'undefined' ? createPortal(<ToastHost />, document.body) : <ToastHost />}
      </div>
    </HeaderActionsContext.Provider>
  );
};
