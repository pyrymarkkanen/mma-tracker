import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createInitialAppData } from '../data/defaultSeed';
import { AppData, TrainingSession } from '../types/training';
import { createDefaultPreferences } from './preferences';
import {
  applySoftDeletes,
  buildMetaAfterFullReplace,
  createEmptySyncMeta,
  formatSyncSchemaWarning,
  mergeAppDataWithRemote,
  pullRemoteDataset,
  pushSyncPlan,
  RemoteDataset,
  SEED_EPOCH,
  SyncSchemaFallback,
  syncWithSupabase,
} from './sync';

const USER_ID = 'user-123';

function makeSession(id: string, date: string, notes: string): TrainingSession {
  return {
    id,
    date,
    durationMinutes: 60,
    rpe: 7,
    sessionTypes: ['technique'],
    topicIds: ['topic-boxing'],
    techniqueIds: ['tech-jab'],
    notes,
    createdAt: `${date}T18:00:00.000Z`,
  };
}

describe('sync merge engine', () => {
  it('pushes all local topics, techniques, and sessions on first login to empty cloud', () => {
    const localData = createInitialAppData();
    const session = makeSession('session-1', '2026-12-05', 'Ensimmäinen treeni');
    localData.sessions = [session];

    const localMeta = createEmptySyncMeta();
    localMeta.sessionUpdatedAt['session-1'] = '2026-12-05T19:00:00.000Z';

    const emptyRemote: RemoteDataset = { topics: [], techniques: [], sessions: [] };
    const now = '2026-12-06T10:00:00.000Z';

    const result = mergeAppDataWithRemote(localData, localMeta, emptyRemote, USER_ID, now);

    expect(result.data.topics).toHaveLength(localData.topics.length);
    expect(result.data.techniques).toHaveLength(localData.techniques.length);
    expect(result.data.sessions).toEqual([session]);

    expect(result.pushPlan.topicsToUpsert).toHaveLength(localData.topics.length);
    expect(result.pushPlan.techniquesToUpsert).toHaveLength(localData.techniques.length);
    expect(result.pushPlan.sessionsToUpsert).toHaveLength(1);
    expect(result.pushPlan.sessionsToUpsert[0].user_id).toBe(USER_ID);
    expect(result.meta.lastSyncedAt).toBe(now);
    expect(result.meta.lastSyncedUserId).toBe(USER_ID);
    expect(result.meta.hasPendingChanges).toBe(false);
  });

  it('respects remote deletions and edits on a fresh second device without resurrecting defaults', () => {
    // Device 2 starts fresh with default seed items (no updatedAt entries -> SEED_EPOCH)
    const device2Data = createInitialAppData();
    const device2Meta = createEmptySyncMeta();

    const remote: RemoteDataset = {
      topics: device2Data.topics.map((t, index) => ({
        user_id: USER_ID,
        id: t.id,
        name: t.id === 'topic-boxing' ? 'Nyrkkeily & Pysty' : t.name,
        color: t.color,
        category: t.category,
        sort_order: index,
        updated_at: '2026-12-04T12:00:00.000Z',
        deleted_at: t.id === 'topic-clinch' ? '2026-12-05T08:00:00.000Z' : null,
      })),
      techniques: device2Data.techniques.map((tech) => ({
        user_id: USER_ID,
        id: tech.id,
        name: tech.name,
        topic_id: tech.topicId,
        proficiency: tech.id === 'tech-uppercut' ? 'go_to' : tech.proficiency,
        notes: tech.notes,
        created_at: tech.createdAt,
        updated_at: '2026-12-04T12:00:00.000Z',
        deleted_at: tech.id === 'tech-check-hook' ? '2026-12-05T08:00:00.000Z' : null,
      })),
      sessions: [
        {
          user_id: USER_ID,
          id: 'remote-session-1',
          date: '2026-12-05',
          duration_minutes: 90,
          rpe: 8,
          session_types: ['sparring'],
          topic_ids: ['topic-boxing'],
          technique_ids: ['tech-jab'],
          notes: 'Pilvestä haettu sparri',
          created_at: '2026-12-05T19:00:00.000Z',
          updated_at: '2026-12-05T19:00:00.000Z',
          deleted_at: null,
        },
      ],
    };

    const result = mergeAppDataWithRemote(device2Data, device2Meta, remote, USER_ID);

    expect(result.data.topics.find((t) => t.id === 'topic-clinch')).toBeUndefined();
    expect(result.data.topics.find((t) => t.id === 'topic-boxing')?.name).toBe('Nyrkkeily & Pysty');
    expect(result.data.techniques.find((t) => t.id === 'tech-check-hook')).toBeUndefined();
    expect(result.data.techniques.find((t) => t.id === 'tech-uppercut')?.proficiency).toBe('go_to');
    expect(result.data.sessions).toHaveLength(1);
    expect(result.data.sessions[0].notes).toBe('Pilvestä haettu sparri');
    expect(result.meta.deletedTopics['topic-clinch']).toBe('2026-12-05T08:00:00.000Z');
    expect(result.meta.deletedTechniques['tech-check-hook']).toBe('2026-12-05T08:00:00.000Z');

    // Fresh device must not push anything back over remote edits/deletes
    expect(result.pushPlan.topicsToUpsert).toHaveLength(0);
    expect(result.pushPlan.techniquesToUpsert).toHaveLength(0);
    expect(result.pushPlan.sessionsToUpsert).toHaveLength(0);
    expect(result.pushPlan.topicsToSoftDelete).toHaveLength(0);
  });

  it('merges concurrent offline edits using newer updatedAt and keeps distinct new sessions', () => {
    const localData: AppData = {
      version: 1,
      topics: [],
      techniques: [],
      sessions: [
        makeSession('s-shared-local-newer', '2026-12-05', 'Paikallinen uudempi muokkaus'),
        makeSession('s-shared-remote-newer', '2026-12-04', 'Vanha paikallinen teksti'),
        makeSession('s-local-only', '2026-12-06', 'Tehty salilla offline'),
      ],
    };

    const localMeta = createEmptySyncMeta();
    localMeta.sessionUpdatedAt['s-shared-local-newer'] = '2026-12-06T12:00:00.000Z';
    localMeta.sessionUpdatedAt['s-shared-remote-newer'] = '2026-12-05T10:00:00.000Z';
    localMeta.sessionUpdatedAt['s-local-only'] = '2026-12-06T13:00:00.000Z';

    const remote: RemoteDataset = {
      topics: [],
      techniques: [],
      sessions: [
        {
          user_id: USER_ID,
          id: 's-shared-local-newer',
          date: '2026-12-05',
          duration_minutes: 60,
          rpe: 7,
          session_types: ['technique'],
          topic_ids: ['topic-boxing'],
          technique_ids: ['tech-jab'],
          notes: 'Vanha pilviteksti',
          created_at: '2026-12-05T18:00:00.000Z',
          updated_at: '2026-12-05T18:00:00.000Z',
          deleted_at: null,
        },
        {
          user_id: USER_ID,
          id: 's-shared-remote-newer',
          date: '2026-12-04',
          duration_minutes: 75,
          rpe: 9,
          session_types: ['sparring'],
          topic_ids: ['topic-boxing'],
          technique_ids: ['tech-jab'],
          notes: 'Uudempi pilvimuokkaus',
          created_at: '2026-12-04T18:00:00.000Z',
          updated_at: '2026-12-06T11:30:00.000Z',
          deleted_at: null,
        },
        {
          user_id: USER_ID,
          id: 's-remote-only',
          date: '2026-12-03',
          duration_minutes: 45,
          rpe: 6,
          session_types: ['conditioning'],
          topic_ids: [],
          technique_ids: [],
          notes: 'Lisätty läppärillä',
          created_at: '2026-12-03T18:00:00.000Z',
          updated_at: '2026-12-03T19:00:00.000Z',
          deleted_at: null,
        },
      ],
    };

    const result = mergeAppDataWithRemote(localData, localMeta, remote, USER_ID);

    expect(result.data.sessions).toHaveLength(4);
    expect(result.data.sessions.find((s) => s.id === 's-shared-local-newer')?.notes).toBe(
      'Paikallinen uudempi muokkaus'
    );
    expect(result.data.sessions.find((s) => s.id === 's-shared-remote-newer')?.notes).toBe(
      'Uudempi pilvimuokkaus'
    );
    expect(result.data.sessions.find((s) => s.id === 's-shared-remote-newer')?.rpe).toBe(9);
    expect(result.data.sessions.find((s) => s.id === 's-local-only')).toBeDefined();
    expect(result.data.sessions.find((s) => s.id === 's-remote-only')).toBeDefined();

    // Only local-newer and local-only are pushed
    const pushedIds = result.pushPlan.sessionsToUpsert.map((s) => s.id).sort();
    expect(pushedIds).toEqual(['s-local-only', 's-shared-local-newer']);
  });

  it('queues soft delete when deleted locally offline and removes items deleted remotely', () => {
    const localData: AppData = {
      version: 1,
      topics: [],
      techniques: [],
      sessions: [makeSession('s-deleted-remotely', '2026-12-02', 'Poistettu toisella laitteella')],
    };

    const localMeta = createEmptySyncMeta();
    localMeta.deletedSessions['s-deleted-locally'] = '2026-12-06T14:00:00.000Z';
    localMeta.sessionUpdatedAt['s-deleted-remotely'] = '2026-12-02T18:00:00.000Z';

    const remote: RemoteDataset = {
      topics: [],
      techniques: [],
      sessions: [
        {
          user_id: USER_ID,
          id: 's-deleted-locally',
          date: '2026-12-01',
          duration_minutes: 60,
          rpe: 7,
          session_types: ['technique'],
          topic_ids: [],
          technique_ids: [],
          notes: 'Vielä aktiivinen pilvessä',
          created_at: '2026-12-01T18:00:00.000Z',
          updated_at: '2026-12-01T19:00:00.000Z',
          deleted_at: null,
        },
        {
          user_id: USER_ID,
          id: 's-deleted-remotely',
          date: '2026-12-02',
          duration_minutes: 60,
          rpe: 7,
          session_types: ['technique'],
          topic_ids: [],
          technique_ids: [],
          notes: 'Poistettu toisella laitteella',
          created_at: '2026-12-02T18:00:00.000Z',
          updated_at: '2026-12-06T15:00:00.000Z',
          deleted_at: '2026-12-06T15:00:00.000Z',
        },
      ],
    };

    const result = mergeAppDataWithRemote(localData, localMeta, remote, USER_ID);

    expect(result.data.sessions).toHaveLength(0);
    expect(result.pushPlan.sessionsToSoftDelete).toEqual([
      { id: 's-deleted-locally', deletedAt: '2026-12-06T14:00:00.000Z' },
    ]);
    expect(result.meta.deletedSessions['s-deleted-locally']).toBe('2026-12-06T14:00:00.000Z');
    expect(result.meta.deletedSessions['s-deleted-remotely']).toBe('2026-12-06T15:00:00.000Z');
  });

  it('buildMetaAfterFullReplace tombstones removed items and timestamps new ones', () => {
    const prevData: AppData = {
      version: 1,
      topics: [{ id: 't1', name: 'A', color: '#fff', category: 'mma' }],
      techniques: [],
      sessions: [makeSession('s-old', '2026-12-01', 'Vanha')],
    };
    const prevMeta = createEmptySyncMeta();
    prevMeta.lastSyncedAt = '2026-12-01T12:00:00.000Z';
    prevMeta.lastSyncedUserId = USER_ID;

    const nextData: AppData = {
      version: 1,
      topics: [{ id: 't1', name: 'A', color: '#fff', category: 'mma' }],
      techniques: [],
      sessions: [makeSession('s-new', '2026-12-06', 'Uusi')],
    };

    const now = '2026-12-06T16:00:00.000Z';
    const nextMeta = buildMetaAfterFullReplace(prevData, prevMeta, nextData, now);

    expect(nextMeta.deletedSessions['s-old']).toBe(now);
    expect(nextMeta.sessionUpdatedAt['s-new']).toBe(now);
    expect(nextMeta.topicUpdatedAt['t1']).toBe(now);
    expect(nextMeta.hasPendingChanges).toBe(true);
    expect(nextMeta.lastSyncedUserId).toBe(USER_ID);
    expect(SEED_EPOCH).toBe('1970-01-01T00:00:00.000Z');
  });

  it('syncs extended technique and session fields in both directions', () => {
    const localData: AppData = {
      version: 1,
      topics: [{ id: 't1', name: 'Matto', color: '#06b6d4', category: 'mma' }],
      techniques: [
        {
          id: 'tech-local',
          name: 'Armbar',
          topicId: 't1',
          proficiency: 'drilling',
          notes: 'Polvet yhteen',
          createdAt: '2026-12-06T10:00:00.000Z',
          videoUrl: 'https://youtube.com/watch?v=abc',
          positionTag: 'Closed Guard',
          relatedTechniqueIds: ['tech-remote'],
        },
      ],
      sessions: [
        {
          ...makeSession('s-local', '2026-12-06', 'Sparrit'),
          sparringRounds: 5,
          roundDurationMinutes: 5,
        },
      ],
    };

    const localMeta = createEmptySyncMeta();
    localMeta.topicUpdatedAt['t1'] = '2026-12-06T11:00:00.000Z';
    localMeta.techniqueUpdatedAt['tech-local'] = '2026-12-06T11:00:00.000Z';
    localMeta.sessionUpdatedAt['s-local'] = '2026-12-06T11:00:00.000Z';

    const remote: RemoteDataset = {
      topics: [],
      techniques: [
        {
          user_id: USER_ID,
          id: 'tech-remote',
          name: 'Triangle',
          topic_id: 't1',
          proficiency: 'learning',
          notes: 'Leikkaa kulma',
          video_url: 'javascript:alert(1)',
          position_tag: 'Guard',
          related_technique_ids: ['tech-local'],
          created_at: '2026-12-05T10:00:00.000Z',
          updated_at: '2026-12-05T10:00:00.000Z',
          deleted_at: null,
        },
      ],
      sessions: [],
    };

    const result = mergeAppDataWithRemote(localData, localMeta, remote, USER_ID);
    const remoteTech = result.data.techniques.find((t) => t.id === 'tech-remote');
    expect(remoteTech?.positionTag).toBe('Guard');
    expect(remoteTech?.relatedTechniqueIds).toEqual(['tech-local']);
    expect(remoteTech?.videoUrl).toBeUndefined();

    expect(result.pushPlan.techniquesToUpsert[0].video_url).toBe('https://youtube.com/watch?v=abc');
    expect(result.pushPlan.techniquesToUpsert[0].position_tag).toBe('Closed Guard');
    expect(result.pushPlan.sessionsToUpsert[0].sparring_rounds).toBe(5);
    expect(result.pushPlan.sessionsToUpsert[0].round_duration_minutes).toBe(5);
  });

  it('paginates pullRemoteDataset past 1000 rows and batches applySoftDeletes', async () => {
    const firstPage = Array.from({ length: 1000 }, (_, i) => ({
      user_id: USER_ID,
      id: `s-${i}`,
      date: '2026-12-01',
      duration_minutes: 60,
      rpe: 7,
      session_types: ['technique'],
      topic_ids: [],
      technique_ids: [],
      notes: '',
      created_at: '2026-12-01T10:00:00.000Z',
      updated_at: '2026-12-01T10:00:00.000Z',
      deleted_at: null,
    }));
    const secondPage = [
      {
        ...firstPage[0],
        id: 's-1000',
      },
    ];

    const rangeSpy = vi.fn((from: number) => {
      if (from === 0) return Promise.resolve({ data: firstPage, error: null });
      return Promise.resolve({ data: secondPage, error: null });
    });

    const mockClient = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            order: () => ({
              range: (from: number, _to: number) =>
                table === 'training_sessions'
                  ? rangeSpy(from)
                  : Promise.resolve({ data: [], error: null }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const dataset = await pullRemoteDataset(mockClient, USER_ID);
    expect(dataset.sessions).toHaveLength(1001);
    expect(rangeSpy).toHaveBeenCalledTimes(2);

    const inSpy = vi.fn(() => Promise.resolve({ error: null }));
    const deleteClient = {
      from: () => ({
        update: () => ({
          eq: () => ({
            in: inSpy,
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    await applySoftDeletes(deleteClient, 'training_sessions', USER_ID, [
      { id: 's-1', deletedAt: '2026-12-06T12:00:00.000Z' },
      { id: 's-2', deletedAt: '2026-12-06T12:00:00.000Z' },
    ]);
    expect(inSpy).toHaveBeenCalledWith('id', ['s-1', 's-2']);
  });

  it('uses watermark filter on delta pull and avoids re-upserting unchanged local rows', async () => {
    const gteCalls: Array<[string, string]> = [];
    const mockClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            gte: (col: string, val: string) => {
              gteCalls.push([col, val]);
              return {
                order: () => ({
                  range: () => Promise.resolve({ data: [], error: null }),
                }),
              };
            },
            order: () => ({
              range: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    await pullRemoteDataset(mockClient, USER_ID, '2026-12-06T12:00:00.000Z');
    expect(gteCalls).toHaveLength(3);
    expect(gteCalls[0]).toEqual(['synced_at', '2026-12-06T11:59:00.000Z']);

    const localData: AppData = {
      version: 1,
      topics: [],
      techniques: [],
      sessions: [
        makeSession('s-unchanged', '2026-12-05', 'Vanha'),
        {
          ...makeSession('s-edited', '2026-12-06', 'Muokattu offline'),
          nextFocus: 'Focus pystyotteluun',
        },
      ],
    };
    const localMeta = createEmptySyncMeta();
    localMeta.lastSyncedAt = '2026-12-06T12:00:00.000Z';
    localMeta.lastSyncedUserId = USER_ID;
    localMeta.sessionUpdatedAt['s-unchanged'] = '2026-12-05T18:00:00.000Z';
    localMeta.sessionUpdatedAt['s-edited'] = '2026-12-06T13:00:00.000Z';

    const result = mergeAppDataWithRemote(
      localData,
      localMeta,
      { topics: [], techniques: [], sessions: [], preferences: null },
      USER_ID,
      '2026-12-06T14:00:00.000Z',
      createDefaultPreferences(),
      { isDeltaPull: true }
    );

    expect(result.data.sessions).toHaveLength(2);
    expect(result.pushPlan.sessionsToUpsert).toHaveLength(1);
    expect(result.pushPlan.sessionsToUpsert[0].id).toBe('s-edited');
    expect(result.pushPlan.sessionsToUpsert[0].next_focus).toBe('Focus pystyotteluun');
    expect(result.pushPlan.preferencesToUpsert).toBeNull();
  });

  it('merges user_preferences via LWW and gracefully falls back when schema lacks new table/column', async () => {
    const localData: AppData = { version: 1, topics: [], techniques: [], sessions: [] };
    const localMeta = createEmptySyncMeta();
    localMeta.preferencesUpdatedAt = '2026-12-06T10:00:00.000Z';
    const localPrefs = createDefaultPreferences();

    const remote: RemoteDataset = {
      topics: [],
      techniques: [],
      sessions: [],
      preferences: {
        user_id: USER_ID,
        weekly_goal_mode: 'minutes',
        weekly_goal_sessions: 4,
        weekly_goal_minutes: 240,
        focus_technique_ids: ['tech-jab'],
        templates: [],
        custom_timer_presets: [],
        dismissed_proficiency_nudges: {},
        updated_at: '2026-12-06T12:00:00.000Z',
      },
    };

    const merged = mergeAppDataWithRemote(
      localData,
      localMeta,
      remote,
      USER_ID,
      '2026-12-06T13:00:00.000Z',
      localPrefs
    );
    expect(merged.preferences?.weeklyGoalMode).toBe('minutes');
    expect(merged.preferences?.weeklyGoalMinutes).toBe(240);
    expect(merged.preferences?.focusTechniqueIds).toEqual(['tech-jab']);
    expect(merged.meta.preferencesUpdatedAt).toBe('2026-12-06T12:00:00.000Z');

    // Fallback when user_preferences table or next_focus column does not exist yet
    const sessionUpsertCalls: Array<Record<string, unknown>> = [];
    const fallbackClient = {
      from: (table: string) => ({
        upsert: (rows: unknown) => {
          if (table === 'user_preferences') {
            return Promise.resolve({
              error: { code: 'PGRST205', message: 'Could not find table user_preferences' },
            });
          }
          if (table === 'training_sessions') {
            const first = (rows as Array<Record<string, unknown>>)[0];
            sessionUpsertCalls.push(first);
            if ('next_focus' in first) {
              return Promise.resolve({
                error: { code: 'PGRST204', message: 'Could not find column next_focus' },
              });
            }
          }
          return Promise.resolve({ error: null });
        },
      }),
    } as unknown as SupabaseClient;

    await expect(
      pushSyncPlan(fallbackClient, USER_ID, {
        topicsToUpsert: [],
        techniquesToUpsert: [],
        sessionsToUpsert: [
          {
            user_id: USER_ID,
            id: 's1',
            date: '2026-12-06',
            duration_minutes: 60,
            rpe: 7,
            session_types: ['technique'],
            topic_ids: [],
            technique_ids: [],
            notes: '',
            next_focus: 'Etukäsi',
            created_at: '2026-12-06T12:00:00.000Z',
            updated_at: '2026-12-06T12:00:00.000Z',
            deleted_at: null,
          },
        ],
        topicsToSoftDelete: [],
        techniquesToSoftDelete: [],
        sessionsToSoftDelete: [],
        preferencesToUpsert: {
          user_id: USER_ID,
          weekly_goal_mode: 'sessions',
          weekly_goal_sessions: 3,
          weekly_goal_minutes: 180,
          focus_technique_ids: [],
          templates: [],
          custom_timer_presets: [],
          dismissed_proficiency_nudges: {},
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      })
    ).resolves.toBeUndefined();

    expect(sessionUpsertCalls).toHaveLength(2);
    expect('next_focus' in sessionUpsertCalls[1]).toBe(false);
  });

  it('round-trips stance_aware and stances and falls back when stance columns are missing', () => {
    const localData = createInitialAppData();
    const localMeta = createEmptySyncMeta();
    const now = '2026-12-13T10:00:00.000Z';

    const merged = mergeAppDataWithRemote(
      localData,
      localMeta,
      { topics: [], techniques: [], sessions: [] },
      USER_ID,
      now
    );

    const jabRow = merged.pushPlan.techniquesToUpsert.find((r) => r.id === 'tech-jab');
    expect(jabRow?.stance_aware).toBe(true);
    expect(jabRow?.stances).toBeDefined();

    const rncRow = merged.pushPlan.techniquesToUpsert.find((r) => r.id === 'tech-rnc');
    expect(rncRow?.stance_aware).toBe(false);
    expect(rncRow?.stances).toBeNull();

    // Pull back remote stance-aware technique
    const pulled = mergeAppDataWithRemote(
      { version: 1, topics: [], techniques: [], sessions: [] },
      createEmptySyncMeta(),
      {
        topics: [],
        techniques: [
          {
            user_id: USER_ID,
            id: 'tech-custom-jab',
            name: 'Custom Jab',
            topic_id: 'topic-boxing',
            proficiency: 'learning',
            notes: '',
            stance_aware: true,
            stances: {
              orthodox: { proficiency: 'go_to', notes: 'Eliitti' },
              southpaw: {
                proficiency: 'drilling',
                notes: 'Keskiverto',
                related_technique_ids: ['ignored'],
                relatedTechniqueIds: ['tech-cross'],
              },
            },
            created_at: now,
            updated_at: now,
            deleted_at: null,
          },
        ],
        sessions: [],
      },
      USER_ID,
      now
    );

    const custom = pulled.data.techniques.find((t) => t.id === 'tech-custom-jab');
    expect(custom?.stanceAware).toBe(true);
    expect(custom?.proficiency).toBe('go_to');
    expect(custom?.stances?.southpaw).toEqual({
      proficiency: 'drilling',
      notes: 'Keskiverto',
      relatedTechniqueIds: ['tech-cross'],
    });
  });

  it('drops stance columns cleanly in pushSyncPlan when remote DB lacks stance migration', async () => {
    const upsertAttempts: Array<Record<string, unknown>> = [];
    const legacyClient = {
      from: (table: string) => ({
        upsert: (rows: unknown) => {
          if (table === 'techniques') {
            const first = (rows as Array<Record<string, unknown>>)[0];
            upsertAttempts.push(first);
            if ('stance_aware' in first) {
              return Promise.resolve({
                error: { code: 'PGRST204', message: 'Could not find column stance_aware' },
              });
            }
          }
          return Promise.resolve({ error: null });
        },
      }),
    } as unknown as SupabaseClient;

    await expect(
      pushSyncPlan(legacyClient, USER_ID, {
        topicsToUpsert: [],
        techniquesToUpsert: [
          {
            user_id: USER_ID,
            id: 'tech-jab',
            name: 'Jab',
            topic_id: 'topic-boxing',
            proficiency: 'go_to',
            notes: 'Etukäsi',
            video_url: '',
            position_tag: 'Pysty',
            related_technique_ids: [],
            stance_aware: true,
            stances: { orthodox: { proficiency: 'go_to', notes: 'Etukäsi' } },
            created_at: '2026-12-13T10:00:00.000Z',
            updated_at: '2026-12-13T10:00:00.000Z',
            deleted_at: null,
          },
        ],
        sessionsToUpsert: [],
        topicsToSoftDelete: [],
        techniquesToSoftDelete: [],
        sessionsToSoftDelete: [],
      })
    ).resolves.toBeUndefined();

    expect(upsertAttempts).toHaveLength(2);
    expect('stance_aware' in upsertAttempts[1]).toBe(false);
    expect('stances' in upsertAttempts[1]).toBe(false);
    expect('position_tag' in upsertAttempts[1]).toBe(true);
  });

  it('syncs gym_workout and gym preferences and falls back when gym columns are missing', async () => {
    const now = '2026-12-16T12:00:00.000Z';
    const localData: AppData = {
      version: 1,
      topics: [],
      techniques: [],
      sessions: [
        {
          id: 'gym-1',
          date: '2026-12-16',
          durationMinutes: 55,
          rpe: 8,
          sessionTypes: ['gym'],
          topicIds: ['topic-conditioning'],
          techniqueIds: [],
          notes: 'Hyvä treeni',
          createdAt: now,
          gymWorkout: {
            name: 'Voima A',
            exercises: [
              {
                id: 'gex-1',
                exerciseId: 'ex-back-squat',
                exerciseName: 'Back Squat',
                restSeconds: 180,
                sets: [
                  { id: 'set-1', weightKg: 100, reps: 5, type: 'normal', completed: true },
                ],
              },
            ],
          },
        },
      ],
    };
    const localMeta = createEmptySyncMeta();
    localMeta.sessionUpdatedAt['gym-1'] = now;
    localMeta.preferencesUpdatedAt = now;
    const localPrefs = {
      ...createDefaultPreferences(),
      pinnedGymExerciseIds: ['ex-back-squat'],
      gymExerciseNotes: { 'ex-back-squat': 'Kapeampi jalka-asento' },
    };

    const merged = mergeAppDataWithRemote(
      localData,
      localMeta,
      { topics: [], techniques: [], sessions: [], preferences: null },
      USER_ID,
      now,
      localPrefs
    );

    expect(merged.pushPlan.sessionsToUpsert[0].gym_workout).toEqual(localData.sessions[0].gymWorkout);
    expect(merged.pushPlan.preferencesToUpsert?.pinned_gym_exercise_ids).toEqual([
      'ex-back-squat',
    ]);
    expect(merged.pushPlan.preferencesToUpsert?.gym_exercise_notes).toEqual({
      'ex-back-squat': 'Kapeampi jalka-asento',
    });

    const sessionAttempts: Array<Record<string, unknown>> = [];
    const prefAttempts: Array<Record<string, unknown>> = [];
    const missingGymClient = {
      from: (table: string) => ({
        upsert: (rows: unknown) => {
          if (table === 'training_sessions') {
            const first = (rows as Array<Record<string, unknown>>)[0];
            sessionAttempts.push(first);
            if ('gym_workout' in first) {
              return Promise.resolve({
                error: { code: 'PGRST204', message: 'Could not find column gym_workout' },
              });
            }
          }
          if (table === 'user_preferences') {
            const row = rows as Record<string, unknown>;
            prefAttempts.push(row);
            if ('gym_routines' in row) {
              return Promise.resolve({
                error: { code: 'PGRST204', message: 'Could not find column gym_routines' },
              });
            }
          }
          return Promise.resolve({ error: null });
        },
      }),
    } as unknown as SupabaseClient;

    await expect(
      pushSyncPlan(missingGymClient, USER_ID, merged.pushPlan)
    ).resolves.toBeUndefined();

    expect(sessionAttempts).toHaveLength(2);
    expect('gym_workout' in sessionAttempts[1]).toBe(false);
    expect(prefAttempts).toHaveLength(3);
    expect('default_duration_minutes' in prefAttempts[1]).toBe(false);
    expect('gym_routines' in prefAttempts[2]).toBe(false);
  });

  it('preserves stanceAware across multiple techniques during delta/full sync when remote DB lacks stance columns', async () => {
    const t1 = '2026-12-16T10:00:00.000Z';
    const t2 = '2026-12-16T10:00:20.000Z';

    const techA = {
      id: 'tech-rnc',
      name: 'RNC',
      topicId: 'topic-submissions',
      proficiency: 'sparring_ready' as const,
      notes: 'Orthodox kuristus',
      createdAt: '2026-12-01T10:00:00.000Z',
      stanceAware: true,
      stances: {
        orthodox: { proficiency: 'sparring_ready' as const, notes: 'Orthodox kuristus' },
        southpaw: { proficiency: 'drilling' as const, notes: 'Southpaw kuristus' },
      },
    };
    const techB = {
      id: 'tech-armbar',
      name: 'Armbar',
      topicId: 'topic-submissions',
      proficiency: 'drilling' as const,
      notes: 'Orthodox käsilukko',
      createdAt: '2026-12-01T10:00:00.000Z',
      stanceAware: true,
      stances: {
        orthodox: { proficiency: 'drilling' as const, notes: 'Orthodox käsilukko' },
        southpaw: { proficiency: 'learning' as const, notes: 'Southpaw käsilukko' },
      },
    };

    // 1. User enables stanceAware on Tech A at t1; remote lacks stance_aware/stances columns.
    const meta1 = createEmptySyncMeta();
    meta1.techniqueUpdatedAt['tech-rnc'] = t1;
    const merge1 = mergeAppDataWithRemote(
      { version: 1, topics: [], techniques: [techA, { ...techB, stanceAware: undefined, stances: undefined }], sessions: [] },
      meta1,
      { topics: [], techniques: [], sessions: [] },
      USER_ID,
      t1
    );

    const fallbacks: SyncSchemaFallback[] = [];
    const legacyClient = {
      from: (table: string) => ({
        upsert: (rows: unknown) => {
          if (table === 'techniques') {
            const first = (rows as Array<Record<string, unknown>>)[0];
            if ('stance_aware' in first) {
              return Promise.resolve({
                error: { code: 'PGRST204', message: 'Could not find column stance_aware' },
              });
            }
          }
          return Promise.resolve({ error: null });
        },
      }),
    } as unknown as SupabaseClient;

    await pushSyncPlan(legacyClient, USER_ID, merge1.pushPlan, {
      onSchemaFallback: (f) => fallbacks.push(f),
    });
    expect(fallbacks).toEqual(['technique_stances']);

    // 2. User enables stanceAware on Tech B at t2; delta pull echoes Tech A at t1 without stance columns.
    const meta2 = {
      ...merge1.meta,
      techniqueUpdatedAt: {
        ...merge1.meta.techniqueUpdatedAt,
        'tech-rnc': t1,
        'tech-armbar': t2,
      },
    };
    const merge2 = mergeAppDataWithRemote(
      { version: 1, topics: [], techniques: [techA, techB], sessions: [] },
      meta2,
      {
        topics: [],
        techniques: [
          {
            user_id: USER_ID,
            id: 'tech-rnc',
            name: 'RNC',
            topic_id: 'topic-submissions',
            proficiency: 'sparring_ready',
            notes: 'Orthodox kuristus',
            video_url: '',
            position_tag: '',
            related_technique_ids: [],
            created_at: '2026-12-01T10:00:00.000Z',
            updated_at: t1,
            deleted_at: null,
          },
        ],
        sessions: [],
      },
      USER_ID,
      t2,
      undefined,
      { isDeltaPull: true }
    );

    const mergedA = merge2.data.techniques.find((t) => t.id === 'tech-rnc');
    const mergedB = merge2.data.techniques.find((t) => t.id === 'tech-armbar');
    expect(mergedA?.stanceAware).toBe(true);
    expect(mergedA?.stances?.southpaw).toEqual({
      proficiency: 'drilling',
      notes: 'Southpaw kuristus',
    });
    expect(mergedB?.stanceAware).toBe(true);
    expect(mergedB?.stances?.southpaw).toEqual({
      proficiency: 'learning',
      notes: 'Southpaw käsilukko',
    });
    expect(merge2.pushPlan.techniquesToUpsert.map((t) => t.id)).toEqual(['tech-armbar']);
  });

  it('preserves local stanceAware when remote lacks stance columns even if remote is newer, and updates orthodox root fields', () => {
    const localTech = {
      id: 'tech-jab',
      name: 'Jab',
      topicId: 'topic-boxing',
      proficiency: 'drilling' as const,
      notes: 'Vanha orthodox',
      createdAt: '2026-12-01T10:00:00.000Z',
      stanceAware: true,
      stances: {
        orthodox: { proficiency: 'drilling' as const, notes: 'Vanha orthodox' },
        southpaw: {
          proficiency: 'sparring_ready' as const,
          notes: 'Southpaw tallessa',
          relatedTechniqueIds: ['tech-cross'],
        },
      },
    };

    const meta = createEmptySyncMeta();
    meta.techniqueUpdatedAt['tech-jab'] = '2026-12-16T10:00:00.000Z';

    const merged = mergeAppDataWithRemote(
      { version: 1, topics: [], techniques: [localTech], sessions: [] },
      meta,
      {
        topics: [],
        techniques: [
          {
            user_id: USER_ID,
            id: 'tech-jab',
            name: 'Jab',
            topic_id: 'topic-boxing',
            proficiency: 'go_to',
            notes: 'Uudempi pilvimuokkaus',
            created_at: '2026-12-01T10:00:00.000Z',
            updated_at: '2026-12-16T11:00:00.000Z',
            deleted_at: null,
          },
        ],
        sessions: [],
      },
      USER_ID
    );

    const tech = merged.data.techniques[0];
    expect(tech.stanceAware).toBe(true);
    expect(tech.proficiency).toBe('go_to');
    expect(tech.notes).toBe('Uudempi pilvimuokkaus');
    expect(tech.stances?.orthodox).toEqual({
      proficiency: 'go_to',
      notes: 'Uudempi pilvimuokkaus',
    });
    expect(tech.stances?.southpaw).toEqual({
      proficiency: 'sparring_ready',
      notes: 'Southpaw tallessa',
      relatedTechniqueIds: ['tech-cross'],
    });
  });

  it('backfills local stanceAware to remote after stance migration adds default false columns, and respects genuine remote disable when remote is newer', () => {
    const t1 = '2026-12-16T10:00:00.000Z';
    const t2 = '2026-12-16T11:00:00.000Z';

    const localTech = {
      id: 'tech-rnc',
      name: 'RNC',
      topicId: 'topic-submissions',
      proficiency: 'sparring_ready' as const,
      notes: 'Kuristus',
      createdAt: '2026-12-01T10:00:00.000Z',
      stanceAware: true,
      stances: {
        orthodox: { proficiency: 'sparring_ready' as const, notes: 'Kuristus' },
        southpaw: { proficiency: 'drilling' as const, notes: 'Vasen puoli' },
      },
    };

    const meta = createEmptySyncMeta();
    meta.techniqueUpdatedAt['tech-rnc'] = t1;

    // Case A: Tie at t1 where migration just added stance_aware = false, stances = null
    const backfillMerge = mergeAppDataWithRemote(
      { version: 1, topics: [], techniques: [localTech], sessions: [] },
      meta,
      {
        topics: [],
        techniques: [
          {
            user_id: USER_ID,
            id: 'tech-rnc',
            name: 'RNC',
            topic_id: 'topic-submissions',
            proficiency: 'sparring_ready',
            notes: 'Kuristus',
            video_url: '',
            position_tag: '',
            related_technique_ids: [],
            stance_aware: false,
            stances: null,
            created_at: '2026-12-01T10:00:00.000Z',
            updated_at: t1,
            deleted_at: null,
          },
        ],
        sessions: [],
      },
      USER_ID
    );

    expect(backfillMerge.data.techniques[0].stanceAware).toBe(true);
    expect(backfillMerge.pushPlan.techniquesToUpsert).toHaveLength(1);
    expect(backfillMerge.pushPlan.techniquesToUpsert[0].stance_aware).toBe(true);

    // Case B: Remote explicitly disabled stanceAware at t2 > t1
    const disabledMerge = mergeAppDataWithRemote(
      { version: 1, topics: [], techniques: [localTech], sessions: [] },
      meta,
      {
        topics: [],
        techniques: [
          {
            user_id: USER_ID,
            id: 'tech-rnc',
            name: 'RNC',
            topic_id: 'topic-submissions',
            proficiency: 'sparring_ready',
            notes: 'Kuristus',
            video_url: '',
            position_tag: '',
            related_technique_ids: [],
            stance_aware: false,
            stances: null,
            created_at: '2026-12-01T10:00:00.000Z',
            updated_at: t2,
            deleted_at: null,
          },
        ],
        sessions: [],
      },
      USER_ID
    );

    expect(disabledMerge.data.techniques[0].stanceAware).toBeUndefined();
    expect(disabledMerge.data.techniques[0].stances).toBeUndefined();
    expect(disabledMerge.pushPlan.techniquesToUpsert).toHaveLength(0);
  });

  it('preserves local gymWorkout and gym preferences when remote DB lacks gym columns', () => {
    const t1 = '2026-12-16T10:00:00.000Z';
    const t2 = '2026-12-16T11:00:00.000Z';

    const gymWorkout = {
      name: 'Voima A',
      exercises: [
        {
          id: 'gex-1',
          exerciseId: 'ex-back-squat',
          exerciseName: 'Back Squat',
          restSeconds: 180,
          sets: [{ id: 'set-1', weightKg: 100, reps: 5, type: 'normal' as const, completed: true }],
        },
      ],
    };

    const localData: AppData = {
      version: 1,
      topics: [],
      techniques: [],
      sessions: [
        {
          ...makeSession('gym-1', '2026-12-16', 'Salitreeni'),
          sessionTypes: ['gym'],
          gymWorkout,
        },
      ],
    };

    const meta = createEmptySyncMeta();
    meta.sessionUpdatedAt['gym-1'] = t1;
    meta.preferencesUpdatedAt = t1;

    const localPrefs = {
      ...createDefaultPreferences(),
      pinnedGymExerciseIds: ['ex-back-squat'],
      gymExerciseNotes: { 'ex-back-squat': 'Kapea jalka-asento' },
    };

    // Remote returns session and preferences without gym_* columns (even at t2 > t1)
    const merged = mergeAppDataWithRemote(
      localData,
      meta,
      {
        topics: [],
        techniques: [],
        sessions: [
          {
            user_id: USER_ID,
            id: 'gym-1',
            date: '2026-12-16',
            duration_minutes: 60,
            rpe: 7,
            session_types: ['gym'],
            topic_ids: ['topic-boxing'],
            technique_ids: ['tech-jab'],
            notes: 'Salitreeni päivitetty',
            created_at: '2026-12-16T10:00:00.000Z',
            updated_at: t2,
            deleted_at: null,
          },
        ],
        preferences: {
          user_id: USER_ID,
          weekly_goal_mode: 'sessions',
          weekly_goal_sessions: 4,
          weekly_goal_minutes: 180,
          focus_technique_ids: [],
          templates: [],
          custom_timer_presets: [],
          dismissed_proficiency_nudges: {},
          updated_at: t2,
        },
      },
      USER_ID,
      t2,
      localPrefs
    );

    expect(merged.data.sessions[0].notes).toBe('Salitreeni päivitetty');
    expect(merged.data.sessions[0].gymWorkout).toEqual(gymWorkout);
    expect(merged.preferences?.weeklyGoalSessions).toBe(4);
    expect(merged.preferences?.pinnedGymExerciseIds).toEqual(['ex-back-squat']);
    expect(merged.preferences?.gymExerciseNotes).toEqual({
      'ex-back-squat': 'Kapea jalka-asento',
    });

    const warning = formatSyncSchemaWarning(['technique_stances', 'session_gym', 'preferences_gym']);
    expect(warning).toContain('20261213000000_add_technique_stances.sql');
    expect(warning).toContain('20261216000000_add_gym_tracking.sql');
    expect(formatSyncSchemaWarning([])).toBeNull();
  });

  it('round-trips extended UserPreferences fields and preserves local values on older schema', () => {
    const t1 = '2026-12-18T10:00:00.000Z';
    const t2 = '2026-12-18T11:00:00.000Z';
    const localPrefs = {
      ...createDefaultPreferences(),
      defaultDurationMinutes: 90,
      defaultRpe: 8,
      customFocusNote: 'Pidä kädet ylhäällä',
      customFocusUpdatedAt: t1,
      dismissedFocusSessionId: 's-old',
    };
    const localData: AppData = { version: 1, topics: [], techniques: [], sessions: [] };
    const localMeta = createEmptySyncMeta();
    localMeta.preferencesUpdatedAt = t1;

    // Push includes all 5 extended preference columns
    const pushMerged = mergeAppDataWithRemote(
      localData,
      localMeta,
      { topics: [], techniques: [], sessions: [], preferences: null },
      USER_ID,
      t1,
      localPrefs
    );
    expect(pushMerged.pushPlan.preferencesToUpsert?.default_duration_minutes).toBe(90);
    expect(pushMerged.pushPlan.preferencesToUpsert?.default_rpe).toBe(8);
    expect(pushMerged.pushPlan.preferencesToUpsert?.custom_focus_note).toBe('Pidä kädet ylhäällä');
    expect(pushMerged.pushPlan.preferencesToUpsert?.custom_focus_updated_at).toBe(t1);
    expect(pushMerged.pushPlan.preferencesToUpsert?.dismissed_focus_session_id).toBe('s-old');

    // Pull from older remote schema omitting the 5 columns preserves local values
    const pullMerged = mergeAppDataWithRemote(
      localData,
      localMeta,
      {
        topics: [],
        techniques: [],
        sessions: [],
        preferences: {
          user_id: USER_ID,
          weekly_goal_mode: 'sessions',
          weekly_goal_sessions: 4,
          weekly_goal_minutes: 180,
          focus_technique_ids: [],
          templates: [],
          custom_timer_presets: [],
          dismissed_proficiency_nudges: {},
          updated_at: t2,
        },
      },
      USER_ID,
      t2,
      localPrefs
    );
    expect(pullMerged.preferences?.weeklyGoalSessions).toBe(4);
    expect(pullMerged.preferences?.defaultDurationMinutes).toBe(90);
    expect(pullMerged.preferences?.defaultRpe).toBe(8);
    expect(pullMerged.preferences?.customFocusNote).toBe('Pidä kädet ylhäällä');
    expect(pullMerged.preferences?.customFocusUpdatedAt).toBe(t1);
    expect(pullMerged.preferences?.dismissedFocusSessionId).toBe('s-old');
  });

  it('does not swallow CHECK, NOT NULL, or permission errors in pushSyncPlan', async () => {
    const plan = {
      topicsToUpsert: [],
      techniquesToUpsert: [],
      sessionsToUpsert: [],
      topicsToSoftDelete: [],
      techniquesToSoftDelete: [],
      sessionsToSoftDelete: [],
      preferencesToUpsert: {
        user_id: USER_ID,
        weekly_goal_mode: 'sessions',
        weekly_goal_sessions: 3,
        weekly_goal_minutes: 180,
        focus_technique_ids: [],
        templates: [],
        custom_timer_presets: [],
        dismissed_proficiency_nudges: {},
        updated_at: '2026-12-20T10:00:00.000Z',
      },
    };

    for (const err of [
      { code: '23514', message: 'new row for relation "user_preferences" violates check constraint' },
      { code: '23502', message: 'null value in column "weekly_goal_mode" of relation "user_preferences" violates not-null constraint' },
      { code: '42501', message: 'permission denied for relation user_preferences' },
    ]) {
      const client = {
        from: () => ({
          upsert: () => Promise.resolve({ error: err }),
        }),
      } as unknown as SupabaseClient;

      await expect(pushSyncPlan(client, USER_ID, plan)).rejects.toThrow(/Asetusten tallennus epäonnistui/);
    }
  });

  it('maps session_learning and preferences_extended warnings and marks delta schema unverified when only preferences return', async () => {
    const warning = formatSyncSchemaWarning(['session_learning', 'preferences_extended']);
    expect(warning).toContain('20261209000000_learning_loop_and_preferences.sql');
    expect(warning).toContain('20261220000000_extend_user_preferences_fields.sql');

    const meta = createEmptySyncMeta();
    meta.lastSyncedAt = '2026-12-20T09:00:00.000Z';
    meta.lastServerSyncedAt = '2026-12-20T09:00:00.000Z';
    meta.lastSyncedUserId = USER_ID;
    const prefsRow = {
      user_id: USER_ID,
      weekly_goal_mode: 'sessions',
      weekly_goal_sessions: 3,
      weekly_goal_minutes: 180,
      focus_technique_ids: [],
      templates: [],
      custom_timer_presets: [],
      dismissed_proficiency_nudges: {},
      gym_routines: [],
      custom_gym_exercises: [],
      gym_exercise_notes: {},
      pinned_gym_exercise_ids: [],
      default_duration_minutes: 60,
      default_rpe: 7,
      custom_focus_note: null,
      custom_focus_updated_at: null,
      dismissed_focus_session_id: null,
      updated_at: '2026-12-20T09:00:00.000Z',
    };

    const deltaClient = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            gte: () => ({
              order: () => ({
                range: () => Promise.resolve({ data: [], error: null }),
              }),
            }),
            order: () => ({
              range: () =>
                Promise.resolve({
                  data: table === 'user_preferences' ? [prefsRow] : [],
                  error: null,
                }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const result = await syncWithSupabase(
      deltaClient,
      USER_ID,
      { version: 1, topics: [], techniques: [], sessions: [] },
      meta,
      createDefaultPreferences()
    );
    expect(result.didVerifySchema).toBe(false);
  });

  it('uses server synced_at watermark for delta pulls and catches delayed offline edits', async () => {
    const queriedCols: string[] = [];
    const oldClientEditTs = '2026-12-20T10:00:00.000Z';
    const lateServerSyncedAt = '2026-12-20T10:15:00.000Z';

    const meta = createEmptySyncMeta();
    meta.lastSyncedAt = '2026-12-20T10:05:00.000Z';
    meta.lastServerSyncedAt = '2026-12-20T10:05:00.000Z';
    meta.lastSyncedUserId = USER_ID;

    const remoteSession = {
      user_id: USER_ID,
      id: 'delayed-offline-1',
      date: '2026-12-20',
      duration_minutes: 60,
      rpe: 7,
      session_types: ['technique'],
      topic_ids: ['topic-boxing'],
      technique_ids: [],
      notes: 'Offline edit pushed late',
      created_at: oldClientEditTs,
      updated_at: oldClientEditTs,
      synced_at: lateServerSyncedAt,
      deleted_at: null,
    };

    const client = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            gte: (col: string) => {
              queriedCols.push(col);
              return {
                order: () => ({
                  range: () =>
                    Promise.resolve({
                      data: table === 'training_sessions' ? [remoteSession] : [],
                      error: null,
                    }),
                }),
              };
            },
            order: () => ({
              range: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        }),
        upsert: () => Promise.resolve({ error: null }),
      }),
    } as unknown as SupabaseClient;

    const result = await syncWithSupabase(
      client,
      USER_ID,
      { version: 1, topics: [], techniques: [], sessions: [] },
      meta
    );

    expect(queriedCols.length).toBeGreaterThan(0);
    expect(queriedCols.every((c) => c === 'synced_at')).toBe(true);
    expect(result.data.sessions.some((s) => s.id === 'delayed-offline-1')).toBe(true);
    expect(result.meta.lastServerSyncedAt).toBe(lateServerSyncedAt);
  });

  it('falls back to full pull and records server_synced_at warning when DB lacks synced_at', async () => {
    const meta = createEmptySyncMeta();
    meta.lastSyncedAt = '2026-12-20T09:00:00.000Z';
    meta.lastServerSyncedAt = '2026-12-20T09:00:00.000Z';
    meta.lastSyncedUserId = USER_ID;

    let fullPullCount = 0;
    const client = {
      from: () => ({
        select: () => ({
          eq: () => ({
            gte: () => ({
              order: () => ({
                range: () =>
                  Promise.resolve({
                    data: null,
                    error: { code: '42703', message: 'column synced_at does not exist' },
                  }),
              }),
            }),
            order: () => ({
              range: () => {
                fullPullCount += 1;
                return Promise.resolve({ data: [], error: null });
              },
            }),
          }),
        }),
        upsert: () => Promise.resolve({ error: null }),
      }),
    } as unknown as SupabaseClient;

    const result = await syncWithSupabase(
      client,
      USER_ID,
      { version: 1, topics: [], techniques: [], sessions: [] },
      meta
    );

    expect(fullPullCount).toBeGreaterThan(0);
    expect(result.schemaFallbacks).toContain('server_synced_at');
    expect(result.meta.lastServerSyncedAt).toBeNull();
    expect(formatSyncSchemaWarning(['server_synced_at'])).toContain(
      '20261223000000_add_server_synced_at.sql'
    );
  });

  it('backfills extended UserPreferences on equal timestamp when remote columns are null', () => {
    const ts = '2026-12-20T12:00:00.000Z';
    const localPrefs = {
      ...createDefaultPreferences(),
      defaultDurationMinutes: 90,
      customFocusNote: 'Pidä leukaa alhaalla',
      customFocusUpdatedAt: ts,
    };
    const meta = createEmptySyncMeta();
    meta.preferencesUpdatedAt = ts;

    const merged = mergeAppDataWithRemote(
      { version: 1, topics: [], techniques: [], sessions: [] },
      meta,
      {
        topics: [],
        techniques: [],
        sessions: [],
        preferences: {
          user_id: USER_ID,
          weekly_goal_mode: 'sessions',
          weekly_goal_sessions: 3,
          weekly_goal_minutes: 180,
          focus_technique_ids: [],
          templates: [],
          custom_timer_presets: [],
          dismissed_proficiency_nudges: {},
          default_duration_minutes: null,
          default_rpe: null,
          custom_focus_note: null,
          custom_focus_updated_at: null,
          dismissed_focus_session_id: null,
          updated_at: ts,
        },
      },
      USER_ID,
      ts,
      localPrefs
    );

    expect(merged.pushPlan.preferencesToUpsert).not.toBeNull();
    expect(merged.pushPlan.preferencesToUpsert?.default_duration_minutes).toBe(90);
    expect(merged.pushPlan.preferencesToUpsert?.custom_focus_note).toBe('Pidä leukaa alhaalla');
  });

  it('chunks large upserts into batches of 200 and preserves schema-fallback stripping across chunks', async () => {
    const techniques = Array.from({ length: 250 }, (_, i) => ({
      user_id: USER_ID,
      id: `tech-${i}`,
      name: `Tech ${i}`,
      topic_id: 'topic-boxing',
      proficiency: 'learning',
      notes: '',
      stance_aware: false,
      stances: null,
      created_at: '2026-12-20T10:00:00.000Z',
      updated_at: '2026-12-20T10:00:00.000Z',
      deleted_at: null,
    }));

    const calls: Array<{ size: number; hasStance: boolean }> = [];
    const client = {
      from: (table: string) => ({
        upsert: (rows: Array<Record<string, unknown>>) => {
          if (table === 'techniques') {
            const hasStance = 'stance_aware' in rows[0];
            calls.push({ size: rows.length, hasStance });
            if (hasStance) {
              return Promise.resolve({
                error: { code: 'PGRST204', message: 'Could not find column stance_aware' },
              });
            }
          }
          return Promise.resolve({ error: null });
        },
      }),
    } as unknown as SupabaseClient;

    const fallbacks: SyncSchemaFallback[] = [];
    await pushSyncPlan(
      client,
      USER_ID,
      {
        topicsToUpsert: [],
        techniquesToUpsert: techniques,
        sessionsToUpsert: [],
        topicsToSoftDelete: [],
        techniquesToSoftDelete: [],
        sessionsToSoftDelete: [],
        preferencesToUpsert: null,
      },
      { onSchemaFallback: (f) => fallbacks.push(f) }
    );

    expect(calls).toEqual([
      { size: 200, hasStance: true },
      { size: 200, hasStance: false },
      { size: 50, hasStance: false },
    ]);
    expect(fallbacks).toEqual(['technique_stances']);
  });

  it('pushes topics, techniques, training_sessions, and user_preferences concurrently in pushSyncPlan', async () => {
    const resolvers: Array<() => void> = [];
    const startedTables: string[] = [];

    const waitForAll = () =>
      new Promise<{ error: null }>((resolve) => {
        resolvers.push(() => resolve({ error: null }));
        if (resolvers.length === 4) {
          resolvers.forEach((fn) => fn());
        }
      });

    const client = {
      from: (table: string) => ({
        upsert: () => {
          startedTables.push(table);
          return waitForAll();
        },
      }),
    } as unknown as SupabaseClient;

    await pushSyncPlan(client, USER_ID, {
      topicsToUpsert: [
        {
          user_id: USER_ID,
          id: 't1',
          name: 'Nyrkkeily',
          color: '#E6392E',
          category: 'mma',
          sort_order: 0,
          updated_at: '2026-12-20T10:00:00.000Z',
          deleted_at: null,
        },
      ],
      techniquesToUpsert: [
        {
          user_id: USER_ID,
          id: 'tech-1',
          name: 'Jab',
          topic_id: 't1',
          proficiency: 'go_to',
          notes: '',
          created_at: '2026-12-20T10:00:00.000Z',
          updated_at: '2026-12-20T10:00:00.000Z',
          deleted_at: null,
        },
      ],
      sessionsToUpsert: [
        {
          user_id: USER_ID,
          id: 's-1',
          date: '2026-12-20',
          duration_minutes: 60,
          rpe: 7,
          session_types: ['technique'],
          topic_ids: ['t1'],
          technique_ids: ['tech-1'],
          notes: '',
          created_at: '2026-12-20T10:00:00.000Z',
          updated_at: '2026-12-20T10:00:00.000Z',
          deleted_at: null,
        },
      ],
      topicsToSoftDelete: [],
      techniquesToSoftDelete: [],
      sessionsToSoftDelete: [],
      preferencesToUpsert: {
        user_id: USER_ID,
        weekly_goal_mode: 'sessions',
        weekly_goal_sessions: 3,
        weekly_goal_minutes: 180,
        focus_technique_ids: [],
        templates: [],
        custom_timer_presets: [],
        dismissed_proficiency_nudges: {},
        updated_at: '2026-12-20T10:00:00.000Z',
      },
    });

    expect(startedTables.sort()).toEqual([
      'techniques',
      'topics',
      'training_sessions',
      'user_preferences',
    ]);
  });

  it('caches schema fallback hints per SupabaseClient and resets them on forceFull', async () => {
    let stanceProbeCount = 0;

    const client = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            order: () => ({
              range: () => Promise.resolve({ data: [], error: null }),
            }),
            maybeSingle: () => Promise.resolve({ data: null, error: null }),
          }),
        }),
        upsert: (rows: unknown) => {
          if (table === 'techniques') {
            const first = (rows as Array<Record<string, unknown>>)[0];
            if ('stance_aware' in first) {
              stanceProbeCount += 1;
              return Promise.resolve({
                error: { code: 'PGRST204', message: 'Could not find column stance_aware' },
              });
            }
          }
          return Promise.resolve({ error: null });
        },
      }),
    } as unknown as SupabaseClient;

    const localData: AppData = {
      version: 1,
      topics: [],
      techniques: [
        {
          id: 'tech-jab',
          name: 'Jab',
          topicId: 'topic-boxing',
          proficiency: 'go_to',
          notes: '',
          stanceAware: true,
          stances: {
            orthodox: { proficiency: 'go_to', notes: '' },
            southpaw: { proficiency: 'learning', notes: '' },
          },
          createdAt: '2026-12-20T10:00:00.000Z',
        },
      ],
      sessions: [],
    };
    const meta = createEmptySyncMeta();
    meta.techniqueUpdatedAt['tech-jab'] = '2026-12-20T10:00:00.000Z';

    // First sync discovers missing stance columns and caches the hint.
    await syncWithSupabase(client, USER_ID, localData, meta);
    expect(stanceProbeCount).toBe(1);

    // Second sync reuses cached hint without re-probing stance columns.
    await syncWithSupabase(client, USER_ID, localData, meta);
    expect(stanceProbeCount).toBe(1);

    // forceFull clears the cache so the client re-probes after migrations.
    await syncWithSupabase(client, USER_ID, localData, meta, undefined, { forceFull: true });
    expect(stanceProbeCount).toBe(2);
  });

  it('does not trigger an unhandled rejection when pullRemoteDataset fails on both entities and preferences', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    const proc = (
      globalThis as unknown as {
        process: {
          on: (event: string, listener: (reason: unknown) => void) => void;
          off: (event: string, listener: (reason: unknown) => void) => void;
        };
      }
    ).process;
    proc.on('unhandledRejection', onUnhandled);

    const client = {
      from: (table: string) => ({
        select: () => ({
          eq: () => {
            if (table === 'user_preferences') {
              return {
                maybeSingle: () =>
                  Promise.resolve({ data: null, error: { code: '500', message: 'Pref down' } }),
              };
            }
            return {
              order: () => ({
                range: () =>
                  Promise.resolve({ data: null, error: { code: '500', message: 'DB down' } }),
              }),
            };
          },
        }),
      }),
    } as unknown as SupabaseClient;

    try {
      await expect(
        syncWithSupabase(
          client,
          USER_ID,
          { version: 1, topics: [], techniques: [], sessions: [] },
          createEmptySyncMeta()
        )
      ).rejects.toThrow(/epäonnistui/);
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandled).toHaveLength(0);
    } finally {
      proc.off('unhandledRejection', onUnhandled);
    }
  });
});
