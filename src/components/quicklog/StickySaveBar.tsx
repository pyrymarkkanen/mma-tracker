import React from 'react';
import { Save } from 'lucide-react';

interface StickySaveBarProps {
  parsedDuration: number;
  rpe: number;
  sessionLoad: number;
  topicCount: number;
  techniqueCount: number;
  isEditing: boolean;
}

export const StickySaveBar: React.FC<StickySaveBarProps> = ({
  parsedDuration,
  rpe,
  sessionLoad,
  topicCount,
  techniqueCount,
  isEditing,
}) => (
  <div className="sticky-action-bar">
    <div className="sticky-summary">
      <span className="sticky-summary-main tabular-nums">
        {parsedDuration} min &bull; RPE {rpe} &bull; Kuorma {sessionLoad.toLocaleString('fi-FI')}
      </span>
      <span className="sticky-summary-meta">
        {topicCount} {topicCount === 1 ? 'aihe' : 'aihetta'} &bull; {techniqueCount}{' '}
        {techniqueCount === 1 ? 'tekniikka' : 'tekniikkaa'} &bull; kesto &times; RPE
      </span>
    </div>

    <div className="sticky-save-actions">
      <button type="submit" className="btn btn-primary sticky-submit-btn">
        <Save size={17} />
        {isEditing ? 'Tallenna muutokset' : 'Tallenna treeni'}
      </button>
    </div>
  </div>
);
