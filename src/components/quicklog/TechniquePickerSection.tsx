import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, Search, X } from 'lucide-react';
import { Technique, Topic, TrainingSession } from '../../types/training';
import { CustomSelect } from '../CustomSelect';
import { normalizeSearchText } from './formUtils';

interface TechniquePickerSectionProps {
  techniques: Technique[];
  topics: Topic[];
  sessions: TrainingSession[];
  topicIds: string[];
  techniqueIds: string[];
  topicMap: Map<string, Topic>;
  techMap: Map<string, Technique>;
  onToggleTechnique: (techId: string, techTopicId: string) => void;
  onCreateTechnique: (name: string, topicId: string) => void;
}

const INITIAL_TECH_LIMIT = 14;

export const TechniquePickerSection: React.FC<TechniquePickerSectionProps> = React.memo(({
  techniques,
  topics,
  sessions,
  topicIds,
  techniqueIds,
  topicMap,
  techMap,
  onToggleTechnique,
  onCreateTechnique,
}) => {
  const [techSearch, setTechSearch] = useState('');
  const deferredTechSearch = useDeferredValue(techSearch);
  const [showAllTechs, setShowAllTechs] = useState(false);
  const [showNewTech, setShowNewTech] = useState(false);
  const [newTechName, setNewTechName] = useState('');
  const [newTechTopicId, setNewTechTopicId] = useState<string>(
    () => topicIds[0] ?? topics[0]?.id ?? ''
  );
  const prevTopicIdsKeyRef = useRef<string>(topicIds.join('|'));

  useEffect(() => {
    setShowAllTechs(false);
  }, [topicIds]);

  useEffect(() => {
    const nextKey = topicIds.join('|');
    const topicIdsChanged = prevTopicIdsKeyRef.current !== nextKey;
    prevTopicIdsKeyRef.current = nextKey;

    const existsInTopics = topics.some((t) => t.id === newTechTopicId);
    if (topicIdsChanged && topicIds.length > 0 && !topicIds.includes(newTechTopicId)) {
      setNewTechTopicId(topicIds[0]);
    } else if (!newTechTopicId || !existsInTopics) {
      setNewTechTopicId(topicIds[0] ?? topics[0]?.id ?? '');
    }
  }, [topicIds, newTechTopicId, topics]);

  const techRecencyAndCount = useMemo(() => {
    const info = new Map<string, { count: number; lastDate: string }>();
    for (const s of sessions) {
      for (const tid of s.techniqueIds) {
        const cur = info.get(tid);
        if (!cur) {
          info.set(tid, { count: 1, lastDate: s.date });
        } else {
          cur.count += 1;
          if (s.date > cur.lastDate) cur.lastDate = s.date;
        }
      }
    }
    return info;
  }, [sessions]);

  const normalizedSearchMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tech of techniques) {
      map.set(
        tech.id,
        normalizeSearchText(`${tech.name} ${tech.positionTag ?? ''} ${topicMap.get(tech.topicId)?.name ?? ''}`)
      );
    }
    return map;
  }, [techniques, topicMap]);

  const visibleTechniques = useMemo(() => {
    const query = normalizeSearchText(deferredTechSearch.trim());
    const selectedSet = new Set(techniqueIds);

    const filtered = techniques.filter((tech) => {
      if (query) {
        const hay = normalizedSearchMap.get(tech.id) ?? '';
        return hay.includes(query);
      }
      if (topicIds.length > 0) {
        return topicIds.includes(tech.topicId) || selectedSet.has(tech.id);
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aSel = selectedSet.has(a.id) ? 1 : 0;
      const bSel = selectedSet.has(b.id) ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;

      const aStats = techRecencyAndCount.get(a.id);
      const bStats = techRecencyAndCount.get(b.id);
      const aDate = aStats?.lastDate ?? '';
      const bDate = bStats?.lastDate ?? '';
      if (aDate !== bDate) return bDate < aDate ? -1 : 1;

      const aCount = aStats?.count ?? 0;
      const bCount = bStats?.count ?? 0;
      if (aCount !== bCount) return bCount - aCount;

      return a.name.localeCompare(b.name, 'fi');
    });
  }, [techniques, topicIds, techniqueIds, deferredTechSearch, normalizedSearchMap, techRecencyAndCount]);

  const displayedTechniques = useMemo(() => {
    if (deferredTechSearch.trim() !== '' || showAllTechs) return visibleTechniques;
    return visibleTechniques.slice(0, INITIAL_TECH_LIMIT);
  }, [visibleTechniques, deferredTechSearch, showAllTechs]);

  const handleSubmitNewTech = () => {
    const trimmed = newTechName.trim();
    const targetTopic = newTechTopicId || topicIds[0] || topics[0]?.id || '';
    if (!trimmed || !targetTopic) return;
    onCreateTechnique(trimmed, targetTopic);
    setNewTechName('');
    setShowNewTech(false);
  };

  const quickCreateTargetTopicId = topicIds[0] ?? newTechTopicId ?? topics[0]?.id ?? '';
  const quickCreateTopicName = topicMap.get(quickCreateTargetTopicId)?.name;

  return (
    <div>
      <div className="section-head">
        <span className="field-label field-label-inline">
          Harjoitellut tekniikat ({techniqueIds.length} valittu)
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={showNewTech}
          onClick={() => setShowNewTech((v) => !v)}
        >
          <Plus size={14} />
          Lisää tekniikka
        </button>
      </div>

      {techniqueIds.length > 0 && (
        <div className="selected-tech-chips" role="list" aria-label="Valitut tekniikat">
          {techniqueIds.map((tid) => {
            const tech = techMap.get(tid);
            if (!tech) return null;
            return (
              <div key={tid} role="listitem">
                <button
                  type="button"
                  className="selected-tech-chip"
                  aria-label={`Poista tekniikka ${tech.name}`}
                  onClick={() => onToggleTechnique(tech.id, tech.topicId)}
                >
                  <span>{tech.name}</span>
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {showNewTech && (
        <div className="inline-create-panel inline-create-panel-row">
          <input
            type="text"
            className="input flex-1-wide min-w-0"
            aria-label="Uuden tekniikan nimi"
            placeholder="Tekniikan nimi, esim. Calf Kick, D'Arce..."
            maxLength={120}
            value={newTechName}
            onChange={(e) => setNewTechName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleSubmitNewTech();
              }
            }}
          />
          <CustomSelect
            className="filter-select"
            ariaLabel="Uuden tekniikan aihealue"
            sheetTitle="Aihealue"
            value={newTechTopicId}
            onChange={setNewTechTopicId}
            options={topics.map((t) => ({
              value: t.id,
              label: t.name,
              colorDot: t.color,
            }))}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSubmitNewTech}
          >
            Lisää tekniikka
          </button>
        </div>
      )}

      <div className="input-clear-wrap input-with-icon-wrap">
        <Search size={15} className="input-search-icon" />
        <input
          type="text"
          className="input input-has-search-icon"
          aria-label="Hae tekniikkaa"
          placeholder="Hae tekniikkaa"
          value={techSearch}
          onChange={(e) => setTechSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
        {techSearch && (
          <button
            type="button"
            className="input-clear-btn"
            aria-label="Tyhjennä tekniikkahaku"
            onClick={() => setTechSearch('')}
          >
            <X size={15} />
          </button>
        )}
      </div>

      <div className="pill-group">
        {displayedTechniques.map((tech) => {
          const selected = techniqueIds.includes(tech.id);
          const topic = topicMap.get(tech.topicId);
          return (
            <button
              key={tech.id}
              type="button"
              aria-pressed={selected}
              className={`pill-btn ${selected ? 'active' : ''}`}
              onClick={() => onToggleTechnique(tech.id, tech.topicId)}
            >
              {selected ? (
                <Check size={14} />
              ) : (
                <span
                  className="color-dot"
                  style={{ backgroundColor: topic?.color ?? 'var(--text-muted)' }}
                />
              )}
              {tech.name}
              {tech.positionTag && <span className="pill-subtag">({tech.positionTag})</span>}
            </button>
          );
        })}

        {visibleTechniques.length === 0 && (
          <div className="inline-row">
            <span className="muted-note">Ei hakua vastaavia tekniikoita.</span>
            {techSearch.trim() !== '' && quickCreateTargetTopicId && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onCreateTechnique(techSearch.trim(), quickCreateTargetTopicId);
                  setTechSearch('');
                }}
              >
                <Plus size={14} />
                Lisää &ldquo;{techSearch.trim()}&rdquo;
                {quickCreateTopicName ? ` (${quickCreateTopicName})` : ''}
              </button>
            )}
          </div>
        )}
      </div>

      {techSearch.trim() === '' && visibleTechniques.length > INITIAL_TECH_LIMIT && (
        <div className="mt-sm">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowAllTechs((v) => !v)}
          >
            {showAllTechs ? (
              <>
                <ChevronUp size={15} />
                Näytä vähemmän
              </>
            ) : (
              <>
                <ChevronDown size={15} />
                Näytä kaikki ({visibleTechniques.length} tekniikkaa)
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
});
TechniquePickerSection.displayName = 'TechniquePickerSection';
