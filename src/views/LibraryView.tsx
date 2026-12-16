import React, { useEffect, useState } from 'react';
import { MobileHeaderActions } from '../components/MobileHeaderActions';
import { SegmentedControl } from '../components/SegmentedControl';
import { GymLibraryPanel } from '../components/gym/GymLibraryPanel';
import { QuickLogPreselect } from '../types/training';
import { TechniquesView } from './TechniquesView';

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
  onOpenExerciseDetail: (exerciseId: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  onQuickLog,
  onOpenExerciseDetail,
}) => {
  const [section, setSection] = useState<LibrarySection>(() => loadSavedLibrarySection());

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
        <TechniquesView embedded onQuickLog={onQuickLog} />
      ) : (
        <GymLibraryPanel onOpenExerciseDetail={onOpenExerciseDetail} />
      )}
    </div>
  );
};

export default LibraryView;
