import { createDeck, makeCard, shuffle } from './cards.js';
import { compareScores, evaluateHand, postflopStrength, preflopStrength, analyzeHand } from './poker-engine.js';
import { formatMoney, loadBankroll, saveBankroll } from './bankroll.js';
import { CasinoAudio } from './audio.js';

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SMALL_BLIND = 1;
const BIG_BLIND = 2;
const START_BOT_STACK = 500;

const el = {
  bankroll: document.getElementById('bankroll'),
  potMeta: document.getElementById('potMeta'),
  streetMeta: document.getElementById('streetMeta'),
  potValue: document.getElementById('potValue'),
  streetLabel: document.getElementById('streetLabel'),
  playerStack: document.getElementById('playerStack'),
  botStack: document.getElementById('botStack'),
  playerBet: document.getElementById('playerBet'),
  botBet: document.getElementById('botBet'),
  playerCards: document.getElementById('playerCards'),
  botCards: document.getElementById('botCards'),
  boardCards: document.getElementById('boardCards'),
  playerButton: document.getElementById('playerButton'),
  botButton: document.getElementById('botButton'),
  result: document.getElementById('pkResult'),
  coachPanel: document.getElementById('coachPanel'),
  coachTier: document.getElementById('coachTier'),
  coachTitle: document.getElementById('coachTitle'),
  coachText: document.getElementById('coachText'),
  coachToggle: document.getElementById('coachToggle'),
  coachBody: document.getElementById('coachBody'),
  status: document.getElementById('pkStatus'),
  dealWrap: document.getElementById('dealWrap'),
  actionWrap: document.getElementById('actionWrap'),
  deal: document.getElementById('dealButton'),
  fold: document.getElementById('foldButton'),
  call: document.getElementById('callButton'),
  raise: document.getElementById('raiseButton'),
  raiseSlider: document.getElementById('raiseSlider'),
  raiseValue: document.getElementById('raiseValue'),
  minRaise: document.getElementById('minRaise'),
  halfPot: document.getElementById('halfPot'),
  potRaise: document.getElementById('potRaise'),
  sound: document.getElementById('soundButton'),
  reset: document.getElementById('resetBankroll'),
};

const audio = new CasinoAudio(true);
const stacks = [loadBankroll(), START_BOT_STACK];
let button = 0;
let handNumber = 0;
let phase = 'idle';
let deck = [];
let board = [];
let hole = [[], []];
let pot = 0;
let handBets = [0, 0];
let streetBets = [0, 0];
let currentBet = 0;
let minRaise = BIG_BLIND;
let street = 'preflop';
let folded = [false, false];
let allIn = [false, false];
let acted = [false, false];
let revealBot = false;
let pendingHuman = null;
let resultTimer = null;
let soundOn = true;
let coachOn = true;
const COACH_TIER_LABELS = {
  idle: 'Ready',
  premium: 'Premium',
  strong: 'Strong',
  playable: 'Playable',
  good: 'Good',
  draw: 'Drawing',
  weak: 'Weak',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function syncBankroll() {
  saveBankroll(stacks[0]);
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function setStatus(text) {
  el.status.textContent = text;
}

function showResult(text, kind = 'win') {
  clearTimeout(resultTimer);
  el.result.textContent = text;
  el.result.className = `pk-result ${kind}`;
  void el.result.offsetWidth;
  el.result.classList.add('show');
  resultTimer = setTimeout(() => el.result.classList.remove('show'), 1600);
}

function renderHole() {
  el.playerCards.replaceChildren();
  for (const card of hole[0]) {
    const node = makeCard(card);
    if (!REDUCED_MOTION) node.classList.add('deal-in');
    el.playerCards.appendChild(node);
  }
  el.botCards.replaceChildren();
  for (const card of hole[1]) {
    const node = makeCard(card, { faceDown: !revealBot });
    if (!REDUCED_MOTION) node.classList.add('deal-in');
    el.botCards.appendChild(node);
  }
}

function renderBoard() {
  el.boardCards.replaceChildren();
  for (let i = 0; i < 5; i += 1) {
    if (board[i]) {
      const node = makeCard(board[i], { small: true });
      if (!REDUCED_MOTION) node.classList.add('deal-in');
      el.boardCards.appendChild(node);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'card-placeholder';
      el.boardCards.appendChild(placeholder);
    }
  }
}

function streetName() {
  if (street === 'preflop') return 'Preflop';
  if (street === 'flop') return 'Flop';
  if (street === 'turn') return 'Turn';
  if (street === 'river') return 'River';
  if (street === 'done') return 'Hand over';
  return 'Showdown';
}

function configureHumanControls() {
  const toCall = Math.max(0, currentBet - streetBets[0]);
  const callAmount = Math.min(toCall, stacks[0]);
  el.call.textContent = toCall <= 0 ? 'Check' : `Call ${formatMoney(callAmount)}`;
  el.call.disabled = false;
  el.fold.disabled = false;

  const maxTo = stacks[0] + streetBets[0];
  const minTo = Math.min(maxTo, currentBet + minRaise);
  const canRaise = stacks[0] > toCall && maxTo > currentBet;
  el.raiseSlider.min = String(minTo);
  el.raiseSlider.max = String(Math.max(minTo, maxTo));
  el.raiseSlider.value = String(minTo);
  el.raiseSlider.disabled = !canRaise;
  el.raise.disabled = !canRaise;
  el.minRaise.disabled = !canRaise;
  el.halfPot.disabled = !canRaise;
  el.potRaise.disabled = !canRaise;
  el.raiseValue.textContent = formatMoney(minTo);
}

function updateCoach() {
  if (!coachOn) {
    el.coachPanel.dataset.tier = 'idle';
    el.coachTier.textContent = 'Off';
    el.coachBody.hidden = true;
    return;
  }
  el.coachBody.hidden = false;
  const advice = analyzeHand(hole[0], board);
  el.coachPanel.dataset.tier = advice.tier;
  el.coachTier.textContent = COACH_TIER_LABELS[advice.tier] || 'Ready';
  el.coachTitle.textContent = advice.title;
  el.coachText.textContent = advice.text;
}

function updateUI() {
  el.bankroll.textContent = formatMoney(stacks[0]);
  el.potMeta.textContent = formatMoney(pot);
  el.potValue.textContent = formatMoney(pot);
  el.streetMeta.textContent = handNumber === 0 && phase === 'idle' ? '—' : streetName();
  el.streetLabel.textContent = streetName();
  el.playerStack.textContent = formatMoney(stacks[0]);
  el.botStack.textContent = formatMoney(stacks[1]);

  el.playerBet.hidden = streetBets[0] <= 0;
  el.playerBet.textContent = `Bet ${formatMoney(streetBets[0])}`;
  el.botBet.hidden = streetBets[1] <= 0;
  el.botBet.textContent = `Bet ${formatMoney(streetBets[1])}`;

  el.playerButton.hidden = button !== 0;
  el.botButton.hidden = button !== 1;

  const inHand = phase === 'human' || phase === 'bot' || phase === 'betting' || phase === 'dealing';
  el.dealWrap.hidden = inHand;
  el.actionWrap.hidden = phase !== 'human';
  el.deal.disabled = (phase !== 'idle' && phase !== 'done') || stacks[0] < BIG_BLIND;
  el.deal.textContent = phase === 'done' || handNumber > 0 ? 'Next Hand' : 'Deal Hand';
  el.reset.disabled = phase === 'human' || phase === 'bot' || phase === 'betting' || phase === 'dealing';

  if (phase === 'human') configureHumanControls();
  updateCoach();
}

function setPhase(next) {
  phase = next;
  updateUI();
}

function syncRaiseLabel() {
  el.raiseValue.textContent = formatMoney(Number(el.raiseSlider.value));
}

function setSliderValue(value) {
  const min = Number(el.raiseSlider.min);
  const max = Number(el.raiseSlider.max);
  const clamped = Math.min(max, Math.max(min, Math.round(value)));
  el.raiseSlider.value = String(clamped);
  syncRaiseLabel();
}

function transfer(actor, amount) {
  const pay = Math.min(amount, stacks[actor]);
  stacks[actor] -= pay;
  streetBets[actor] += pay;
  handBets[actor] += pay;
  pot += pay;
  if (stacks[actor] === 0) allIn[actor] = true;
  if (actor === 0) syncBankroll();
  return pay;
}

function needsAction(player) {
  if (folded[player] || allIn[player]) return false;
  if (!acted[player]) return true;
  return streetBets[player] < currentBet;
}

function describeAction(actor, action) {
  const who = actor === 0 ? 'You' : 'Viper';
  if (action.type === 'fold') return `${who} folded.`;
  if (action.type === 'call') {
    const paid = action.paid || 0;
    if (paid <= 0) return `${who} checked.`;
    return `${who} called ${formatMoney(paid)}.`;
  }
  if (action.type === 'raise') return `${who} raised to ${formatMoney(action.raiseTo)}.`;
  return '';
}

function applyAction(actor, action) {
  acted[actor] = true;
  const toCall = Math.max(0, currentBet - streetBets[actor]);

  if (action.type === 'fold') {
    folded[actor] = true;
    audio.click();
    return { type: 'fold', message: describeAction(actor, action) };
  }

  if (action.type === 'call') {
    const paid = transfer(actor, toCall);
    audio.chip();
    const result = { type: 'call', paid, message: describeAction(actor, { type: 'call', paid }) };
    return result;
  }

  if (action.type === 'raise') {
    const maxTo = stacks[actor] + streetBets[actor];
    let raiseTo = Math.min(Number(action.raiseTo) || 0, maxTo);
    if (raiseTo <= currentBet) {
      const paid = transfer(actor, toCall);
      return { type: 'call', paid, message: describeAction(actor, { type: 'call', paid }) };
    }
    const pay = raiseTo - streetBets[actor];
    transfer(actor, pay);
    const raiseSize = raiseTo - currentBet;
    if (raiseSize >= minRaise) minRaise = raiseSize;
    currentBet = raiseTo;
    if (!allIn[1 - actor]) acted[1 - actor] = false;
    audio.chip();
    return { type: 'raise', raiseTo, message: describeAction(actor, { type: 'raise', raiseTo }) };
  }

  return { type: 'call', message: 'Checked.' };
}

function chooseBotAction() {
  const toCall = Math.max(0, currentBet - streetBets[1]);
  const strength = board.length >= 3
    ? postflopStrength(hole[1], board)
    : preflopStrength(hole[1]);
  const rnd = Math.random();
  const maxTo = stacks[1] + streetBets[1];
  const canRaise = stacks[1] > toCall && maxTo > currentBet;

  const makeRaise = (potFraction) => {
    if (!canRaise) return { type: 'call' };
    let target = currentBet + Math.max(minRaise, Math.round(pot * potFraction));
    target = Math.min(maxTo, target);
    if (target <= currentBet) return { type: 'call' };
    return { type: 'raise', raiseTo: target };
  };

  if (toCall === 0) {
    if (strength > 0.76 && rnd < 0.72) return makeRaise(0.7);
    if (strength > 0.52 && rnd < 0.32) return makeRaise(0.5);
    return { type: 'call' };
  }

  const potOdds = toCall / Math.max(1, pot + toCall);
  if (strength < 0.3 && rnd < 0.82) return { type: 'fold' };
  if (strength < 0.45 && toCall > pot * 0.35 && rnd < 0.62) return { type: 'fold' };
  if (toCall >= stacks[1] && strength < 0.55 && rnd < 0.55) return { type: 'fold' };
  if (canRaise && strength > 0.78 && rnd < 0.58) return makeRaise(0.75);
  if (canRaise && strength > 0.62 && rnd < 0.24) return makeRaise(0.5);
  if (strength < 0.42 && potOdds > 0.32 && rnd < 0.42) return { type: 'fold' };
  return { type: 'call' };
}

async function takeTurn(actor) {
  setPhase(actor === 0 ? 'human' : 'bot');
  if (actor === 0) {
    setStatus('Your move.');
    const action = await new Promise((resolve) => {
      pendingHuman = resolve;
    });
    pendingHuman = null;
    setPhase('betting');
    const applied = applyAction(0, action);
    updateUI();
    setStatus(applied.message);
    await sleep(REDUCED_MOTION ? 60 : 260);
    return;
  }

  setStatus('Viper is thinking...');
  await sleep(REDUCED_MOTION ? 100 : 620);
  const action = chooseBotAction();
  const applied = applyAction(1, action);
  updateUI();
  setStatus(applied.message);
  await sleep(REDUCED_MOTION ? 80 : 320);
}

async function bettingRound() {
  let next = street === 'preflop' ? button : 1 - button;
  while (!folded[0] && !folded[1]) {
    const needing = [0, 1].filter((player) => needsAction(player));
    if (!needing.length) break;
    const actor = needing.includes(next) ? next : needing[0];
    await takeTurn(actor);
    next = 1 - actor;
  }
  return folded[0] || folded[1];
}

function postBlind(player, amount) {
  const pay = Math.min(amount, stacks[player]);
  stacks[player] -= pay;
  streetBets[player] += pay;
  handBets[player] += pay;
  pot += pay;
  if (stacks[player] === 0) allIn[player] = true;
  if (player === 0) syncBankroll();
}

async function dealStreet(nextStreet) {
  street = nextStreet;
  streetBets = [0, 0];
  currentBet = 0;
  acted = [false, false];
  const cardsToDeal = nextStreet === 'flop' ? 3 : 1;
  for (let i = 0; i < cardsToDeal; i += 1) {
    board.push(deck.pop());
    audio.tick(0.4);
  }
  renderBoard();
  updateUI();
  setStatus(nextStreet === 'flop' ? 'The flop is out.' : nextStreet === 'turn' ? 'The turn is out.' : 'The river is out.');
  await sleep(REDUCED_MOTION ? 100 : 420);
}

async function runOutBoard() {
  while (board.length < 5) {
    const next = board.length === 0 ? 'flop' : board.length === 3 ? 'turn' : 'river';
    await dealStreet(next);
  }
}

function finishHand() {
  button = 1 - button;
  handNumber += 1;
  street = 'done';
  streetBets = [0, 0];
  setPhase('done');
  const low = stacks[0] < BIG_BLIND;
  if (low) setStatus('Balance is low. Reset the play bankroll to keep playing.');
}

function settleFold() {
  const winner = folded[0] ? 1 : 0;
  const label = winner === 0 ? 'YOU WIN' : 'VIPER WINS';
  const amount = pot;
  stacks[winner] += pot;
  pot = 0;
  if (winner === 0) syncBankroll();
  streetBets = [0, 0];
  updateUI();
  showResult(`${label} ${formatMoney(amount)}`, winner === 0 ? 'win' : 'lose');
  if (winner === 0) audio.win(); else audio.lose();
  setStatus(winner === 0 ? `Viper folds. You win ${formatMoney(amount)}.` : `You fold. Viper takes ${formatMoney(amount)}.`);
  finishHand();
}

function showdown() {
  revealBot = true;
  renderHole();

  const diff = handBets[0] - handBets[1];
  if (diff > 0) {
    stacks[0] += diff;
    pot -= diff;
  } else if (diff < 0) {
    stacks[1] += -diff;
    pot -= -diff;
  }

  const playerHand = evaluateHand([...hole[0], ...board]);
  const botHand = evaluateHand([...hole[1], ...board]);
  const compare = compareScores(playerHand.score, botHand.score);
  const totalPot = pot;
  let label = 'SPLIT POT';
  let kind = 'push';
  let message = '';

  if (compare > 0) {
    stacks[0] += totalPot;
    label = `YOU WIN ${formatMoney(totalPot)}`;
    kind = 'win';
    message = `You win with ${playerHand.label || playerHand.name}. Viper had ${botHand.label || botHand.name}.`;
  } else if (compare < 0) {
    stacks[1] += totalPot;
    label = `VIPER WINS ${formatMoney(totalPot)}`;
    kind = 'lose';
    message = `Viper wins with ${botHand.label || botHand.name}. You had ${playerHand.label || playerHand.name}.`;
  } else {
    const playerShare = Math.ceil(totalPot / 2);
    stacks[0] += playerShare;
    stacks[1] += totalPot - playerShare;
    message = `Split pot. Both have ${playerHand.label || playerHand.name}.`;
  }

  pot = 0;
  syncBankroll();
  updateUI();
  showResult(label, kind);
  if (kind === 'win') audio.win();
  else if (kind === 'lose') audio.lose();
  setStatus(message);
  finishHand();
}

async function startHand() {
  if (phase !== 'idle' && phase !== 'done') return;
  if (stacks[1] < BIG_BLIND) stacks[1] = START_BOT_STACK;
  if (stacks[0] < BIG_BLIND) {
    setStatus('Not enough balance. Reset the play bankroll to keep going.');
    updateUI();
    return;
  }

  deck = shuffle(createDeck());
  board = [];
  hole = [[], []];
  pot = 0;
  handBets = [0, 0];
  streetBets = [0, 0];
  currentBet = 0;
  minRaise = BIG_BLIND;
  street = 'preflop';
  folded = [false, false];
  allIn = [false, false];
  acted = [false, false];
  revealBot = false;
  el.result.classList.remove('show');
  setPhase('dealing');
  updateUI();
  setStatus('Dealing...');

  const smallBlindSeat = button;
  const bigBlindSeat = 1 - button;
  postBlind(smallBlindSeat, SMALL_BLIND);
  postBlind(bigBlindSeat, BIG_BLIND);
  currentBet = Math.max(streetBets[0], streetBets[1]);
  minRaise = BIG_BLIND;

  for (let round = 0; round < 2; round += 1) {
    for (const player of [0, 1]) {
      hole[player].push(deck.pop());
      audio.tick(0.35);
    }
  }
  renderHole();
  renderBoard();
  updateUI();
  await sleep(REDUCED_MOTION ? 80 : 360);

  const preflopFold = await bettingRound();
  if (preflopFold) {
    settleFold();
    return;
  }
  if (allIn[0] || allIn[1]) {
    await runOutBoard();
    showdown();
    return;
  }

  await dealStreet('flop');
  const flopFold = await bettingRound();
  if (flopFold) {
    settleFold();
    return;
  }
  if (allIn[0] || allIn[1]) {
    await runOutBoard();
    showdown();
    return;
  }

  await dealStreet('turn');
  const turnFold = await bettingRound();
  if (turnFold) {
    settleFold();
    return;
  }
  if (allIn[0] || allIn[1]) {
    await runOutBoard();
    showdown();
    return;
  }

  await dealStreet('river');
  const riverFold = await bettingRound();
  if (riverFold) {
    settleFold();
    return;
  }
  showdown();
}

function submitHuman(action) {
  if (phase !== 'human' || !pendingHuman) return;
  const resolve = pendingHuman;
  pendingHuman = null;
  el.actionWrap.hidden = true;
  resolve(action);
}

function resetGame() {
  if (phase === 'human' || phase === 'bot' || phase === 'betting' || phase === 'dealing') return;
  stacks[0] = 1000;
  stacks[1] = START_BOT_STACK;
  pot = 0;
  handBets = [0, 0];
  streetBets = [0, 0];
  board = [];
  hole = [[], []];
  folded = [false, false];
  allIn = [false, false];
  acted = [false, false];
  revealBot = false;
  button = 0;
  handNumber = 0;
  street = 'preflop';
  syncBankroll();
  renderHole();
  renderBoard();
  setPhase('idle');
  setStatus('Play bankroll reset. Deal when ready.');
}

el.deal.addEventListener('click', () => {
  audio.ensure();
  audio.click();
  startHand();
});
el.fold.addEventListener('click', () => submitHuman({ type: 'fold' }));
el.call.addEventListener('click', () => submitHuman({ type: 'call' }));
el.raise.addEventListener('click', () => submitHuman({ type: 'raise', raiseTo: Number(el.raiseSlider.value) }));
el.raiseSlider.addEventListener('input', syncRaiseLabel);
el.minRaise.addEventListener('click', () => setSliderValue(Number(el.raiseSlider.min)));
el.halfPot.addEventListener('click', () => setSliderValue(Number(el.raiseSlider.min) + Math.round(pot / 2)));
el.potRaise.addEventListener('click', () => setSliderValue(Number(el.raiseSlider.min) + pot));
el.reset.addEventListener('click', () => {
  audio.click();
  resetGame();
});
el.coachToggle.addEventListener('click', () => {
  coachOn = !coachOn;
  el.coachToggle.setAttribute('aria-pressed', String(coachOn));
  el.coachToggle.textContent = coachOn ? 'On' : 'Off';
  updateCoach();
});
el.sound.addEventListener('click', () => {
  soundOn = !soundOn;
  audio.setEnabled(soundOn);
  el.sound.setAttribute('aria-pressed', String(soundOn));
  el.sound.classList.toggle('muted', !soundOn);
  el.sound.textContent = soundOn ? 'Sound' : 'Muted';
});

window.addEventListener('keydown', (event) => {
  if (phase !== 'human' || event.target.closest('input, button')) return;
  const key = event.key.toLowerCase();
  if (key === 'f') submitHuman({ type: 'fold' });
  if (key === 'c' || key === ' ') {
    event.preventDefault();
    submitHuman({ type: 'call' });
  }
  if (key === 'r') submitHuman({ type: 'raise', raiseTo: Number(el.raiseSlider.value) });
});

renderHole();
renderBoard();
setPhase('idle');
setStatus('Deal to start a hand.');
