import React, { useEffect, useId, useMemo, useState } from 'react';
import { Award, Calendar, Edit3, Star, StickyNote, Trash2, X } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTraining } from '../../context/TrainingContext';
import { buildGymExerciseMap } from '../../data/gymExercises';
import { EQUIPMENT_LABELS, GYM_SET_TYPE_SHORT, MUSCLE_GROUP_LABELS } from '../../types/training';
import { formatDecimalFi, parseISODate } from '../../utils/analytics';
import { CHART_AXIS_TICK, CHART_COLORS } from '../../utils/chartTheme';
import { getExerciseHistory, getExerciseRecords } from '../../utils/gymAnalytics';
import { Modal } from '../Modal';
import { SegmentedControl } from '../SegmentedControl';
import { CustomGymExerciseModal, DeleteCustomGymExerciseDialog } from './CustomGymExerciseModal';

interface ExerciseDetailModalProps {
  exerciseId: string | null;
  onClose: () => void;
}

type DetailTab = 'charts' | 'history' | 'note';
type ChartMetric = '1rm' | 'weight' | 'volume';

function formatFiDate(isoDate: string): string {
  return parseISODate(isoDate).toLocaleDateString('fi-FI', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
}

function formatShortDate(isoDate: string): string {
  const d = parseISODate(isoDate);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

export const ExerciseDetailModal: React.FC<ExerciseDetailModalProps> = ({
  exerciseId,
  onClose,
}) => {
  const titleId = useId();
  const { data, preferences, togglePinnedGymExercise, setGymExerciseNote, showToast } =
    useTraining();

  const [tab, setTab] = useState<DetailTab>('charts');
  const [metric, setMetric] = useState<ChartMetric>('1rm');
  const [noteDraft, setNoteDraft] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const exerciseMap = useMemo(
    () => buildGymExerciseMap(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const exercise = exerciseId ? exerciseMap.get(exerciseId) ?? null : null;
  const deletedExerciseName = useMemo(() => {
    if (!exerciseId || exercise) return null;
    for (const session of data.sessions) {
      const match = session.gymWorkout?.exercises.find((ex) => ex.exerciseId === exerciseId);
      if (match) return match.exerciseName;
    }
    return null;
  }, [exerciseId, exercise, data.sessions]);

  const savedNote = exerciseId ? preferences.gymExerciseNotes?.[exerciseId] ?? '' : '';
  const isPinned = Boolean(
    exerciseId && (preferences.pinnedGymExerciseIds ?? []).includes(exerciseId)
  );

  useEffect(() => {
    if (!exerciseId) return;
    setTab('charts');
    setNoteDraft(preferences.gymExerciseNotes?.[exerciseId] ?? '');
    setEditOpen(false);
    setDeleteConfirmOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseId]);

  const historyAsc = useMemo(
    () => (exerciseId ? getExerciseHistory(data.sessions, exerciseId) : []),
    [data.sessions, exerciseId]
  );

  const historyDesc = useMemo(() => [...historyAsc].reverse(), [historyAsc]);
  const records = useMemo(() => getExerciseRecords(historyAsc), [historyAsc]);

  const chartData = useMemo(
    () =>
      historyAsc.map((entry) => ({
        date: entry.date,
        label: formatShortDate(entry.date),
        oneRm: entry.bestEstimated1RM,
        weight: entry.heaviestWeight,
        volume: entry.totalVolume,
      })),
    [historyAsc]
  );

  if (!exerciseId || (!exercise && !deletedExerciseName)) return null;

  const isCustomExercise = Boolean(exercise?.isCustom);
  const displayTitle = exercise?.name ?? deletedExerciseName ?? '';
  const dataKey = metric === '1rm' ? 'oneRm' : metric === 'weight' ? 'weight' : 'volume';
  const metricUnit = 'kg';

  const handleSaveNote = () => {
    setGymExerciseNote(exerciseId, noteDraft);
    showToast('Liikkeen muistiinpano tallennettu.');
  };

  return (
    <>
      <Modal
        open={Boolean(exerciseId)}
        onClose={onClose}
        labelledBy={titleId}
        cardClassName="modal-card-wide exercise-detail-modal"
      >
        <div className="modal-header modal-header-compact">
          <div>
            <div className="eyebrow">
              {exercise ? (
                <>
                  {MUSCLE_GROUP_LABELS[exercise.muscleGroup]} &middot;{' '}
                  {EQUIPMENT_LABELS[exercise.equipment]}
                  {exercise.isCustom ? ' · Oma' : ''}
                </>
              ) : (
                'Poistettu oma liike'
              )}
            </div>
            <h2 id={titleId} className="card-title modal-title-reset">
              {displayTitle}
            </h2>
          </div>

          <div className="exercise-detail-header-actions">
            {isCustomExercise && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditOpen(true)}
                  aria-label="Muokkaa liikettä"
                  title="Muokkaa omaa liikettä"
                >
                  <Edit3 size={15} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost-danger btn-sm"
                  onClick={() => setDeleteConfirmOpen(true)}
                  aria-label="Poista liike"
                  title="Poista oma liike"
                >
                  <Trash2 size={15} />
                </button>
              </>
            )}

            {exercise && (
              <button
                type="button"
                className={`btn btn-sm ${isPinned ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => togglePinnedGymExercise(exerciseId)}
                aria-pressed={isPinned}
                aria-label={isPinned ? 'Poista kiinnitys' : 'Kiinnitä pääliikkeeksi'}
                title="Kiinnitä pääliikkeeksi Trendit → Voima -näkymään"
              >
                <Star size={14} fill={isPinned ? 'currentColor' : 'none'} />
                <span className="exercise-detail-pin-label">
                  {isPinned ? 'Kiinnitetty' : 'Kiinnitä'}
                </span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost modal-close-btn"
              onClick={onClose}
              aria-label="Sulje"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="exercise-detail-tabs">
          <SegmentedControl<DetailTab>
            role="tablist"
            ariaLabel="Liikekortin välilehdet"
            size="sm"
            layoutGroupId="exercise-detail-tab"
            value={tab}
            onChange={setTab}
            options={
              exercise
                ? [
                    { value: 'charts', label: 'Käyrät & PR' },
                    { value: 'history', label: `Historia (${historyDesc.length})` },
                    { value: 'note', label: 'Muistiinpano' },
                  ]
                : [
                    { value: 'charts', label: 'Käyrät & PR' },
                    { value: 'history', label: `Historia (${historyDesc.length})` },
                  ]
            }
          />
        </div>

      {tab === 'charts' && (
        <div className="exercise-detail-panel">
          <div className="pr-grid" role="region" aria-label="Liikkeen ennätykset">
            <div className="pr-card">
              <div className="pr-card-label">
                <Award size={13} />
                Paras arvioitu 1RM
              </div>
              <div className="pr-card-val tabular-nums">
                {records.bestEstimated1RM
                  ? `${formatDecimalFi(records.bestEstimated1RM.value, 1)} kg`
                  : '—'}
              </div>
              <div className="pr-card-sub">
                {records.bestEstimated1RM
                  ? `${records.bestEstimated1RM.weightKg} kg × ${records.bestEstimated1RM.reps} · ${formatShortDate(records.bestEstimated1RM.date)}`
                  : 'Ei työsarjoja vielä'}
              </div>
            </div>

            <div className="pr-card">
              <div className="pr-card-label">Raskain sarja</div>
              <div className="pr-card-val tabular-nums">
                {records.heaviestSet
                  ? `${records.heaviestSet.weightKg} kg × ${records.heaviestSet.reps}`
                  : '—'}
              </div>
              <div className="pr-card-sub">
                {records.heaviestSet ? formatFiDate(records.heaviestSet.date) : '—'}
              </div>
            </div>

            <div className="pr-card">
              <div className="pr-card-label">Suurin sarjavolyymi</div>
              <div className="pr-card-val tabular-nums">
                {records.bestSetVolume
                  ? `${records.bestSetVolume.volume.toLocaleString('fi-FI')} kg`
                  : '—'}
              </div>
              <div className="pr-card-sub">
                {records.bestSetVolume
                  ? `${records.bestSetVolume.weightKg} kg × ${records.bestSetVolume.reps}`
                  : '—'}
              </div>
            </div>

            <div className="pr-card">
              <div className="pr-card-label">Suurin treenivolyymi</div>
              <div className="pr-card-val tabular-nums">
                {records.bestSessionVolume
                  ? `${records.bestSessionVolume.volume.toLocaleString('fi-FI')} kg`
                  : '—'}
              </div>
              <div className="pr-card-sub">
                {records.bestSessionVolume ? formatFiDate(records.bestSessionVolume.date) : '—'}
              </div>
            </div>
          </div>

          <div className="exercise-chart-card">
            <div className="exercise-chart-header">
              <span className="eyebrow">KEHITYS</span>
              <SegmentedControl<ChartMetric>
                role="group"
                ariaLabel="Kehityskäyrän mittari"
                size="sm"
                layoutGroupId="exercise-chart-metric"
                value={metric}
                onChange={setMetric}
                options={[
                  { value: '1rm', label: 'Arvioitu 1RM' },
                  { value: 'weight', label: 'Raskain' },
                  { value: 'volume', label: 'Volyymi' },
                ]}
              />
            </div>

            {chartData.length === 0 ? (
              <div className="empty-state-compact">
                Kirjaa tämä liike ensimmäisessä salitreenissä nähdäksesi kehityskäyrän.
              </div>
            ) : (
              <div className="exercise-chart-wrap">
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="exerciseChartFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={CHART_COLORS.accent} stopOpacity={0.28} />
                        <stop offset="95%" stopColor={CHART_COLORS.accent} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={CHART_COLORS.gridStroke} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={CHART_AXIS_TICK}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={CHART_AXIS_TICK}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const pt = payload[0]?.payload as (typeof chartData)[number] | undefined;
                        const val = payload[0]?.value as number | undefined;
                        if (!pt || val === undefined) return null;
                        return (
                          <div className="trends-tooltip">
                            <div className="trends-tooltip-label">{formatFiDate(pt.date)}</div>
                            <div className="trends-tooltip-row tabular-nums">
                              <span className="trends-tooltip-key">
                                {metric === '1rm'
                                  ? 'Arvioitu 1RM'
                                  : metric === 'weight'
                                    ? 'Raskain paino'
                                    : 'Treenivolyymi'}
                              </span>
                              <span className="trends-tooltip-val">
                                {metric === '1rm'
                                  ? formatDecimalFi(Number(val), 1)
                                  : Number(val).toLocaleString('fi-FI')}{' '}
                                {metricUnit}
                              </span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey={dataKey}
                      stroke={CHART_COLORS.accent}
                      strokeWidth={2}
                      fill="url(#exerciseChartFill)"
                      dot={{ r: 3, fill: CHART_COLORS.accent }}
                      activeDot={{ r: 5, fill: CHART_COLORS.accent, strokeWidth: 0 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="exercise-detail-panel">
          {historyDesc.length === 0 ? (
            <div className="empty-state-compact">
              Liikettä ei ole vielä kirjattu yhteenkään treeniin.
            </div>
          ) : (
            <div className="exercise-history-list">
              {historyDesc.map((entry) => (
                <div key={entry.sessionId} className="exercise-history-entry">
                  <div className="exercise-history-top">
                    <div>
                      <div className="exercise-history-workout">{entry.workoutName}</div>
                      <div className="exercise-history-date">
                        <Calendar size={12} />
                        <span>{formatFiDate(entry.date)}</span>
                      </div>
                    </div>
                    <div className="exercise-history-metrics tabular-nums">
                      <span>{entry.totalVolume.toLocaleString('fi-FI')} kg vol.</span>
                      {entry.bestEstimated1RM > 0 && (
                        <span className="exercise-history-1rm">
                          1RM {formatDecimalFi(entry.bestEstimated1RM, 1)} kg
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="exercise-history-sets">
                    {entry.sets.map((s, idx) => {
                      const tag = GYM_SET_TYPE_SHORT[s.type];
                      return (
                        <span
                          key={`${s.id}-${idx}`}
                          className={`exercise-history-set-pill tabular-nums ${
                            s.type !== 'normal' ? `is-${s.type}` : ''
                          }`}
                        >
                          {tag ? `${tag}: ` : ''}
                          {s.weightKg !== null ? `${s.weightKg} kg` : 'BW'} × {s.reps ?? 0}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {exercise && tab === 'note' && (
        <div className="exercise-detail-panel">
          <div>
            <label className="field-label" htmlFor="exercise-persistent-note">
              <StickyNote size={14} className="field-label-icon" />
              Pysyvä muistiinpano liikkeelle
            </label>
            <textarea
              id="exercise-persistent-note"
              className="textarea"
              rows={4}
              placeholder="esim. Penkin korkeus 4, oteleveys merkkiin, vyö työsarjoissa..."
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
            />
            <p className="field-hint">
              Tämä muistiinpano näkyy aina liikkeen yläreunassa aktiivisen salitreenin aikana.
            </p>
          </div>
          <div className="confirm-dialog-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSaveNote}
              disabled={noteDraft.trim() === savedNote.trim()}
            >
              Tallenna muistiinpano
            </button>
          </div>
        </div>
      )}
    </Modal>

    {exercise && exercise.isCustom && (
      <>
        <CustomGymExerciseModal
          open={editOpen}
          exercise={exercise}
          onClose={() => setEditOpen(false)}
          onRequestDelete={() => setDeleteConfirmOpen(true)}
        />
        <DeleteCustomGymExerciseDialog
          exercise={deleteConfirmOpen ? exercise : null}
          onClose={() => setDeleteConfirmOpen(false)}
          onDeleted={onClose}
        />
      </>
    )}
    </>
  );
};
