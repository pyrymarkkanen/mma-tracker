import React from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudOff,
  HardDrive,
  Info,
  LogIn,
  LucideIcon,
  Plus,
  RefreshCw,
  Settings,
  Timer,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTimer } from '../context/TimerContext';
import { useTraining } from '../context/TrainingContext';
import { ReflexionLogo } from './ReflexionLogo';
import { TimerMiniBar } from './TimerMiniBar';

export type NavTab = 'today' | 'techniques' | 'timer' | 'history' | 'settings';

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
  { id: 'techniques', label: 'Tekniikat', icon: BookOpen },
  { id: 'timer', label: 'Ajastin', icon: Timer },
  { id: 'history', label: 'Historia', icon: CalendarDays },
];

function formatRelativeSyncTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'juuri äsken';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins} min sitten`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h sitten`;
  const days = Math.floor(hours / 24);
  return `${days} pv sitten`;
}

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  quickLogOpen,
  onTabChange,
  onOpenQuickLog,
  onOpenAuth,
  onOpenSyncSettings,
  children,
}) => {
  const { user, isConfigured } = useAuth();
  const { isSessionInProgress } = useTimer();
  const {
    data,
    toast,
    dismissToast,
    setToastPaused,
    syncStatus,
    lastSyncedAt,
    syncError,
    hasPendingChanges,
    syncNow,
  } = useTraining();

  const showTimerBar = (activeTab !== 'timer' || quickLogOpen) && isSessionInProgress;

  const renderSyncBadge = () => {
    if (!user) {
      return {
        label: 'Paikallinen tallennus',
        shortLabel: 'Paikallinen',
        color: 'var(--text-primary)',
        pillClass: '',
        icon: <HardDrive size={14} color="var(--text-secondary)" />,
      };
    }
    switch (syncStatus) {
      case 'syncing':
        return {
          label: 'Synkronoidaan…',
          shortLabel: 'Synkronoi…',
          color: 'var(--info)',
          pillClass: 'mobile-sync-pill-info',
          icon: <RefreshCw size={14} color="var(--info)" className="spin" />,
        };
      case 'synced':
        return {
          label: hasPendingChanges ? 'Muutoksia jonossa' : 'Synkronoitu',
          shortLabel: hasPendingChanges ? 'Jonossa' : 'Synkronoitu',
          color: hasPendingChanges ? 'var(--warning)' : 'var(--success)',
          pillClass: hasPendingChanges ? 'mobile-sync-pill-warn' : 'mobile-sync-pill-ok',
          icon: (
            <Cloud
              size={14}
              color={hasPendingChanges ? 'var(--warning)' : 'var(--success)'}
            />
          ),
        };
      case 'offline':
        return {
          label: 'Offline (jonossa)',
          shortLabel: 'Offline',
          color: 'var(--warning)',
          pillClass: 'mobile-sync-pill-warn',
          icon: <CloudOff size={14} color="var(--warning)" />,
        };
      case 'error':
        return {
          label: 'Synkronointivirhe',
          shortLabel: 'Virhe',
          color: 'var(--accent-text)',
          pillClass: 'mobile-sync-pill-error',
          icon: <AlertCircle size={14} color="var(--accent)" />,
        };
      default:
        return {
          label: 'Paikallinen tallennus',
          shortLabel: 'Paikallinen',
          color: 'var(--text-primary)',
          pillClass: '',
          icon: <HardDrive size={14} color="var(--text-secondary)" />,
        };
    }
  };

  const syncBadge = renderSyncBadge();

  return (
    <div className={`app-shell ${showTimerBar ? 'has-timer-bar' : ''}`}>
      <a href="#main-content" className="skip-link">
        Siirry sisältöön
      </a>

      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="brand-lockup">
            <ReflexionLogo size={30} />
            <div className="brand-title brand-wordmark">
              REFLE<span className="brand-wordmark-accent">XION</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenQuickLog}
            aria-expanded={quickLogOpen}
            aria-haspopup="dialog"
            className={`btn btn-primary sidebar-cta-btn ${quickLogOpen ? 'active' : ''}`}
          >
            <Plus size={18} strokeWidth={2.4} />
            <span>Kirjaa treeni</span>
          </button>

          <nav className="sidebar-nav" aria-label="Päänavigaatio">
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
                  <Icon size={18} />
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
            <Settings size={18} />
            <span>Asetukset</span>
          </button>

          {!user && !isConfigured ? (
            <div className="sidebar-footer sidebar-footer-quiet">
              <span className="tabular-nums">Paikallinen &middot; {data.sessions.length} treeniä</span>
            </div>
          ) : (
            <div className="sidebar-footer sync-card-footer">
              <div className="sync-header-row">
                <span className="sync-status-label" style={{ color: syncBadge.color }}>
                  {syncBadge.icon}
                  {syncBadge.label}
                </span>

                {user && isConfigured && (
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
                )}
              </div>

              {user?.email && (
                <div className="sync-meta-text sync-user-email" title={user.email}>
                  {user.email}
                </div>
              )}

              {user && lastSyncedAt && (
                <div className="sync-meta-text">
                  Synkronoitu {formatRelativeSyncTime(lastSyncedAt)}
                </div>
              )}

              {user && hasPendingChanges && syncStatus !== 'syncing' && (
                <div className="sync-pending-text">Odottavia paikallisia muutoksia</div>
              )}

              {user && isConfigured && syncError && (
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

              <div className={`tabular-nums ${!user && isConfigured ? 'sync-counts-spaced' : ''}`}>
                {data.sessions.length} treeniä &middot; {data.techniques.length} tekniikkaa
              </div>

              {!user && isConfigured && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm full-width sync-login-btn"
                  onClick={onOpenAuth}
                >
                  <LogIn size={14} />
                  <span>Kirjaudu</span>
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      <header className="mobile-header">
        <div className="brand-lockup" aria-label="Reflexion">
          <ReflexionLogo size={26} />
          <span className="brand-wordmark brand-wordmark-mobile">
            REFLE<span className="brand-wordmark-accent">XION</span>
          </span>
        </div>
        <div className="mobile-header-actions">
          {user ? (
            <button
              type="button"
              className={`mobile-sync-pill ${syncBadge.pillClass}`}
              onClick={() => (onOpenSyncSettings ? onOpenSyncSettings() : onTabChange('settings'))}
              title={syncBadge.label}
              aria-label={`Pilvisynkronointi: ${syncBadge.label}`}
            >
              {syncBadge.icon}
              <span>{syncBadge.shortLabel}</span>
            </button>
          ) : (
            isConfigured && (
              <button
                type="button"
                className="mobile-sync-pill"
                onClick={onOpenAuth}
                title="Kirjaudu ja synkronoi"
                aria-label="Kirjaudu ja synkronoi"
              >
                <LogIn size={15} />
                <span>Kirjaudu</span>
              </button>
            )
          )}
          <button
            type="button"
            className={`mobile-icon-btn ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => onTabChange('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            aria-label="Asetukset"
            title="Asetukset"
          >
            <Settings size={18} />
          </button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="main-content">
        {children}
      </main>

      <TimerMiniBar
        activeTab={activeTab}
        quickLogOpen={quickLogOpen}
        onOpenTimer={() => onTabChange('timer')}
      />

      <nav className="bottom-nav" aria-label="Mobiilinavigaatio">
        {PRIMARY_NAV_ITEMS.slice(0, 2).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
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
          onClick={onOpenQuickLog}
          aria-label="Kirjaa treeni"
          aria-expanded={quickLogOpen}
          aria-haspopup="dialog"
          className={`bottom-nav-btn bottom-nav-btn-primary ${quickLogOpen ? 'active' : ''}`}
        >
          <span className="bottom-nav-fab" aria-hidden="true">
            <Plus size={22} strokeWidth={2.5} />
          </span>
        </button>

        {PRIMARY_NAV_ITEMS.slice(2).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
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
            {toast.variant === 'success' && <CheckCircle2 size={16} color="var(--success)" />}
            {toast.variant === 'error' && <AlertCircle size={16} color="var(--accent)" />}
            {toast.variant === 'info' && <Info size={16} color="var(--info)" />}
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
  );
};
