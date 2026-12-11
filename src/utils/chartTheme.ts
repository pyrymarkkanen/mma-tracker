import type React from 'react';

export const CHART_COLORS = {
  accent: '#E11D48',
  success: '#10B981',
  warning: '#F59E0B',
  info: '#64748B',
  slate: '#94A3B8',
  axisText: '#7C8798',
  labelText: '#F8FAFC',
  gridStroke: 'rgba(255, 255, 255, 0.06)',
  polarGridStroke: 'rgba(255, 255, 255, 0.10)',
  tooltipBg: '#171A21',
  tooltipText: '#F8FAFC',
  tooltipLabel: '#94A3B8',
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
