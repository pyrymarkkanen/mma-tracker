import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Plus, Search, SlidersHorizontal, Star, X } from 'lucide-react';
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
import { formatDecimalFi } from '../../utils/analytics';
import { getExerciseHistory, getExerciseRecords } from '../../utils/gymAnalytics';
import { triggerHaptic } from '../../utils/haptics';
import { Modal } from '../Modal';

interface GymLibraryPanelProps {
  onOpenExerciseDetail: (exerciseId: string) => void;
}

type GymStatusFilter = 'all' | 'pinned' | 'logged' | 'custom';
type GymSortKey = 'name' | 'most' | 'best1rm';

const GYM_LIBRARY_STATE_KEY = 'reflexion_gym_library_filters_v1';
const GYM_STATUS_TABS: GymStatusFilter[] = ['all', 'pinned', 'logged', 'custom'];

interface SavedGymLibraryState {
  search: string;
  statusFilter: GymStatusFilter;
  muscleFilter: MuscleGroup | 'all';
  equipmentFilter: EquipmentType | 'all';
  sortBy: GymSortKey;
}

function loadSavedGymLibraryState(): SavedGymLibraryState {
  const defaults: SavedGymLibraryState = {
    search: '',
    statusFilter: 'all',
    muscleFilter: 'all',
    equipmentFilter: 'all',
    sortBy: 'name',
  };
  try {
    const raw = window.sessionStorage.getItem(GYM_LIBRARY_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedGymLibraryState>;
    const statusFilter: GymStatusFilter =
      parsed.statusFilter && GYM_STATUS_TABS.includes(parsed.statusFilter)
        ? parsed.statusFilter
        : 'all';
    const muscleFilter: MuscleGroup | 'all' =
      parsed.muscleFilter && parsed.muscleFilter in MUSCLE_GROUP_LABELS
        ? parsed.muscleFilter
        : 'all';
    const equipmentFilter: EquipmentType | 'all' =
      parsed.equipmentFilter && parsed.equipmentFilter in EQUIPMENT_LABELS
        ? parsed.equipmentFilter
        : 'all';
    const sortBy: GymSortKey =
      parsed.sortBy === 'most' || parsed.sortBy === 'best1rm' || parsed.sortBy === 'name'
        ? parsed.sortBy
        : 'name';

    return {
      search: typeof parsed.search === 'string' ? parsed.search : '',
      statusFilter,
      muscleFilter,
      equipmentFilter,
      sortBy,
    };
  } catch {
    return defaults;
  }
}

export const GymLibraryPanel: React.FC<GymLibraryPanelProps> = ({ onOpenExerciseDetail }) => {
  const { data, preferences, addCustomGymExercise, togglePinnedGymExercise } = useTraining();

  const initialFilters = useMemo(() => loadSavedGymLibraryState(), []);
  const [search, setSearch] = useState(initialFilters.search);
  const [statusFilter, setStatusFilter] = useState<GymStatusFilter>(initialFilters.statusFilter);
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroup | 'all'>(
    initialFilters.muscleFilter
  );
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentType | 'all'>(
    initialFilters.equipmentFilter
  );
  const [sortBy, setSortBy] = useState<GymSortKey>(initialFilters.sortBy);

  const [expandedGroups, setExpandedGroups] = useState<Set<MuscleGroup>>(() => new Set());
  const [collapsedInFilter, setCollapsedInFilter] = useState<Set<MuscleGroup>>(() => new Set());
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>('full_body');
  const [customEquipment, setCustomEquipment] = useState<EquipmentType>('barbell');
  const [customRest, setCustomRest] = useState(String(DEFAULT_GYM_REST_SECONDS));

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        GYM_LIBRARY_STATE_KEY,
        JSON.stringify({ search, statusFilter, muscleFilter, equipmentFilter, sortBy })
      );
    } catch {
      // Ignore storage errors
    }
  }, [search, statusFilter, muscleFilter, equipmentFilter, sortBy]);

  useEffect(() => {
    setCollapsedInFilter(new Set());
  }, [search, statusFilter, muscleFilter, equipmentFilter]);

  const allExercises = useMemo(
    () => getAllGymExercises(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const pinnedSet = useMemo(
    () => new Set(preferences.pinnedGymExerciseIds ?? []),
    [preferences.pinnedGymExerciseIds]
  );

  const exerciseSummaryMap = useMemo(() => {
    const map = new Map<string, { sessions: number; best1RM: number }>();
    for (const ex of allExercises) {
      const history = getExerciseHistory(data.sessions, ex.id);
      if (history.length === 0) continue;
      const records = getExerciseRecords(history);
      map.set(ex.id, {
        sessions: records.totalSessions,
        best1RM: records.bestEstimated1RM?.value ?? 0,
      });
    }
    return map;
  }, [allExercises, data.sessions]);

  const muscleGroupCounts = useMemo(() => {
    const counts = new Map<MuscleGroup, number>();
    for (const ex of allExercises) {
      counts.set(ex.muscleGroup, (counts.get(ex.muscleGroup) ?? 0) + 1);
    }
    return counts;
  }, [allExercises]);

  const pinnedCount = useMemo(
    () => allExercises.filter((ex) => pinnedSet.has(ex.id)).length,
    [allExercises, pinnedSet]
  );
  const loggedCount = useMemo(
    () => allExercises.filter((ex) => exerciseSummaryMap.has(ex.id)).length,
    [allExercises, exerciseSummaryMap]
  );
  const customCount = useMemo(
    () => allExercises.filter((ex) => Boolean(ex.isCustom)).length,
    [allExercises]
  );

  const drawerFilterCount =
    (muscleFilter !== 'all' ? 1 : 0) +
    (equipmentFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'name' ? 1 : 0);

  const hasActiveFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    muscleFilter !== 'all' ||
    equipmentFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setMuscleFilter('all');
    setEquipmentFilter('all');
    setSortBy('name');
  };

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allExercises.filter((ex) => {
      if (muscleFilter !== 'all' && ex.muscleGroup !== muscleFilter) return false;
      if (equipmentFilter !== 'all' && ex.equipment !== equipmentFilter) return false;
      if (statusFilter === 'pinned' && !pinnedSet.has(ex.id)) return false;
      if (statusFilter === 'logged' && !exerciseSummaryMap.has(ex.id)) return false;
      if (statusFilter === 'custom' && !ex.isCustom) return false;
      if (q) {
        const hay = `${ex.name} ${MUSCLE_GROUP_LABELS[ex.muscleGroup]} ${EQUIPMENT_LABELS[ex.equipment]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'most') {
        const aSessions = exerciseSummaryMap.get(a.id)?.sessions ?? 0;
        const bSessions = exerciseSummaryMap.get(b.id)?.sessions ?? 0;
        return bSessions - aSessions || a.name.localeCompare(b.name, 'fi');
      }
      if (sortBy === 'best1rm') {
        const a1RM = exerciseSummaryMap.get(a.id)?.best1RM ?? 0;
        const b1RM = exerciseSummaryMap.get(b.id)?.best1RM ?? 0;
        return b1RM - a1RM || a.name.localeCompare(b.name, 'fi');
      }
      return a.name.localeCompare(b.name, 'fi');
    });
  }, [
    allExercises,
    search,
    statusFilter,
    muscleFilter,
    equipmentFilter,
    sortBy,
    pinnedSet,
    exerciseSummaryMap,
  ]);

  const muscleGroups = useMemo(() => {
    const byGroup = new Map<MuscleGroup, GymExercise[]>();
    for (const mg of MUSCLE_GROUP_ORDER) {
      byGroup.set(mg, []);
    }
    for (const ex of filteredExercises) {
      const bucket = byGroup.get(ex.muscleGroup);
      if (bucket) bucket.push(ex);
    }
    const groups: { id: MuscleGroup; name: string; items: GymExercise[] }[] = [];
    for (const mg of MUSCLE_GROUP_ORDER) {
      const items = byGroup.get(mg);
      if (items && items.length > 0) {
        groups.push({ id: mg, name: MUSCLE_GROUP_LABELS[mg], items });
      }
    }
    return groups;
  }, [filteredExercises]);

  const toggleGroupCollapsed = (groupId: MuscleGroup) => {
    if (hasActiveFilters) {
      setCollapsedInFilter((prev) => {
        const next = new Set(prev);
        if (next.has(groupId)) next.delete(groupId);
        else next.add(groupId);
        return next;
      });
      return;
    }
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleStatusTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setStatusFilter(GYM_STATUS_TABS[(idx + 1) % GYM_STATUS_TABS.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setStatusFilter(GYM_STATUS_TABS[(idx - 1 + GYM_STATUS_TABS.length) % GYM_STATUS_TABS.length]);
    }
  };

  const handleCreateCustomExercise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    const parsedRest = Math.min(600, Math.max(0, Number.parseInt(customRest.trim(), 10) || 0));
    addCustomGymExercise({
      name: customName.trim(),
      muscleGroup: customMuscle,
      equipment: customEquipment,
      defaultRestSeconds: parsedRest,
    });
    setExpandedGroups((prev) => {
      if (prev.has(customMuscle)) return prev;
      const next = new Set(prev);
      next.add(customMuscle);
      return next;
    });
    setCustomName('');
    setCustomRest(String(DEFAULT_GYM_REST_SECONDS));
    setCustomModalOpen(false);
  };

  const kpiItems: {
    key: GymStatusFilter;
    label: string;
    count: number;
    toneClass?: string;
    ariaLabel?: string;
  }[] = [
    { key: 'all', label: 'Kaikki', count: allExercises.length, ariaLabel: 'Kaikki' },
    {
      key: 'pinned',
      label: 'Kiinnitetyt',
      count: pinnedCount,
      toneClass: pinnedCount > 0 ? 'is-amber' : '',
    },
    { key: 'logged', label: 'Treenatut', count: loggedCount },
    { key: 'custom', label: 'Omat', count: customCount },
  ];

  return (
    <div className="stack-sm">
      <div className="tech-embedded-toolbar">
        <span className="gym-toolbar-count tabular-nums">{allExercises.length} liikettä</span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setCustomModalOpen(true)}
        >
          <Plus size={15} />
          <span>Oma liike</span>
        </button>
      </div>

      {/* Horizontal Swipeable KPI-Filter Strip */}
      <section className="tech-kpi-strip" aria-label="Voimakirjaston yhteenveto">
        <div
          className="tech-kpi-tablist"
          role="tablist"
          aria-label="Saliliikkeiden tilasuodatin"
        >
          {kpiItems.map((item, idx) => {
            const isSelected = statusFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={item.ariaLabel}
                className={`tech-kpi-pill ${isSelected ? 'active' : ''}`}
                onClick={() => setStatusFilter(item.key)}
                onKeyDown={(e) => handleStatusTabKeyDown(e, idx)}
              >
                {isSelected && (
                  <motion.span
                    layoutId="gym-kpi-active-bg"
                    className="tech-kpi-pill-indicator"
                    transition={{ type: 'spring', stiffness: 440, damping: 34, mass: 0.75 }}
                    aria-hidden="true"
                  />
                )}
                <span className="tech-kpi-pill-content">
                  <span className={`tech-kpi-count tabular-nums ${item.toneClass ?? ''}`}>
                    {item.count}
                  </span>
                  <span className="tech-kpi-label">{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Single-Row Search + Suodata Drawer Trigger */}
      <div className="tech-search-row">
        <div className="input-clear-wrap flex-1 min-w-0">
          <Search size={15} className="input-search-icon" />
          <input
            type="text"
            className="input input-has-search-icon"
            aria-label="Hae saliliikettä"
            placeholder="Hae liikettä..."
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
          className={`btn btn-secondary btn-sm tech-filter-drawer-btn ${
            drawerFilterCount > 0 ? 'has-filters' : ''
          }`}
          onClick={() => setFilterDrawerOpen(true)}
          aria-expanded={filterDrawerOpen}
        >
          <SlidersHorizontal size={14} />
          <span>Suodata</span>
          {drawerFilterCount > 0 && (
            <span className="filter-count-badge tabular-nums">{drawerFilterCount}</span>
          )}
        </button>
      </div>

      {/* Muscle-Group Canvas Lists (Collapsed by Default, Hairline Dividers) */}
      {muscleGroups.length > 0 ? (
        <div className="tech-canvas-groups">
          {muscleGroups.map((group) => {
            const isCollapsed = hasActiveFilters
              ? collapsedInFilter.has(group.id)
              : !expandedGroups.has(group.id);
            return (
              <section
                key={group.id}
                className="tech-topic-section"
                aria-label={group.name}
              >
                <button
                  type="button"
                  className="tech-topic-header"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleGroupCollapsed(group.id)}
                >
                  <span className="tech-topic-header-left">
                    <ChevronDown
                      size={14}
                      className={`week-group-chevron ${isCollapsed ? 'collapsed' : ''}`}
                    />
                    <span className="tech-topic-header-name">{group.name}</span>
                  </span>
                  <span className="tech-topic-header-count tabular-nums">
                    {group.items.length === 1 ? '1 liike' : `${group.items.length} liikettä`}
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="tech-canvas-list">
                    {group.items.map((ex) => {
                      const summary = exerciseSummaryMap.get(ex.id);
                      const isPinned = pinnedSet.has(ex.id);
                      return (
                        <div key={ex.id} className="gym-lib-row">
                          <div
                            className="gym-lib-row-surface"
                            onClick={(e) => {
                              if ((e.target as HTMLElement).closest('button')) return;
                              onOpenExerciseDetail(ex.id);
                            }}
                          >
                            <div className="gym-lib-row-main">
                              <div className="tech-row-title-line">
                                {isPinned && (
                                  <span
                                    className="tech-row-focus-dot"
                                    title="Kiinnitetty Voimakehitys-näkymään"
                                    aria-hidden="true"
                                  />
                                )}
                                <button
                                  type="button"
                                  className="tech-row-title-btn"
                                  onClick={() => onOpenExerciseDetail(ex.id)}
                                >
                                  {ex.name}
                                </button>
                              </div>
                              <div className="tech-row-sub">
                                <span>{EQUIPMENT_LABELS[ex.equipment]}</span>
                                {ex.isCustom && (
                                  <>
                                    <span aria-hidden="true">&middot;</span>
                                    <span>Oma</span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="gym-lib-row-right">
                              <span
                                className={`tech-row-freshness tabular-nums ${
                                  summary ? '' : 'is-none'
                                }`}
                              >
                                {summary
                                  ? `${summary.sessions} krt${
                                      summary.best1RM > 0
                                        ? ` · 1RM ${formatDecimalFi(summary.best1RM, 1)} kg`
                                        : ''
                                    }`
                                  : 'Ei kirjattu'}
                              </span>

                              <button
                                type="button"
                                className={`gym-lib-pin-btn ${isPinned ? 'is-pinned' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerHaptic('tap');
                                  togglePinnedGymExercise(ex.id);
                                }}
                                aria-pressed={isPinned}
                                aria-label={
                                  isPinned
                                    ? `Poista kiinnitys: ${ex.name}`
                                    : `Kiinnitä pääliikkeeksi: ${ex.name}`
                                }
                                title="Kiinnitä Trendit → Voima -näkymään"
                              >
                                <Star size={15} fill={isPinned ? 'currentColor' : 'none'} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card empty-state">
          <p className="empty-state-text">Ei hakuehtoja vastaavia liikkeitä.</p>
          {hasActiveFilters && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
              <X size={14} />
              Tyhjennä suodattimet
            </button>
          )}
        </div>
      )}

      {/* Suodata Bottom Sheet Drawer */}
      <Modal
        open={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
        labelledBy="gym-filter-sheet-title"
        backdropClassName="modal-backdrop-sheet"
        cardClassName="modal-card-sheet"
      >
        <div className="quicklog-sheet-header">
          <div className="sheet-drag-handle" aria-hidden="true" />
          <div className="quicklog-sheet-header-row">
            <h2 id="gym-filter-sheet-title" className="quicklog-sheet-title">
              Suodata ja järjestä
            </h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setFilterDrawerOpen(false)}
              aria-label="Sulje suodatin"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="quicklog-sheet-body form-stack form-stack-compact">
          <div>
            <label className="field-label" htmlFor="gym-drawer-muscle">
              Lihasryhmä
            </label>
            <select
              id="gym-drawer-muscle"
              className="select"
              value={muscleFilter}
              onChange={(e) => setMuscleFilter(e.target.value as MuscleGroup | 'all')}
            >
              <option value="all">Kaikki lihasryhmät</option>
              {MUSCLE_GROUP_ORDER.map((mg) => (
                <option key={mg} value={mg}>
                  {MUSCLE_GROUP_LABELS[mg]} ({muscleGroupCounts.get(mg) ?? 0})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="gym-drawer-equipment">
              Väline
            </label>
            <select
              id="gym-drawer-equipment"
              className="select"
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value as EquipmentType | 'all')}
            >
              <option value="all">Kaikki välineet</option>
              {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                <option key={eq} value={eq}>
                  {EQUIPMENT_LABELS[eq]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="gym-drawer-sort">
              Järjestys
            </label>
            <select
              id="gym-drawer-sort"
              className="select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as GymSortKey)}
            >
              <option value="name">Nimi A–Ö</option>
              <option value="most">Eniten treenattu</option>
              <option value="best1rm">Suurin 1RM</option>
            </select>
          </div>
        </div>

        <div className="quicklog-sheet-footer">
          <div className="inline-row row-between">
            {hasActiveFilters ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                <X size={14} />
                Tyhjennä
              </button>
            ) : (
              <span className="muted-note tabular-nums">
                {filteredExercises.length} / {allExercises.length} liikettä
              </span>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setFilterDrawerOpen(false)}
            >
              Valmis
            </button>
          </div>
        </div>
      </Modal>

      {/* Uusi oma liike Modal */}
      <Modal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        labelledBy="custom-library-exercise-title"
      >
        <div className="modal-header modal-header-compact">
          <h2 id="custom-library-exercise-title" className="card-title modal-title-reset">
            Uusi oma liike
          </h2>
          <button
            type="button"
            className="btn btn-ghost modal-close-btn"
            onClick={() => setCustomModalOpen(false)}
            aria-label="Sulje"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleCreateCustomExercise} className="form-stack form-stack-compact">
          <div>
            <label className="field-label" htmlFor="lib-custom-ex-name">
              Liikkeen nimi
            </label>
            <input
              id="lib-custom-ex-name"
              type="text"
              className="input"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="esim. Hiekkasäkin nosto"
              required
            />
          </div>

          <div className="gym-custom-ex-row">
            <div>
              <label className="field-label" htmlFor="lib-custom-ex-muscle">
                Lihasryhmä
              </label>
              <select
                id="lib-custom-ex-muscle"
                className="select"
                value={customMuscle}
                onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)}
              >
                {MUSCLE_GROUP_ORDER.map((mg) => (
                  <option key={mg} value={mg}>
                    {MUSCLE_GROUP_LABELS[mg]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label" htmlFor="lib-custom-ex-equipment">
                Väline
              </label>
              <select
                id="lib-custom-ex-equipment"
                className="select"
                value={customEquipment}
                onChange={(e) => setCustomEquipment(e.target.value as EquipmentType)}
              >
                {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                  <option key={eq} value={eq}>
                    {EQUIPMENT_LABELS[eq]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="lib-custom-ex-rest">
              Oletuslepo (sekuntia)
            </label>
            <input
              id="lib-custom-ex-rest"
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
              onClick={() => setCustomModalOpen(false)}
            >
              Peruuta
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Tallenna liike
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
