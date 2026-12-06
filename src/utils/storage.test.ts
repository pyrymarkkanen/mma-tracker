import { describe, expect, it } from 'vitest';
import { createDemoAppData } from '../data/defaultSeed';
import { exportAppDataJson, importAppDataJson } from './storage';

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
});
