import type React from 'react';

export const CHART_COLORS = {
  accent: '#E6392E',
  barCrimson: '#B92D24',
  barCrimsonSoft: 'rgba(230, 57, 46, 0.42)',
  barNeutral: 'var(--bar-neutral)',
  barActive: '#F5F4F0',
  gold: '#F59E0B',
  success: '#34D399',
  warning: '#F59E0B',
  danger: '#F43F5E',
  emeraldBand: 'rgba(52, 211, 153, 0.12)',
  emeraldBandStroke: 'rgba(52, 211, 153, 0.34)',
  info: '#9A9994',
  slate: '#A6A5A0',
  axisText: '#8E8D88',
  labelText: '#F5F4F0',
  gridStroke: 'rgba(245, 244, 240, 0.08)',
  polarGridStroke: 'rgba(245, 244, 240, 0.12)',
  tooltipBg: 'var(--bg-surface)',
  tooltipText: '#F5F4F0',
  tooltipLabel: '#A6A5A0',
} as const;

export const STRENGTH_PATTERN_COLORS = {
  lower: '#F5F4F0',
  push: '#E6392E',
  pull: '#34D399',
  core: '#F59E0B',
  other: '#7A7975',
} as const;

export const CHART_TOOLTIP_CONTENT_STYLE: React.CSSProperties = {
  backgroundColor: CHART_COLORS.tooltipBg,
  border: '1px solid rgba(245, 244, 240, 0.14)',
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
  borderRadius: 6,
  color: CHART_COLORS.tooltipText,
  fontSize: 13,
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
  fontSize: 12,
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
};

export const CHART_CATEGORY_TICK = {
  fill: CHART_COLORS.labelText,
  fontSize: 13,
};
