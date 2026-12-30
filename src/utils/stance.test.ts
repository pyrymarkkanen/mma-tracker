import { describe, expect, it } from 'vitest';
import { Technique } from '../types/training';
import {
  buildInitialStances,
  getAllRelatedTechniqueIds,
  getTechniqueStanceView,
  isStanceAware,
  normalizeTechniqueStanceFields,
  removeRelatedTechniqueId,
  sanitizeTechniqueStances,
} from './stance';

function makeBaseTechnique(overrides: Partial<Technique> = {}): Technique {
  return {
    id: 'tech-jab',
    name: 'Jab',
    topicId: 'topic-boxing',
    proficiency: 'go_to',
    notes: 'Pidä takakäsi leuassa',
    createdAt: '2026-12-01T10:00:00.000Z',
    relatedTechniqueIds: ['tech-cross'],
    ...overrides,
  };
}

describe('stance utilities', () => {
  it('resolves stance view for stance-aware and stance-agnostic techniques', () => {
    const agnostic = makeBaseTechnique();
    expect(isStanceAware(agnostic)).toBe(false);
    expect(getTechniqueStanceView(agnostic, 'orthodox')).toEqual({
      proficiency: 'go_to',
      notes: 'Pidä takakäsi leuassa',
      relatedTechniqueIds: ['tech-cross'],
    });
    expect(getTechniqueStanceView(agnostic, 'southpaw')).toEqual({
      proficiency: 'go_to',
      notes: 'Pidä takakäsi leuassa',
      relatedTechniqueIds: ['tech-cross'],
    });

    const aware = makeBaseTechnique({
      stanceAware: true,
      stances: {
        orthodox: {
          proficiency: 'go_to',
          notes: 'Ortodoksi muistiinpano',
          relatedTechniqueIds: ['tech-cross'],
        },
        southpaw: {
          proficiency: 'drilling',
          notes: 'Southpaw muistiinpano',
          relatedTechniqueIds: ['tech-body-kick'],
        },
      },
    });
    expect(isStanceAware(aware)).toBe(true);
    expect(getTechniqueStanceView(aware, 'orthodox')).toEqual({
      proficiency: 'go_to',
      notes: 'Ortodoksi muistiinpano',
      relatedTechniqueIds: ['tech-cross'],
    });
    expect(getTechniqueStanceView(aware, 'southpaw')).toEqual({
      proficiency: 'drilling',
      notes: 'Southpaw muistiinpano',
      relatedTechniqueIds: ['tech-body-kick'],
    });
  });

  it('builds initial stances placing base data in the active stance', () => {
    const fromOrth = buildInitialStances(
      { proficiency: 'sparring_ready', notes: 'Perus', relatedTechniqueIds: ['tech-a'] },
      'orthodox'
    );
    expect(fromOrth).toEqual({
      orthodox: { proficiency: 'sparring_ready', notes: 'Perus', relatedTechniqueIds: ['tech-a'] },
      southpaw: { proficiency: 'learning', notes: '' },
    });

    const fromSouth = buildInitialStances(
      { proficiency: 'drilling', notes: 'Vasen edellä' },
      'southpaw'
    );
    expect(fromSouth).toEqual({
      orthodox: { proficiency: 'learning', notes: '' },
      southpaw: { proficiency: 'drilling', notes: 'Vasen edellä' },
    });
  });

  it('sanitizes stances, removes self-links, and mirrors orthodox to root on normalize', () => {
    const sanitized = sanitizeTechniqueStances(
      {
        orthodox: {
          proficiency: 'invalid',
          notes: 'Orth',
          relatedTechniqueIds: ['tech-jab', 'tech-cross', 'tech-cross'],
        },
        southpaw: {
          proficiency: 'drilling',
          notes: 123,
          relatedTechniqueIds: ['tech-jab'],
        },
      },
      'tech-jab',
      { proficiency: 'sparring_ready', notes: 'Fallback' }
    );

    expect(sanitized).toEqual({
      orthodox: {
        proficiency: 'sparring_ready',
        notes: 'Orth',
        relatedTechniqueIds: ['tech-cross'],
      },
      southpaw: {
        proficiency: 'drilling',
        notes: '',
      },
    });

    const normalizedOn = normalizeTechniqueStanceFields(
      makeBaseTechnique({
        proficiency: 'learning',
        notes: 'Old root',
        stanceAware: true,
        stances: {
          orthodox: {
            proficiency: 'go_to',
            notes: 'Synced from orthodox',
            relatedTechniqueIds: ['tech-cross', 'tech-low-kick'],
          },
          southpaw: {
            proficiency: 'drilling',
            notes: 'Southpaw',
          },
        },
      })
    );
    expect(normalizedOn.proficiency).toBe('go_to');
    expect(normalizedOn.notes).toBe('Synced from orthodox');
    expect(normalizedOn.relatedTechniqueIds).toEqual(['tech-cross', 'tech-low-kick']);

    const normalizedOff = normalizeTechniqueStanceFields({
      ...normalizedOn,
      stanceAware: false,
    });
    expect(normalizedOff.stanceAware).toBeUndefined();
    expect(normalizedOff.stances).toBeUndefined();
  });

  it('collects and removes related technique IDs across root and both stances', () => {
    const tech = makeBaseTechnique({
      stanceAware: true,
      relatedTechniqueIds: ['tech-cross'],
      stances: {
        orthodox: {
          proficiency: 'go_to',
          notes: '',
          relatedTechniqueIds: ['tech-cross'],
        },
        southpaw: {
          proficiency: 'drilling',
          notes: '',
          relatedTechniqueIds: ['tech-cross', 'tech-teep'],
        },
      },
    });

    expect(getAllRelatedTechniqueIds(tech)).toEqual(['tech-cross', 'tech-teep']);

    const unchanged = removeRelatedTechniqueId(tech, 'non-existent');
    expect(unchanged.changed).toBe(false);

    const cleaned = removeRelatedTechniqueId(tech, 'tech-cross');
    expect(cleaned.changed).toBe(true);
    expect(cleaned.tech.relatedTechniqueIds).toBeUndefined();
    expect(cleaned.tech.stances?.orthodox.relatedTechniqueIds).toBeUndefined();
    expect(cleaned.tech.stances?.southpaw.relatedTechniqueIds).toEqual(['tech-teep']);
  });

  it('enforces the 32 KB UTF-8 byte cap for stances with multi-byte characters', () => {
    const longFinnish = 'äöå'.repeat(3300); // 9900 chars, 19800 UTF-8 bytes per stance
    const sanitized = sanitizeTechniqueStances(
      {
        orthodox: {
          proficiency: 'go_to',
          notes: longFinnish,
          relatedTechniqueIds: Array.from({ length: 100 }, (_, i) => `tech-o-${i}-${'x'.repeat(60)}`),
        },
        southpaw: {
          proficiency: 'drilling',
          notes: longFinnish,
          relatedTechniqueIds: Array.from({ length: 100 }, (_, i) => `tech-s-${i}-${'y'.repeat(60)}`),
        },
      },
      'self',
      { proficiency: 'learning', notes: '' }
    );

    const bytes = new TextEncoder().encode(JSON.stringify(sanitized)).byteLength;
    expect(bytes).toBeLessThanOrEqual(32_768);
  });
});
