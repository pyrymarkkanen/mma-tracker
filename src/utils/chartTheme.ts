import type React from 'react';

export const CHART_COLORS = {
  accent: '#f43f5e',
  success: '#10b981',
  info: '#38bdf8',
  axisText: '#a1a1aa',
  labelText: '#f4f4f5',
  gridStroke: 'rgba(161, 161, 170, 0.14)',
  polarGridStroke: 'rgba(161, 161, 170, 0.2)',
  tooltipBg: '#1b1d22',
  tooltipText: '#f8fafc',
  tooltipLabel: '#d4d4d8',
} as const;

export const CHART_TOOLTIP_CONTENT_STYLE: React.CSSProperties = {
  backgroundColor: CHART_COLORS.tooltipBg,
  border: '1px solid rgba(255, 255, 255, 0.08)',
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.65)',
  borderRadius: 10,
  color: CHART_COLORS.tooltipText,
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
  fontSize: 12,
};

export const CHART_CATEGORY_TICK = {
  fill: CHART_COLORS.labelText,
  fontSize: 12,
};
