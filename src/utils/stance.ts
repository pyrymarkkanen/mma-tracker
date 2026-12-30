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
export const MAX_STANCES_JSON_BYTES = 32_768;

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function utf8ByteLength(value: string): number {
  if (utf8Encoder) {
    return utf8Encoder.encode(value).byteLength;
  }
  let bytes = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

function trimStringToMaxUtf8Bytes(input: string, maxBytes: number): string {
  if (maxBytes <= 0) return '';
  if (utf8ByteLength(input) <= maxBytes) return input;
  let lo = 0;
  let hi = input.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const slice =
      mid > 0 && input.charCodeAt(mid - 1) >= 0xd800 && input.charCodeAt(mid - 1) <= 0xdbff
        ? input.slice(0, mid - 1)
        : input.slice(0, mid);
    if (utf8ByteLength(slice) <= maxBytes) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  const end =
    lo > 0 && input.charCodeAt(lo - 1) >= 0xd800 && input.charCodeAt(lo - 1) <= 0xdbff
      ? lo - 1
      : lo;
  return input.slice(0, end);
}

function enforceStancesJsonByteLimit(stances: TechniqueStances): TechniqueStances {
  if (utf8ByteLength(JSON.stringify(stances)) <= MAX_STANCES_JSON_BYTES) {
    return stances;
  }

  const orth: StanceData = {
    proficiency: stances.orthodox.proficiency,
    notes: stances.orthodox.notes,
    ...(stances.orthodox.relatedTechniqueIds
      ? { relatedTechniqueIds: [...stances.orthodox.relatedTechniqueIds] }
      : {}),
  };
  const south: StanceData = {
    proficiency: stances.southpaw.proficiency,
    notes: stances.southpaw.notes,
    ...(stances.southpaw.relatedTechniqueIds
      ? { relatedTechniqueIds: [...stances.southpaw.relatedTechniqueIds] }
      : {}),
  };

  // First trim notes from the longer branch proportionally until JSON fits
  let guard = 0;
  while (utf8ByteLength(JSON.stringify({ orthodox: orth, southpaw: south })) > MAX_STANCES_JSON_BYTES && guard < 40) {
    guard += 1;
    const totalLen = orth.notes.length + south.notes.length;
    if (totalLen === 0) break;
    const overBy =
      utf8ByteLength(JSON.stringify({ orthodox: orth, southpaw: south })) - MAX_STANCES_JSON_BYTES;
    const orthBytes = utf8ByteLength(orth.notes);
    const southBytes = utf8ByteLength(south.notes);
    const totalBytes = orthBytes + southBytes;
    if (totalBytes <= 0) break;

    if (orthBytes >= southBytes) {
      const cut = Math.min(orthBytes, Math.max(Math.ceil(overBy / 2), 64));
      orth.notes = trimStringToMaxUtf8Bytes(orth.notes, Math.max(0, orthBytes - cut));
    } else {
      const cut = Math.min(southBytes, Math.max(Math.ceil(overBy / 2), 64));
      south.notes = trimStringToMaxUtf8Bytes(south.notes, Math.max(0, southBytes - cut));
    }
  }

  // If still over budget (e.g. many long relatedTechniqueIds), pop from the longer array
  while (utf8ByteLength(JSON.stringify({ orthodox: orth, southpaw: south })) > MAX_STANCES_JSON_BYTES) {
    const oIds = orth.relatedTechniqueIds;
    const sIds = south.relatedTechniqueIds;
    const oLen = oIds?.length ?? 0;
    const sLen = sIds?.length ?? 0;
    if (oLen === 0 && sLen === 0) break;
    if (oLen >= sLen && oIds) {
      oIds.pop();
      if (oIds.length === 0) delete orth.relatedTechniqueIds;
    } else if (sIds) {
      sIds.pop();
      if (sIds.length === 0) delete south.relatedTechniqueIds;
    }
  }

  return { orthodox: orth, southpaw: south };
}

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
  return enforceStancesJsonByteLimit({
    orthodox: sanitizeStanceData(record.orthodox, selfId, fallbackBase),
    southpaw: sanitizeStanceData(record.southpaw, selfId, {
      proficiency: 'learning',
      notes: '',
    }),
  });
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
