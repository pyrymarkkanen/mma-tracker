import {
  ProficiencyLevel,
  Stance,
  StanceData,
  Technique,
  TechniqueStances,
} from '../types/training';

export const STANCES: readonly Stance[] = ['orthodox', 'southpaw'] as const;

const VALID_PROFICIENCIES = new Set<ProficiencyLevel>([
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const MAX_RELATED_IDS = 100;
const MAX_STANCE_NOTES_LENGTH = 10_000;

export function sanitizeRelatedIds(raw: unknown, selfId: string): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const unique = Array.from(
    new Set(
      raw.filter(
        (rid): rid is string => typeof rid === 'string' && rid.trim().length > 0 && rid !== selfId
      )
    )
  ).slice(0, MAX_RELATED_IDS);
  return unique.length > 0 ? unique : undefined;
}

/** Returns true when a technique tracks per-stance proficiency, notes, and gameplan. */
export function isStanceAware(tech: Pick<Technique, 'stanceAware' | 'stances'>): boolean {
  return Boolean(tech.stanceAware && tech.stances);
}

/** Resolves the effective proficiency, notes, and related technique IDs for a given stance. */
export function getTechniqueStanceView(
  tech: Technique,
  stance: Stance
): { proficiency: ProficiencyLevel; notes: string; relatedTechniqueIds: string[] } {
  if (isStanceAware(tech) && tech.stances) {
    const branch = tech.stances[stance];
    return {
      proficiency: branch.proficiency,
      notes: branch.notes,
      relatedTechniqueIds: branch.relatedTechniqueIds ?? [],
    };
  }
  return {
    proficiency: tech.proficiency,
    notes: tech.notes,
    relatedTechniqueIds: tech.relatedTechniqueIds ?? [],
  };
}

/** Collects all unique related technique IDs across root and both stances. */
export function getAllRelatedTechniqueIds(tech: Technique): string[] {
  const ids = new Set<string>(tech.relatedTechniqueIds ?? []);
  if (tech.stances) {
    for (const stance of STANCES) {
      for (const rid of tech.stances[stance].relatedTechniqueIds ?? []) {
        ids.add(rid);
      }
    }
  }
  return Array.from(ids);
}

function filterOutId(ids: string[] | undefined, targetId: string): {
  next: string[] | undefined;
  changed: boolean;
} {
  if (!ids || !ids.includes(targetId)) {
    return { next: ids, changed: false };
  }
  const filtered = ids.filter((rid) => rid !== targetId);
  return { next: filtered.length > 0 ? filtered : undefined, changed: true };
}

/** Removes a deleted technique ID from root and stance-level relatedTechniqueIds. */
export function removeRelatedTechniqueId(
  tech: Technique,
  targetId: string
): { tech: Technique; changed: boolean } {
  const rootRes = filterOutId(tech.relatedTechniqueIds, targetId);
  let stancesChanged = false;
  let nextStances: TechniqueStances | undefined = tech.stances;

  if (tech.stances) {
    const orthRes = filterOutId(tech.stances.orthodox.relatedTechniqueIds, targetId);
    const southRes = filterOutId(tech.stances.southpaw.relatedTechniqueIds, targetId);
    if (orthRes.changed || southRes.changed) {
      stancesChanged = true;
      nextStances = {
        orthodox: {
          proficiency: tech.stances.orthodox.proficiency,
          notes: tech.stances.orthodox.notes,
          ...(orthRes.next ? { relatedTechniqueIds: orthRes.next } : {}),
        },
        southpaw: {
          proficiency: tech.stances.southpaw.proficiency,
          notes: tech.stances.southpaw.notes,
          ...(southRes.next ? { relatedTechniqueIds: southRes.next } : {}),
        },
      };
    }
  }

  if (!rootRes.changed && !stancesChanged) {
    return { tech, changed: false };
  }

  const next: Technique = { ...tech };
  if (rootRes.next) next.relatedTechniqueIds = rootRes.next;
  else delete next.relatedTechniqueIds;
  if (nextStances) next.stances = nextStances;

  return { tech: next, changed: true };
}

/** Sanitizes a single stance branch from untrusted JSON or database payload. */
export function sanitizeStanceData(
  raw: unknown,
  selfId: string,
  fallback: StanceData
): StanceData {
  if (!isRecord(raw)) {
    return {
      proficiency: fallback.proficiency,
      notes: fallback.notes,
      ...(fallback.relatedTechniqueIds && fallback.relatedTechniqueIds.length > 0
        ? { relatedTechniqueIds: [...fallback.relatedTechniqueIds] }
        : {}),
    };
  }

  const proficiency = VALID_PROFICIENCIES.has(raw.proficiency as ProficiencyLevel)
    ? (raw.proficiency as ProficiencyLevel)
    : fallback.proficiency;
  const notes =
    typeof raw.notes === 'string'
      ? raw.notes.slice(0, MAX_STANCE_NOTES_LENGTH)
      : fallback.notes.slice(0, MAX_STANCE_NOTES_LENGTH);
  const relatedTechniqueIds = sanitizeRelatedIds(raw.relatedTechniqueIds, selfId);

  return {
    proficiency,
    notes,
    ...(relatedTechniqueIds ? { relatedTechniqueIds } : {}),
  };
}

/** Normalizes both orthodox and southpaw branches with safe fallbacks. */
export function sanitizeTechniqueStances(
  raw: unknown,
  selfId: string,
  fallbackBase: StanceData
): TechniqueStances {
  const record = isRecord(raw) ? raw : {};
  return {
    orthodox: sanitizeStanceData(record.orthodox, selfId, fallbackBase),
    southpaw: sanitizeStanceData(record.southpaw, selfId, {
      proficiency: 'learning',
      notes: '',
    }),
  };
}

/** Initializes stance branches when enabling stance awareness on an existing technique. */
export function buildInitialStances(base: StanceData, activeStance: Stance): TechniqueStances {
  const cleanBase: StanceData = {
    proficiency: base.proficiency,
    notes: base.notes,
    ...(base.relatedTechniqueIds && base.relatedTechniqueIds.length > 0
      ? { relatedTechniqueIds: [...base.relatedTechniqueIds] }
      : {}),
  };
  const emptyBranch: StanceData = {
    proficiency: 'learning',
    notes: '',
  };
  return activeStance === 'southpaw'
    ? { orthodox: emptyBranch, southpaw: cleanBase }
    : { orthodox: cleanBase, southpaw: emptyBranch };
}

/** Ensures stance-aware techniques mirror orthodox fields to root, or strips stance fields when disabled. */
export function normalizeTechniqueStanceFields(tech: Technique): Technique {
  const next: Technique = { ...tech };

  if (next.stanceAware) {
    const stances = sanitizeTechniqueStances(next.stances, next.id, {
      proficiency: next.proficiency,
      notes: next.notes,
      relatedTechniqueIds: next.relatedTechniqueIds,
    });
    next.stanceAware = true;
    next.stances = stances;
    next.proficiency = stances.orthodox.proficiency;
    next.notes = stances.orthodox.notes;
    if (stances.orthodox.relatedTechniqueIds && stances.orthodox.relatedTechniqueIds.length > 0) {
      next.relatedTechniqueIds = [...stances.orthodox.relatedTechniqueIds];
    } else {
      delete next.relatedTechniqueIds;
    }
  } else {
    delete next.stanceAware;
    delete next.stances;
  }

  return next;
}
