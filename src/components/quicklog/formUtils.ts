import { QuickLogPreselect, SessionType, TrainingSession } from '../../types/training';

export interface QuickLogFormState {
  date: string;
  durationInput: string;
  rpe: number;
  sessionTypes: SessionType[];
  topicIds: string[];
  techniqueIds: string[];
  notes: string;
  nextFocus: string;
  sparringRoundsInput: string;
  roundDurationInput: string;
}

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`-]/g, '')
    .toLowerCase();
}

export function sessionToFormState(
  source: TrainingSession | QuickLogPreselect,
  defaults: { date: string; duration: number; rpe: number }
): QuickLogFormState {
  const isFullSession = 'id' in source;
  const topicIds =
    'topicIds' in source && Array.isArray(source.topicIds) && source.topicIds.length > 0
      ? [...source.topicIds]
      : !isFullSession && source.topicId
        ? [source.topicId]
        : [];
  const techniqueIds =
    'techniqueIds' in source && Array.isArray(source.techniqueIds) && source.techniqueIds.length > 0
      ? [...source.techniqueIds]
      : !isFullSession && source.techniqueId
        ? [source.techniqueId]
        : [];

  return {
    date: source.date ?? defaults.date,
    durationInput: String(source.durationMinutes ?? defaults.duration),
    rpe: source.rpe ?? defaults.rpe,
    sessionTypes:
      source.sessionTypes && source.sessionTypes.length > 0
        ? [...source.sessionTypes]
        : ['technique', 'drill'],
    topicIds,
    techniqueIds,
    notes: source.notes ?? '',
    nextFocus: isFullSession ? source.nextFocus ?? '' : '',
    sparringRoundsInput:
      source.sparringRounds !== undefined ? String(source.sparringRounds) : '',
    roundDurationInput:
      source.roundDurationMinutes !== undefined ? String(source.roundDurationMinutes) : '',
  };
}
