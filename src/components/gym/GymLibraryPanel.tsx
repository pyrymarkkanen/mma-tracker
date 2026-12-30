import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Edit3, Plus, Search, SlidersHorizontal, Star, Trash2, X } from 'lucide-react';
import {
  useTrainingActions,
  useTrainingData,
  useTrainingPreferences,
} from '../../context/TrainingContext';
import { getAllGymExercises } from '../../data/gymExercises';
import {
  EQUIPMENT_LABELS,
  EquipmentType,
  GymExercise,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_ORDER,
  MuscleGroup,
} from '../../types/training';
import { formatDecimalFi } from '../../utils/analytics';
import { getGymExerciseSummaries } from '../../utils/gymAnalytics';
import { triggerHaptic } from '../../utils/haptics';
import { Modal } from '../Modal';
import { SegmentedControl } from '../SegmentedControl';
import { SmoothCollapse } from '../SmoothCollapse';
import { CustomGymExerciseModal, DeleteCustomGymExerciseDialog } from './CustomGymExerciseModal';

interface GymLibraryPanelProps {
  onOpenExerciseDetail: (exerciseId: string, sourceEl?: HTMLElement | null) => void;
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
  const { data } = useTrainingData();
  const preferences = useTrainingPreferences();
  const { togglePinnedGymExercise } = useTrainingActions();

  const initialFilters = useMemo(() => loadSavedGymLibraryState(), []);
  const [search, setSearch] = useState(initialFilters.search);
  const deferredSearch = useDeferredValue(search);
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
  const [editingExercise, setEditingExercise] = useState<GymExercise | null>(null);
  const [exerciseToDelete, setExerciseToDelete] = useState<GymExercise | null>(null);

  useEffect(() => {
    const tid = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(
          GYM_LIBRARY_STATE_KEY,
          JSON.stringify({ search, statusFilter, muscleFilter, equipmentFilter, sortBy })
        );
      } catch {
        // Ignore storage errors
      }
    }, 200);
    return () => window.clearTimeout(tid);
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

  const exerciseSummaryMap = useMemo(
    () => getGymExerciseSummaries(data.sessions),
    [data.sessions]
  );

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
    equipmentFilter !== 'all' ||
    sortBy !== 'name';

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setMuscleFilter('all');
    setEquipmentFilter('all');
    setSortBy('name');
  };

  const searchHaystackMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ex of allExercises) {
      map.set(
        ex.id,
        `${ex.name} ${MUSCLE_GROUP_LABELS[ex.muscleGroup]} ${EQUIPMENT_LABELS[ex.equipment]}`.toLowerCase()
      );
    }
    return map;
  }, [allExercises]);

  const filteredExercises = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const list = allExercises.filter((ex) => {
      if (muscleFilter !== 'all' && ex.muscleGroup !== muscleFilter) return false;
      if (equipmentFilter !== 'all' && ex.equipment !== equipmentFilter) return false;
      if (statusFilter === 'pinned' && !pinnedSet.has(ex.id)) return false;
      if (statusFilter === 'logged' && !exerciseSummaryMap.has(ex.id)) return false;
      if (statusFilter === 'custom' && !ex.isCustom) return false;
      if (q) {
        const hay = searchHaystackMap.get(ex.id) ?? '';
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
    deferredSearch,
    searchHaystackMap,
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

  const statusTabRefs = useRef<Partial<Record<GymStatusFilter, HTMLButtonElement | null>>>({});

  const handleStatusTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % GYM_STATUS_TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + GYM_STATUS_TABS.length) % GYM_STATUS_TABS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = GYM_STATUS_TABS.length - 1;
    }
    if (nextIdx === null) return;
    e.preventDefault();
    const nextTab = GYM_STATUS_TABS[nextIdx];
    setStatusFilter(nextTab);
    statusTabRefs.current[nextTab]?.focus();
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
          onClick={() => {
            setEditingExercise(null);
            setCustomModalOpen(true);
          }}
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
                ref={(el) => {
                  statusTabRefs.current[item.key] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={item.ariaLabel}
                className={`tech-kpi-pill ${isSelected ? 'active' : ''}`}
                onClick={() => setStatusFilter(item.key)}
                onKeyDown={(e) => handleStatusTabKeyDown(e, idx)}
              >
                {isSelected && (
                  <span
                    className="tech-kpi-pill-indicator"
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
            placeholder="Hae liikettä"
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

                <SmoothCollapse open={!isCollapsed}>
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
                              onOpenExerciseDetail(ex.id, e.currentTarget);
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
                                  onClick={(e) =>
                                    onOpenExerciseDetail(
                                      ex.id,
                                      (e.currentTarget.closest('.gym-lib-row-surface') as HTMLElement | null) ??
                                        e.currentTarget
                                    )
                                  }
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

                              {ex.isCustom && (
                                <div className="gym-lib-row-actions">
                                  <button
                                    type="button"
                                    className="gym-lib-action-btn"
                                    aria-label={`Muokkaa liikettä ${ex.name}`}
                                    title="Muokkaa liikettä"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingExercise(ex);
                                      setCustomModalOpen(true);
                                    }}
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className="gym-lib-action-btn is-danger"
                                    aria-label={`Poista liike ${ex.name}`}
                                    title="Poista liike"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExerciseToDelete(ex);
                                    }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              )}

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
                </SmoothCollapse>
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
            <span className="field-label">Lihasryhmä</span>
            <div className="pill-group filter-chip-group" role="group" aria-label="Lihasryhmä">
              <button
                type="button"
                aria-pressed={muscleFilter === 'all'}
                className={`pill-btn pill-btn-compact ${muscleFilter === 'all' ? 'active' : ''}`}
                onClick={() => setMuscleFilter('all')}
              >
                Kaikki
              </button>
              {MUSCLE_GROUP_ORDER.map((mg) => (
                <button
                  key={mg}
                  type="button"
                  aria-pressed={muscleFilter === mg}
                  className={`pill-btn pill-btn-compact ${muscleFilter === mg ? 'active' : ''}`}
                  onClick={() => setMuscleFilter(mg)}
                >
                  <span>{MUSCLE_GROUP_LABELS[mg]}</span>
                  <span className="filter-chip-count tabular-nums">
                    {muscleGroupCounts.get(mg) ?? 0}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="field-label">Väline</span>
            <div className="pill-group filter-chip-group" role="group" aria-label="Väline">
              <button
                type="button"
                aria-pressed={equipmentFilter === 'all'}
                className={`pill-btn pill-btn-compact ${equipmentFilter === 'all' ? 'active' : ''}`}
                onClick={() => setEquipmentFilter('all')}
              >
                Kaikki
              </button>
              {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                <button
                  key={eq}
                  type="button"
                  aria-pressed={equipmentFilter === eq}
                  className={`pill-btn pill-btn-compact ${equipmentFilter === eq ? 'active' : ''}`}
                  onClick={() => setEquipmentFilter(eq)}
                >
                  {EQUIPMENT_LABELS[eq]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="field-label">Järjestys</span>
            <SegmentedControl
              role="group"
              size="sm"
              fullWidth
              ariaLabel="Järjestys"
              value={sortBy}
              onChange={setSortBy}
              options={[
                { value: 'name', label: 'Nimi A–Ö' },
                { value: 'most', label: 'Eniten' },
                { value: 'best1rm', label: 'Suurin 1RM' },
              ]}
            />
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

      <CustomGymExerciseModal
        open={customModalOpen}
        exercise={editingExercise}
        onClose={() => {
          setCustomModalOpen(false);
          setEditingExercise(null);
        }}
        onSaved={({ muscleGroup }) => {
          setExpandedGroups((prev) => {
            if (prev.has(muscleGroup)) return prev;
            const next = new Set(prev);
            next.add(muscleGroup);
            return next;
          });
        }}
        onRequestDelete={(ex) => setExerciseToDelete(ex)}
      />

      <DeleteCustomGymExerciseDialog
        exercise={exerciseToDelete}
        onClose={() => setExerciseToDelete(null)}
      />
    </div>
  );
};
