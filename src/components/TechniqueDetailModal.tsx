import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, ExternalLink, Link2, Save, Search, Trash2, X } from 'lucide-react';
import { useTraining } from '../context/TrainingContext';
import {
  PROFICIENCY_LABELS,
  ProficiencyLevel,
  SESSION_TYPE_LABELS,
  Technique,
} from '../types/training';
import { parseISODate } from '../utils/analytics';
import { sanitizeSafeUrl } from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';
import { Modal } from './Modal';

interface TechniqueDetailModalProps {
  technique: Technique | null;
  onClose: () => void;
  onSelectTechnique?: (id: string) => void;
  onDelete?: (technique: Technique) => void;
}

type ModalTab = 'info' | 'gameplan' | 'history';

const MODAL_TABS: ModalTab[] = ['info', 'gameplan', 'history'];
const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
];

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export const TechniqueDetailModal: React.FC<TechniqueDetailModalProps> = ({
  technique,
  onClose,
  onSelectTechnique,
  onDelete,
}) => {
  const { data, updateTechnique, showToast } = useTraining();
  const titleId = useId();
  const tabBaseId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<ModalTab>('info');
  const [name, setName] = useState('');
  const [topicId, setTopicId] = useState('');
  const [proficiency, setProficiency] = useState<ProficiencyLevel>('learning');
  const [positionTag, setPositionTag] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [relatedIds, setRelatedIds] = useState<string[]>([]);
  const [relatedSearch, setRelatedSearch] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (!technique) return;
    setActiveTab('info');
    setName(technique.name);
    setTopicId(technique.topicId);
    setProficiency(technique.proficiency);
    setPositionTag(technique.positionTag ?? '');
    setVideoUrl(technique.videoUrl ?? '');
    setNotes(technique.notes);
    setRelatedIds(technique.relatedTechniqueIds ?? []);
    setRelatedSearch('');
    setNameError(null);
    setUrlError(null);
    setPendingAction(null);
  }, [technique]);

  const isDirty = useMemo(() => {
    if (!technique) return false;
    return (
      name.trim() !== technique.name ||
      topicId !== technique.topicId ||
      proficiency !== technique.proficiency ||
      positionTag.trim() !== (technique.positionTag ?? '') ||
      videoUrl.trim() !== (technique.videoUrl ?? '') ||
      notes !== technique.notes ||
      !arraysEqual(relatedIds, technique.relatedTechniqueIds ?? [])
    );
  }, [technique, name, topicId, proficiency, positionTag, videoUrl, notes, relatedIds]);

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  const requestGuardedAction = (action: () => void) => {
    if (isDirtyRef.current) {
      setPendingAction(() => action);
    } else {
      action();
    }
  };

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
  const techMap = useMemo(() => new Map(data.techniques.map((t) => [t.id, t])), [data.techniques]);

  const otherTechniques = useMemo(() => {
    if (!technique) return [];
    const q = relatedSearch.trim().toLowerCase();
    return data.techniques.filter((t) => {
      if (t.id === technique.id) return false;
      if (q) {
        const hay = `${t.name} ${t.positionTag ?? ''} ${topicMap.get(t.topicId)?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.techniques, technique, relatedSearch, topicMap]);

  const incomingLinks = useMemo(() => {
    if (!technique) return [];
    return data.techniques.filter(
      (t) => t.id !== technique.id && t.relatedTechniqueIds?.includes(technique.id)
    );
  }, [data.techniques, technique]);

  const techniqueHistory = useMemo(() => {
    if (!technique) return [];
    return [...data.sessions]
      .filter((s) => s.techniqueIds.includes(technique.id))
      .sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
      );
  }, [data.sessions, technique]);

  const historyTotalMinutes = useMemo(
    () => techniqueHistory.reduce((sum, s) => sum + s.durationMinutes, 0),
    [techniqueHistory]
  );

  const toggleRelated = (id: string) => {
    setRelatedIds((prev) =>
      prev.includes(id) ? prev.filter((rid) => rid !== id) : [...prev, id]
    );
  };

  const safePreviewUrl = sanitizeSafeUrl(videoUrl);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!technique) return;

    if (!name.trim()) {
      setNameError('Syötä tekniikalle nimi.');
      setActiveTab('info');
      requestAnimationFrame(() => nameInputRef.current?.focus());
      return;
    }

    const trimmedUrl = videoUrl.trim();
    if (trimmedUrl && !sanitizeSafeUrl(trimmedUrl)) {
      setUrlError('Syötä kelvollinen http://- tai https://-linkki (esim. https://youtube.com/...).');
      setActiveTab('info');
      return;
    }

    updateTechnique(technique.id, {
      name: name.trim(),
      topicId,
      proficiency,
      positionTag: positionTag.trim() || undefined,
      videoUrl: trimmedUrl ? sanitizeSafeUrl(trimmedUrl) : undefined,
      notes,
      relatedTechniqueIds: relatedIds.length > 0 ? relatedIds : undefined,
    });
    showToast(`Tekniikka "${name.trim()}" päivitetty.`);
    onClose();
  };

  const handleNavigateToTechnique = (targetId: string) => {
    if (!onSelectTechnique) return;
    requestGuardedAction(() => onSelectTechnique(targetId));
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(MODAL_TABS[(idx + 1) % MODAL_TABS.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(MODAL_TABS[(idx - 1 + MODAL_TABS.length) % MODAL_TABS.length]);
    }
  };

  return (
    <>
      <Modal
        open={Boolean(technique)}
        onClose={() => requestGuardedAction(onClose)}
        labelledBy={titleId}
        cardClassName="modal-card-tabbed"
        initialFocusRef={nameInputRef}
        autoFocusDesktopOnly
      >
        {technique && (
          <>
            <div className="modal-sticky-header">
              <div className="modal-header modal-header-compact">
                <div className="min-w-0">
                  <h2 id={titleId} className="card-title modal-title-reset">
                    {name.trim() || technique.name}
                  </h2>
                  <p className="card-subtitle inline-row">
                    {topicMap.get(topicId) && (
                      <span
                        className="color-dot"
                        style={{ backgroundColor: topicMap.get(topicId)?.color ?? 'var(--text-muted)' }}
                      />
                    )}
                    <span>
                      {topicMap.get(topicId)?.name ?? ''} &bull; {PROFICIENCY_LABELS[proficiency]}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost modal-close-btn"
                  onClick={() => requestGuardedAction(onClose)}
                  aria-label="Sulje ikkuna"
                >
                  <X size={18} />
                </button>
              </div>

              <div
                className="segmented-control segmented-control-full"
                role="tablist"
                aria-label="Tekniikkaikkunan välilehdet"
              >
                <button
                  id={`${tabBaseId}-tab-info`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'info'}
                  aria-controls={`${tabBaseId}-panel-info`}
                  className={`segmented-btn flex-1 ${activeTab === 'info' ? 'active' : ''}`}
                  onClick={() => setActiveTab('info')}
                  onKeyDown={(e) => handleTabKeyDown(e, 0)}
                >
                  Tiedot
                </button>
                <button
                  id={`${tabBaseId}-tab-gameplan`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'gameplan'}
                  aria-controls={`${tabBaseId}-panel-gameplan`}
                  className={`segmented-btn flex-1 ${activeTab === 'gameplan' ? 'active' : ''}`}
                  onClick={() => setActiveTab('gameplan')}
                  onKeyDown={(e) => handleTabKeyDown(e, 1)}
                >
                  Gameplan ({relatedIds.length})
                </button>
                <button
                  id={`${tabBaseId}-tab-history`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'history'}
                  aria-controls={`${tabBaseId}-panel-history`}
                  className={`segmented-btn flex-1 ${activeTab === 'history' ? 'active' : ''}`}
                  onClick={() => setActiveTab('history')}
                  onKeyDown={(e) => handleTabKeyDown(e, 2)}
                >
                  Historia ({techniqueHistory.length})
                </button>
              </div>
            </div>

            <form
              id="technique-detail-form"
              onSubmit={handleSave}
              className="modal-scroll-body form-stack form-stack-compact"
              noValidate
            >
              {activeTab === 'info' && (
                <div
                  id={`${tabBaseId}-panel-info`}
                  role="tabpanel"
                  aria-labelledby={`${tabBaseId}-tab-info`}
                  className="form-stack form-stack-compact"
                >
                  <div className="cards-grid-2">
                    <div>
                      <label className="field-label" htmlFor="detail-tech-name">
                        Tekniikan nimi
                      </label>
                      <input
                        ref={nameInputRef}
                        id="detail-tech-name"
                        type="text"
                        className="input"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (nameError) setNameError(null);
                        }}
                        required
                      />
                      {nameError && (
                        <p className="field-error-text" role="alert">
                          {nameError}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="field-label" htmlFor="detail-tech-topic">
                        Aihealue
                      </label>
                      <select
                        id="detail-tech-topic"
                        className="select"
                        value={topicId}
                        onChange={(e) => setTopicId(e.target.value)}
                      >
                        {data.topics.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className="field-label">Taitotaso</span>
                    <div className="pill-group" role="group" aria-label="Taitotaso">
                      {PROFICIENCY_LEVELS.map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          aria-pressed={proficiency === lvl}
                          className={`pill-btn ${proficiency === lvl ? 'active' : ''}`}
                          onClick={() => setProficiency(lvl)}
                        >
                          {proficiency === lvl && <Check size={14} />}
                          {PROFICIENCY_LABELS[lvl]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="field-label" htmlFor="detail-tech-position">
                      Positio / Tilanne
                    </label>
                    <input
                      id="detail-tech-position"
                      type="text"
                      className="input"
                      placeholder="Esim. Closed Guard, Häkki, Etäisyys..."
                      value={positionTag}
                      onChange={(e) => setPositionTag(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="field-label" htmlFor="detail-tech-video">
                      Opetusvideon linkki (valinnainen)
                    </label>
                    <div className="inline-row">
                      <input
                        id="detail-tech-video"
                        type="text"
                        inputMode="url"
                        className="input flex-1 min-w-0"
                        placeholder="https://www.youtube.com/watch?v=..."
                        value={videoUrl}
                        onChange={(e) => {
                          setVideoUrl(e.target.value);
                          setUrlError(null);
                        }}
                      />
                      {safePreviewUrl && (
                        <a
                          href={safePreviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          <ExternalLink size={14} />
                          Avaa
                        </a>
                      )}
                    </div>
                    {urlError && (
                      <div className="auth-alert auth-alert-error modal-url-alert" role="alert">
                        {urlError}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="field-label" htmlFor="detail-tech-notes">
                      Avainpointit &amp; muistiinpanot
                    </label>
                    <textarea
                      id="detail-tech-notes"
                      className="textarea textarea-tall"
                      placeholder="Yksityiskohdat, otteet, ajoitus..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>

                  {onDelete && (
                    <div className="modal-danger-row">
                      <button
                        type="button"
                        className="btn btn-ghost-danger btn-sm"
                        onClick={() => {
                          const target = technique;
                          onClose();
                          onDelete(target);
                        }}
                      >
                        <Trash2 size={14} />
                        Poista tekniikka
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'gameplan' && (
                <div
                  id={`${tabBaseId}-panel-gameplan`}
                  role="tabpanel"
                  aria-labelledby={`${tabBaseId}-tab-gameplan`}
                  className="form-stack form-stack-compact"
                >
                  <div>
                    <span className="field-label">
                      <Link2 size={13} className="field-label-icon" />
                      Jatkotekniikat tästä ({relatedIds.length})
                    </span>
                    {relatedIds.length > 0 ? (
                      <div className="pill-group">
                        {relatedIds.map((rid) => {
                          const target = techMap.get(rid);
                          if (!target) return null;
                          const tTopic = topicMap.get(target.topicId);
                          return (
                            <div key={rid} className="gameplan-link-pill">
                              <button
                                type="button"
                                className="gameplan-link-open"
                                onClick={() => handleNavigateToTechnique(rid)}
                                title={`Avaa tekniikka: ${target.name}`}
                              >
                                <span
                                  className="color-dot"
                                  style={{ backgroundColor: tTopic?.color ?? 'var(--text-muted)' }}
                                />
                                <span>{target.name}</span>
                                {onSelectTechnique && <ArrowUpRight size={13} />}
                              </button>
                              <button
                                type="button"
                                className="gameplan-link-remove"
                                aria-label={`Poista ketjutus: ${target.name}`}
                                onClick={() => toggleRelated(rid)}
                              >
                                <X size={13} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="card-subtitle modal-subtitle-reset">
                        Ei vielä ketjutettuja jatkotekniikoita. Valitse alta mitkä tekniikat seuraavat
                        tästä luontevasti.
                      </p>
                    )}
                  </div>

                  {incomingLinks.length > 0 && (
                    <div>
                      <span className="field-label">Ketjutettu tänne ({incomingLinks.length})</span>
                      <div className="pill-group">
                        {incomingLinks.map((src) => {
                          const sTopic = topicMap.get(src.topicId);
                          return (
                            <button
                              key={src.id}
                              type="button"
                              className="pill-btn"
                              onClick={() => handleNavigateToTechnique(src.id)}
                            >
                              <span
                                className="color-dot"
                                style={{ backgroundColor: sTopic?.color ?? 'var(--text-muted)' }}
                              />
                              {src.name}
                              <ArrowUpRight size={13} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="field-label">Lisää tai poista jatkotekniikoita</span>
                    <div className="input-clear-wrap input-with-icon-wrap">
                      <Search size={14} className="input-search-icon" />
                      <input
                        type="text"
                        className="input input-has-search-icon"
                        aria-label="Hae ketjutettavaa tekniikkaa"
                        placeholder="Hae tekniikkaa, positiota tai aihealuetta..."
                        value={relatedSearch}
                        onChange={(e) => setRelatedSearch(e.target.value)}
                      />
                      {relatedSearch && (
                        <button
                          type="button"
                          className="input-clear-btn"
                          aria-label="Tyhjennä ketjutushaku"
                          onClick={() => setRelatedSearch('')}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <div className="pill-group">
                      {otherTechniques.map((other) => {
                        const selected = relatedIds.includes(other.id);
                        const topic = topicMap.get(other.topicId);
                        return (
                          <button
                            key={other.id}
                            type="button"
                            aria-pressed={selected}
                            className={`pill-btn ${selected ? 'active' : ''}`}
                            onClick={() => toggleRelated(other.id)}
                          >
                            {selected ? (
                              <Check size={13} />
                            ) : (
                              <span
                                className="color-dot"
                                style={{ backgroundColor: topic?.color ?? 'var(--text-muted)' }}
                              />
                            )}
                            {other.name}
                            {other.positionTag && (
                              <span className="pill-subtag">({other.positionTag})</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'history' && (
                <div
                  id={`${tabBaseId}-panel-history`}
                  role="tabpanel"
                  aria-labelledby={`${tabBaseId}-tab-history`}
                  className="form-stack form-stack-compact"
                >
                  <div className="inline-row">
                    <span className="badge tabular-nums">
                      {techniqueHistory.length === 1
                        ? '1 treeni'
                        : `${techniqueHistory.length} treeniä`}
                    </span>
                    <span className="badge tabular-nums">{historyTotalMinutes} min yhteensä</span>
                    {techniqueHistory[0] && (
                      <span className="badge">
                        Viimeksi {parseISODate(techniqueHistory[0].date).toLocaleDateString('fi-FI')}
                      </span>
                    )}
                  </div>

                  {techniqueHistory.length > 0 ? (
                    <div className="stack-sm">
                      {techniqueHistory.map((s) => (
                        <div key={s.id} className="tech-history-item">
                          <div className="tech-history-header">
                            <span>
                              {parseISODate(s.date).toLocaleDateString('fi-FI')} &bull;{' '}
                              {s.sessionTypes.map((st) => SESSION_TYPE_LABELS[st]).join(', ')}
                            </span>
                            <span className="tech-history-meta tabular-nums">
                              {s.durationMinutes} min &bull; RPE {s.rpe}/10
                            </span>
                          </div>
                          {s.notes && <div className="tech-history-notes">{s.notes}</div>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state empty-state-compact">
                      Tätä tekniikkaa ei ole vielä kirjattu yhteenkään treeniin.
                    </div>
                  )}
                </div>
              )}
            </form>

            <div className="modal-sticky-footer">
              <span className={`modal-dirty-hint ${isDirty ? 'is-dirty' : ''}`}>
                {isDirty ? 'Tallentamattomia muutoksia' : 'Kaikki muutokset tallennettu'}
              </span>
              <div className="inline-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => requestGuardedAction(onClose)}
                >
                  {isDirty ? 'Peruuta' : 'Sulje'}
                </button>
                <button
                  type="submit"
                  form="technique-detail-form"
                  className="btn btn-primary btn-sm"
                  disabled={!isDirty}
                >
                  <Save size={15} />
                  Tallenna muutokset
                </button>
              </div>
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title="Hylätäänkö tallentamattomat muutokset?"
        description="Olet muokannut tekniikan tietoja tai Gameplan-ketjutusta. Jos jatkat ilman tallennusta, muutokset menetetään."
        confirmLabel="Hylkää muutokset"
        cancelLabel="Jatka muokkaamista"
        confirmVariant="danger"
        onConfirm={() => {
          const action = pendingAction;
          setPendingAction(null);
          action?.();
        }}
        onCancel={() => setPendingAction(null)}
      />
    </>
  );
};
