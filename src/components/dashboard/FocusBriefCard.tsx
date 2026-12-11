import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, PlusCircle, Search, Target, X } from 'lucide-react';
import { QuickLogPreselect, Technique, Topic } from '../../types/training';
import { ActiveFocusNote, parseISODate } from '../../utils/analytics';
import { MAX_FOCUS_TECHNIQUES } from '../../utils/preferences';
import { normalizeSearchText } from '../quicklog/formUtils';

interface FocusBriefCardProps {
  focusTechniques: Technique[];
  allTechniques: Technique[];
  topics: Topic[];
  topicMap: Map<string, Topic>;
  activeFocus: ActiveFocusNote | null;
  focusTechDaysMap: Map<string, number | null>;
  rustySuggestions: { technique: Technique }[];
  onToggleFocusTechnique: (techId: string) => void;
  onSaveFocusNote: (text: string) => void;
  onDismissFocusNote: () => void;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}

function renderFreshnessBadge(days: number | null | undefined): React.ReactNode {
  if (days === undefined) return null;
  if (days === null) {
    return <span className="focus-chip-age">Uusi</span>;
  }
  if (days === 0) {
    return <span className="focus-chip-fresh">Tänään &check;</span>;
  }
  if (days === 1) {
    return <span className="focus-chip-age">Eilen</span>;
  }
  if (days >= 21) {
    return <span className="focus-chip-rusty">{days} pv</span>;
  }
  return <span className="focus-chip-age">{days} pv</span>;
}

export const FocusBriefCard: React.FC<FocusBriefCardProps> = React.memo(
  ({
    focusTechniques,
    allTechniques,
    topics,
    topicMap,
    activeFocus,
    focusTechDaysMap,
    rustySuggestions,
    onToggleFocusTechnique,
    onSaveFocusNote,
    onDismissFocusNote,
    onQuickLog,
  }) => {
    const [showFocusPicker, setShowFocusPicker] = useState(false);
    const [pickerSearch, setPickerSearch] = useState('');
    const [pickerTopicId, setPickerTopicId] = useState<string>('all');
    const [editingNote, setEditingNote] = useState(false);
    const [noteDraft, setNoteDraft] = useState('');

    const groupedCandidates = useMemo(() => {
      const pinnedSet = new Set(focusTechniques.map((t) => t.id));
      const available = allTechniques.filter((t) => !pinnedSet.has(t.id));
      const byTopic = new Map<string, Technique[]>();
      for (const tech of available) {
        const list = byTopic.get(tech.topicId) ?? [];
        list.push(tech);
        byTopic.set(tech.topicId, list);
      }
      return topics
        .map((topic) => ({ topic, items: byTopic.get(topic.id) ?? [] }))
        .filter((g) => g.items.length > 0);
    }, [allTechniques, focusTechniques, topics]);

    const filteredPickerGroups = useMemo(() => {
      const q = normalizeSearchText(pickerSearch.trim());
      return groupedCandidates
        .filter((g) => pickerTopicId === 'all' || g.topic.id === pickerTopicId)
        .map((g) => ({
          topic: g.topic,
          items: q
            ? g.items.filter((t) => {
                const hay = normalizeSearchText(
                  `${t.name} ${t.positionTag ?? ''} ${g.topic.name}`
                );
                return hay.includes(q);
              })
            : g.items,
        }))
        .filter((g) => g.items.length > 0);
    }, [groupedCandidates, pickerSearch, pickerTopicId]);

    const hasCandidates = groupedCandidates.length > 0;

    const closeFocusPicker = () => {
      setShowFocusPicker(false);
      setPickerSearch('');
      setPickerTopicId('all');
    };

    const handleTogglePicker = () => {
      if (showFocusPicker) {
        closeFocusPicker();
      } else {
        setShowFocusPicker(true);
      }
    };

    const handlePickTechnique = (techId: string) => {
      onToggleFocusTechnique(techId);
      if (focusTechniques.length + 1 >= MAX_FOCUS_TECHNIQUES) {
        closeFocusPicker();
      }
    };

    const handleStartEditNote = () => {
      setNoteDraft(activeFocus?.text ?? '');
      setEditingNote(true);
    };

    const handleSubmitNote = (e: React.FormEvent) => {
      e.preventDefault();
      onSaveFocusNote(noteDraft);
      setEditingNote(false);
    };

    const showWriteFocusBtn = !activeFocus && !editingNote;
    const showAddTechBtn = focusTechniques.length < MAX_FOCUS_TECHNIQUES && hasCandidates;

    return (
      <section className="card focus-brief-card" aria-label="Seuraava treeni">
        <div className="card-header card-header-compact">
          <div>
            <h2 className="card-title">
              <Target size={18} color="var(--accent)" />
              Seuraava treeni
            </h2>
            <p className="card-subtitle">
              Fokushuomio ja kiinnitetyt tekniikat (max {MAX_FOCUS_TECHNIQUES})
            </p>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${focusTechniques.length > 0 ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              if (focusTechniques.length > 0) {
                const focusTopicIds = Array.from(new Set(focusTechniques.map((t) => t.topicId)));
                const focusTechIds = focusTechniques.map((t) => t.id);
                onQuickLog({
                  topicIds: focusTopicIds,
                  techniqueIds: focusTechIds,
                });
              } else {
                onQuickLog();
              }
            }}
          >
            <PlusCircle size={15} />
            {focusTechniques.length > 0 ? 'Kirjaa fokustreeni' : 'Kirjaa treeni'}
          </button>
        </div>

        {editingNote ? (
          <form onSubmit={handleSubmitNote} className="focus-note-editor">
            <input
              type="text"
              maxLength={280}
              className="input flex-1-wide min-w-0"
              aria-label="Seuraavan treenin fokushuomio"
              placeholder="Mihin keskityt seuraavassa treenissä?"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              autoFocus
            />
            <div className="inline-row">
              <button type="submit" className="btn btn-primary btn-sm">
                <Check size={14} />
                Tallenna
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingNote(false)}
              >
                Peruuta
              </button>
            </div>
          </form>
        ) : (
          activeFocus && (
            <div className="focus-quote-box">
              <div className="focus-quote-row">
                <div className="focus-quote-content">
                  <span className="focus-quote-label">
                    Fokus
                    {activeFocus.date
                      ? ` (${parseISODate(activeFocus.date).toLocaleDateString('fi-FI')})`
                      : ''}
                    :
                  </span>{' '}
                  <span>{activeFocus.text}</span>
                </div>
                <div className="focus-quote-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-label="Muokkaa fokushuomiota"
                    title="Muokkaa fokushuomiota"
                    onClick={handleStartEditNote}
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-label="Kuittaa fokus tehdyksi"
                    title="Kuittaa fokus tehdyksi"
                    onClick={onDismissFocusNote}
                  >
                    <Check size={14} />
                    Kuittaa
                  </button>
                </div>
              </div>
            </div>
          )
        )}

        {focusTechniques.length > 0 ? (
          <div className={`pill-group ${activeFocus || editingNote ? 'mt-sm' : ''}`}>
            {focusTechniques.map((tech) => {
              const topic = topicMap.get(tech.topicId);
              const daysSince = focusTechDaysMap.get(tech.id);
              return (
                <div key={tech.id} className="focus-tech-chip">
                  <button
                    type="button"
                    className="focus-tech-chip-open"
                    aria-label={`Kirjaa treeni tekniikalle ${tech.name}`}
                    title={`Kirjaa treeni tekniikalle ${tech.name}`}
                    onClick={() =>
                      onQuickLog({
                        topicId: tech.topicId,
                        techniqueId: tech.id,
                      })
                    }
                  >
                    <span
                      className="color-dot"
                      style={{ backgroundColor: topic?.color ?? 'var(--text-muted)' }}
                    />
                    <span>{tech.name}</span>
                    {renderFreshnessBadge(daysSince)}
                  </button>
                  <button
                    type="button"
                    className="focus-tech-chip-remove"
                    aria-label={`Poista fokustekniikka ${tech.name}`}
                    onClick={() => onToggleFocusTechnique(tech.id)}
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          !activeFocus &&
          !editingNote && (
            <p className="card-subtitle modal-subtitle-reset">
              Kiinnitä 1–3 tekniikkaa tai kirjoita tavoite, niin ne pysyvät mielessä ennen seuraavaa
              treeniä ja eräajastimessa.
            </p>
          )
        )}

        {(showWriteFocusBtn || showAddTechBtn) && (
          <div className="focus-body-actions">
            {showWriteFocusBtn && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-label="Kirjoita fokushuomio"
                onClick={handleStartEditNote}
              >
                <Edit3 size={14} />
                Kirjoita fokus
              </button>
            )}
            {showAddTechBtn && (
              <button
                type="button"
                className={`btn btn-sm ${showFocusPicker ? 'btn-secondary' : 'btn-ghost'}`}
                aria-expanded={showFocusPicker}
                onClick={handleTogglePicker}
              >
                {showFocusPicker ? <X size={14} /> : <Plus size={14} />}
                {showFocusPicker ? 'Sulje valitsin' : 'Lisää tekniikka'}
              </button>
            )}
          </div>
        )}

        {focusTechniques.length === 0 && rustySuggestions.length > 0 && (
          <div className="focus-suggestions-row">
            <span className="muted-note focus-suggestions-label">Ehdotus:</span>
            <div className="pill-group">
              {rustySuggestions.slice(0, 2).map((item) => (
                <button
                  key={item.technique.id}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onToggleFocusTechnique(item.technique.id)}
                >
                  <Plus size={13} />
                  Kiinnitä {item.technique.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {showFocusPicker && hasCandidates && (
          <div
            className="focus-picker-panel"
            role="region"
            aria-label="Valitse kiinnitettävä fokustekniikka"
          >
            <div className="focus-picker-toolbar">
              <div className="input-clear-wrap flex-1 min-w-0">
                <Search size={14} className="input-search-icon" />
                <input
                  type="text"
                  className="input input-has-search-icon"
                  aria-label="Hae fokustekniikkaa"
                  placeholder="Hae tekniikkaa, positiota tai aihetta..."
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      closeFocusPicker();
                    }
                  }}
                />
                {pickerSearch && (
                  <button
                    type="button"
                    className="input-clear-btn"
                    aria-label="Tyhjennä fokustekniikkahaku"
                    onClick={() => setPickerSearch('')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={closeFocusPicker}
              >
                Valmis
              </button>
            </div>

            {groupedCandidates.length > 1 && (
              <div className="focus-picker-topics" role="group" aria-label="Suodata aihealueen mukaan">
                <button
                  type="button"
                  aria-pressed={pickerTopicId === 'all'}
                  className={`pill-btn pill-btn-compact ${pickerTopicId === 'all' ? 'active' : ''}`}
                  onClick={() => setPickerTopicId('all')}
                >
                  Kaikki
                </button>
                {groupedCandidates.map(({ topic }) => (
                  <button
                    key={topic.id}
                    type="button"
                    aria-pressed={pickerTopicId === topic.id}
                    className={`pill-btn pill-btn-compact pill-btn-topic ${
                      pickerTopicId === topic.id ? 'active' : ''
                    }`}
                    style={{ '--pill-color': topic.color } as React.CSSProperties}
                    onClick={() =>
                      setPickerTopicId((prev) => (prev === topic.id ? 'all' : topic.id))
                    }
                  >
                    {topic.name}
                  </button>
                ))}
              </div>
            )}

            <div className="focus-picker-list">
              {filteredPickerGroups.length > 0 ? (
                filteredPickerGroups.map(({ topic, items }) => (
                  <div key={topic.id} className="focus-picker-group">
                    <div className="focus-picker-group-label">
                      <span className="color-dot" style={{ backgroundColor: topic.color }} />
                      <span>{topic.name}</span>
                    </div>
                    <div className="pill-group">
                      {items.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className="focus-picker-option"
                          style={{ '--pill-color': topic.color } as React.CSSProperties}
                          onClick={() => handlePickTechnique(t.id)}
                        >
                          <span className="color-dot" style={{ backgroundColor: topic.color }} />
                          <span>{t.name}</span>
                          {t.positionTag && (
                            <span className="pill-subtag">({t.positionTag})</span>
                          )}
                          <Plus size={13} className="focus-picker-option-plus" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <p className="muted-note">Ei hakua vastaavia tekniikoita.</p>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }
);
FocusBriefCard.displayName = 'FocusBriefCard';
