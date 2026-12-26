import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { TOPIC_COLOR_PRESETS, Topic, TopicCategory } from '../../types/training';
import { Modal } from '../Modal';
import { SegmentedControl } from '../SegmentedControl';

interface ManageTopicsModalProps {
  open: boolean;
  topics: Topic[];
  topicTechCounts: Map<string, number>;
  onClose: () => void;
  onAfterClose?: () => void;
  onAddTopic: (name: string, color: string, category: TopicCategory) => void;
  onUpdateTopic: (id: string, patch: Partial<Pick<Topic, 'name' | 'color' | 'category'>>) => void;
  onRequestDeleteTopic: (topic: Topic) => void;
}

export const ManageTopicsModal: React.FC<ManageTopicsModalProps> = ({
  open,
  topics,
  topicTechCounts,
  onClose,
  onAfterClose,
  onAddTopic,
  onUpdateTopic,
  onRequestDeleteTopic,
}) => {
  const titleId = useId();
  const newNameInputRef = useRef<HTMLInputElement>(null);

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<TopicCategory>('mma');

  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<TopicCategory>('mma');

  useEffect(() => {
    if (!open) return;
    setNewName('');
    setNewCategory('mma');
    setEditingTopic(null);
  }, [open]);

  useEffect(() => {
    if (editingTopic && !topics.some((t) => t.id === editingTopic.id)) {
      setEditingTopic(null);
    }
  }, [editingTopic, topics]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const defaultColor = TOPIC_COLOR_PRESETS[topics.length % TOPIC_COLOR_PRESETS.length];
    onAddTopic(newName.trim(), defaultColor, newCategory);
    setNewName('');
  };

  const startEdit = (topic: Topic) => {
    setEditingTopic(topic);
    setEditName(topic.name);
    setEditCategory(topic.category);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTopic || !editName.trim()) return;
    onUpdateTopic(editingTopic.id, {
      name: editName.trim(),
      color: editingTopic.color,
      category: editCategory,
    });
    setEditingTopic(null);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      labelledBy={titleId}
      cardClassName="modal-card-tabbed"
      initialFocusRef={newNameInputRef}
      autoFocusDesktopOnly
    >
      <div className="modal-sticky-header">
        <div className="modal-header modal-header-compact">
          <div className="min-w-0">
            <h2 id={titleId} className="card-title modal-title-reset">
              Hallitse aihealueita
            </h2>
            <p className="card-subtitle modal-subtitle-reset">
              Lisää, muokkaa tai poista osa-alueita ja lajeja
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

      <div className="modal-scroll-body form-stack form-stack-compact">
        <form onSubmit={handleAdd} className="stack-xs">
          <label className="field-label" htmlFor="modal-new-topic-name">
            Uusi aihealue tai laji
          </label>
          <div className="topic-form-stack">
            <div className="inline-row">
              <input
                ref={newNameInputRef}
                id="modal-new-topic-name"
                type="text"
                className="input flex-1-wide min-w-0"
                placeholder="Esim. Juoksu, Sali, Lukkopaini"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={!newName.trim()}
              >
                <Plus size={14} />
                Lisää
              </button>
            </div>
            <SegmentedControl<TopicCategory>
              role="group"
              size="sm"
              fullWidth
              ariaLabel="Uuden aihealueen kategoria"
              value={newCategory}
              onChange={setNewCategory}
              options={[
                { value: 'mma', label: 'MMA / Kamppailu' },
                { value: 'other', label: 'Muu urheilu' },
              ]}
            />
          </div>
        </form>

        {editingTopic && (
          <form onSubmit={handleSaveEdit} className="inline-create-panel">
            <div className="topic-form-stack">
              <input
                type="text"
                className="input flex-1-wide min-w-0"
                aria-label="Aihealueen nimi"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
              <SegmentedControl<TopicCategory>
                role="group"
                size="sm"
                fullWidth
                ariaLabel="Aihealueen kategoria"
                value={editCategory}
                onChange={setEditCategory}
                options={[
                  { value: 'mma', label: 'MMA / Kamppailu' },
                  { value: 'other', label: 'Muu urheilu' },
                ]}
              />
            </div>
            <div className="form-actions-end">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingTopic(null)}
              >
                Peruuta
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!editName.trim()}>
                <Check size={14} />
                Tallenna
              </button>
            </div>
          </form>
        )}

        <div>
          <span className="field-label">Nykyiset aihealueet ({topics.length})</span>
          <div className="modal-list-group">
            {topics.map((topic) => {
              const count = topicTechCounts.get(topic.id) ?? 0;
              return (
                <div key={topic.id} className="modal-list-row">
                  <div className="modal-list-row-main">
                    <span className="modal-list-row-title">{topic.name}</span>
                    <span className="modal-list-row-sub tabular-nums">
                      {topic.category === 'mma' ? 'MMA / Kamppailu' : 'Muu urheilu'} &bull;{' '}
                      {count === 1 ? '1 tekniikka' : `${count} tekniikkaa`}
                    </span>
                  </div>
                  <div className="modal-list-row-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Muokkaa aihetta ${topic.name}`}
                      onClick={() => startEdit(topic)}
                    >
                      <Edit3 size={14} />
                    </button>
                    {topics.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost-danger btn-sm"
                        aria-label={`Poista aihe ${topic.name}`}
                        onClick={() => onRequestDeleteTopic(topic)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="modal-sticky-footer">
        <span className="modal-dirty-hint tabular-nums">{topics.length} aihealuetta</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          Sulje
        </button>
      </div>
    </Modal>
  );
};
