import type React from 'react';

export const CHART_COLORS = {
  accent: '#38BDF8',
  gold: '#FBBF24',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#F43F5E',
  emeraldBand: 'rgba(16, 185, 129, 0.11)',
  emeraldBandStroke: 'rgba(16, 185, 129, 0.28)',
  info: '#64748B',
  slate: '#94A3B8',
  axisText: '#7C899E',
  labelText: '#F4F7FB',
  gridStroke: 'rgba(255, 255, 255, 0.06)',
  polarGridStroke: 'rgba(255, 255, 255, 0.10)',
  tooltipBg: '#151B26',
  tooltipText: '#F4F7FB',
  tooltipLabel: '#9AA7BD',
} as const;

export const CHART_TOOLTIP_CONTENT_STYLE: React.CSSProperties = {
  backgroundColor: CHART_COLORS.tooltipBg,
  border: '1px solid rgba(255, 255, 255, 0.10)',
  borderTop: '1px solid rgba(255, 255, 255, 0.16)',
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.65)',
  borderRadius: 12,
  color: CHART_COLORS.tooltipText,
  fontSize: 12,
};

export const CHART_TOOLTIP_ITEM_STYLE: React.CSSProperties = {
  color: CHART_COLORS.tooltipText,
};

export const CHART_TOOLTIP_LABEL_STYLE: React.CSSProperties = {
  color: CHART_COLORS.tooltipLabel,
  fontWeight: 600,
};

export const CHART_AXIS_TICK = {
  fill: CHART_COLORS.axisText,
  fontSize: 11,
  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
};

export const CHART_CATEGORY_TICK = {
  fill: CHART_COLORS.labelText,
  fontSize: 12,
};
