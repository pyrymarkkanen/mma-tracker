import React from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudOff,
  HardDrive,
  Info,
  LogIn,
  LucideIcon,
  PlusCircle,
  RefreshCw,
  Timer,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';

export type NavTab = 'dashboard' | 'log' | 'techniques' | 'timer' | 'history';

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenAuth: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Statistiikat', icon: BarChart3 },
  { id: 'log', label: 'Kirjaa', icon: PlusCircle },
  { id: 'techniques', label: 'Tekniikat', icon: BookOpen },
  { id: 'timer', label: 'Ajastin', icon: Timer },
  { id: 'history', label: 'Historia', icon: CalendarDays },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onTabChange,
  onOpenAuth,
  children,
}) => {
  const { user, isConfigured } = useAuth();
  const { data, toast, syncStatus, syncNow } = useTraining();

  const renderSyncBadge = () => {
    if (!user) {
      return {
        label: 'Paikallinen tallennus',
        color: 'var(--text-primary)',
        icon: <HardDrive size={14} color="var(--text-secondary)" />,
      };
    }
    switch (syncStatus) {
      case 'syncing':
        return {
          label: 'Synkronoidaan…',
          color: '#38bdf8',
          icon: <RefreshCw size={14} color="#38bdf8" className="spin" />,
        };
      case 'synced':
        return {
          label: 'Synkronoitu',
          color: '#10b981',
          icon: <Cloud size={14} color="#10b981" />,
        };
      case 'offline':
        return {
          label: 'Offline (jonossa)',
          color: '#f59e0b',
          icon: <CloudOff size={14} color="#f59e0b" />,
        };
      case 'error':
        return {
          label: 'Synkronointivirhe',
          color: '#f43f5e',
          icon: <AlertCircle size={14} color="#f43f5e" />,
        };
      default:
        return {
          label: 'Paikallinen tallennus',
          color: 'var(--text-primary)',
          icon: <HardDrive size={14} color="var(--text-secondary)" />,
        };
    }
  };

  const syncBadge = renderSyncBadge();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div className="brand-lockup">
            <div className="brand-badge">M</div>
            <div>
              <div className="brand-title">MatLog</div>
              <span className="brand-subtitle">MMA &amp; Urheiluseuranta</span>
            </div>
          </div>

          <nav className="sidebar-nav" aria-label="Päänavigaatio">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`sidebar-nav-btn ${activeTab === item.id ? 'active' : ''}`}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer sync-card-footer">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 4,
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 600,
                color: syncBadge.color,
              }}
            >
              {syncBadge.icon}
              {syncBadge.label}
            </span>

            {user && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '4px 6px' }}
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
            <div
              style={{
                fontSize: 11,
                color: 'var(--text-muted)',
                marginBottom: 6,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={user.email}
            >
              {user.email}
            </div>
          )}

          <div style={{ marginBottom: !user && isConfigured ? 10 : 0 }}>
            {data.sessions.length} treeniä &bull; {data.techniques.length} tekniikkaa
          </div>

          {!user && isConfigured && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ width: '100%' }}
              onClick={onOpenAuth}
            >
              <LogIn size={14} />
              Kirjaudu &amp; synkronoi
            </button>
          )}
        </div>
      </aside>

      <header className="mobile-header">
        <div className="brand-lockup">
          <div className="brand-badge">M</div>
          <div>
            <div className="brand-title">MatLog</div>
            <span className="brand-subtitle">MMA &amp; Urheiluseuranta</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {user ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onTabChange('history')}
              title={syncBadge.label}
              aria-label={`Pilvisynkronointi: ${syncBadge.label}`}
            >
              {syncBadge.icon}
            </button>
          ) : (
            isConfigured && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenAuth}
                title="Kirjaudu ja synkronoi"
                aria-label="Kirjaudu ja synkronoi"
              >
                <LogIn size={15} />
              </button>
            )
          )}
        </div>
      </header>

      <main className="main-content">{children}</main>

      <nav className="bottom-nav" aria-label="Mobiilinavigaatio">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isPrimaryLog = item.id === 'log';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`bottom-nav-btn ${activeTab === item.id ? 'active' : ''} ${
                isPrimaryLog ? 'bottom-nav-btn-primary' : ''
              }`}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div
          role="status"
          className={`toast ${
            toast.variant === 'error'
              ? 'toast-error'
              : toast.variant === 'success'
                ? 'toast-success'
                : ''
          }`}
        >
          {toast.variant === 'success' && <CheckCircle2 size={16} color="#10b981" />}
          {toast.variant === 'error' && <AlertCircle size={16} color="#f43f5e" />}
          {toast.variant === 'info' && <Info size={16} color="#38bdf8" />}
          <span>{toast.text}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ padding: '4px 10px', fontSize: 12, marginLeft: 4 }}
              onClick={toast.onAction}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
