import { ClientRouter } from '/router.js';
import {
  ACHIEVEMENTS,
  loadPlayerProfile,
  recordMatchResult,
  getXpLevelInfo
} from '/progression.js';

const PAD_PALETTE = [
  { key: '1', label: 'Terracota', color: '#c85a32', freq: 329.63 },
  { key: '2', label: 'Musgo', color: '#5c7c3e', freq: 392.0 },
  { key: '3', label: 'Ocre', color: '#d4942a', freq: 440.0 },
  { key: '4', label: 'Ardósia', color: '#3b6e78', freq: 523.25 },
  { key: '5', label: 'Vinho', color: '#9c3d4a', freq: 587.33 },
  { key: '6', label: 'Cobre', color: '#b86830', freq: 659.25 },
  { key: '7', label: 'Cobalto', color: '#475c7a', freq: 739.99 },
  { key: '8', label: 'Oliva', color: '#7a8438', freq: 783.99 },
  { key: '9', label: 'Carmim', color: '#a83c32', freq: 880.0 }
];

const MODES = {
  normal: {
    id: 'normal',
    label: 'Normal',
    padCount: 4,
    initialLength: 3,
    baseFlashMs: 560,
    minFlashMs: 210,
    baseGapMs: 190,
    timePerItemMs: 1550,
    scoreMultiplier: 1.0
  },
  turbo: {
    id: 'turbo',
    label: 'Turbo',
    padCount: 6,
    initialLength: 3,
    baseFlashMs: 460,
    minFlashMs: 175,
    baseGapMs: 150,
    timePerItemMs: 1300,
    scoreMultiplier: 1.35
  },
  caos: {
    id: 'caos',
    label: 'Caos',
    padCount: 9,
    initialLength: 4,
    baseFlashMs: 400,
    minFlashMs: 155,
    baseGapMs: 130,
    timePerItemMs: 1150,
    scoreMultiplier: 1.7
  }
};

class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureContext() {
    if (!this.enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, durationMs = 180, type = 'sine', gainLevel = 0.16) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  }

  playSuccess() {
    this.playTone(523.25, 110, 'triangle', 0.14);
    setTimeout(() => this.playTone(659.25, 120, 'triangle', 0.14), 90);
    setTimeout(() => this.playTone(783.99, 180, 'triangle', 0.16), 180);
  }

  playError() {
    this.playTone(185, 220, 'sawtooth', 0.14);
    setTimeout(() => this.playTone(138.59, 320, 'sawtooth', 0.14), 150);
  }
}

const els = {
  playerSessionBar: document.getElementById('playerSessionBar'),
  currentPlayerName: document.getElementById('currentPlayerName'),
  logoutBtn: document.getElementById('logoutBtn'),
  modeSelector: document.getElementById('modeSelector'),
  loginView: document.getElementById('loginView'),
  gameView: document.getElementById('gameView'),
  loginForm: document.getElementById('loginForm'),
  loginNameInput: document.getElementById('loginNameInput'),
  loginError: document.getElementById('loginError'),
  loginSubmitBtn: document.getElementById('loginSubmitBtn'),
  modeButtons: [...document.querySelectorAll('.mode-btn')],
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  soundToggleBtn: document.getElementById('soundToggleBtn'),
  scoreValue: document.getElementById('scoreValue'),
  streakBadge: document.getElementById('streakBadge'),
  recordValue: document.getElementById('recordValue'),
  modeBestBadge: document.getElementById('modeBestBadge'),
  levelValue: document.getElementById('levelValue'),
  speedBadge: document.getElementById('speedBadge'),
  timerValue: document.getElementById('timerValue'),
  reactionAvgValue: document.getElementById('reactionAvgValue'),
  timerBar: document.getElementById('timerBar'),
  statusBanner: document.getElementById('statusBanner'),
  statusText: document.getElementById('statusText'),
  sequenceProgress: document.getElementById('sequenceProgress'),
  boardContainer: document.getElementById('boardContainer'),
  padGrid: document.getElementById('padGrid'),
  overlayCard: document.getElementById('overlayCard'),
  idleContent: document.getElementById('idleContent'),
  gameOverContent: document.getElementById('gameOverContent'),
  newRecordBanner: document.getElementById('newRecordBanner'),
  gameOverTitle: document.getElementById('gameOverTitle'),
  gameOverReason: document.getElementById('gameOverReason'),
  finalScore: document.getElementById('finalScore'),
  finalLevel: document.getElementById('finalLevel'),
  finalHits: document.getElementById('finalHits'),
  finalStreak: document.getElementById('finalStreak'),
  finalReaction: document.getElementById('finalReaction'),
  finalXp: document.getElementById('finalXp'),
  unlockedAchievementsBox: document.getElementById('unlockedAchievementsBox'),
  saveScoreForm: document.getElementById('saveScoreForm'),
  playerNameInput: document.getElementById('playerNameInput'),
  saveScoreBtn: document.getElementById('saveScoreBtn'),
  saveFeedback: document.getElementById('saveFeedback'),
  startBtn: document.getElementById('startBtn'),
  retryBtn: document.getElementById('retryBtn'),
  panelTabs: [...document.querySelectorAll('.panel-tab')],
  tabPanels: {
    ranking: document.getElementById('tabRanking'),
    history: document.getElementById('tabHistory'),
    stats: document.getElementById('tabStats'),
    achievements: document.getElementById('tabAchievements')
  },
  rankingEmpty: document.getElementById('rankingEmpty'),
  rankingTable: document.getElementById('rankingTable'),
  rankingBody: document.getElementById('rankingBody'),
  clearRankingBtn: document.getElementById('clearRankingBtn'),
  historyEmpty: document.getElementById('historyEmpty'),
  historyList: document.getElementById('historyList'),
  statsContent: document.getElementById('statsContent'),
  achievementsSummary: document.getElementById('achievementsSummary'),
  achievementsGrid: document.getElementById('achievementsGrid')
};

const sound = new SoundEngine();

const state = {
  playerName: null,
  profile: null,
  currentRoute: '/login',
  activeTab: 'ranking',
  mode: 'normal',
  phase: 'idle', // idle | watch | hide | input | transition | gameover
  runId: 0,
  level: 1,
  score: 0,
  hits: 0,
  streak: 0,
  maxStreak: 0,
  localRecord: 0,
  sequence: [],
  playerIndex: 0,
  reactionSamples: [],
  turnDeadline: 0,
  turnDurationMs: 0,
  lastStepTimestamp: 0,
  timerRafId: null,
  scoreSaved: false
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function secureRandomIndex(max) {
  if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

function getLevelConfig(modeId, level) {
  const mode = MODES[modeId];
  const sequenceLength = mode.initialLength + (level - 1);
  const speedMultiplier = 1 + (level - 1) * 0.12;
  const flashMs = Math.max(
    mode.minFlashMs,
    Math.round(mode.baseFlashMs / (1 + (level - 1) * 0.11))
  );
  const gapMs = Math.max(
    85,
    Math.round(mode.baseGapMs / (1 + (level - 1) * 0.1))
  );
  const turnTimeMs = Math.max(
    2200,
    Math.round((sequenceLength * mode.timePerItemMs) / (1 + (level - 1) * 0.05))
  );

  return {
    sequenceLength,
    speedMultiplier,
    flashMs,
    gapMs,
    turnTimeMs
  };
}

function generateRandomSequence(length, padCount) {
  const seq = [];
  for (let i = 0; i < length; i += 1) {
    seq.push(secureRandomIndex(padCount));
  }
  return seq;
}

function getAverageReactionMs() {
  if (state.reactionSamples.length === 0) return 0;
  const sum = state.reactionSamples.reduce((acc, n) => acc + n, 0);
  return Math.round(sum / state.reactionSamples.length);
}

function setBanner(phaseClass, text, progress = '') {
  els.statusBanner.className = `status-banner ${phaseClass}`;
  els.statusText.textContent = text;
  els.sequenceProgress.textContent = progress;
}

function updateHud() {
  const cfg = getLevelConfig(state.mode, state.level);
  els.scoreValue.textContent = String(state.score);
  els.streakBadge.textContent =
    state.streak >= 3 ? `🔥 Sequência: ${state.streak}` : `Sequência: ${state.streak}`;
  els.recordValue.textContent = String(Math.max(state.localRecord, state.score));

  const modeBest = state.profile?.bestByMode?.[state.mode]?.score ?? 0;
  els.modeBestBadge.textContent = `Seu recorde: ${Math.max(modeBest, state.score)}`;

  els.levelValue.textContent = String(state.level);
  els.speedBadge.textContent = `${cfg.speedMultiplier.toFixed(2)}x`;

  const avgMs = getAverageReactionMs();
  els.reactionAvgValue.textContent = avgMs > 0 ? `Reflexo: ${avgMs} ms` : 'Reflexo: -- ms';
}

function renderPads() {
  const { padCount } = MODES[state.mode];
  els.boardContainer.className = `board-container mode-${state.mode}`;
  els.padGrid.innerHTML = '';

  for (let i = 0; i < padCount; i += 1) {
    const pad = PAD_PALETTE[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pad-btn';
    btn.dataset.index = String(i);
    btn.style.setProperty('--pad-color', pad.color);
    btn.disabled = state.phase !== 'input';
    btn.setAttribute('aria-label', `Botão ${pad.key} ${pad.label}`);

    const keySpan = document.createElement('span');
    keySpan.className = 'pad-key';
    keySpan.textContent = pad.key;

    const labelSpan = document.createElement('span');
    labelSpan.className = 'pad-label';
    labelSpan.textContent = pad.label;

    btn.append(keySpan, labelSpan);
    btn.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      handlePadInput(i);
    });

    els.padGrid.appendChild(btn);
  }
}

function setPadsEnabled(enabled) {
  const buttons = els.padGrid.querySelectorAll('.pad-btn');
  buttons.forEach((btn) => {
    btn.disabled = !enabled;
  });
}

function clearPadStates() {
  els.padGrid.querySelectorAll('.pad-btn').forEach((btn) => {
    btn.classList.remove('lit', 'pressed', 'wrong', 'expected');
  });
}

async function flashPad(index, durationMs, className = 'lit') {
  const btn = els.padGrid.querySelector(`.pad-btn[data-index="${index}"]`);
  if (!btn) return;

  btn.classList.add(className);
  sound.playTone(PAD_PALETTE[index].freq, Math.min(durationMs, 260));
  await sleep(durationMs);
  btn.classList.remove(className);
}

function stopTimer() {
  if (state.timerRafId !== null) {
    cancelAnimationFrame(state.timerRafId);
    state.timerRafId = null;
  }
}

function resetTimerDisplay() {
  stopTimer();
  els.timerValue.textContent = '--.-s';
  els.timerBar.style.width = '0%';
  els.timerBar.className = 'timer-fill';
}

function startTurnTimer(durationMs, activeRunId) {
  stopTimer();
  state.turnDurationMs = durationMs;
  const now = performance.now();
  state.turnDeadline = now + durationMs;
  state.lastStepTimestamp = now;

  const tick = () => {
    if (state.runId !== activeRunId || state.phase !== 'input') {
      return;
    }

    const remainingMs = Math.max(0, state.turnDeadline - performance.now());
    const ratio = remainingMs / state.turnDurationMs;

    els.timerValue.textContent = `${(remainingMs / 1000).toFixed(1)}s`;
    els.timerBar.style.width = `${Math.max(0, ratio * 100).toFixed(1)}%`;

    if (ratio <= 0.25) {
      els.timerBar.className = 'timer-fill critical';
    } else if (ratio <= 0.55) {
      els.timerBar.className = 'timer-fill warn';
    } else {
      els.timerBar.className = 'timer-fill';
    }

    if (remainingMs <= 0) {
      handleGameOver('Tempo esgotado! O cronômetro zerou antes da reprodução completa.', null);
      return;
    }

    state.timerRafId = requestAnimationFrame(tick);
  };

  state.timerRafId = requestAnimationFrame(tick);
}

function setMode(newMode) {
  if (state.phase !== 'idle' && state.phase !== 'gameover') return;
  if (!MODES[newMode]) return;

  state.mode = newMode;
  els.modeButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === newMode);
  });

  state.level = 1;
  state.score = 0;
  state.hits = 0;
  state.streak = 0;
  state.maxStreak = 0;
  state.reactionSamples = [];
  renderPads();
  updateHud();
}

function setModeButtonsLocked(locked) {
  els.modeButtons.forEach((btn) => {
    btn.disabled = locked;
  });
}

async function startGame() {
  state.runId += 1;
  const currentRunId = state.runId;

  stopTimer();
  clearPadStates();
  setModeButtonsLocked(true);

  state.level = 1;
  state.score = 0;
  state.hits = 0;
  state.streak = 0;
  state.maxStreak = 0;
  state.reactionSamples = [];
  state.scoreSaved = false;

  els.overlayCard.classList.add('hidden');
  els.idleContent.classList.add('hidden');
  els.gameOverContent.classList.add('hidden');
  els.unlockedAchievementsBox.classList.add('hidden');
  els.unlockedAchievementsBox.innerHTML = '';
  els.saveFeedback.textContent = '';
  els.saveFeedback.className = 'save-feedback';
  els.saveScoreBtn.disabled = false;

  renderPads();
  updateHud();
  await runLevel(currentRunId);
}

async function runLevel(currentRunId) {
  if (state.runId !== currentRunId) return;

  const modeCfg = MODES[state.mode];
  const levelCfg = getLevelConfig(state.mode, state.level);

  state.sequence = generateRandomSequence(levelCfg.sequenceLength, modeCfg.padCount);
  state.playerIndex = 0;
  state.phase = 'watch';
  setPadsEnabled(false);
  resetTimerDisplay();
  updateHud();

  setBanner(
    'phase-watch',
    `Nível ${state.level}: observe a sequência (${levelCfg.sequenceLength} estímulos)...`,
    `0 / ${levelCfg.sequenceLength}`
  );

  await sleep(420);
  if (state.runId !== currentRunId) return;

  for (let i = 0; i < state.sequence.length; i += 1) {
    if (state.runId !== currentRunId) return;
    await flashPad(state.sequence[i], levelCfg.flashMs, 'lit');
    if (state.runId !== currentRunId) return;
    if (i < state.sequence.length - 1) {
      await sleep(levelCfg.gapMs);
    }
  }

  if (state.runId !== currentRunId) return;

  state.phase = 'hide';
  setBanner('phase-watch', 'A sequência desapareceu! Prepare-se...', `0 / ${levelCfg.sequenceLength}`);
  await sleep(320);

  if (state.runId !== currentRunId) return;

  state.phase = 'input';
  setPadsEnabled(true);
  setBanner('phase-input', 'Sua vez! Reproduza a sequência!', `0 / ${levelCfg.sequenceLength}`);
  startTurnTimer(levelCfg.turnTimeMs, currentRunId);
}

async function handlePadInput(padIndex) {
  if (state.phase !== 'input') return;

  const currentRunId = state.runId;
  const now = performance.now();
  const stepReactionMs = Math.max(1, Math.round(now - state.lastStepTimestamp));
  state.lastStepTimestamp = now;

  const expectedIndex = state.sequence[state.playerIndex];

  if (padIndex !== expectedIndex) {
    handleGameOver(
      `Você pressionou o botão ${PAD_PALETTE[padIndex].key}, mas o correto era ${PAD_PALETTE[expectedIndex].key}.`,
      { wrongIndex: padIndex, expectedIndex }
    );
    return;
  }

  state.reactionSamples.push(stepReactionMs);
  flashPad(padIndex, 170, 'pressed');

  state.hits += 1;
  state.streak += 1;
  state.maxStreak = Math.max(state.maxStreak, state.streak);

  const modeCfg = MODES[state.mode];
  const streakBonus = Math.min(state.streak - 1, 10) * 5;
  const stepPoints = Math.round((50 + state.level * 15 + streakBonus) * modeCfg.scoreMultiplier);
  state.score += stepPoints;
  state.playerIndex += 1;

  updateHud();
  setBanner(
    'phase-input',
    'Sua vez! Reproduza a sequência!',
    `${state.playerIndex} / ${state.sequence.length}`
  );

  if (state.playerIndex >= state.sequence.length) {
    const remainingMs = Math.max(0, state.turnDeadline - performance.now());
    const speedBonus = Math.round(
      (remainingMs / state.turnDurationMs) * 120 * state.level * modeCfg.scoreMultiplier
    );

    stopTimer();
    state.phase = 'transition';
    setPadsEnabled(false);
    state.score += speedBonus;
    updateHud();

    sound.playSuccess();
    setBanner(
      'phase-success',
      `Nível ${state.level} concluído! +${speedBonus} pts de bônus de reflexo`,
      `${state.sequence.length} / ${state.sequence.length}`
    );

    await sleep(900);
    if (state.runId !== currentRunId) return;

    state.level += 1;
    await runLevel(currentRunId);
  }
}

function handleGameOver(reasonText, mistakeInfo) {
  stopTimer();
  state.phase = 'gameover';
  setPadsEnabled(false);
  setModeButtonsLocked(false);
  sound.playError();

  if (mistakeInfo) {
    const wrongBtn = els.padGrid.querySelector(`.pad-btn[data-index="${mistakeInfo.wrongIndex}"]`);
    const expectedBtn = els.padGrid.querySelector(`.pad-btn[data-index="${mistakeInfo.expectedIndex}"]`);
    if (wrongBtn) wrongBtn.classList.add('wrong');
    if (expectedBtn) expectedBtn.classList.add('expected');
  } else if (state.sequence[state.playerIndex] !== undefined) {
    const expectedBtn = els.padGrid.querySelector(
      `.pad-btn[data-index="${state.sequence[state.playerIndex]}"]`
    );
    if (expectedBtn) expectedBtn.classList.add('expected');
  }

  setBanner('phase-error', 'Fim de jogo!', `${state.playerIndex} / ${state.sequence.length}`);

  const avgMs = getAverageReactionMs();
  const beatRecord = state.score > state.localRecord && state.score > 0;

  let xpEarned = 0;
  let newlyUnlocked = [];
  if (state.playerName) {
    const result = recordMatchResult(state.playerName, {
      mode: state.mode,
      score: state.score,
      level: state.level,
      hits: state.hits,
      maxStreak: state.maxStreak,
      avgReactionMs: avgMs
    });
    state.profile = result.profile;
    xpEarned = result.xpEarned;
    newlyUnlocked = result.newlyUnlocked;
    renderProfilePanels();
    updateHud();
  }

  els.finalScore.textContent = String(state.score);
  els.finalLevel.textContent = String(state.level);
  els.finalHits.textContent = String(state.hits);
  els.finalStreak.textContent = String(state.maxStreak);
  els.finalReaction.textContent = avgMs > 0 ? `${avgMs} ms` : '--';
  els.finalXp.textContent = `+${xpEarned}`;
  els.gameOverReason.textContent = reasonText;
  els.newRecordBanner.classList.toggle('hidden', !beatRecord);

  els.unlockedAchievementsBox.innerHTML = '';
  if (newlyUnlocked.length > 0) {
    const title = document.createElement('div');
    title.className = 'unlocked-title';
    title.textContent = 'Conquistas desbloqueadas nesta partida!';

    const chips = document.createElement('div');
    chips.className = 'unlocked-chips';
    newlyUnlocked.forEach((ach) => {
      const chip = document.createElement('span');
      chip.className = 'unlocked-chip';
      chip.textContent = `${ach.icon} ${ach.title}`;
      chips.appendChild(chip);
    });

    els.unlockedAchievementsBox.append(title, chips);
    els.unlockedAchievementsBox.classList.remove('hidden');
  } else {
    els.unlockedAchievementsBox.classList.add('hidden');
  }

  const preferredName = state.playerName || localStorage.getItem('mindRushPlayerName') || '';
  if (preferredName) {
    els.playerNameInput.value = preferredName;
  }

  els.overlayCard.classList.remove('hidden');
  els.idleContent.classList.add('hidden');
  els.gameOverContent.classList.remove('hidden');
  els.saveScoreBtn.disabled = state.score <= 0;
}

function renderRanking(data) {
  const entries = Array.isArray(data.entries) ? data.entries : [];
  state.localRecord = Number(data.record || 0);
  updateHud();

  if (entries.length === 0) {
    els.rankingEmpty.classList.remove('hidden');
    els.rankingTable.classList.add('hidden');
    els.rankingBody.innerHTML = '';
    return;
  }

  els.rankingEmpty.classList.add('hidden');
  els.rankingTable.classList.remove('hidden');
  els.rankingBody.innerHTML = '';

  entries.forEach((entry, index) => {
    const tr = document.createElement('tr');

    const rankTd = document.createElement('td');
    rankTd.textContent = index === 0 ? '🥇 1' : String(index + 1);

    const nameTd = document.createElement('td');
    nameTd.textContent = entry.name;

    const scoreTd = document.createElement('td');
    scoreTd.textContent = String(entry.score);

    const levelTd = document.createElement('td');
    levelTd.textContent = String(entry.level);

    const reactionTd = document.createElement('td');
    reactionTd.textContent = entry.avgReactionMs > 0 ? `${entry.avgReactionMs} ms` : '--';

    const modeTd = document.createElement('td');
    const tag = document.createElement('span');
    tag.className = 'mode-tag';
    tag.textContent = MODES[entry.mode]?.label || entry.mode;
    modeTd.appendChild(tag);

    tr.append(rankTd, nameTd, scoreTd, levelTd, reactionTd, modeTd);
    els.rankingBody.appendChild(tr);
  });
}

async function fetchRanking() {
  try {
    const res = await fetch('/api/ranking');
    if (!res.ok) return;
    const data = await res.json();
    renderRanking(data);
  } catch {
    // Keep UI functional even if backend request temporarily fails
  }
}

async function handleSaveScore(event) {
  event.preventDefault();
  if (state.scoreSaved || state.score <= 0) return;

  const rawName = els.playerNameInput.value.trim();
  if (rawName) {
    localStorage.setItem('mindRushPlayerName', rawName);
  }

  els.saveScoreBtn.disabled = true;
  els.saveFeedback.textContent = 'Salvando...';
  els.saveFeedback.className = 'save-feedback';

  try {
    const res = await fetch('/api/ranking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: rawName || 'Anônimo',
        score: state.score,
        level: state.level,
        avgReactionMs: getAverageReactionMs(),
        mode: state.mode
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Falha ao salvar pontuação.');
    }

    state.scoreSaved = true;
    renderRanking(data);

    if (data.isNewRecord) {
      els.saveFeedback.textContent = 'Novo recorde geral salvo no ranking local!';
    } else if (!data.isPersonalRecord) {
      els.saveFeedback.textContent = 'Seu recorde anterior no ranking já era maior e foi mantido.';
    } else if (data.rank) {
      els.saveFeedback.textContent = `Recorde pessoal atualizado! Você está em #${data.rank} no ranking.`;
    } else {
      els.saveFeedback.textContent = 'Recorde pessoal registrado (fora do Top 10 atual).';
    }
  } catch (error) {
    els.saveScoreBtn.disabled = false;
    els.saveFeedback.textContent = error.message;
    els.saveFeedback.className = 'save-feedback error';
  }
}

async function handleClearRanking() {
  const confirmed = window.confirm('Deseja apagar todas as pontuações do ranking local?');
  if (!confirmed) return;

  try {
    const res = await fetch('/api/ranking', { method: 'DELETE' });
    if (!res.ok) return;
    const data = await res.json();
    renderRanking(data);
  } catch {
    // ignore
  }
}

function switchTab(tabId) {
  if (!els.tabPanels[tabId]) return;
  state.activeTab = tabId;

  els.panelTabs.forEach((btn) => {
    const isActive = btn.dataset.tab === tabId;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  Object.entries(els.tabPanels).forEach(([key, panel]) => {
    panel.classList.toggle('hidden', key !== tabId);
  });
}

function renderHistory() {
  const history = state.profile?.history || [];
  if (history.length === 0) {
    els.historyEmpty.classList.remove('hidden');
    els.historyList.classList.add('hidden');
    els.historyList.innerHTML = '';
    return;
  }

  els.historyEmpty.classList.add('hidden');
  els.historyList.classList.remove('hidden');
  els.historyList.innerHTML = '';

  history.forEach((item) => {
    const li = document.createElement('li');
    li.className = 'history-item';

    const main = document.createElement('div');
    main.className = 'history-main';

    const modeTag = document.createElement('span');
    modeTag.className = 'mode-tag';
    modeTag.textContent = MODES[item.mode]?.label || item.mode;

    const scoreStrong = document.createElement('strong');
    scoreStrong.textContent = `${item.score} pts • Nível ${item.level}`;

    main.append(modeTag, scoreStrong);

    const meta = document.createElement('div');
    meta.className = 'history-meta';
    const reactionText = item.avgReactionMs > 0 ? `${item.avgReactionMs} ms` : '--';
    meta.textContent = `${item.hits} acertos • ${reactionText}`;

    li.append(main, meta);
    els.historyList.appendChild(li);
  });
}

function renderStats() {
  const profile = state.profile || loadPlayerProfile(state.playerName);
  const xpInfo = getXpLevelInfo(profile.xp);

  els.statsContent.innerHTML = '';

  const xpCard = document.createElement('div');
  xpCard.className = 'xp-card';
  const xpHeader = document.createElement('div');
  xpHeader.className = 'xp-header';
  const xpTitle = document.createElement('strong');
  xpTitle.textContent = `Nível de Experiência ${xpInfo.rank}`;
  const xpNumbers = document.createElement('span');
  xpNumbers.textContent = `${xpInfo.currentLevelXp} / ${xpInfo.nextLevelXp} XP (${xpInfo.xp} total)`;
  xpHeader.append(xpTitle, xpNumbers);

  const xpTrack = document.createElement('div');
  xpTrack.className = 'xp-track';
  const xpFill = document.createElement('div');
  xpFill.className = 'xp-fill';
  xpFill.style.width = `${xpInfo.progressPct}%`;
  xpTrack.appendChild(xpFill);
  xpCard.append(xpHeader, xpTrack);

  const statsGrid = document.createElement('div');
  statsGrid.className = 'stats-grid';
  const statItems = [
    ['Partidas', String(profile.matchesPlayed)],
    ['Total de Acertos', String(profile.totalHits)],
    ['Melhor Sequência', String(profile.bestStreak)],
    ['Melhor Reflexo', profile.bestReactionMs ? `${profile.bestReactionMs} ms` : '--']
  ];
  statItems.forEach(([label, value]) => {
    const box = document.createElement('div');
    box.className = 'stat-box';
    const span = document.createElement('span');
    span.textContent = label;
    const strong = document.createElement('strong');
    strong.textContent = value;
    box.append(span, strong);
    statsGrid.appendChild(box);
  });

  const recordsList = document.createElement('div');
  recordsList.className = 'mode-records-list';
  Object.values(MODES).forEach((modeCfg) => {
    const rec = profile.bestByMode?.[modeCfg.id] || { score: 0, level: 0 };
    const row = document.createElement('div');
    row.className = 'mode-record-row';
    const left = document.createElement('span');
    left.textContent = `Recorde ${modeCfg.label} (${modeCfg.padCount} botões)`;
    const right = document.createElement('strong');
    right.textContent = `${rec.score} pts (Nv ${rec.level})`;
    row.append(left, right);
    recordsList.appendChild(row);
  });

  els.statsContent.append(xpCard, statsGrid, recordsList);
}

function renderAchievements() {
  const unlocked = new Set(state.profile?.achievements || []);
  els.achievementsSummary.textContent = `${unlocked.size} de ${ACHIEVEMENTS.length} medalhas desbloqueadas`;
  els.achievementsGrid.innerHTML = '';

  ACHIEVEMENTS.forEach((ach) => {
    const isUnlocked = unlocked.has(ach.id);
    const card = document.createElement('div');
    card.className = `achievement-card${isUnlocked ? '' : ' locked'}`;

    const icon = document.createElement('span');
    icon.className = 'achievement-icon';
    icon.textContent = isUnlocked ? ach.icon : '🔒';

    const info = document.createElement('div');
    info.className = 'achievement-info';
    const title = document.createElement('strong');
    title.textContent = ach.title;
    const desc = document.createElement('p');
    desc.textContent = ach.description;
    info.append(title, desc);

    card.append(icon, info);
    els.achievementsGrid.appendChild(card);
  });
}

function renderProfilePanels() {
  renderHistory();
  renderStats();
  renderAchievements();
}

function applyTheme(themeName) {
  const isDark = themeName === 'dark';
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  localStorage.setItem('mindRushTheme', isDark ? 'dark' : 'light');
  els.themeToggleBtn.setAttribute('aria-pressed', String(isDark));
  els.themeToggleBtn.textContent = isDark ? '☀️ Tema: Noturno' : '🕯️ Tema: Pergaminho';
}

const router = new ClientRouter();

function resetToIdleBoard() {
  state.runId += 1;
  stopTimer();
  clearPadStates();
  setPadsEnabled(false);
  setModeButtonsLocked(false);
  state.phase = 'idle';
  state.level = 1;
  state.score = 0;
  state.hits = 0;
  state.streak = 0;
  state.maxStreak = 0;
  state.sequence = [];
  state.playerIndex = 0;
  state.reactionSamples = [];
  resetTimerDisplay();
  setBanner('phase-idle', 'Pronto para testar sua memória e seus reflexos?');
  els.overlayCard.classList.remove('hidden');
  els.idleContent.classList.remove('hidden');
  els.gameOverContent.classList.add('hidden');
  renderPads();
  updateHud();
}

function updateSessionUI() {
  const loggedIn = Boolean(state.playerName);
  els.playerSessionBar.classList.toggle('hidden', !loggedIn);
  els.modeSelector.classList.toggle('hidden', !loggedIn);
  if (loggedIn) {
    els.currentPlayerName.textContent = state.playerName;
    els.playerNameInput.value = state.playerName;
  }
}

router
  .beforeEach((target) => {
    if (!state.playerName && target !== '/login') {
      return '/login';
    }
    if (state.playerName && target === '/login') {
      return '/jogo';
    }
    return null;
  })
  .on('/login', () => {
    state.currentRoute = '/login';
    resetToIdleBoard();
    updateSessionUI();
    els.loginView.classList.remove('hidden');
    els.gameView.classList.add('hidden');
    els.loginError.classList.add('hidden');
    els.loginNameInput.value = localStorage.getItem('mindRushPlayerName') || '';
    els.loginNameInput.focus();
  })
  .on('/jogo', () => {
    state.currentRoute = '/jogo';
    state.profile = state.playerName ? loadPlayerProfile(state.playerName) : null;
    updateSessionUI();
    els.loginView.classList.add('hidden');
    els.gameView.classList.remove('hidden');
    renderPads();
    updateHud();
    renderProfilePanels();
    fetchRanking();
  });

async function handleLogin(event) {
  event.preventDefault();
  const rawName = els.loginNameInput.value.trim();

  if (!rawName) {
    els.loginError.textContent = 'Digite seu nome de jogador para continuar.';
    els.loginError.classList.remove('hidden');
    els.loginNameInput.focus();
    return;
  }

  els.loginSubmitBtn.disabled = true;
  els.loginError.classList.add('hidden');

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: rawName })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Não foi possível registrar o jogador.');
    }

    state.playerName = data.player.name;
    localStorage.setItem('mindRushPlayerName', state.playerName);
    router.navigate('/jogo');
  } catch (error) {
    els.loginError.textContent = error.message;
    els.loginError.classList.remove('hidden');
  } finally {
    els.loginSubmitBtn.disabled = false;
  }
}

async function handleLogout() {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // proceed to local logout even on network hiccup
  }
  state.playerName = null;
  router.navigate('/login');
}

async function initApp() {
  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      state.playerName = data.authenticated ? data.player.name : null;
    }
  } catch {
    state.playerName = null;
  }

  router.resolve(window.location.pathname, { replace: true });
}

els.loginForm.addEventListener('submit', handleLogin);
els.logoutBtn.addEventListener('click', handleLogout);

els.modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

els.themeToggleBtn.addEventListener('click', () => {
  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

els.panelTabs.forEach((tabBtn) => {
  tabBtn.addEventListener('click', () => switchTab(tabBtn.dataset.tab));
});

els.soundToggleBtn.addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  els.soundToggleBtn.setAttribute('aria-pressed', String(sound.enabled));
  els.soundToggleBtn.textContent = sound.enabled ? '🔊 Som: On' : '🔇 Som: Off';
});

els.startBtn.addEventListener('click', startGame);
els.retryBtn.addEventListener('click', startGame);
els.saveScoreForm.addEventListener('submit', handleSaveScore);
els.clearRankingBtn.addEventListener('click', handleClearRanking);

window.addEventListener('keydown', (event) => {
  if (
    state.currentRoute !== '/jogo' ||
    document.activeElement === els.playerNameInput ||
    document.activeElement === els.loginNameInput
  ) {
    return;
  }

  if (event.code === 'Space' && (state.phase === 'idle' || state.phase === 'gameover')) {
    event.preventDefault();
    startGame();
    return;
  }

  if (state.phase === 'input') {
    const num = Number(event.key);
    const maxPads = MODES[state.mode].padCount;
    if (Number.isInteger(num) && num >= 1 && num <= maxPads) {
      event.preventDefault();
      handlePadInput(num - 1);
    }
  }
});

applyTheme(localStorage.getItem('mindRushTheme') || 'light');
initApp();
