export const MAX_HISTORY_ITEMS = 15;
const STORAGE_PREFIX = 'mindRushProfile:';

export const ACHIEVEMENTS = [
  {
    id: 'first_step',
    icon: '🌱',
    title: 'Primeiros Passos',
    description: 'Alcance pelo menos o nível 2 em qualquer modo.'
  },
  {
    id: 'sharp_memory',
    icon: '🧠',
    title: 'Memória Afiada',
    description: 'Chegue ao nível 5 em uma partida.'
  },
  {
    id: 'streak_10',
    icon: '🔥',
    title: 'Sequência Imparável',
    description: 'Acerte 10 estímulos seguidos sem errar.'
  },
  {
    id: 'fast_reflex',
    icon: '⚡',
    title: 'Reflexo Relâmpago',
    description: 'Termine com reação média abaixo de 380 ms (mín. 6 acertos).'
  },
  {
    id: 'score_1000',
    icon: '🏅',
    title: 'Mil Pontos',
    description: 'Faça 1.000 pontos ou mais em uma única partida.'
  },
  {
    id: 'chaos_master',
    icon: '👑',
    title: 'Mestre do Caos',
    description: 'Faça 800+ pontos no modo Caos.'
  },
  {
    id: 'veteran_5',
    icon: '📜',
    title: 'Veterano da Mesa',
    description: 'Complete 5 partidas registradas.'
  },
  {
    id: 'xp_500',
    icon: '⭐',
    title: 'Estrategista',
    description: 'Acumule 500 XP no seu perfil.'
  }
];

function getStorageKey(playerName) {
  const normalized = String(playerName || 'anonimo').trim().toLocaleLowerCase('pt-BR') || 'anonimo';
  return `${STORAGE_PREFIX}${normalized}`;
}

export function createEmptyProfile() {
  return {
    matchesPlayed: 0,
    totalHits: 0,
    totalScore: 0,
    xp: 0,
    bestStreak: 0,
    bestReactionMs: null,
    bestByMode: {
      normal: { score: 0, level: 0 },
      turbo: { score: 0, level: 0 },
      caos: { score: 0, level: 0 }
    },
    achievements: [],
    history: []
  };
}

export function loadPlayerProfile(playerName, storage = globalThis.localStorage) {
  const fallback = createEmptyProfile();
  if (!storage) return fallback;

  try {
    const raw = storage.getItem(getStorageKey(playerName));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;

    return {
      ...fallback,
      ...parsed,
      bestByMode: {
        ...fallback.bestByMode,
        ...(parsed.bestByMode || {})
      },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      history: Array.isArray(parsed.history) ? parsed.history : []
    };
  } catch {
    return fallback;
  }
}

export function savePlayerProfile(playerName, profile, storage = globalThis.localStorage) {
  if (!storage) return;
  try {
    storage.setItem(getStorageKey(playerName), JSON.stringify(profile));
  } catch {
    // Ignore quota/storage errors cleanly
  }
}

export function getXpLevelInfo(xp) {
  const safeXp = Math.max(0, Number(xp) || 0);
  const rank = Math.floor(safeXp / 150) + 1;
  const currentLevelXp = safeXp % 150;
  return {
    rank,
    xp: safeXp,
    currentLevelXp,
    nextLevelXp: 150,
    progressPct: Math.min(100, Math.round((currentLevelXp / 150) * 100))
  };
}

/**
 * Updates local stats, mode records, XP, match history, and achievements for a finished match.
 * @param {string} playerName
 * @param {{ mode: string, score: number, level: number, hits: number, maxStreak: number, avgReactionMs: number }} match
 * @param {Storage} [storage]
 */
export function recordMatchResult(playerName, match, storage = globalThis.localStorage) {
  const profile = loadPlayerProfile(playerName, storage);
  const mode = ['normal', 'turbo', 'caos'].includes(match.mode) ? match.mode : 'normal';
  const score = Math.max(0, Math.round(Number(match.score) || 0));
  const level = Math.max(1, Math.round(Number(match.level) || 1));
  const hits = Math.max(0, Math.round(Number(match.hits) || 0));
  const maxStreak = Math.max(0, Math.round(Number(match.maxStreak) || 0));
  const avgReactionMs = Math.max(0, Math.round(Number(match.avgReactionMs) || 0));

  const xpEarned = Math.max(10, Math.round(score / 12) + hits * 3 + (level - 1) * 10);

  profile.matchesPlayed += 1;
  profile.totalHits += hits;
  profile.totalScore += score;
  profile.xp += xpEarned;
  profile.bestStreak = Math.max(profile.bestStreak, maxStreak);

  if (avgReactionMs > 0 && hits >= 3) {
    profile.bestReactionMs =
      profile.bestReactionMs === null
        ? avgReactionMs
        : Math.min(profile.bestReactionMs, avgReactionMs);
  }

  const prevModeBest = profile.bestByMode[mode] || { score: 0, level: 0 };
  const isModeRecord = score > prevModeBest.score;
  if (isModeRecord || level > prevModeBest.level) {
    profile.bestByMode[mode] = {
      score: Math.max(prevModeBest.score, score),
      level: Math.max(prevModeBest.level, level)
    };
  }

  profile.history = [
    {
      mode,
      score,
      level,
      hits,
      maxStreak,
      avgReactionMs,
      xpEarned,
      playedAt: new Date().toISOString()
    },
    ...profile.history
  ].slice(0, MAX_HISTORY_ITEMS);

  const unlockedSet = new Set(profile.achievements);
  const newlyUnlocked = [];

  const checks = [
    ['first_step', level >= 2],
    ['sharp_memory', level >= 5],
    ['streak_10', maxStreak >= 10],
    ['fast_reflex', hits >= 6 && avgReactionMs > 0 && avgReactionMs < 380],
    ['score_1000', score >= 1000],
    ['chaos_master', mode === 'caos' && score >= 800],
    ['veteran_5', profile.matchesPlayed >= 5],
    ['xp_500', profile.xp >= 500]
  ];

  for (const [id, passed] of checks) {
    if (passed && !unlockedSet.has(id)) {
      unlockedSet.add(id);
      const def = ACHIEVEMENTS.find((item) => item.id === id);
      if (def) newlyUnlocked.push(def);
    }
  }

  profile.achievements = [...unlockedSet];
  savePlayerProfile(playerName, profile, storage);

  return {
    profile,
    xpEarned,
    isModeRecord,
    newlyUnlocked
  };
}
