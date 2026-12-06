import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ExternalLink, Link2, Save, Search, X } from 'lucide-react';
import { useTraining } from '../context/TrainingContext';
import {
  PROFICIENCY_LABELS,
  ProficiencyLevel,
  SESSION_TYPE_LABELS,
  Technique,
} from '../types/training';
import { parseISODate } from '../utils/analytics';
import { sanitizeSafeUrl } from '../utils/storage';

interface TechniqueDetailModalProps {
  technique: Technique | null;
  onClose: () => void;
}

const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const TechniqueDetailModal: React.FC<TechniqueDetailModalProps> = ({
  technique,
  onClose,
}) => {
  const { data, updateTechnique, showToast } = useTraining();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  const [name, setName] = useState('');
  const [topicId, setTopicId] = useState('');
  const [proficiency, setProficiency] = useState<ProficiencyLevel>('learning');
  const [positionTag, setPositionTag] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [relatedIds, setRelatedIds] = useState<string[]>([]);
  const [relatedSearch, setRelatedSearch] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => {
    if (!technique) return;
    setName(technique.name);
    setTopicId(technique.topicId);
    setProficiency(technique.proficiency);
    setPositionTag(technique.positionTag ?? '');
    setVideoUrl(technique.videoUrl ?? '');
    setNotes(technique.notes);
    setRelatedIds(technique.relatedTechniqueIds ?? []);
    setRelatedSearch('');
    setUrlError(null);
  }, [technique]);

  useEffect(() => {
    if (!technique) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialogEl = dialogRef.current;
    if (dialogEl) {
      const firstInput = dialogEl.querySelector<HTMLElement>('input, button');
      firstInput?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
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
      previouslyFocused?.focus?.();
    };
  }, [technique, onClose]);

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);

  const otherTechniques = useMemo(() => {
    if (!technique) return [];
    const q = relatedSearch.trim().toLowerCase();
    return data.techniques.filter((t) => {
      if (t.id === technique.id) return false;
      if (q && !t.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.techniques, technique, relatedSearch]);

  const techniqueHistory = useMemo(() => {
    if (!technique) return [];
    return [...data.sessions]
      .filter((s) => s.techniqueIds.includes(technique.id))
      .sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
      );
  }, [data.sessions, technique]);

  if (!technique) return null;

  const toggleRelated = (id: string) => {
    setRelatedIds((prev) =>
      prev.includes(id) ? prev.filter((rid) => rid !== id) : [...prev, id]
    );
  };

  const safePreviewUrl = sanitizeSafeUrl(videoUrl);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const trimmedUrl = videoUrl.trim();
    if (trimmedUrl && !sanitizeSafeUrl(trimmedUrl)) {
      setUrlError('Syötä kelvollinen http://- tai https://-linkki.');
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

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="modal-card modal-card-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-header">
          <div>
            <h2 id={titleId} className="card-title" style={{ margin: 0 }}>
              Muokkaa tekniikkaa &amp; Gameplan
            </h2>
            <p className="card-subtitle">
              Hallitse tietoja, jatkotekniikoita ja selaa harjoitteluhistoriaa
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Sulje ikkuna"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} className="form-stack" style={{ gap: 14 }}>
          <div className="cards-grid-2">
            <div>
              <label className="field-label" htmlFor="detail-tech-name">
                Tekniikan nimi
              </label>
              <input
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

          <div className="cards-grid-2">
            <div>
              <label className="field-label" htmlFor="detail-tech-proficiency">
                Taitotaso
              </label>
              <select
                id="detail-tech-proficiency"
                className="select"
                value={proficiency}
                onChange={(e) => setProficiency(e.target.value as ProficiencyLevel)}
              >
                {PROFICIENCY_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {PROFICIENCY_LABELS[lvl]}
                  </option>
                ))}
              </select>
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
          </div>

          <div>
            <label className="field-label" htmlFor="detail-tech-video">
              Opetusvideon linkki (valinnainen)
            </label>
            <div className="inline-row">
              <input
                id="detail-tech-video"
                type="url"
                className="input"
                style={{ flex: 1 }}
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
              <div className="auth-alert auth-alert-error" style={{ marginTop: 6 }}>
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
              placeholder="Yksityiskohdat, otteet, ajoitus..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div>
            <span className="field-label">
              <Link2 size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              Jatkotekniikat / Ketjutus ({relatedIds.length} valittu)
            </span>
            <div style={{ position: 'relative', marginBottom: 8 }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="text"
                className="input"
                style={{ paddingLeft: 32, paddingTop: 7, paddingBottom: 7, fontSize: 13 }}
                placeholder="Hae ketjutettavia tekniikoita..."
                value={relatedSearch}
                onChange={(e) => setRelatedSearch(e.target.value)}
              />
            </div>
            <div className="pill-group" style={{ maxHeight: 130, overflowY: 'auto', padding: 2 }}>
              {otherTechniques.map((other) => {
                const selected = relatedIds.includes(other.id);
                const topic = topicMap.get(other.topicId);
                return (
                  <button
                    key={other.id}
                    type="button"
                    className={`pill-btn ${selected ? 'active' : ''}`}
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => toggleRelated(other.id)}
                  >
                    <span
                      className="color-dot"
                      style={{ backgroundColor: topic?.color ?? '#94a3b8' }}
                    />
                    {other.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Peruuta
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              <Save size={15} />
              Tallenna muutokset
            </button>
          </div>
        </form>

        {/* Technique Session History */}
        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            marginTop: 18,
            paddingTop: 14,
          }}
        >
          <h3 style={{ margin: '0 0 10px', fontSize: 14, fontFamily: 'var(--font-display)' }}>
            Treenihistoria tälle tekniikalle ({techniqueHistory.length})
          </h3>
          {techniqueHistory.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto' }}>
              {techniqueHistory.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                    <span>
                      {parseISODate(s.date).toLocaleDateString('fi-FI')} &bull;{' '}
                      {s.sessionTypes.map((st) => SESSION_TYPE_LABELS[st]).join(', ')}
                    </span>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {s.durationMinutes} min &bull; RPE {s.rpe}/10
                    </span>
                  </div>
                  {s.notes && (
                    <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>{s.notes}</div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
              Tätä tekniikkaa ei ole vielä kirjattu yhteenkään treeniin.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
