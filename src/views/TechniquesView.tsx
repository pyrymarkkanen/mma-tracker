import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, PlusCircle, Search, Trash2 } from 'lucide-react';
import { useTraining } from '../context/TrainingContext';
import {
  PROFICIENCY_LABELS,
  ProficiencyLevel,
  TOPIC_COLOR_PRESETS,
  TopicCategory,
} from '../types/training';
import { getTechniqueStats } from '../utils/analytics';

interface TechniquesViewProps {
  onQuickLog: (preselect?: { topicId?: string; techniqueId?: string }) => void;
}

type SortKey = 'rusty' | 'most' | 'proficiency' | 'name';

const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
];

export const TechniquesView: React.FC<TechniquesViewProps> = ({ onQuickLog }) => {
  const {
    data,
    addTechnique,
    updateTechnique,
    deleteTechnique,
    addTopic,
    deleteTopic,
    showToast,
  } = useTraining();

  const [search, setSearch] = useState('');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('rusty');

  // Add technique form
  const [showAddTech, setShowAddTech] = useState(false);
  const [newTechName, setNewTechName] = useState('');
  const [newTechTopicId, setNewTechTopicId] = useState<string>(data.topics[0]?.id ?? '');
  const [newTechProficiency, setNewTechProficiency] = useState<ProficiencyLevel>('learning');
  const [newTechNotes, setNewTechNotes] = useState('');

  // Manage topics
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicColor, setNewTopicColor] = useState(TOPIC_COLOR_PRESETS[4]);
  const [newTopicCategory, setNewTopicCategory] = useState<TopicCategory>('other');

  const stats = useMemo(
    () => getTechniqueStats(data.sessions, data.sessions, data.techniques, data.topics),
    [data.sessions, data.techniques, data.topics]
  );

  const filteredStats = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = stats.filter((item) => {
      if (topicFilter !== 'all' && item.technique.topicId !== topicFilter) return false;
      if (q && !item.technique.name.toLowerCase().includes(q)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'most') {
        return b.totalCount - a.totalCount || a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      if (sortBy === 'proficiency') {
        return (
          b.proficiencyScore - a.proficiencyScore ||
          b.totalCount - a.totalCount
        );
      }
      if (sortBy === 'name') {
        return a.technique.name.localeCompare(b.technique.name, 'fi');
      }
      // rusty: longest daysSinceLastPracticed first, never practiced after practiced ones
      const aDays = a.daysSinceLastPracticed ?? -1;
      const bDays = b.daysSinceLastPracticed ?? -1;
      return bDays - aDays || b.totalCount - a.totalCount;
    });
  }, [stats, search, topicFilter, sortBy]);

  const handleAddTechnique = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTechName.trim() || !newTechTopicId) return;
    addTechnique(newTechName, newTechTopicId, newTechProficiency, newTechNotes);
    setNewTechName('');
    setNewTechNotes('');
    setShowAddTech(false);
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicName.trim()) return;
    addTopic(newTopicName, newTopicColor, newTopicCategory);
    setNewTopicName('');
    setShowAddTopic(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tekniikat &amp; Aihealueet</h1>
          <p className="page-subtitle">
            Seuraa taitotasoa, avainpointteja ja tekniikoiden tuoreutta
          </p>
        </div>

        <div className="inline-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowAddTopic((v) => !v)}
          >
            <Plus size={15} />
            Aihealueet ({data.topics.length})
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowAddTech((v) => !v)}
          >
            <PlusCircle size={15} />
            Uusi tekniikka
          </button>
        </div>
      </div>

      {showAddTopic && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">
            <h2 className="card-title">Hallitse aihealueita ja lajeja</h2>
          </div>

          <form onSubmit={handleAddTopic} className="inline-row" style={{ marginBottom: 14 }}>
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: 180 }}
              placeholder="Uusi aihe tai laji (esim. Juoksu, Sali, Lukkopaini)"
              value={newTopicName}
              onChange={(e) => setNewTopicName(e.target.value)}
              required
            />
            <select
              className="select"
              style={{ width: 150 }}
              value={newTopicCategory}
              onChange={(e) => setNewTopicCategory(e.target.value as TopicCategory)}
            >
              <option value="mma">MMA / Kamppailu</option>
              <option value="other">Muu urheilu</option>
            </select>
            <div className="inline-row">
              {TOPIC_COLOR_PRESETS.slice(0, 7).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Väri ${c}`}
                  onClick={() => setNewTopicColor(c)}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    backgroundColor: c,
                    border: newTopicColor === c ? '2px solid #fff' : '2px solid transparent',
                  }}
                />
              ))}
            </div>
            <button type="submit" className="btn btn-primary btn-sm">
              Lisää
            </button>
          </form>

          <div className="pill-group">
            {data.topics.map((topic) => (
              <div
                key={topic.id}
                className="badge"
                style={{ padding: '6px 10px', fontSize: 12 }}
              >
                <span className="color-dot" style={{ backgroundColor: topic.color }} />
                <span>{topic.name}</span>
                <span style={{ color: 'var(--text-muted)' }}>
                  ({topic.category === 'mma' ? 'MMA' : 'Muu'})
                </span>
                {data.topics.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Poista aihe ${topic.name}`}
                    onClick={() => deleteTopic(topic.id)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      marginLeft: 4,
                      color: 'var(--text-muted)',
                      display: 'inline-flex',
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {showAddTech && (
        <form onSubmit={handleAddTechnique} className="card form-stack" style={{ marginBottom: 16 }}>
          <h2 className="card-title">
            <BookOpen size={17} color="var(--accent)" />
            Lisää uusi tekniikka
          </h2>
          <div className="cards-grid-2">
            <div>
              <label className="field-label" htmlFor="new-tech-name">
                Tekniikan nimi
              </label>
              <input
                id="new-tech-name"
                type="text"
                className="input"
                placeholder="Esim. Calf Kick, Heel Hook, D'Arce"
                value={newTechName}
                onChange={(e) => setNewTechName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="field-label" htmlFor="new-tech-topic">
                Aihealue
              </label>
              <select
                id="new-tech-topic"
                className="select"
                value={newTechTopicId}
                onChange={(e) => setNewTechTopicId(e.target.value)}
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
            <span className="field-label">Lähtötaso</span>
            <div className="pill-group">
              {PROFICIENCY_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`pill-btn ${newTechProficiency === lvl ? 'active' : ''}`}
                  onClick={() => setNewTechProficiency(lvl)}
                >
                  {PROFICIENCY_LABELS[lvl]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="new-tech-notes">
              Muistiinpanot / Avainpointit
            </label>
            <input
              id="new-tech-notes"
              type="text"
              className="input"
              placeholder="Mikä yksityiskohta tekee tekniikasta toimivan?"
              value={newTechNotes}
              onChange={(e) => setNewTechNotes(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowAddTech(false)}
            >
              Peruuta
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Tallenna tekniikka
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="inline-row" style={{ marginBottom: 12 }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 36 }}
              placeholder="Hae tekniikkaa nimellä..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select"
            aria-label="Järjestys"
            style={{ width: 200 }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
          >
            <option value="rusty">Kauimmin tauolla</option>
            <option value="most">Eniten treenattu</option>
            <option value="proficiency">Taitotaso</option>
            <option value="name">Nimi A–Ö</option>
          </select>
        </div>

        <div className="pill-group">
          <button
            type="button"
            className={`pill-btn ${topicFilter === 'all' ? 'active' : ''}`}
            onClick={() => setTopicFilter('all')}
          >
            Kaikki ({data.techniques.length})
          </button>
          {data.topics.map((topic) => (
            <button
              key={topic.id}
              type="button"
              className={`pill-btn ${topicFilter === topic.id ? 'active' : ''}`}
              onClick={() => setTopicFilter(topic.id)}
            >
              <span className="color-dot" style={{ backgroundColor: topic.color }} />
              {topic.name}
            </button>
          ))}
        </div>
      </div>

      {/* Technique Cards */}
      <div className="cards-grid-2">
        {filteredStats.map((stat) => {
          const { technique, topic } = stat;
          return (
            <div key={technique.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16, fontFamily: 'var(--font-display)' }}>
                    {technique.name}
                  </div>
                  <div className="inline-row" style={{ marginTop: 6 }}>
                    {topic && (
                      <span className="badge">
                        <span className="color-dot" style={{ backgroundColor: topic.color }} />
                        {topic.name}
                      </span>
                    )}
                    <span className="badge">{stat.totalCount} treeniä</span>
                    {stat.daysSinceLastPracticed !== null ? (
                      <span className={`badge ${stat.isRusty ? 'badge-warn' : 'badge-success'}`}>
                        {stat.daysSinceLastPracticed === 0
                          ? 'Tänään'
                          : `${stat.daysSinceLastPracticed} pv sitten`}
                      </span>
                    ) : (
                      <span className="badge">Ei vielä kirjattu</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={`Poista ${technique.name}`}
                  className="btn btn-ghost btn-sm"
                  onClick={() => deleteTechnique(technique.id)}
                >
                  <Trash2 size={15} />
                </button>
              </div>

              <div>
                <select
                  aria-label={`Taitotaso: ${technique.name}`}
                  className="select"
                  value={technique.proficiency}
                  onChange={(e) => {
                    updateTechnique(technique.id, {
                      proficiency: e.target.value as ProficiencyLevel,
                    });
                    showToast('Taitotaso päivitetty.', 'info');
                  }}
                >
                  {PROFICIENCY_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      Taso: {PROFICIENCY_LABELS[lvl]}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                className="input"
                aria-label={`Muistiinpanot: ${technique.name}`}
                placeholder="Lisää avainpointti tai huomio..."
                value={technique.notes}
                onChange={(e) => updateTechnique(technique.id, { notes: e.target.value })}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    onQuickLog({
                      topicId: technique.topicId,
                      techniqueId: technique.id,
                    })
                  }
                >
                  <PlusCircle size={14} />
                  Kirjaa treeni tästä
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredStats.length === 0 && (
        <div className="card empty-state">Ei hakuehtoja vastaavia tekniikoita.</div>
      )}
    </div>
  );
};
