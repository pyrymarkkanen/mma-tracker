import { describe, expect, it } from 'vitest';
import { createDemoAppData } from '../data/defaultSeed';
import { createDefaultPreferences, sanitizePreferences } from './preferences';
import {
  clearLocalDrafts,
  exportAppDataJson,
  exportSessionsCsv,
  importAppDataJson,
  loadAppData,
  MAX_IMPORT_FILE_BYTES,
  sanitizeGymWorkout,
  sanitizeHexColor,
  sanitizeSafeUrl,
  STORAGE_KEY,
} from './storage';

describe('storage JSON export/import', () => {
  it('round-trips valid AppData cleanly', () => {
    const demo = createDemoAppData(new Date(2026, 11, 6));
    const json = exportAppDataJson(demo);
    const imported = importAppDataJson(json);

    expect(imported.version).toBe(1);
    expect(imported.topics).toHaveLength(demo.topics.length);
    expect(imported.techniques).toHaveLength(demo.techniques.length);
    expect(imported.sessions).toHaveLength(demo.sessions.length);
  });

  it('rejects malformed JSON strings', () => {
    expect(() => importAppDataJson('{not valid json')).toThrow(/JSON-muotoa/);
  });

  it('rejects incompatible schema payloads', () => {
    expect(() => importAppDataJson(JSON.stringify({ version: 99 }))).toThrow(/tiedostoversio/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          version: 1,
          topics: [],
          techniques: [],
          sessions: [{ id: 's1', date: 'invalid-date' }],
        })
      )
    ).toThrow(/Virheellinen treenimerkintä/);
  });

  it('validates extended technique/session fields and blocks unsafe URLs', () => {
    expect(sanitizeSafeUrl('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeSafeUrl('https://youtube.com/watch?v=123')).toBe(
      'https://youtube.com/watch?v=123'
    );

    const payload = {
      version: 1,
      topics: [{ id: 't1', name: 'Nyrkkeily', color: '#ef4444', category: 'mma' }],
      techniques: [
        {
          id: 'tech-1',
          name: 'Jab',
          topicId: 't1',
          proficiency: 'go_to',
          notes: 'Nopea etukäsi',
          createdAt: '2026-12-01T10:00:00.000Z',
          videoUrl: 'javascript:alert(1)',
          positionTag: 'Pysty',
          relatedTechniqueIds: ['tech-2', 'tech-1'],
        },
      ],
      sessions: [
        {
          id: 's1',
          date: '2026-12-06',
          durationMinutes: 90,
          rpe: 8,
          sessionTypes: ['sparring'],
          topicIds: ['t1'],
          techniqueIds: ['tech-1'],
          notes: 'Hyvä; "kova" erä',
          nextFocus: 'Pidä kädet ylhäällä irtautuessa',
          createdAt: '2026-12-06T18:00:00.000Z',
          sparringRounds: 5,
          roundDurationMinutes: 5,
        },
      ],
    };

    const imported = importAppDataJson(JSON.stringify(payload));
    expect(imported.techniques[0].videoUrl).toBeUndefined();
    expect(imported.techniques[0].positionTag).toBe('Pysty');
    expect(imported.techniques[0].relatedTechniqueIds).toEqual(['tech-2']);
    expect(imported.sessions[0].sparringRounds).toBe(5);
    expect(imported.sessions[0].roundDurationMinutes).toBe(5);
    expect(imported.sessions[0].nextFocus).toBe('Pidä kädet ylhäällä irtautuessa');
    expect(imported.preferences).toBeUndefined();

    const csv = exportSessionsCsv(imported);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Päivämäärä;Kesto (min);RPE;Kuorma;Sparrierät');
    expect(csv).toContain('Seuraava focus');
    expect(csv).toContain('"Hyvä; ""kova"" erä"');
    expect(csv).toContain('Pidä kädet ylhäällä irtautuessa');

    const formulaCsv = exportSessionsCsv({
      ...imported,
      sessions: [{ ...imported.sessions[0], notes: '=SUM(A1:A2)' }],
    });
    expect(formulaCsv).toContain("'=SUM(A1:A2)");
  });

  it('clamps oversized fields to match Postgres CHECK constraints and appends gym CSV columns', () => {
    const oversizedUrl = `https://example.com/${'a'.repeat(2100)}`;
    const payload = {
      version: 1,
      topics: [{ id: 't'.repeat(200), name: 'N'.repeat(160), color: '#3b82f6', category: 'mma' }],
      techniques: [
        {
          id: 'tech-over',
          name: 'K'.repeat(150),
          topicId: 't'.repeat(200),
          proficiency: 'learning',
          notes: 'x'.repeat(11000),
          videoUrl: oversizedUrl,
          positionTag: 'p'.repeat(120),
          relatedTechniqueIds: Array.from({ length: 120 }, (_, i) => `rel-${i}`),
        },
      ],
      sessions: [
        {
          id: 's-gym',
          date: '2026-12-20',
          durationMinutes: 5000,
          rpe: 8,
          sessionTypes: ['gym'],
          topicIds: Array.from({ length: 130 }, (_, i) => `top-${i}`),
          techniqueIds: Array.from({ length: 240 }, (_, i) => `tech-${i}`),
          notes: 'n'.repeat(11000),
          nextFocus: 'f'.repeat(400),
          createdAt: '2026-12-20T18:00:00.000Z',
          gymWorkout: {
            name: 'Voima A',
            exercises: [
              {
                id: 'gex-1',
                exerciseId: 'ex-bench',
                exerciseName: 'Bench Press',
                restSeconds: 120,
                sets: [{ id: 'set-1', weightKg: 80, reps: 5, type: 'normal', completed: true }],
              },
            ],
          },
        },
      ],
    };

    const imported = importAppDataJson(JSON.stringify(payload));
    expect(imported.topics[0].id).toHaveLength(128);
    expect(imported.topics[0].name).toHaveLength(120);
    expect(imported.techniques[0].name).toHaveLength(120);
    expect(imported.techniques[0].notes).toHaveLength(10000);
    expect(imported.techniques[0].videoUrl).toBeUndefined();
    expect(imported.techniques[0].positionTag).toHaveLength(80);
    expect(imported.techniques[0].relatedTechniqueIds).toHaveLength(100);
    expect(imported.sessions[0].durationMinutes).toBe(1440);
    expect(imported.sessions[0].topicIds).toHaveLength(100);
    expect(imported.sessions[0].techniqueIds).toHaveLength(200);
    expect(imported.sessions[0].notes).toHaveLength(10000);
    expect(imported.sessions[0].nextFocus).toHaveLength(280);

    const csv = exportSessionsCsv(imported);
    expect(csv).toContain('Salitreeni;Sarjat;Volyymi (kg)');
    expect(csv).toContain('Voima A;1;400');
  });

  it('round-trips preferences in JSON backups while keeping legacy backups compatible', () => {
    const demo = createDemoAppData(new Date(2026, 11, 6));
    const prefs = {
      ...createDefaultPreferences(),
      weeklyGoalMode: 'minutes' as const,
      weeklyGoalMinutes: 300,
      focusTechniqueIds: ['tech-jab', 'tech-double-leg'],
      customTimerPresets: [
        {
          id: 'timer-1',
          label: 'Kevyt sparri',
          rounds: 4,
          workSeconds: 180,
          restSeconds: 60,
          prepSeconds: 5,
          sessionTypes: ['sparring' as const],
          soundStyle: 'bell' as const,
          isCustom: true,
        },
      ],
    };

    const json = exportAppDataJson(demo, prefs);
    const imported = importAppDataJson(json);

    expect(imported.preferences?.weeklyGoalMode).toBe('minutes');
    expect(imported.preferences?.weeklyGoalMinutes).toBe(300);
    expect(imported.preferences?.focusTechniqueIds).toEqual(['tech-jab', 'tech-double-leg']);
    expect(imported.preferences?.customTimerPresets).toHaveLength(1);
    expect(imported.preferences?.customTimerPresets[0].label).toBe('Kevyt sparri');
    expect(imported.preferences?.customTimerPresets[0].soundStyle).toBe('bell');

    const migrated = sanitizePreferences({
      customTimerPresets: [
        {
          id: 'legacy-1',
          label: 'Vanha pohja',
          rounds: 3,
          workSeconds: 60,
          restSeconds: 30,
          roundEndSound: 'chime',
        },
      ],
    });
    expect(migrated.customTimerPresets[0].soundStyle).toBe('digital');
  });

  it('sanitizes defaultDurationMinutes and defaultRpe in preferences', () => {
    const clamped = sanitizePreferences({
      defaultDurationMinutes: 2,
      defaultRpe: 99,
    });
    expect(clamped.defaultDurationMinutes).toBe(5);
    expect(clamped.defaultRpe).toBe(10);

    const defaults = sanitizePreferences({});
    expect(defaults.defaultDurationMinutes).toBe(60);
    expect(defaults.defaultRpe).toBe(7);

    const focusPrefs = sanitizePreferences({
      customFocusNote: '  Hio guardin ohitusta  ',
      customFocusUpdatedAt: '2026-12-06T10:00:00.000Z',
      dismissedFocusSessionId: 'session-1',
    });
    expect(focusPrefs.customFocusNote).toBe('Hio guardin ohitusta');
    expect(focusPrefs.customFocusUpdatedAt).toBe('2026-12-06T10:00:00.000Z');
    expect(focusPrefs.dismissedFocusSessionId).toBe('session-1');

    const emptyFocus = sanitizePreferences({
      customFocusNote: '   ',
      customFocusUpdatedAt: '2026-12-06T10:00:00.000Z',
    });
    expect(emptyFocus.customFocusNote).toBeUndefined();
    expect(emptyFocus.customFocusUpdatedAt).toBeUndefined();
  });

  it('validates and sanitizes stance-aware techniques while preserving legacy techniques', () => {
    const payload = {
      version: 1,
      topics: [{ id: 't1', name: 'Nyrkkeily', color: '#C25D6A', category: 'mma' }],
      techniques: [
        {
          id: 'tech-jab',
          name: 'Jab',
          topicId: 't1',
          proficiency: 'learning',
          notes: 'Old root',
          createdAt: '2026-12-01T10:00:00.000Z',
          stanceAware: true,
          stances: {
            orthodox: {
              proficiency: 'go_to',
              notes: 'Ortodoksi jab',
              relatedTechniqueIds: ['tech-cross', 'tech-jab'],
            },
            southpaw: {
              proficiency: 'drilling',
              notes: 'Southpaw jab',
            },
          },
        },
        {
          id: 'tech-rnc',
          name: 'RNC',
          topicId: 't1',
          proficiency: 'sparring_ready',
          notes: 'Ei asentoja',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      sessions: [],
    };

    const imported = importAppDataJson(JSON.stringify(payload));
    expect(imported.techniques[0].stanceAware).toBe(true);
    expect(imported.techniques[0].proficiency).toBe('go_to');
    expect(imported.techniques[0].notes).toBe('Ortodoksi jab');
    expect(imported.techniques[0].relatedTechniqueIds).toEqual(['tech-cross']);
    expect(imported.techniques[0].stances?.southpaw).toEqual({
      proficiency: 'drilling',
      notes: 'Southpaw jab',
    });

    expect(imported.techniques[1].stanceAware).toBeUndefined();
    expect(imported.techniques[1].stances).toBeUndefined();
  });

  it('round-trips gymWorkout sessions and gym preferences in JSON backups', () => {
    const demo = createDemoAppData(new Date(2026, 11, 16));
    const prefs = {
      ...createDefaultPreferences(),
      customGymExercises: [
        {
          id: 'ex-custom-1',
          name: 'Hiekkasäkkikanto',
          muscleGroup: 'full_body' as const,
          equipment: 'other' as const,
          defaultRestSeconds: 90,
          isCustom: true,
        },
      ],
      gymExerciseNotes: {
        'ex-back-squat': 'Vyö työsarjoissa',
      },
      pinnedGymExerciseIds: ['ex-back-squat', 'ex-bench-press'],
    };

    const json = exportAppDataJson(demo, prefs);
    const imported = importAppDataJson(json);

    const gymSession = imported.sessions.find((s) => s.sessionTypes.includes('gym'));
    expect(gymSession?.gymWorkout?.name).toBeTruthy();
    expect(gymSession?.gymWorkout?.exercises.length).toBeGreaterThan(0);
    expect(imported.preferences?.customGymExercises).toHaveLength(1);
    expect(imported.preferences?.gymExerciseNotes?.['ex-back-squat']).toBe('Vyö työsarjoissa');
    expect(imported.preferences?.pinnedGymExerciseIds).toEqual([
      'ex-back-squat',
      'ex-bench-press',
    ]);
  });

  it('rejects impossible calendar dates and sanitizes duration, Infinity, and invalid createdAt', () => {
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          version: 1,
          topics: [],
          techniques: [],
          sessions: [
            {
              id: 's-bad-date',
              date: '2026-02-31',
              durationMinutes: 60,
              rpe: 7,
              sessionTypes: ['technique'],
              topicIds: [],
              techniqueIds: [],
              notes: '',
            },
          ],
        })
      )
    ).toThrow();

    const imported = importAppDataJson(
      JSON.stringify({
        version: 1,
        topics: [],
        techniques: [
          {
            id: 'tech-bad-ts',
            name: 'Test',
            topicId: 'topic-boxing',
            proficiency: 'learning',
            notes: '',
            createdAt: 'not-a-timestamp',
          },
        ],
        sessions: [
          {
            id: 's-frac',
            date: '2026-12-10',
            durationMinutes: 0.4,
            rpe: 7,
            sessionTypes: ['technique'],
            topicIds: [],
            techniqueIds: [],
            notes: '',
            createdAt: '',
          },
          {
            id: 's-inf',
            date: '2026-12-11',
            durationMinutes: 1e999, // serialized as null in JSON
            rpe: 7,
            sessionTypes: ['technique'],
            topicIds: [],
            techniqueIds: [],
            notes: '',
            createdAt: 'invalid',
          },
        ],
      })
    );

    expect(imported.sessions[0].durationMinutes).toBe(1);
    expect(Number.isNaN(Date.parse(imported.sessions[0].createdAt))).toBe(false);
    expect(imported.sessions[1].durationMinutes).toBe(60);
    expect(Number.isNaN(Date.parse(imported.sessions[1].createdAt))).toBe(false);
    expect(Number.isNaN(Date.parse(imported.techniques[0].createdAt))).toBe(false);
  });

  it('sanitizes invalid topic colors and rejects oversized backup payloads', () => {
    expect(sanitizeHexColor('#ef4444')).toBe('#ef4444');
    expect(sanitizeHexColor('url(https://evil.example/x)')).toBe('#3b82f6');
    expect(sanitizeHexColor('#fff; background: red')).toBe('#3b82f6');

    const imported = importAppDataJson(
      JSON.stringify({
        version: 1,
        topics: [{ id: 't1', name: 'Test', color: 'url(https://evil.example/x)', category: 'mma' }],
        techniques: [],
        sessions: [],
      })
    );
    expect(imported.topics[0].color).toBe('#3b82f6');

    const oversized = 'x'.repeat(MAX_IMPORT_FILE_BYTES + 1);
    expect(() => importAppDataJson(oversized)).toThrow(/liian suuri/);
  });

  it('rejects invalid customFocusUpdatedAt timestamps and caps dismissedFocusSessionId', () => {
    const sanitized = sanitizePreferences({
      customFocusNote: 'Pidä kädet ylhäällä',
      customFocusUpdatedAt: 'not-a-timestamp',
      dismissedFocusSessionId: 's'.repeat(200),
    });
    expect(sanitized.customFocusNote).toBe('Pidä kädet ylhäällä');
    expect(sanitized.customFocusUpdatedAt).toBeUndefined();
    expect(sanitized.dismissedFocusSessionId).toHaveLength(128);
  });

  it('writes back storage signature when loading unsigned legacy payload and clears sessionStorage filters on clearLocalDrafts', () => {
    const createMemoryStorage = () => {
      const store = new Map<string, string>();
      return {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => {
          store.clear();
        },
      };
    };

    const prevWindow = (globalThis as { window?: unknown }).window;
    const mockLocal = createMemoryStorage();
    const mockSession = createMemoryStorage();
    (globalThis as { window?: unknown }).window = {
      localStorage: mockLocal,
      sessionStorage: mockSession,
      dispatchEvent: () => true,
    };

    try {
      const demo = createDemoAppData(new Date(2026, 11, 16));
      mockLocal.setItem(STORAGE_KEY, JSON.stringify(demo));
      mockLocal.removeItem('reflexion_data_v1_sig');

      const loaded = loadAppData();
      expect(loaded.version).toBe(1);
      expect(mockLocal.getItem('reflexion_data_v1_sig')).toBeTruthy();

      mockSession.setItem('reflexion_history_filters_v1', '{"q":"sparri"}');
      mockSession.setItem('reflexion_techniques_filters_v1', '{"q":"jab"}');
      mockSession.setItem('reflexion_gym_library_filters_v1', '{"q":"squat"}');
      mockSession.setItem('reflexion_dashboard_filters_v1', '{"range":"30d"}');
      mockSession.setItem('reflexion_home_subview_v1', 'trends');

      clearLocalDrafts();

      expect(mockSession.getItem('reflexion_history_filters_v1')).toBeNull();
      expect(mockSession.getItem('reflexion_techniques_filters_v1')).toBeNull();
      expect(mockSession.getItem('reflexion_gym_library_filters_v1')).toBeNull();
      expect(mockSession.getItem('reflexion_dashboard_filters_v1')).toBeNull();
      expect(mockSession.getItem('reflexion_home_subview_v1')).toBeNull();
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('deduplicates duplicate entity IDs on JSON import (keeping the last entry)', () => {
    const imported = importAppDataJson(
      JSON.stringify({
        version: 1,
        topics: [
          { id: 't-1', name: 'Old', color: '#111111', category: 'mma' },
          { id: 't-1', name: 'New', color: '#222222', category: 'mma' },
        ],
        techniques: [
          {
            id: 'tech-1',
            name: 'First',
            topicId: 't-1',
            proficiency: 'learning',
            notes: '',
            createdAt: '2026-12-01T10:00:00.000Z',
          },
          {
            id: 'tech-1',
            name: 'Second',
            topicId: 't-1',
            proficiency: 'go_to',
            notes: '',
            createdAt: '2026-12-02T10:00:00.000Z',
          },
        ],
        sessions: [
          {
            id: 's-1',
            date: '2026-12-10',
            durationMinutes: 45,
            rpe: 6,
            sessionTypes: ['technique'],
            topicIds: ['t-1'],
            techniqueIds: [],
            notes: 'First',
          },
          {
            id: 's-1',
            date: '2026-12-10',
            durationMinutes: 90,
            rpe: 8,
            sessionTypes: ['sparring'],
            topicIds: ['t-1'],
            techniqueIds: [],
            notes: 'Second',
          },
        ],
      })
    );

    expect(imported.topics).toHaveLength(1);
    expect(imported.topics[0].name).toBe('New');
    expect(imported.techniques).toHaveLength(1);
    expect(imported.techniques[0].name).toBe('Second');
    expect(imported.sessions).toHaveLength(1);
    expect(imported.sessions[0].notes).toBe('Second');
    expect(imported.sessions[0].durationMinutes).toBe(90);
  });

  it('enforces the 64 KB UTF-8 JSON cap in sanitizeGymWorkout', () => {
    const hugeWorkout = {
      name: 'Iso treeni',
      exercises: Array.from({ length: 40 }, (_, i) => ({
        id: `gex-${i}`,
        exerciseId: `ex-${i}`,
        exerciseName: `Liike ${i}`,
        restSeconds: 120,
        notes: 'äöå'.repeat(80),
        sets: Array.from({ length: 30 }, (_, j) => ({
          id: `set-${i}-${j}`,
          weightKg: 100,
          reps: 5,
          type: 'normal',
          completed: true,
        })),
      })),
    };

    const sanitized = sanitizeGymWorkout(hugeWorkout);
    expect(sanitized).toBeDefined();
    const bytes = new TextEncoder().encode(JSON.stringify(sanitized)).byteLength;
    expect(bytes).toBeLessThanOrEqual(65_536);
  });

  it('preserves and sanitizes TrainingTemplate.gymWorkout in sanitizePreferences', () => {
    const prefs = sanitizePreferences({
      templates: [
        {
          id: 'tpl-gym-1',
          name: 'Voimapohja',
          durationMinutes: 75,
          rpe: 8,
          sessionTypes: ['gym'],
          topicIds: [],
          gymWorkout: {
            name: 'Yläkroppa',
            exercises: [
              {
                id: 'gex-1',
                exerciseId: 'ex-bench-press',
                exerciseName: 'Bench Press',
                restSeconds: 180,
                sets: [{ id: 's-1', weightKg: 80, reps: 8, type: 'normal', completed: false }],
              },
            ],
          },
        },
      ],
    });

    expect(prefs.templates).toHaveLength(1);
    expect(prefs.templates[0].gymWorkout?.name).toBe('Yläkroppa');
    expect(prefs.templates[0].gymWorkout?.exercises).toHaveLength(1);
  });
});
