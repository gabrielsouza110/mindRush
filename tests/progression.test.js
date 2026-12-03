import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_HISTORY_ITEMS,
  loadPlayerProfile,
  recordMatchResult,
  getXpLevelInfo
} from '../public/progression.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

test('recordMatchResult updates stats, mode records, XP, and avoids duplicate achievements', () => {
  const storage = createMemoryStorage();

  const initial = loadPlayerProfile('Gabriel', storage);
  assert.equal(initial.matchesPlayed, 0);
  assert.equal(initial.xp, 0);

  const first = recordMatchResult(
    'Gabriel',
    { mode: 'caos', score: 1100, level: 5, hits: 14, maxStreak: 12, avgReactionMs: 320 },
    storage
  );

  assert.equal(first.isModeRecord, true);
  assert.equal(first.profile.matchesPlayed, 1);
  assert.equal(first.profile.totalHits, 14);
  assert.equal(first.profile.bestStreak, 12);
  assert.equal(first.profile.bestReactionMs, 320);
  assert.equal(first.profile.bestByMode.caos.score, 1100);
  assert.equal(first.profile.history.length, 1);

  const unlockedIds = first.newlyUnlocked.map((a) => a.id);
  assert.ok(unlockedIds.includes('first_step'));
  assert.ok(unlockedIds.includes('sharp_memory'));
  assert.ok(unlockedIds.includes('streak_10'));
  assert.ok(unlockedIds.includes('fast_reflex'));
  assert.ok(unlockedIds.includes('score_1000'));
  assert.ok(unlockedIds.includes('chaos_master'));

  const second = recordMatchResult(
    'gabriel',
    { mode: 'caos', score: 600, level: 3, hits: 7, maxStreak: 7, avgReactionMs: 410 },
    storage
  );

  assert.equal(second.isModeRecord, false);
  assert.equal(second.profile.matchesPlayed, 2);
  assert.equal(second.profile.bestByMode.caos.score, 1100);
  assert.equal(second.profile.bestReactionMs, 320);
  assert.equal(second.newlyUnlocked.length, 0);
});

test('recordMatchResult caps match history at MAX_HISTORY_ITEMS and unlocks veteran_5', () => {
  const storage = createMemoryStorage();
  let lastResult = null;

  for (let i = 1; i <= MAX_HISTORY_ITEMS + 3; i += 1) {
    lastResult = recordMatchResult(
      'Ana',
      { mode: 'normal', score: i * 100, level: 2, hits: 4, maxStreak: 4, avgReactionMs: 450 },
      storage
    );
  }

  assert.equal(lastResult.profile.matchesPlayed, MAX_HISTORY_ITEMS + 3);
  assert.equal(lastResult.profile.history.length, MAX_HISTORY_ITEMS);
  assert.equal(lastResult.profile.history[0].score, (MAX_HISTORY_ITEMS + 3) * 100);
  assert.ok(lastResult.profile.achievements.includes('veteran_5'));

  const xpInfo = getXpLevelInfo(lastResult.profile.xp);
  assert.ok(xpInfo.rank >= 2);
  assert.ok(xpInfo.progressPct >= 0 && xpInfo.progressPct <= 100);
});
