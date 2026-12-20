import type React from 'react';

export const CHART_COLORS = {
  accent: '#D99A2E',
  barNeutral: 'var(--bar-neutral)',
  barActive: '#EFEEE9',
  gold: '#D99A2E',
  success: '#4CC38A',
  warning: '#D99A2E',
  danger: '#E5484D',
  emeraldBand: 'rgba(76, 195, 138, 0.10)',
  emeraldBandStroke: 'rgba(76, 195, 138, 0.28)',
  info: '#86857F',
  slate: '#A1A09A',
  axisText: '#86857F',
  labelText: '#EFEEE9',
  gridStroke: 'rgba(239, 238, 233, 0.06)',
  polarGridStroke: 'rgba(239, 238, 233, 0.09)',
  tooltipBg: 'var(--bg-surface)',
  tooltipText: '#EFEEE9',
  tooltipLabel: '#A1A09A',
} as const;

export const STRENGTH_PATTERN_COLORS = {
  lower: '#D6D4CC',
  push: '#7D95B2',
  pull: '#5AA382',
  core: '#D99A2E',
  other: '#6B6A66',
} as const;

export const CHART_TOOLTIP_CONTENT_STYLE: React.CSSProperties = {
  backgroundColor: CHART_COLORS.tooltipBg,
  border: '1px solid rgba(239, 238, 233, 0.12)',
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
  borderRadius: 10,
  color: CHART_COLORS.tooltipText,
  fontSize: 12,
};

export const CHART_TOOLTIP_ITEM_STYLE: React.CSSProperties = {
  color: CHART_COLORS.tooltipText,
};

export const CHART_TOOLTIP_LABEL_STYLE: React.CSSProperties = {
  color: CHART_COLORS.tooltipLabel,
  fontWeight: 500,
};

export const CHART_AXIS_TICK = {
  fill: CHART_COLORS.axisText,
  fontSize: 11,
  fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
};

export const CHART_CATEGORY_TICK = {
  fill: CHART_COLORS.labelText,
  fontSize: 12,
};
