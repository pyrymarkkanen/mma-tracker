import React, { createContext, useContext } from 'react';
import { Settings } from 'lucide-react';

export interface MobileHeaderSyncPill {
  label: string;
  shortLabel: string;
  pillClass: string;
  icon: React.ReactNode;
}

export interface HeaderActionsContextValue {
  isSettingsActive: boolean;
  onOpenSettings: () => void;
  onOpenSyncSettings: () => void;
  syncPill: MobileHeaderSyncPill | null;
}

export const HeaderActionsContext = createContext<HeaderActionsContextValue | null>(null);

/** Inline mobile top-right controls (dynamic sync alert pill + Settings gear) anchored inside view headers. */
export const MobileHeaderActions: React.FC<{ hideSettings?: boolean }> = ({
  hideSettings = false,
}) => {
  const ctx = useContext(HeaderActionsContext);
  if (!ctx) return null;

  const { isSettingsActive, onOpenSettings, onOpenSyncSettings, syncPill } = ctx;

  if (!syncPill && hideSettings) return null;

  return (
    <div className="mobile-header-actions">
      {syncPill && (
        <button
          type="button"
          className={`mobile-sync-pill ${syncPill.pillClass}`}
          onClick={onOpenSyncSettings}
          title={syncPill.label}
          aria-label={`Pilvisynkronointi: ${syncPill.label}`}
        >
          {syncPill.icon}
          <span>{syncPill.shortLabel}</span>
        </button>
      )}
      {!hideSettings && (
        <button
          type="button"
          className={`mobile-icon-btn ${isSettingsActive ? 'active' : ''}`}
          onClick={onOpenSettings}
          aria-current={isSettingsActive ? 'page' : undefined}
          aria-label="Asetukset"
          title="Asetukset"
        >
          <Settings size={18} />
        </button>
      )}
    </div>
  );
};
