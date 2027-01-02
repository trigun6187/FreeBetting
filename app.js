import { RouletteWheel, WHEEL_NUMBERS, colorForNumber } from './wheel.js';
import { CasinoAudio } from './audio.js';

const START_BANKROLL = 1000;
const STORAGE_KEY = 'freebetting.v2';
const CHIPS = [1, 5, 25, 100];
const STRAIGHT_PAYOUT = 29;
const MULTIPLIER_TABLE = [
  [50, 39.2],
  [100, 42.3],
  [150, 5.0],
  [200, 9.7],
  [250, 0.6],
  [300, 0.6],
  [400, 0.6],
  [500, 2.2],
];
const MULTIPLIER_TOTAL = MULTIPLIER_TABLE.reduce((sum, [, weight]) => sum + weight, 0);
const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const el = {
  board: document.getElementById('board'),
  numbers: document.getElementById('numbersGrid'),
  zeros: document.getElementById('zeros'),
  outside: document.getElementById('outsideRow'),
  dozens: document.getElementById('dozensRow'),
  bankroll: document.getElementById('bankroll'),
  totalBet: document.getElementById('totalBet'),
  lastNumber: document.getElementById('lastNumber'),
  status: document.getElementById('statusPill'),
  spin: document.getElementById('spinButton'),
  undo: document.getElementById('undoButton'),
  clear: document.getElementById('clearButton'),
  rebet: document.getElementById('rebetButton'),
  sound: document.getElementById('soundButton'),
  reset: document.getElementById('resetBankroll'),
  result: document.getElementById('resultOverlay'),
  history: document.getElementById('historyStrip'),
  hint: document.getElementById('consoleHint'),
  canvas: document.getElementById('wheelCanvas'),
  stage: document.querySelector('.stage'),
  luckyStrip: document.getElementById('luckyStrip'),
};

function loadState() {
  const fallback = {
    bankroll: START_BANKROLL,
    selectedChip: 25,
    sound: true,
    history: [],
    lastResult: null,
    bets: [],
    lastBetList: [],
    lastSpinBets: [],
  };
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      bankroll: Number.isFinite(parsed.bankroll) ? Math.max(0, Math.round(parsed.bankroll)) : START_BANKROLL,
      selectedChip: CHIPS.includes(parsed.selectedChip) ? parsed.selectedChip : 25,
      sound: parsed.sound !== false,
      history: Array.isArray(parsed.history) ? parsed.history.slice(-12) : [],
      lastResult: parsed.lastResult ? String(parsed.lastResult) : null,
      bets: Array.isArray(parsed.bets) ? parsed.bets : [],
      lastBetList: Array.isArray(parsed.lastBetList) ? parsed.lastBetList : [],
      lastSpinBets: Array.isArray(parsed.lastSpinBets) ? parsed.lastSpinBets : [],
    };
  } catch {
    return fallback;
  }
}

const state = loadState();
const bets = new Map(
  state.bets.filter((entry) => Array.isArray(entry) && entry.length === 2).map(([key, amount]) => [ String(key), Number(amount) ]),
);
let lastBetList = Array.isArray(state.lastBetList) ? state.lastBetList : [];
let lastSpinBets = Array.isArray(state.lastSpinBets) ? state.lastSpinBets : [];
let spinning = false;
let resultTimer = null;
let currentLucky = new Map();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...state,
      bets: Array.from(bets.entries()),
      lastBetList,
      lastSpinBets,
    }));
  } catch {
    // Private mode can reject writes; the game still works for this session.
  }
}

const audio = new CasinoAudio(state.sound);
let wheel = null;

function formatCurrency(value) {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function formatSigned(value) {
  const sign = value >= 0 ? '+' : '-';
  return `${sign}${formatCurrency(Math.abs(value))}`;
}

function randomIndex(max) {
  const cryptoObj = window.crypto || window.msCrypto;
  if (!cryptoObj || !cryptoObj.getRandomValues) {
    return Math.floor(Math.random() * max);
  }
  const buffer = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  let value;
  do {
    cryptoObj.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % max;
}

function colorLabel(result) {
  const color = colorForNumber(result);
  return color === 'green' ? 'GREEN' : color.toUpperCase();
}

function weightedMultiplier() {
  let roll = (randomIndex(10000) / 10000) * MULTIPLIER_TOTAL;
  for (const [multiplier, weight] of MULTIPLIER_TABLE) {
    roll -= weight;
    if (roll < 0) return multiplier;
  }
  return MULTIPLIER_TABLE[MULTIPLIER_TABLE.length - 1][0];
}

function rollLuckyNumbers() {
  const pool = [...WHEEL_NUMBERS];
  const count = 1 + randomIndex(5);
  const lucky = new Map();
  for (let index = 0; index < count; index += 1) {
    const pick = randomIndex(pool.length);
    const [number] = pool.splice(pick, 1);
    lucky.set(String(number), weightedMultiplier());
  }
  return lucky;
}

function clearLuckyNumbers() {
  for (const cell of el.board.querySelectorAll('.bet-cell.lucky')) {
    cell.classList.remove('lucky');
    cell.querySelector('.lucky-badge')?.remove();
    cell.removeAttribute('title');
  }
  if (el.luckyStrip) {
    el.luckyStrip.hidden = true;
    el.luckyStrip.textContent = '';
  }
}

function renderLuckyNumbers(lucky) {
  clearLuckyNumbers();
  for (const [number, multiplier] of lucky.entries()) {
    const cell = el.board.querySelector(`[data-bet="straight:${number}"]`);
    if (!cell) continue;
    cell.classList.add('lucky');
    const badge = document.createElement('span');
    badge.className = 'lucky-badge';
    badge.textContent = `${multiplier}x`;
    badge.setAttribute('aria-hidden', 'true');
    cell.appendChild(badge);
    cell.title = `${number} pays ${multiplier}x on a straight-up bet`;
  }
  if (el.luckyStrip && lucky.size) {
    const text = [...lucky.entries()]
      .sort(([a], [b]) => String(a).localeCompare(String(b)))
      .map(([number, multiplier]) => `${number} ${multiplier}x`)
      .join(' · ');
    el.luckyStrip.textContent = `Lucky numbers: ${text}`;
    el.luckyStrip.hidden = false;
  }
}

function multiplierFor(key, result, lucky = currentLucky) {
  const [kind, arg] = key.split(':');
  const num = result === '0' || result === '00' ? null : Number(result);

  if (kind === 'straight') {
    if (String(result) !== String(arg)) return null;
    const strike = lucky.get(String(result));
    return strike ? strike - 1 : STRAIGHT_PAYOUT;
  }
  if (kind === 'red') return num !== null && RED_NUMBERS.has(num) ? 1 : null;
  if (kind === 'black') return num !== null && !RED_NUMBERS.has(num) ? 1 : null;
  if (kind === 'odd') return num !== null && num % 2 === 1 ? 1 : null;
  if (kind === 'even') return num !== null && num % 2 === 0 ? 1 : null;
  if (kind === 'low') return num !== null && num >= 1 && num <= 18 ? 1 : null;
  if (kind === 'high') return num !== null && num >= 19 && num <= 36 ? 1 : null;
  if (kind === 'dozen') return num !== null && Math.ceil(num / 12) === Number(arg) ? 2 : null;
  if (kind === 'column') return num !== null && ((num - 1) % 3) + 1 === Number(arg) ? 2 : null;
  return null;
}

function totalBet() {
  let total = 0;
  for (const amount of bets.values()) total += amount;
  return total;
}

function buildBoard() {
  const zeroValues = ['0', '00'];
  for (const value of zeroValues) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bet-cell zero-cell';
    button.dataset.bet = `straight:${value}`;
    button.setAttribute('aria-label', `Bet on ${value}`);
    button.innerHTML = `<span class="cell-label">${value}</span>`;
    el.zeros.appendChild(button);
  }

  for (let row = 3; row >= 1; row -= 1) {
    for (let col = 0; col < 12; col += 1) {
      const number = col * 3 + row;
      const color = RED_NUMBERS.has(number) ? 'red' : 'black';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `bet-cell number-cell ${color}`;
      button.dataset.bet = `straight:${number}`;
      button.setAttribute('aria-label', `Bet on ${number} ${color}`);
      button.innerHTML = `<span class="cell-label">${number}</span>`;
      el.numbers.appendChild(button);
    }
  }

  const columns = [
    { arg: 3, label: 'Column 3, 2 to 1' },
    { arg: 2, label: 'Column 2, 2 to 1' },
    { arg: 1, label: 'Column 1, 2 to 1' },
  ];
  for (const column of columns) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bet-cell outside-cell column-cell';
    button.dataset.bet = `column:${column.arg}`;
    button.setAttribute('aria-label', column.label);
    button.innerHTML = '<span class="cell-label">2:1</span>';
    document.getElementById('columnBets').appendChild(button);
  }

  const outsideBets = [
    ['low', '1-18'],
    ['even', 'EVEN'],
    ['red', 'RED'],
    ['black', 'BLACK'],
    ['odd', 'ODD'],
    ['high', '19-36'],
  ];
  for (const [key, label] of outsideBets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bet-cell outside-cell ${key === 'red' ? 'outside-red' : ''} ${key === 'black' ? 'outside-black' : ''}`.trim();
    button.dataset.bet = key;
    button.setAttribute('aria-label', `Bet on ${label}`);
    button.innerHTML = `<span class="cell-label">${label}</span>`;
    el.outside.appendChild(button);
  }

  const dozens = [
    ['1', '1st 12'],
    ['2', '2nd 12'],
    ['3', '3rd 12'],
  ];
  for (const [arg, label] of dozens) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bet-cell outside-cell dozen-cell';
    button.dataset.bet = `dozen:${arg}`;
    button.setAttribute('aria-label', `Bet on ${label}`);
    button.innerHTML = `<span class="cell-label">${label}</span>`;
    el.dozens.appendChild(button);
  }
}

function chipTone(amount) {
  if (amount >= 100) return 'chip-black';
  if (amount >= 25) return 'chip-green';
  if (amount >= 5) return 'chip-red';
  return 'chip-white';
}

function renderChips() {
  document.querySelectorAll('.chip-stack').forEach((chip) => chip.remove());
  for (const [key, amount] of bets.entries()) {
    const cell = el.board.querySelector(`[data-bet="${key}"]`);
    if (!cell) continue;
    const chip = document.createElement('span');
    chip.className = `chip-stack ${chipTone(amount)}`;
    chip.textContent = amount >= 1000 ? `${Math.round(amount / 100) / 10}k` : String(amount);
    chip.setAttribute('aria-hidden', 'true');
    cell.appendChild(chip);
  }
}

function renderHistory() {
  if (!el.history) return;
  el.history.innerHTML = '';
  for (const result of state.history.slice(-12)) {
    const dot = document.createElement('span');
    dot.className = `history-dot ${colorForNumber(result)}`;
    dot.textContent = result;
    dot.title = `${result} ${colorLabel(result)}`;
    el.history.appendChild(dot);
  }
}

function updateHud() {
  el.bankroll.textContent = formatCurrency(state.bankroll);
  el.totalBet.textContent = formatCurrency(totalBet());
  if (state.lastResult) {
    el.lastNumber.textContent = state.lastResult;
    el.lastNumber.className = `last-number ${colorForNumber(state.lastResult)}`;
  } else {
    el.lastNumber.textContent = '-';
    el.lastNumber.className = 'last-number';
  }
  el.reset.hidden = state.bankroll >= 1;
  el.spin.disabled = spinning || totalBet() === 0;
  el.undo.disabled = spinning || lastBetList.length === 0;
  el.clear.disabled = spinning || totalBet() === 0;
  el.rebet.disabled = spinning || lastSpinBets.length === 0 || totalBet() !== 0;
  el.status.textContent = spinning ? 'NO MORE BETS' : totalBet() > 0 ? 'BETS OPEN' : 'PLACE YOUR BETS';
  el.status.classList.toggle('locked', spinning);
  el.board.classList.toggle('locked', spinning);
  for (const cell of el.board.querySelectorAll('[data-bet]')) {
    cell.disabled = spinning;
  }
  for (const chipButton of document.querySelectorAll('[data-chip]')) {
    chipButton.disabled = spinning;
  }
}

function updateChipSelection() {
  const label = document.getElementById('selectedChipLabel');
  if (label) label.textContent = formatCurrency(state.selectedChip);
  for (const chipButton of document.querySelectorAll('[data-chip]')) {
    const active = Number(chipButton.dataset.chip) === state.selectedChip;
    chipButton.classList.toggle('selected', active);
    chipButton.setAttribute('aria-pressed', String(active));
  }
}

function flashBankroll() {
  el.bankroll.classList.remove('flash');
  void el.bankroll.offsetWidth;
  el.bankroll.classList.add('flash');
}

function placeBetAmount(key, amount, options = {}) {
  if (spinning || !Number.isFinite(amount) || amount <= 0) return false;
  if (state.bankroll < amount) {
    flashBankroll();
    if (!options.silent) {
      el.hint.textContent = 'Not enough balance. Reset your play bankroll if you want to keep going.';
    }
    return false;
  }
  state.bankroll -= amount;
  bets.set(key, (bets.get(key) || 0) + amount);
  if (!options.silent) lastBetList.push({ key, amount });
  if (!options.silent) audio.chip();
  saveState();
  renderChips();
  updateHud();
  return true;
}

function placeBet(key) {
  return placeBetAmount(key, state.selectedChip);
}

function undoBet() {
  if (spinning || lastBetList.length === 0) return;
  const last = lastBetList.pop();
  const remaining = (bets.get(last.key) || 0) - last.amount;
  if (remaining <= 0) bets.delete(last.key);
  else bets.set(last.key, remaining);
  state.bankroll += last.amount;
  audio.click();
  saveState();
  renderChips();
  updateHud();
}

function clearBets() {
  if (spinning) return;
  const refund = totalBet();
  state.bankroll += refund;
  bets.clear();
  lastBetList = [];
  audio.click();
  saveState();
  renderChips();
  updateHud();
}

function rebet() {
  if (spinning || lastSpinBets.length === 0 || totalBet() !== 0) return;
  const required = lastSpinBets.reduce((sum, bet) => sum + bet.amount, 0);
  if (state.bankroll < required) {
    flashBankroll();
    el.hint.textContent = 'Not enough balance for the last bet.';
    return;
  }
  for (const bet of lastSpinBets) {
    placeBetAmount(bet.key, bet.amount, { silent: true });
  }
  lastBetList = lastSpinBets.map((bet) => ({ ...bet }));
  audio.chip();
  el.hint.textContent = 'Last bet placed. Spin when ready.';
  renderChips();
  updateHud();
}

function setControlsDisabled(disabled) {
  el.spin.disabled = disabled || totalBet() === 0;
}

function showResult(result, net, totalReturn, totalStake, strike = null) {
  const color = colorForNumber(result);
  const win = net >= 0;
  const amountText = win ? formatSigned(net) : `-${formatCurrency(Math.abs(net))}`;
  const label = net > 0
    ? 'YOU WIN'
    : net === 0
      ? 'BREAK EVEN'
      : totalReturn > 0
        ? 'PARTIAL RETURNS'
        : 'NO WIN';
  const strikeMarkup = strike ? `<em class="result-strike">${strike}x MULTIPLIER</em>` : '';

  el.result.className = `result-overlay show ${color}`;
  el.result.innerHTML = `
    <span class="result-kicker">${colorLabel(result)} ${result}</span>
    <strong class="result-number">${result}</strong>
    <span class="result-outcome ${win ? 'positive' : 'negative'}">${strikeMarkup}${label} <b>${amountText}</b></span>
  `;
  el.result.hidden = false;
  if (resultTimer) window.clearTimeout(resultTimer);
  resultTimer = window.setTimeout(() => {
    el.result.classList.remove('show');
  }, 5200);
}

function hideInitialResult() {
  el.result.hidden = true;
}

async function spin() {
  if (spinning || totalBet() === 0) return;
  spinning = true;
  hideInitialResult();
  const stakes = new Map(bets);
  const totalStake = totalBet();
  lastSpinBets = Array.from(stakes.entries()).map(([key, amount]) => ({ key, amount }));
  lastBetList = [];
  audio.ensure();
  const lucky = rollLuckyNumbers();
  currentLucky = lucky;
  renderLuckyNumbers(lucky);
  const luckyNames = [...lucky.entries()]
    .map(([number, multiplier]) => `${number} ${multiplier}x`)
    .sort((a, b) => parseFloat(b.split(' ')[1]) - parseFloat(a.split(' ')[1]))
    .join(', ');
  el.hint.textContent = `Lucky numbers: ${luckyNames}. Ball in play. Wheel is turning.`;
  audio.click();
  updateHud();

  const result = WHEEL_NUMBERS[randomIndex(WHEEL_NUMBERS.length)];

  let outcome = result;
  if (!wheel) {
    // The game logic still resolves if WebGL is unavailable.
    audio.spin(REDUCED_MOTION ? 2400 : 7600);
    await new Promise((resolve) => window.setTimeout(resolve, REDUCED_MOTION ? 400 : 1200));
  } else {
    try {
      outcome = await wheel.throwBall({
        onLaunch: (seconds) => audio.spin(seconds * 1000),
      });
    } catch (error) {
      console.error('Physics throw failed, using random result:', error);
      outcome = result;
      audio.spin(REDUCED_MOTION ? 2400 : 7600);
      await new Promise((resolve) => window.setTimeout(resolve, REDUCED_MOTION ? 400 : 1200));
    }
  }
  state.lastResult = outcome;

  let totalReturn = 0;
  for (const [key, amount] of stakes.entries()) {
    const multiplier = multiplierFor(key, outcome, lucky);
    if (multiplier !== null) {
      totalReturn += amount * (multiplier + 1);
    }
  }
  const strike = stakes.has(`straight:${outcome}`) ? (lucky.get(String(outcome)) || null) : null;
  const net = totalReturn - totalStake;
  state.bankroll += totalReturn;
  state.history = [...state.history.slice(-11), outcome];
  saveState();

  const color = colorForNumber(outcome);
  document.body.classList.remove('win-pulse', 'lose-pulse');
  void document.body.offsetWidth;
  document.body.classList.add(net > 0 ? 'win-pulse' : 'lose-pulse');
  if (net > 0) audio.win();
  else audio.lose();

  bets.clear();
  spinning = false;
  renderChips();
  renderHistory();
  updateHud();
  showResult(outcome, net, totalReturn, totalStake, strike);
  el.hint.textContent = net > 0
    ? 'Winner paid. Place another bet or rebet.'
    : 'No payout. Place another bet or rebet.';
}

function bindUi() {
  el.board.addEventListener('click', (event) => {
    const cell = event.target.closest('[data-bet]');
    if (!cell || cell.disabled || spinning) return;
    placeBet(cell.dataset.bet);
    el.hint.textContent = 'Bets are open. Choose another chip or spin.';
  });

  for (const chipButton of document.querySelectorAll('[data-chip]')) {
    chipButton.addEventListener('click', () => {
      if (spinning) return;
      state.selectedChip = Number(chipButton.dataset.chip);
      saveState();
      updateChipSelection();
      audio.click();
      el.hint.textContent = `Chip set to ${formatCurrency(state.selectedChip)}.`;
    });
  }

  el.undo.addEventListener('click', undoBet);
  el.clear.addEventListener('click', clearBets);
  el.rebet.addEventListener('click', rebet);
  el.spin.addEventListener('click', spin);

  el.sound.addEventListener('click', () => {
    state.sound = !state.sound;
    audio.setEnabled(state.sound);
    el.sound.classList.toggle('muted', !state.sound);
    el.sound.setAttribute('aria-label', state.sound ? 'Mute sound' : 'Enable sound');
    el.sound.title = state.sound ? 'Sound on' : 'Sound off';
    if (state.sound) audio.click();
    saveState();
  });

  el.reset.addEventListener('click', () => {
    if (spinning) return;
    state.bankroll = START_BANKROLL;
    bets.clear();
    lastBetList = [];
    saveState();
    renderChips();
    updateHud();
    el.hint.textContent = 'Play bankroll reset to $1,000.';
    audio.chip();
  });

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && !event.repeat && !event.target.closest('button')) {
      event.preventDefault();
      spin();
    }
    if (event.code === 'KeyZ' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      undoBet();
    }
  });
}

function init() {
  buildBoard();
  renderHistory();
  updateChipSelection();
  updateHud();
  bindUi();

  const canvas = el.canvas;
  try {
    wheel = new RouletteWheel(canvas, {
      onTick: (intensity, kind) => audio.tick(intensity, kind),
    });
  } catch (error) {
    console.error('Wheel renderer failed:', error);
    el.stage.classList.add('no-webgl');
    el.hint.textContent = '3D wheel unavailable in this browser. Bets still work.';
  }

  el.sound.classList.toggle('muted', !state.sound);
  el.sound.setAttribute('aria-label', state.sound ? 'Mute sound' : 'Enable sound');
  el.sound.title = state.sound ? 'Sound on' : 'Sound off';

  if (state.lastResult) {
    el.result.hidden = true;
  }
}

init();
