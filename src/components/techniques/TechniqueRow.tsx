import React, { useRef } from 'react';
import { motion, PanInfo, useMotionValue, useTransform } from 'framer-motion';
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
  onOpenDetail: (techId: string) => void;
  onToggleFocus: (techId: string) => void;
  onToggleStance: (techId: string) => void;
  onQuickLog: (preselect: QuickLogPreselect) => void;
}

const SWIPE_THRESHOLD = 56;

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
    const x = useMotionValue(0);
    const focusRailOpacity = useTransform(x, [0, 10, 36], [0, 0, 1]);
    const logRailOpacity = useTransform(x, [-36, -10, 0], [1, 0, 0]);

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

    const handleDragStart = () => {
      didDragRef.current = true;
    };

    const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      if (info.offset.x <= -SWIPE_THRESHOLD) {
        triggerHaptic('swipeAction');
        onQuickLog({
          topicId: technique.topicId,
          techniqueId: technique.id,
        });
      } else if (info.offset.x >= SWIPE_THRESHOLD) {
        triggerHaptic('swipeAction');
        onToggleFocus(technique.id);
      }
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 120);
    };

    return (
      <div className="tech-row">
        {/* Background swipe reveal rails */}
        <div className="tech-row-swipe-bg" aria-hidden="true">
          <motion.span className="tech-row-swipe-focus" style={{ opacity: focusRailOpacity }}>
            <Target size={14} />
            {isFocused ? 'Poista focus' : 'Focus'}
          </motion.span>
          <motion.span className="tech-row-swipe-log" style={{ opacity: logRailOpacity }}>
            <Plus size={14} />
            Kirjaa
          </motion.span>
        </div>

        <motion.div
          className="tech-row-surface"
          style={{ x }}
          drag="x"
          dragDirectionLock
          dragConstraints={{ left: -88, right: 88 }}
          dragElastic={0.14}
          dragSnapToOrigin
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onClick={(e) => {
            if (didDragRef.current) return;
            if ((e.target as HTMLElement).closest('button, a')) return;
            onOpenDetail(technique.id);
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
                onClick={() => onOpenDetail(technique.id)}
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
        </motion.div>
      </div>
    );
  }
);
TechniqueRow.displayName = 'TechniqueRow';
