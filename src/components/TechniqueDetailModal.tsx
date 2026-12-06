import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ExternalLink, Link2, Save, Search, X } from 'lucide-react';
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

interface TechniqueDetailModalProps {
  technique: Technique | null;
  onClose: () => void;
  onSelectTechnique?: (id: string) => void;
}

type ModalTab = 'info' | 'gameplan' | 'history';

const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
}) => {
  const { data, updateTechnique, showToast } = useTraining();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [activeTab, setActiveTab] = useState<ModalTab>('info');
  const [name, setName] = useState('');
  const [topicId, setTopicId] = useState('');
  const [proficiency, setProficiency] = useState<ProficiencyLevel>('learning');
  const [positionTag, setPositionTag] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [relatedIds, setRelatedIds] = useState<string[]>([]);
  const [relatedSearch, setRelatedSearch] = useState('');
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

  useEffect(() => {
    if (!technique) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (typeof window !== 'undefined' && window.innerWidth >= 768 && nameInputRef.current) {
      nameInputRef.current.focus();
    } else {
      dialogRef.current?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isDirtyRef.current) {
          setPendingAction(() => () => onCloseRef.current());
        } else {
          onCloseRef.current();
        }
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [technique?.id]);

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

  if (!technique) return null;

  const toggleRelated = (id: string) => {
    setRelatedIds((prev) =>
      prev.includes(id) ? prev.filter((rid) => rid !== id) : [...prev, id]
    );
  };

  const safePreviewUrl = sanitizeSafeUrl(videoUrl);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) {
      setActiveTab('info');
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

  return (
    <>
      <div
        className="modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            requestGuardedAction(onClose);
          }
        }}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="modal-card modal-card-tabbed"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="modal-sticky-header">
            <div className="modal-header" style={{ marginBottom: 12 }}>
              <div style={{ minWidth: 0 }}>
                <h2 id={titleId} className="card-title" style={{ margin: 0 }}>
                  {name.trim() || technique.name}
                </h2>
                <p className="card-subtitle">
                  {topicMap.get(topicId)?.name ?? ''} &bull; {PROFICIENCY_LABELS[proficiency]}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => requestGuardedAction(onClose)}
                aria-label="Sulje ikkuna"
              >
                <X size={18} />
              </button>
            </div>

            <div
              className="segmented-control"
              style={{ width: '100%' }}
              role="group"
              aria-label="Tekniikkaikkunan välilehdet"
            >
              <button
                type="button"
                aria-pressed={activeTab === 'info'}
                className={`segmented-btn ${activeTab === 'info' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setActiveTab('info')}
              >
                Tiedot
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'gameplan'}
                className={`segmented-btn ${activeTab === 'gameplan' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setActiveTab('gameplan')}
              >
                Gameplan ({relatedIds.length})
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'history'}
                className={`segmented-btn ${activeTab === 'history' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setActiveTab('history')}
              >
                Historia ({techniqueHistory.length})
              </button>
            </div>
          </div>

          <form
            id="technique-detail-form"
            onSubmit={handleSave}
            className="modal-scroll-body form-stack"
            style={{ gap: 14 }}
          >
            {activeTab === 'info' && (
              <>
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
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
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
                      className="input"
                      style={{ flex: 1, minWidth: 0 }}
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
                    <div className="auth-alert auth-alert-error" role="alert" style={{ marginTop: 6 }}>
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
                    className="textarea"
                    style={{ minHeight: 110 }}
                    placeholder="Yksityiskohdat, otteet, ajoitus..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </>
            )}

            {activeTab === 'gameplan' && (
              <>
                <div>
                  <span className="field-label">
                    <Link2 size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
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
                                style={{ backgroundColor: tTopic?.color ?? '#94a3b8' }}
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
                    <p className="card-subtitle" style={{ margin: 0 }}>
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
                              style={{ backgroundColor: sTopic?.color ?? '#94a3b8' }}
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
                  <div className="input-clear-wrap" style={{ marginBottom: 10 }}>
                    <Search
                      size={14}
                      style={{
                        position: 'absolute',
                        left: 11,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-muted)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      type="text"
                      className="input"
                      style={{ paddingLeft: 32, paddingRight: relatedSearch ? 38 : 12 }}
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
                          <span
                            className="color-dot"
                            style={{ backgroundColor: topic?.color ?? '#94a3b8' }}
                          />
                          {other.name}
                          {other.positionTag && (
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              ({other.positionTag})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'history' && (
              <>
                <div className="inline-row" style={{ gap: 10 }}>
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {techniqueHistory.map((s) => (
                      <div
                        key={s.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: 13,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 6,
                            fontWeight: 600,
                          }}
                        >
                          <span>
                            {parseISODate(s.date).toLocaleDateString('fi-FI')} &bull;{' '}
                            {s.sessionTypes.map((st) => SESSION_TYPE_LABELS[st]).join(', ')}
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }} className="tabular-nums">
                            {s.durationMinutes} min &bull; RPE {s.rpe}/10
                          </span>
                        </div>
                        {s.notes && (
                          <div
                            style={{
                              marginTop: 5,
                              color: 'var(--text-secondary)',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {s.notes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state" style={{ padding: '24px 12px' }}>
                    Tätä tekniikkaa ei ole vielä kirjattu yhteenkään treeniin.
                  </div>
                )}
              </>
            )}
          </form>

          <div className="modal-sticky-footer">
            <span style={{ fontSize: 12, color: isDirty ? '#fbbf24' : 'var(--text-muted)' }}>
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
        </div>
      </div>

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
