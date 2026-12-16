import React, { useId } from 'react';
import { Dumbbell, X } from 'lucide-react';
import { useGymWorkout } from '../../context/GymWorkoutContext';
import { Modal } from '../Modal';

interface WorkoutTypePickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelectMma: () => void;
  onSelectGym: () => void;
}

const OctagonCageIcon: React.FC = () => (
  <svg
    width={22}
    height={22}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon
      points="7.9 2.2 16.1 2.2 21.8 7.9 21.8 16.1 16.1 21.8 7.9 21.8 2.2 16.1 2.2 7.9"
      strokeWidth={1.85}
    />
    <polygon
      points="9.6 6.2 14.4 6.2 17.8 9.6 17.8 14.4 14.4 17.8 9.6 17.8 6.2 14.4 6.2 9.6"
      strokeWidth={1.35}
      opacity={0.6}
    />
    <line x1="7.9" y1="2.2" x2="9.6" y2="6.2" strokeWidth={1.25} opacity={0.45} />
    <line x1="16.1" y1="2.2" x2="14.4" y2="6.2" strokeWidth={1.25} opacity={0.45} />
    <line x1="21.8" y1="7.9" x2="17.8" y2="9.6" strokeWidth={1.25} opacity={0.45} />
    <line x1="21.8" y1="16.1" x2="17.8" y2="14.4" strokeWidth={1.25} opacity={0.45} />
    <line x1="16.1" y1="21.8" x2="14.4" y2="17.8" strokeWidth={1.25} opacity={0.45} />
    <line x1="7.9" y1="21.8" x2="9.6" y2="17.8" strokeWidth={1.25} opacity={0.45} />
    <line x1="2.2" y1="16.1" x2="6.2" y2="14.4" strokeWidth={1.25} opacity={0.45} />
    <line x1="2.2" y1="7.9" x2="6.2" y2="9.6" strokeWidth={1.25} opacity={0.45} />
  </svg>
);

export const WorkoutTypePickerModal: React.FC<WorkoutTypePickerModalProps> = ({
  open,
  onClose,
  onSelectMma,
  onSelectGym,
}) => {
  const titleId = useId();
  const { activeWorkout } = useGymWorkout();

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      backdropClassName="modal-backdrop-sheet"
      cardClassName="modal-card-sheet workout-picker-sheet"
      autoFocusDesktopOnly
    >
      <div className="workout-picker-container">
        <div className="modal-header modal-header-compact">
          <div>
            <div className="eyebrow">KIRJAA HARJOITUS</div>
            <h2 id={titleId} className="card-title modal-title-reset">
              Valitse treenityyppi
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost modal-close-btn"
            onClick={onClose}
            aria-label="Sulje"
          >
            <X size={18} />
          </button>
        </div>

        <div className="workout-type-grid">
          <button
            type="button"
            className="workout-type-card"
            onClick={() => {
              onClose();
              onSelectMma();
            }}
          >
            <div className="workout-type-icon workout-type-icon-mma">
              <OctagonCageIcon />
            </div>
            <div className="workout-type-body">
              <div className="workout-type-title">Vapaaottelu</div>
            </div>
          </button>

          <button
            type="button"
            className="workout-type-card"
            onClick={() => {
              onClose();
              onSelectGym();
            }}
          >
            <div className="workout-type-icon workout-type-icon-gym">
              <Dumbbell size={22} />
            </div>
            <div className="workout-type-body">
              <div className="workout-type-title">
                Kuntosali
                {activeWorkout && (
                  <span className="workout-type-live-pill">Käynnissä</span>
                )}
              </div>
            </div>
          </button>
        </div>
      </div>
    </Modal>
  );
};
