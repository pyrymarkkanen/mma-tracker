import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  PROFICIENCY_LABELS,
  ProficiencyLevel,
  STANCE_LABELS,
  Stance,
  Technique,
  TechniqueStances,
  Topic,
} from '../../types/training';
import { buildInitialStances, STANCES } from '../../utils/stance';
import { triggerHaptic } from '../../utils/haptics';
import { CustomSelect } from '../CustomSelect';
import { Modal } from '../Modal';
import { SegmentedControl } from '../SegmentedControl';

const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
];

function createEmptyStances(): TechniqueStances {
  return {
    orthodox: { proficiency: 'learning', notes: '' },
    southpaw: { proficiency: 'learning', notes: '' },
  };
}

interface AddTechniqueModalProps {
  open: boolean;
  topics: Topic[];
  defaultTopicId: string;
  initialStance?: Stance;
  onClose: () => void;
  onAfterClose?: () => void;
  onAdd: (
    name: string,
    topicId: string,
    proficiency: ProficiencyLevel,
    notes: string,
    extra?: Partial<Pick<Technique, 'stanceAware' | 'stances'>>
  ) => void;
}

export const AddTechniqueModal: React.FC<AddTechniqueModalProps> = ({
  open,
  topics,
  defaultTopicId,
  initialStance = 'orthodox',
  onClose,
  onAfterClose,
  onAdd,
}) => {
  const titleId = useId();
  const stanceToggleId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [topicId, setTopicId] = useState(defaultTopicId);
  const [proficiency, setProficiency] = useState<ProficiencyLevel>('learning');
  const [notes, setNotes] = useState('');
  const [stanceAware, setStanceAware] = useState(false);
  const [modalStance, setModalStance] = useState<Stance>(initialStance);
  const [stances, setStances] = useState<TechniqueStances>(() => createEmptyStances());

  const prevOpenRef = useRef(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;
    submittedRef.current = false;
    const validDefault =
      defaultTopicId && topics.some((t) => t.id === defaultTopicId)
        ? defaultTopicId
        : topics[0]?.id ?? '';
    setName('');
    setTopicId(validDefault);
    setProficiency('learning');
    setNotes('');
    setStanceAware(false);
    setModalStance(initialStance);
    setStances(createEmptyStances());
  }, [open, defaultTopicId, topics, initialStance]);

  useEffect(() => {
    if (!open) return;
    if (!topicId || !topics.some((t) => t.id === topicId)) {
      const validDefault =
        defaultTopicId && topics.some((t) => t.id === defaultTopicId)
          ? defaultTopicId
          : topics[0]?.id ?? '';
      if (validDefault !== topicId) {
        setTopicId(validDefault);
      }
    }
  }, [open, topicId, topics, defaultTopicId]);

  const currentProficiency = stanceAware ? stances[modalStance].proficiency : proficiency;
  const currentNotes = stanceAware ? stances[modalStance].notes : notes;

  const handleToggleStanceAware = (checked: boolean) => {
    if (checked) {
      setStances(buildInitialStances({ proficiency, notes }, modalStance));
      setStanceAware(true);
    } else {
      const active = stances[modalStance];
      setProficiency(active.proficiency);
      setNotes(active.notes);
      setStanceAware(false);
    }
  };

  const handleSetProficiency = (lvl: ProficiencyLevel) => {
    if (stanceAware) {
      setStances((prev) => ({
        ...prev,
        [modalStance]: { ...prev[modalStance], proficiency: lvl },
      }));
    } else {
      setProficiency(lvl);
    }
  };

  const handleSetNotes = (value: string) => {
    if (stanceAware) {
      setStances((prev) => ({
        ...prev,
        [modalStance]: { ...prev[modalStance], notes: value },
      }));
    } else {
      setNotes(value);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittedRef.current) return;
    if (!name.trim() || !topicId) return;
    submittedRef.current = true;
    if (stanceAware) {
      const cleanStances: TechniqueStances = {
        orthodox: {
          proficiency: stances.orthodox.proficiency,
          notes: stances.orthodox.notes.trim(),
        },
        southpaw: {
          proficiency: stances.southpaw.proficiency,
          notes: stances.southpaw.notes.trim(),
        },
      };
      onAdd(
        name.trim(),
        topicId,
        cleanStances.orthodox.proficiency,
        cleanStances.orthodox.notes,
        {
          stanceAware: true,
          stances: cleanStances,
        }
      );
    } else {
      onAdd(name.trim(), topicId, proficiency, notes);
    }
    triggerHaptic('success');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      labelledBy={titleId}
      cardClassName="modal-card-tabbed"
      initialFocusRef={nameInputRef}
      autoFocusDesktopOnly
    >
      <div className="modal-sticky-header">
        <div className="modal-header modal-header-compact">
          <div className="min-w-0">
            <h2 id={titleId} className="card-title modal-title-reset">
              Uusi tekniikka
            </h2>
            <p className="card-subtitle modal-subtitle-reset">
              Lisää tekniikka kirjastoon ja määritä lähtötaso
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost modal-close-btn"
            onClick={onClose}
            aria-label="Sulje ikkuna"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <form
        id="add-technique-form"
        onSubmit={handleSubmit}
        className="modal-scroll-body form-stack form-stack-compact"
      >
        <div className="cards-grid-2">
          <div>
            <label className="field-label" htmlFor="modal-new-tech-name">
              Tekniikan nimi
            </label>
            <input
              ref={nameInputRef}
              id="modal-new-tech-name"
              type="text"
              className="input"
              placeholder="Esim. Calf Kick, Heel Hook, D'Arce"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="modal-new-tech-topic">
              Aihealue
            </label>
            <CustomSelect
              id="modal-new-tech-topic"
              sheetTitle="Aihealue"
              value={topicId}
              onChange={setTopicId}
              options={topics.map((t) => ({
                value: t.id,
                label: t.name,
                colorDot: t.color,
              }))}
            />
          </div>
        </div>

        <label className="stance-toggle-row" htmlFor={stanceToggleId}>
          <input
            id={stanceToggleId}
            type="checkbox"
            className="stance-toggle-checkbox"
            checked={stanceAware}
            onChange={(e) => handleToggleStanceAware(e.target.checked)}
          />
          <span className="stance-toggle-copy">
            <span className="stance-toggle-title">
              Huomioi asennot (Orthodox / Southpaw)
            </span>
            <span className="stance-toggle-desc">
              Oma taitotaso, muistiinpanot ja gameplan kummallekin asennolle
            </span>
          </span>
        </label>

        {stanceAware && (
          <div className="modal-stance-bar">
            <span className="modal-stance-bar-label">Muokattava asento</span>
            <SegmentedControl<Stance>
              role="tablist"
              ariaLabel="Muokattava asento"
              size="sm"
              layoutGroupId="add-tech-stance-tab"
              value={modalStance}
              onChange={setModalStance}
              options={STANCES.map((st) => ({ value: st, label: STANCE_LABELS[st] }))}
            />
          </div>
        )}

        <div>
          <span className="field-label">
            {stanceAware ? `Lähtötaso · ${STANCE_LABELS[modalStance]}` : 'Lähtötaso'}
          </span>
          <div
            className="segmented-control segmented-control-sm segmented-control-grid-mobile"
            role="group"
            aria-label="Lähtötaso"
          >
            {PROFICIENCY_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                aria-pressed={currentProficiency === lvl}
                className={`segmented-btn ${currentProficiency === lvl ? 'active' : ''}`}
                onClick={() => handleSetProficiency(lvl)}
              >
                {PROFICIENCY_LABELS[lvl]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="modal-new-tech-notes">
            {stanceAware
              ? `Muistiinpanot / Avainpointit · ${STANCE_LABELS[modalStance]}`
              : 'Muistiinpanot / Avainpointit'}
          </label>
          <textarea
            id="modal-new-tech-notes"
            className="textarea"
            placeholder="Mikä yksityiskohta tekee tekniikasta toimivan?"
            maxLength={10000}
            value={currentNotes}
            onChange={(e) => handleSetNotes(e.target.value)}
          />
        </div>
      </form>

      <div className="modal-sticky-footer">
        <span className="modal-dirty-hint">Lisää uusi tekniikka kirjastoon</span>
        <div className="inline-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Peruuta
          </button>
          <button
            type="submit"
            form="add-technique-form"
            className="btn btn-primary btn-sm"
            disabled={!name.trim() || !topicId}
          >
            Tallenna tekniikka
          </button>
        </div>
      </div>
    </Modal>
  );
};
