import type React from 'react';

export const CHART_COLORS = {
  accent: '#EBEBE6',
  gold: '#D99B26',
  success: '#34A87B',
  warning: '#D99B26',
  danger: '#C94A5A',
  emeraldBand: 'rgba(52, 168, 123, 0.12)',
  emeraldBandStroke: 'rgba(52, 168, 123, 0.30)',
  info: '#71717A',
  slate: '#A1A1AA',
  axisText: 'rgba(244, 244, 242, 0.50)',
  labelText: '#F4F4F2',
  gridStroke: 'rgba(255, 255, 255, 0.06)',
  polarGridStroke: 'rgba(255, 255, 255, 0.10)',
  tooltipBg: '#121214',
  tooltipText: '#F4F4F2',
  tooltipLabel: 'rgba(244, 244, 242, 0.58)',
} as const;

export const STRENGTH_PATTERN_COLORS = {
  lower: '#D4D4CE',
  push: '#7C98B6',
  pull: '#4E9A7E',
  core: '#B89352',
  other: '#52525B',
} as const;

export const CHART_TOOLTIP_CONTENT_STYLE: React.CSSProperties = {
  backgroundColor: CHART_COLORS.tooltipBg,
  border: '1px solid rgba(255, 255, 255, 0.10)',
  borderTop: '1px solid rgba(255, 255, 255, 0.14)',
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.72)',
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
  fontFamily: "'Inter Tight', 'Inter', sans-serif",
};

export const CHART_CATEGORY_TICK = {
  fill: CHART_COLORS.labelText,
  fontSize: 12,
};
