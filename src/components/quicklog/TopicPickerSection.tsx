import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import {
  TOPIC_COLOR_NAMES,
  TOPIC_COLOR_PRESETS,
  Topic,
  TopicCategory,
} from '../../types/training';
import { SegmentedControl } from '../SegmentedControl';

interface TopicPickerSectionProps {
  topics: Topic[];
  selectedTopicIds: string[];
  topicError: boolean;
  sectionRef: React.RefObject<HTMLFieldSetElement>;
  firstTopicRef: React.RefObject<HTMLButtonElement>;
  onToggleTopic: (id: string) => void;
  onCreateTopic: (name: string, color: string, category: TopicCategory) => void;
}

export const TopicPickerSection: React.FC<TopicPickerSectionProps> = React.memo(({
  topics,
  selectedTopicIds,
  topicError,
  sectionRef,
  firstTopicRef,
  onToggleTopic,
  onCreateTopic,
}) => {
  const [showNewTopic, setShowNewTopic] = useState(() => topics.length === 0);
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicColor, setNewTopicColor] = useState(TOPIC_COLOR_PRESETS[3]);
  const [newTopicCategory, setNewTopicCategory] = useState<TopicCategory>('other');

  const handleSubmitNewTopic = () => {
    const trimmed = newTopicName.trim();
    if (!trimmed) return;
    onCreateTopic(trimmed, newTopicColor, newTopicCategory);
    setNewTopicName('');
    setShowNewTopic(false);
  };

  return (
    <fieldset
      ref={sectionRef}
      className={`fieldset-reset ${topicError ? 'field-error-box' : ''}`}
    >
      <div className="section-head">
        <legend className="field-label field-label-inline">
          Aihealueet <span className="field-required">*</span>
        </legend>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={showNewTopic}
          onClick={() => setShowNewTopic((v) => !v)}
        >
          <Plus size={14} />
          Uusi aihe
        </button>
      </div>

      {showNewTopic && (
        <div className="inline-create-panel">
          <div className="topic-form-stack">
            <input
              type="text"
              className="input flex-1-wide min-w-0"
              aria-label="Uuden aihealueen nimi"
              placeholder="Esim. Juoksu, Voimaharjoittelu, Paini..."
              maxLength={120}
              value={newTopicName}
              onChange={(e) => setNewTopicName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSubmitNewTopic();
                }
              }}
            />
            <SegmentedControl<TopicCategory>
              role="group"
              size="sm"
              fullWidth
              ariaLabel="Uuden aihealueen kategoria"
              value={newTopicCategory}
              onChange={setNewTopicCategory}
              options={[
                { value: 'mma', label: 'MMA / Kamppailu' },
                { value: 'other', label: 'Muu urheilu' },
              ]}
            />
          </div>
          <div className="inline-row row-between">
            <div className="inline-row">
              {TOPIC_COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Väri: ${TOPIC_COLOR_NAMES[c] ?? c}`}
                  aria-pressed={newTopicColor === c}
                  className={`color-swatch-btn ${newTopicColor === c ? 'active' : ''}`}
                  onClick={() => setNewTopicColor(c)}
                  style={{ backgroundColor: c }}
                >
                  {newTopicColor === c && <Check size={14} />}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSubmitNewTopic}
            >
              Lisää aihe
            </button>
          </div>
        </div>
      )}

      {topics.length > 0 ? (
        <div className="pill-group">
          {topics.map((topic, idx) => {
            const selected = selectedTopicIds.includes(topic.id);
            return (
              <button
                key={topic.id}
                ref={idx === 0 ? firstTopicRef : undefined}
                type="button"
                aria-pressed={selected}
                className={`pill-btn pill-btn-topic ${selected ? 'active' : ''}`}
                style={{ '--pill-color': topic.color } as React.CSSProperties}
                onClick={() => onToggleTopic(topic.id)}
              >
                {selected ? (
                  <Check size={14} />
                ) : (
                  <span className="color-dot" style={{ backgroundColor: topic.color }} />
                )}
                {topic.name}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="muted-note">Lisää ensimmäinen aihealue yllä olevasta lomakkeesta.</p>
      )}

      {topicError && (
        <p className="field-error-text" role="alert">
          Valitse vähintään yksi aihealue tai tekniikka ennen tallennusta.
        </p>
      )}
    </fieldset>
  );
});
TopicPickerSection.displayName = 'TopicPickerSection';
