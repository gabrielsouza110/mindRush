import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  RankingStore,
  sanitizePlayerName,
  validateScorePayload
} from '../src/rankingStore.js';

async function createTempFile() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mind-rush-store-'));
  return {
    dir,
    filePath: path.join(dir, 'ranking.json')
  };
}

test('sanitizePlayerName normalizes whitespace, length, and empty fallback', () => {
  assert.equal(sanitizePlayerName('   Ana   Maria  '), 'Ana Maria');
  assert.equal(sanitizePlayerName('   '), 'Anônimo');
  assert.equal(sanitizePlayerName(null), 'Anônimo');
  assert.equal(sanitizePlayerName('A'.repeat(30)).length, 20);
});

test('validateScorePayload validates fields and rejects invalid values', () => {
  const valid = validateScorePayload({
    name: 'Lucas',
    score: 1200,
    level: 4,
    avgReactionMs: 312.7,
    mode: 'turbo'
  });

  assert.equal(valid.name, 'Lucas');
  assert.equal(valid.score, 1200);
  assert.equal(valid.level, 4);
  assert.equal(valid.avgReactionMs, 313);
  assert.equal(valid.mode, 'turbo');
  assert.ok(valid.id);

  assert.throws(() => validateScorePayload({ score: -5, level: 1 }), /não negativo/i);
  assert.throws(() => validateScorePayload({ score: 100, level: 0 }), /nível/i);
});

test('RankingStore persists entries, tracks record, caps maxEntries, and clears cleanly', async () => {
  const { dir, filePath } = await createTempFile();
  try {
    const store = new RankingStore(filePath, 3);

    const initial = await store.getRanking();
    assert.deepEqual(initial, { entries: [], record: 0, recordHolder: null });

    const r1 = await store.addEntry({ name: 'Jogadora 1', score: 300, level: 2, avgReactionMs: 420, mode: 'normal' });
    assert.equal(r1.isNewRecord, true);
    assert.equal(r1.rank, 1);
    assert.equal(r1.record, 300);

    const r2 = await store.addEntry({ name: 'Jogadora 2', score: 500, level: 3, avgReactionMs: 350, mode: 'turbo' });
    assert.equal(r2.isNewRecord, true);
    assert.equal(r2.rank, 1);
    assert.equal(r2.record, 500);

    await store.addEntry({ name: 'Jogadora 3', score: 200, level: 2, avgReactionMs: 500, mode: 'normal' });
    const r4 = await store.addEntry({ name: 'Jogadora 4', score: 100, level: 1, avgReactionMs: 600, mode: 'normal' });

    assert.equal(r4.entries.length, 3);
    assert.equal(r4.rank, null);
    assert.deepEqual(
      r4.entries.map((e) => e.score),
      [500, 300, 200]
    );

    const cleared = await store.clear();
    assert.deepEqual(cleared, { entries: [], record: 0, recordHolder: null });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('RankingStore overwrites a player record only when beaten and keeps one entry per player', async () => {
  const { dir, filePath } = await createTempFile();
  try {
    const store = new RankingStore(filePath, 10);

    const first = await store.addEntry({
      name: 'Maria',
      score: 400,
      level: 3,
      avgReactionMs: 380,
      mode: 'normal'
    });
    assert.equal(first.isPersonalRecord, true);
    assert.equal(first.entries.length, 1);

    const lower = await store.addEntry({
      name: 'maria',
      score: 250,
      level: 2,
      avgReactionMs: 420,
      mode: 'normal'
    });
    assert.equal(lower.isPersonalRecord, false);
    assert.equal(lower.entries.length, 1);
    assert.equal(lower.entries[0].score, 400);

    const higher = await store.addEntry({
      name: 'Maria',
      score: 750,
      level: 5,
      avgReactionMs: 310,
      mode: 'turbo'
    });
    assert.equal(higher.isPersonalRecord, true);
    assert.equal(higher.isNewRecord, true);
    assert.equal(higher.entries.length, 1);
    assert.equal(higher.entries[0].score, 750);
    assert.equal(higher.entry.score, 750);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
