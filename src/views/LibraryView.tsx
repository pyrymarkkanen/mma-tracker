import React, { Suspense, lazy, useEffect, useState } from 'react';
import { MobileHeaderActions } from '../components/MobileHeaderActions';
import { SegmentedControl } from '../components/SegmentedControl';
import { useTabDirection } from '../hooks/useTabDirection';
import { QuickLogPreselect } from '../types/training';
import { TechniquesView } from './TechniquesView';

const GymLibraryPanel = lazy(() =>
  import('../components/gym/GymLibraryPanel').then((m) => ({ default: m.GymLibraryPanel }))
);

export type LibrarySection = 'mma' | 'strength';

const LIBRARY_SECTION_KEY = 'reflexion_library_section_v1';

function loadSavedLibrarySection(): LibrarySection {
  try {
    const raw = window.sessionStorage.getItem(LIBRARY_SECTION_KEY);
    return raw === 'strength' ? 'strength' : 'mma';
  } catch {
    return 'mma';
  }
}

interface LibraryViewProps {
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onOpenExerciseDetail: (exerciseId: string, sourceEl?: HTMLElement | null) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  onQuickLog,
  onOpenExerciseDetail,
}) => {
  const [section, setSection] = useState<LibrarySection>(() => loadSavedLibrarySection());
  const sectionDir = useTabDirection(section, ['mma', 'strength'] as const);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(LIBRARY_SECTION_KEY, section);
    } catch {
      // Ignore storage errors
    }
  }, [section]);

  return (
    <div className="page-narrow stack-sm">
      <div className="page-header page-header-tight">
        <div className="tech-title-cluster">
          <h1 className="page-title">Kirjasto</h1>
          <SegmentedControl<LibrarySection>
            role="tablist"
            ariaLabel="Kirjaston osio"
            size="sm"
            layoutGroupId="library-section-tab"
            value={section}
            onChange={setSection}
            options={[
              { value: 'mma', label: 'Laji' },
              { value: 'strength', label: 'Voima' },
            ]}
          />
        </div>

        <div className="page-header-actions">
          <MobileHeaderActions />
        </div>
      </div>

      {section === 'mma' ? (
        <div
          key="mma"
          className={`tab-panel-slide ${sectionDir !== 'none' ? `is-dir-${sectionDir}` : ''}`}
        >
          <TechniquesView embedded onQuickLog={onQuickLog} />
        </div>
      ) : (
        <div
          key="strength"
          className={`tab-panel-slide ${sectionDir !== 'none' ? `is-dir-${sectionDir}` : ''}`}
        >
          <Suspense
            fallback={
              <div className="view-skeleton" aria-busy="true" aria-label="Ladataan voimakirjastoa">
                <div className="skeleton-card skeleton-card-brief" />
                <div className="skeleton-card skeleton-card-tall" />
              </div>
            }
          >
            <GymLibraryPanel onOpenExerciseDetail={onOpenExerciseDetail} />
          </Suspense>
        </div>
      )}
    </div>
  );
};

export default LibraryView;
