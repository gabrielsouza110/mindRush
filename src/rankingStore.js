import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const VALID_MODES = new Set(['normal', 'turbo', 'caos']);
export const MAX_RANKING_ENTRIES = 10;

/**
 * Normalizes and validates a player name.
 * @param {unknown} rawName
 * @returns {string}
 */
export function sanitizePlayerName(rawName) {
  if (typeof rawName !== 'string') {
    return 'Anônimo';
  }
  const cleaned = rawName.replace(/\s+/g, ' ').trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : 'Anônimo';
}

/**
 * Normalizes a player name to a case-insensitive key for per-player record deduplication.
 * @param {string} name
 * @returns {string}
 */
export function normalizePlayerKey(name) {
  return sanitizePlayerName(name).toLocaleLowerCase('pt-BR');
}

/**
 * Validates and normalizes an incoming ranking payload.
 * @param {Record<string, unknown>} payload
 */
export function validateScorePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Dados da pontuação inválidos.');
  }

  const score = Number(payload.score);
  if (!Number.isFinite(score) || score < 0 || !Number.isInteger(score)) {
    throw new Error('A pontuação deve ser um número inteiro não negativo.');
  }

  const level = Number(payload.level);
  if (!Number.isFinite(level) || level < 1 || !Number.isInteger(level)) {
    throw new Error('O nível deve ser um número inteiro maior ou igual a 1.');
  }

  const avgReactionMs = Number(payload.avgReactionMs ?? 0);
  if (!Number.isFinite(avgReactionMs) || avgReactionMs < 0) {
    throw new Error('O tempo médio de reação deve ser um número não negativo.');
  }

  const mode = typeof payload.mode === 'string' && VALID_MODES.has(payload.mode)
    ? payload.mode
    : 'normal';

  return {
    id: crypto.randomUUID(),
    name: sanitizePlayerName(payload.name),
    score,
    level,
    avgReactionMs: Math.round(avgReactionMs),
    mode,
    createdAt: new Date().toISOString()
  };
}

/**
 * Sorts ranking entries by highest score, highest level, fastest reaction, then oldest timestamp.
 * @param {Array} entries
 */
export function sortRankingEntries(entries) {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.level !== a.level) return b.level - a.level;
    if (a.avgReactionMs !== b.avgReactionMs) return a.avgReactionMs - b.avgReactionMs;
    return String(a.createdAt).localeCompare(String(b.createdAt));
  });
}

/**
 * Deduplicates entries per player, keeping only each player's best record.
 * @param {Array} entries
 */
export function deduplicatePlayerRecords(entries) {
  const sorted = sortRankingEntries(entries);
  const seen = new Set();
  const unique = [];

  for (const item of sorted) {
    const key = normalizePlayerKey(item.name);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  return unique;
}

/**
 * Returns true if candidate outperforms existing according to ranking order.
 * @param {object} candidate
 * @param {object} existing
 */
function isBetterRecord(candidate, existing) {
  if (candidate.score !== existing.score) return candidate.score > existing.score;
  if (candidate.level !== existing.level) return candidate.level > existing.level;
  if (candidate.avgReactionMs !== existing.avgReactionMs) {
    return candidate.avgReactionMs < existing.avgReactionMs;
  }
  return false;
}

/**
 * Persistent JSON-backed store for local Mind Rush rankings.
 */
export class RankingStore {
  /**
   * @param {string} filePath
   * @param {number} maxEntries
   */
  constructor(filePath, maxEntries = MAX_RANKING_ENTRIES) {
    this.filePath = filePath;
    this.maxEntries = maxEntries;
    this._writeQueue = Promise.resolve();
  }

  async _readAll() {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? deduplicatePlayerRecords(parsed) : [];
    } catch (error) {
      if (error.code === 'ENOENT' || error instanceof SyntaxError) {
        return [];
      }
      throw error;
    }
  }

  async _writeAll(entries) {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(entries, null, 2), 'utf8');
    await fs.rename(tempPath, this.filePath);
  }

  /**
   * Returns current top entries and the top record.
   */
  async getRanking() {
    const entries = await this._readAll();
    const top = entries.slice(0, this.maxEntries);
    return {
      entries: top,
      record: top.length > 0 ? top[0].score : 0,
      recordHolder: top.length > 0 ? top[0].name : null
    };
  }

  /**
   * Adds or overwrites a player's personal record safely using a serialized write queue.
   * @param {Record<string, unknown>} payload
   */
  async addEntry(payload) {
    const entry = validateScorePayload(payload);
    const playerKey = normalizePlayerKey(entry.name);

    const task = this._writeQueue.then(async () => {
      const current = await this._readAll();
      const previousRecord = current.length > 0 ? current[0].score : 0;
      const existingIndex = current.findIndex(
        (item) => normalizePlayerKey(item.name) === playerKey
      );
      const existingEntry = existingIndex !== -1 ? current[existingIndex] : null;

      let nextEntries = current;
      let savedEntry = existingEntry ?? entry;
      let isPersonalRecord = false;

      if (!existingEntry) {
        isPersonalRecord = true;
        nextEntries = sortRankingEntries([...current, entry]).slice(0, this.maxEntries);
      } else if (isBetterRecord(entry, existingEntry)) {
        isPersonalRecord = true;
        savedEntry = entry;
        const replaced = [...current];
        replaced[existingIndex] = entry;
        nextEntries = sortRankingEntries(replaced).slice(0, this.maxEntries);
      }

      if (isPersonalRecord) {
        await this._writeAll(nextEntries);
      }

      const rankIndex = nextEntries.findIndex(
        (item) => normalizePlayerKey(item.name) === playerKey
      );
      const isNewRecord = entry.score > previousRecord && entry.score > 0;

      return {
        entry: savedEntry,
        rank: rankIndex === -1 ? null : rankIndex + 1,
        isNewRecord,
        isPersonalRecord,
        record: nextEntries.length > 0 ? nextEntries[0].score : 0,
        recordHolder: nextEntries.length > 0 ? nextEntries[0].name : null,
        entries: nextEntries
      };
    });

    this._writeQueue = task.catch(() => {});
    return task;
  }

  /**
   * Clears all locally stored ranking entries.
   */
  async clear() {
    const task = this._writeQueue.then(async () => {
      await this._writeAll([]);
      return { entries: [], record: 0, recordHolder: null };
    });
    this._writeQueue = task.catch(() => {});
    return task;
  }
}
