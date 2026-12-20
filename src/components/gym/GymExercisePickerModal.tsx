import React, { useEffect, useId, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useTraining } from '../../context/TrainingContext';
import { DEFAULT_GYM_REST_SECONDS, getAllGymExercises } from '../../data/gymExercises';
import {
  EQUIPMENT_LABELS,
  EquipmentType,
  GymExercise,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_ORDER,
  MuscleGroup,
} from '../../types/training';
import { CustomSelect } from '../CustomSelect';
import { Modal } from '../Modal';

interface GymExercisePickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (exercise: GymExercise) => void;
  title?: string;
  excludeExerciseIds?: string[];
}

export const GymExercisePickerModal: React.FC<GymExercisePickerModalProps> = ({
  open,
  onClose,
  onSelect,
  title = 'Valitse liike',
  excludeExerciseIds = [],
}) => {
  const titleId = useId();
  const { preferences, addCustomGymExercise } = useTraining();

  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroup | 'all'>('all');
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>('full_body');
  const [customEquipment, setCustomEquipment] = useState<EquipmentType>('barbell');
  const [customRest, setCustomRest] = useState(String(DEFAULT_GYM_REST_SECONDS));

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setMuscleFilter('all');
    setCreatingCustom(false);
    setCustomName('');
    setCustomMuscle('full_body');
    setCustomEquipment('barbell');
    setCustomRest(String(DEFAULT_GYM_REST_SECONDS));
  }, [open]);

  const allExercises = useMemo(
    () => getAllGymExercises(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const excludeSet = useMemo(() => new Set(excludeExerciseIds), [excludeExerciseIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (muscleFilter !== 'all' && ex.muscleGroup !== muscleFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        MUSCLE_GROUP_LABELS[ex.muscleGroup].toLowerCase().includes(q) ||
        EQUIPMENT_LABELS[ex.equipment].toLowerCase().includes(q)
      );
    });
  }, [allExercises, muscleFilter, search]);

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    const parsedRest = Math.min(600, Math.max(0, Number.parseInt(customRest.trim(), 10) || 0));
    const created = addCustomGymExercise({
      name: trimmed,
      muscleGroup: customMuscle,
      equipment: customEquipment,
      defaultRestSeconds: parsedRest,
    });
    setCustomName('');
    setCustomRest(String(DEFAULT_GYM_REST_SECONDS));
    setCreatingCustom(false);
    onSelect(created);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      cardClassName="modal-card-wide gym-picker-modal"
    >
      <div className="modal-header gym-modal-header">
        <h2 id={titleId} className="card-title modal-title-reset">
          {title}
        </h2>
        <button
          type="button"
          className="btn btn-ghost modal-close-btn"
          onClick={onClose}
          aria-label="Sulje"
        >
          <X size={18} />
        </button>
      </div>

      {creatingCustom ? (
        <form onSubmit={handleCreateCustom} className="gym-custom-exercise-form">
          <div>
            <label className="field-label" htmlFor="custom-ex-name">
              Liikkeen nimi
            </label>
            <input
              id="custom-ex-name"
              type="text"
              className="input"
              placeholder="esim. Yhden käden kahvakuulapunnerrus"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="gym-custom-ex-row">
            <div>
              <label className="field-label" htmlFor="custom-ex-muscle">
                Lihasryhmä
              </label>
              <CustomSelect<MuscleGroup>
                id="custom-ex-muscle"
                sheetTitle="Lihasryhmä"
                value={customMuscle}
                onChange={setCustomMuscle}
                options={MUSCLE_GROUP_ORDER.map((mg) => ({
                  value: mg,
                  label: MUSCLE_GROUP_LABELS[mg],
                }))}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="custom-ex-equipment">
                Väline
              </label>
              <CustomSelect<EquipmentType>
                id="custom-ex-equipment"
                sheetTitle="Väline"
                value={customEquipment}
                onChange={setCustomEquipment}
                options={(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => ({
                  value: eq,
                  label: EQUIPMENT_LABELS[eq],
                }))}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="custom-ex-rest">
              Oletuslepo (sekuntia)
            </label>
            <input
              id="custom-ex-rest"
              type="text"
              inputMode="numeric"
              className="input tabular-nums"
              placeholder="0"
              value={customRest}
              onChange={(e) => setCustomRest(e.target.value.replace(/\D/g, ''))}
              onBlur={() => {
                if (customRest.trim() === '') return;
                const parsed = Number.parseInt(customRest.trim(), 10);
                setCustomRest(String(Math.min(600, Math.max(0, Number.isFinite(parsed) ? parsed : 0))));
              }}
            />
          </div>

          <div className="confirm-dialog-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setCreatingCustom(false)}
            >
              Takaisin
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Luo ja valitse
            </button>
          </div>
        </form>
      ) : (
        <div className="gym-picker-body">
          <div className="gym-picker-search-row">
            <div className="input-clear-wrap gym-picker-search-wrap">
              <Search size={15} className="input-search-icon" />
              <input
                type="text"
                className="input input-has-search-icon"
                placeholder="Hae liikettä…"
                aria-label="Hae saliliikettä"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="input-clear-btn"
                  aria-label="Tyhjennä liikehaku"
                  onClick={() => setSearch('')}
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setCreatingCustom(true)}
            >
              <Plus size={14} />
              Oma liike
            </button>
          </div>

          <div className="gym-muscle-chips" role="group" aria-label="Lihasryhmäsuodatus">
            <button
              type="button"
              className={`pill-btn pill-btn-compact ${muscleFilter === 'all' ? 'active' : ''}`}
              onClick={() => setMuscleFilter('all')}
            >
              Kaikki
            </button>
            {MUSCLE_GROUP_ORDER.map((mg) => (
              <button
                key={mg}
                type="button"
                className={`pill-btn pill-btn-compact ${muscleFilter === mg ? 'active' : ''}`}
                onClick={() => setMuscleFilter(mg)}
              >
                {MUSCLE_GROUP_LABELS[mg]}
              </button>
            ))}
          </div>

          <div className="gym-picker-list">
            {filtered.length === 0 ? (
              <div className="empty-state-compact">
                <p>Ei hakua vastaavia liikkeitä.</p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setCustomName(search.trim());
                    setCreatingCustom(true);
                  }}
                >
                  <Plus size={14} />
                  Luo "{search.trim() || 'uusi liike'}"
                </button>
              </div>
            ) : (
              filtered.map((ex) => {
                const alreadyAdded = excludeSet.has(ex.id);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    className={`gym-picker-item ${alreadyAdded ? 'is-added' : ''}`}
                    onClick={() => {
                      onSelect(ex);
                      onClose();
                    }}
                  >
                    <div className="gym-picker-item-main">
                      <span className="gym-picker-item-name">{ex.name}</span>
                      <span className="gym-picker-item-meta">
                        {MUSCLE_GROUP_LABELS[ex.muscleGroup]} &middot;{' '}
                        {EQUIPMENT_LABELS[ex.equipment]}
                      </span>
                    </div>
                    {alreadyAdded && <span className="gym-picker-added-tag">Treenissä</span>}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
