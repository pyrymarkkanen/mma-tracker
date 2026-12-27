import React, { useRef } from 'react';
import { ArrowLeftRight, ExternalLink, Plus, Target } from 'lucide-react';
import {
  PROFICIENCY_LABELS,
  PROFICIENCY_ORDER,
  QuickLogPreselect,
  STANCE_LABELS,
  Stance,
} from '../../types/training';
import { TechniqueStat } from '../../utils/analytics';
import { triggerHaptic } from '../../utils/haptics';
import { getTechniqueStanceView, isStanceAware } from '../../utils/stance';
import { sanitizeSafeUrl } from '../../utils/storage';

interface TechniqueRowProps {
  stat: TechniqueStat;
  activeStance: Stance;
  isFocused: boolean;
  onOpenDetail: (techId: string, sourceEl?: HTMLElement | null) => void;
  onToggleFocus: (techId: string) => void;
  onToggleStance: (techId: string) => void;
  onQuickLog: (preselect: QuickLogPreselect) => void;
}

const SWIPE_THRESHOLD = 56;
const MAX_SWIPE_OFFSET = 88;
const DRAG_ACTIVATION_PX = 8;

function clampSwipeOffset(dx: number): number {
  if (dx > MAX_SWIPE_OFFSET) {
    return MAX_SWIPE_OFFSET + (dx - MAX_SWIPE_OFFSET) * 0.14;
  }
  if (dx < -MAX_SWIPE_OFFSET) {
    return -MAX_SWIPE_OFFSET + (dx + MAX_SWIPE_OFFSET) * 0.14;
  }
  return dx;
}

function railOpacityFromX(x: number, dir: 'focus' | 'log'): number {
  if (dir === 'focus') {
    if (x <= 10) return 0;
    if (x >= 36) return 1;
    return (x - 10) / 26;
  }
  if (x >= -10) return 0;
  if (x <= -36) return 1;
  return (-x - 10) / 26;
}

function formatFreshnessText(
  days: number | null,
  isRusty: boolean
): { text: string; ariaLabel: string; tone: 'rusty' | 'none' | 'normal' } {
  if (days === null) {
    return { text: '—', ariaLabel: 'Kokeilematta', tone: 'none' };
  }
  if (days === 0) {
    return { text: 'Tänään', ariaLabel: 'Harjoiteltu tänään', tone: 'normal' };
  }
  if (isRusty) {
    return { text: `${days} pv`, ariaLabel: `Ruostumassa, ${days} päivää sitten`, tone: 'rusty' };
  }
  return { text: `${days} pv`, ariaLabel: `${days} päivää sitten`, tone: 'normal' };
}

export const TechniqueRow: React.FC<TechniqueRowProps> = React.memo(
  ({ stat, activeStance, isFocused, onOpenDetail, onToggleFocus, onToggleStance, onQuickLog }) => {
    const { technique } = stat;
    const stanceView = getTechniqueStanceView(technique, activeStance);
    const stanceAware = isStanceAware(technique);
    const relatedCount = stanceView.relatedTechniqueIds.length;
    const freshness = formatFreshnessText(stat.daysSinceLastPracticed, stat.isRusty);
    const safeVideoUrl = technique.videoUrl ? sanitizeSafeUrl(technique.videoUrl) : undefined;
    const didDragRef = useRef(false);
    const surfaceRef = useRef<HTMLDivElement>(null);
    const focusRailRef = useRef<HTMLSpanElement>(null);
    const logRailRef = useRef<HTMLSpanElement>(null);
    const dragStateRef = useRef<{
      pointerId: number;
      startX: number;
      startY: number;
      lastX: number;
      axisLocked: 'none' | 'x' | 'y';
    } | null>(null);

    const subMetaItems: React.ReactNode[] = [];
    if (stanceAware) {
      const nextStanceLabel =
        activeStance === 'orthodox' ? STANCE_LABELS.southpaw : STANCE_LABELS.orthodox;
      subMetaItems.push(
        <button
          key="stance"
          type="button"
          className="tech-row-stance-btn"
          aria-label={`Vaihda tekniikan ${technique.name} asento (${nextStanceLabel})`}
          title={`Vaihda asento: ${nextStanceLabel}`}
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic('tap');
            onToggleStance(technique.id);
          }}
        >
          <ArrowLeftRight size={11} aria-hidden="true" />
          {STANCE_LABELS[activeStance]}
        </button>
      );
    }
    if (technique.positionTag) {
      subMetaItems.push(<span key="pos">{technique.positionTag}</span>);
    }
    if (relatedCount > 0) {
      subMetaItems.push(<span key="rel">{relatedCount} jatkoa</span>);
    }
    if (safeVideoUrl) {
      subMetaItems.push(
        <a
          key="vid"
          href={safeVideoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="tech-row-link"
          title="Avaa opetusvideo"
        >
          <ExternalLink size={11} />
          Video
        </a>
      );
    }

    const resetDragVisuals = (animateBack: boolean) => {
      const surface = surfaceRef.current;
      const focusRail = focusRailRef.current;
      const logRail = logRailRef.current;
      if (surface) {
        surface.style.transition = animateBack
          ? 'transform 0.2s var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1))'
          : 'none';
        surface.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      if (focusRail) {
        focusRail.style.transition = animateBack ? 'opacity 0.2s ease-out' : 'none';
        focusRail.style.opacity = '0';
      }
      if (logRail) {
        logRail.style.transition = animateBack ? 'opacity 0.2s ease-out' : 'none';
        logRail.style.opacity = '0';
      }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if ((e.target as HTMLElement | null)?.closest('a')) return;
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: 0,
        axisLocked: 'none',
      };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;

      if (state.axisLocked === 'none') {
        if (Math.abs(dx) < DRAG_ACTIVATION_PX && Math.abs(dy) < DRAG_ACTIVATION_PX) {
          return;
        }
        if (Math.abs(dx) > Math.abs(dy)) {
          state.axisLocked = 'x';
          didDragRef.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors in synthetic test environments
          }
          if (surfaceRef.current) surfaceRef.current.style.transition = 'none';
          if (focusRailRef.current) focusRailRef.current.style.transition = 'none';
          if (logRailRef.current) logRailRef.current.style.transition = 'none';
        } else {
          state.axisLocked = 'y';
          return;
        }
      }

      if (state.axisLocked !== 'x') return;

      state.lastX = dx;
      const clamped = clampSwipeOffset(dx);
      if (surfaceRef.current) {
        surfaceRef.current.style.transform = `translate3d(${clamped}px, 0px, 0px)`;
      }
      if (focusRailRef.current) {
        focusRailRef.current.style.opacity = String(railOpacityFromX(clamped, 'focus'));
      }
      if (logRailRef.current) {
        logRailRef.current.style.opacity = String(railOpacityFromX(clamped, 'log'));
      }
    };

    const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;
      dragStateRef.current = null;

      if (state.axisLocked !== 'x') return;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture errors
      }

      const finalDx = state.lastX;
      resetDragVisuals(true);

      if (!cancelled) {
        if (finalDx <= -SWIPE_THRESHOLD) {
          triggerHaptic('swipeAction');
          onQuickLog({
            topicId: technique.topicId,
            techniqueId: technique.id,
          });
        } else if (finalDx >= SWIPE_THRESHOLD) {
          triggerHaptic('swipeAction');
          onToggleFocus(technique.id);
        }
      }

      window.setTimeout(() => {
        didDragRef.current = false;
      }, 120);
    };

    return (
      <div className="tech-row">
        {/* Background swipe reveal rails */}
        <div className="tech-row-swipe-bg" aria-hidden="true">
          <span ref={focusRailRef} className="tech-row-swipe-focus" style={{ opacity: 0 }}>
            <Target size={14} />
            {isFocused ? 'Poista focus' : 'Focus'}
          </span>
          <span ref={logRailRef} className="tech-row-swipe-log" style={{ opacity: 0 }}>
            <Plus size={14} />
            Kirjaa
          </span>
        </div>

        <div
          ref={surfaceRef}
          className="tech-row-surface"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          onClick={(e) => {
            if (didDragRef.current) return;
            if ((e.target as HTMLElement).closest('button, a')) return;
            onOpenDetail(technique.id, surfaceRef.current);
          }}
        >
          <div className="tech-row-main">
            <div className="tech-row-title-line">
              {isFocused && (
                <span
                  className="tech-row-focus-dot"
                  title="Kiinnitetty seuraavan treenin focukseen"
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                className="tech-row-title-btn"
                onClick={() => onOpenDetail(technique.id, surfaceRef.current)}
              >
                {technique.name}
              </button>
            </div>

            {subMetaItems.length > 0 && (
              <div className="tech-row-sub">
                {subMetaItems.map((node, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span aria-hidden="true">&middot;</span>}
                    {node}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          <div className="tech-row-right">
            <div className="tech-row-status">
              <span
                className={`proficiency-bars ${
                  stat.isRusty
                    ? 'proficiency-bars-rusty'
                    : stanceView.proficiency === 'go_to'
                      ? 'proficiency-bars-gold'
                      : 'proficiency-bars-mono'
                }`}
                title={PROFICIENCY_LABELS[stanceView.proficiency]}
                aria-label={`Taitotaso: ${PROFICIENCY_LABELS[stanceView.proficiency]}`}
              >
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={i <= PROFICIENCY_ORDER[stanceView.proficiency] ? 'filled' : ''}
                  />
                ))}
              </span>

              <span
                className={`tech-row-freshness tabular-nums ${
                  freshness.tone === 'rusty'
                    ? 'is-rusty'
                    : freshness.tone === 'none'
                      ? 'is-none'
                      : ''
                }`}
                title={
                  stat.totalCount > 0
                    ? `${stat.totalCount} krt · ${freshness.ariaLabel}`
                    : freshness.ariaLabel
                }
                aria-label={freshness.ariaLabel}
              >
                {freshness.text}
              </span>
            </div>

            <button
              type="button"
              className="tech-row-quicklog-btn"
              aria-label={`Kirjaa treeni tekniikalle ${technique.name}`}
              title={`Kirjaa treeni tekniikalle ${technique.name}`}
              onClick={() => {
                triggerHaptic('tap');
                onQuickLog({
                  topicId: technique.topicId,
                  techniqueId: technique.id,
                });
              }}
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
      </div>
    );
  }
);
TechniqueRow.displayName = 'TechniqueRow';
