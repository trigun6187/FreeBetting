import { makeCard } from './cards.js';
import { createShoe, dealerShouldHit, handValue, isBlackjack, settleHand } from './blackjack-engine.js';
import { formatMoney, loadBankroll, saveBankroll } from './bankroll.js';
import { CasinoAudio } from './audio.js';

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const BET_OPTIONS = [5, 10, 25, 50, 100];

const el = {
  bankroll: document.getElementById('bankroll'),
  betDisplay: document.getElementById('betDisplay'),
  handDisplay: document.getElementById('handDisplay'),
  dealerCards: document.getElementById('dealerCards'),
  playerCards: document.getElementById('playerCards'),
  dealerScore: document.getElementById('dealerScore'),
  playerScore: document.getElementById('playerScore'),
  status: document.getElementById('statusText'),
  result: document.getElementById('resultBanner'),
  chipRow: document.getElementById('chipRow'),
  deal: document.getElementById('dealButton'),
  hit: document.getElementById('hitButton'),
  stand: document.getElementById('standButton'),
  double: document.getElementById('doubleButton'),
  sound: document.getElementById('soundButton'),
  reset: document.getElementById('resetBankroll'),
};

let bankroll = loadBankroll();
let soundOn = true;
let selectedBet = 25;
let wager = 0;
let shoe = [];
let dealerCards = [];
let playerCards = [];
let dealerHidden = false;
let phase = 'idle';
let resultTimer = null;

const audio = new CasinoAudio(soundOn);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setStatus(text) {
  el.status.textContent = text;
}

function updateMoney(flash = false) {
  el.bankroll.textContent = formatMoney(bankroll);
  el.betDisplay.textContent = formatMoney(wager || selectedBet);
  if (flash) {
    el.bankroll.classList.remove('flash');
    void el.bankroll.offsetWidth;
    el.bankroll.classList.add('flash');
  }
}

function updateScores() {
  const player = handValue(playerCards);
  if (!playerCards.length) {
    el.playerScore.textContent = '—';
    el.handDisplay.textContent = '—';
  } else if (player.total > 21) {
    el.playerScore.textContent = 'BUST';
    el.handDisplay.textContent = player.total;
  } else {
    el.playerScore.textContent = String(player.total);
    el.handDisplay.textContent = player.total;
  }

  if (!dealerCards.length) {
    el.dealerScore.textContent = '—';
  } else if (dealerHidden) {
    const up = handValue([dealerCards[0]]).total;
    el.dealerScore.textContent = `${up} + ?`;
  } else {
    const dealer = handValue(dealerCards);
    el.dealerScore.textContent = dealer.total > 21 ? 'BUST' : String(dealer.total);
  }
}

function updateButtons() {
  const canChangeBet = phase === 'idle' || phase === 'done';
  const canDeal = canChangeBet && bankroll >= selectedBet;
  const playerTurn = phase === 'player';
  const canDouble = playerTurn && playerCards.length === 2 && bankroll >= wager;
  el.deal.disabled = !canDeal;
  el.hit.disabled = !playerTurn;
  el.stand.disabled = !playerTurn;
  el.double.disabled = !canDouble;
  el.deal.textContent = phase === 'done' ? 'New Hand' : 'Deal';
  el.chipRow.querySelectorAll('.chip-btn').forEach((button) => {
    button.disabled = !canChangeBet;
    button.classList.toggle('selected', Number(button.dataset.bet) === selectedBet);
  });
}

function setPhase(next) {
  phase = next;
  updateButtons();
  updateScores();
}

function showResult(text, kind = 'win') {
  clearTimeout(resultTimer);
  const felt = el.result.closest('.bj-felt');
  el.result.textContent = text;
  el.result.className = `bj-result ${kind}`;
  felt?.classList.add('resulting');
  void el.result.offsetWidth;
  el.result.classList.add('show');
  resultTimer = setTimeout(() => {
    el.result.classList.remove('show');
    felt?.classList.remove('resulting');
  }, 1350);
}

function ensureShoe() {
  if (shoe.length < 52) {
    shoe = createShoe(6);
    setStatus('Fresh six-deck shoe. Place your bet.');
  }
}

function drawCard() {
  if (!shoe.length) shoe = createShoe(6);
  return shoe.pop();
}

function makeDealCard(card, faceDown = false) {
  const node = makeCard(card, { faceDown });
  if (!REDUCED_MOTION) node.classList.add('deal-in');
  return node;
}

async function dealTo(row, card, faceDown = false) {
  row.appendChild(makeDealCard(card, faceDown));
  audio.tick(0.6);
  await sleep(REDUCED_MOTION ? 30 : 230);
}

function revealDealerHole() {
  if (!dealerHidden) return;
  dealerHidden = false;
  const hole = el.dealerCards.children[1];
  if (hole) {
    const faceUp = makeCard(dealerCards[1]);
    if (!REDUCED_MOTION) faceUp.classList.add('flip-in');
    hole.replaceWith(faceUp);
  }
  updateScores();
}

async function settleCurrentHand() {
  const result = settleHand(wager, playerCards, dealerCards);
  bankroll += result.payout;
  saveBankroll(bankroll);
  updateMoney(true);
  setPhase('done');

  let label = 'PUSH';
  let kind = 'push';
  let message = `Push. ${formatMoney(wager)} returned.`;

  if (result.outcome === 'blackjack') {
    label = 'BLACKJACK';
    kind = 'win';
    message = `Blackjack! You win ${formatMoney(result.net)}.`;
  } else if (result.outcome === 'win') {
    label = 'WIN';
    kind = 'win';
    message = `You win ${formatMoney(result.net)}.`;
  } else if (result.outcome === 'dealer-bust') {
    label = 'WIN';
    kind = 'win';
    message = `Dealer busts. You win ${formatMoney(result.net)}.`;
  } else if (result.outcome === 'bust') {
    label = 'BUST';
    kind = 'lose';
    message = `Bust. Dealer takes ${formatMoney(wager)}.`;
  } else if (result.outcome === 'dealer-blackjack') {
    label = 'DEALER 21';
    kind = 'lose';
    message = `Dealer blackjack. You lose ${formatMoney(wager)}.`;
  } else if (result.outcome === 'lose') {
    label = 'DEALER WINS';
    kind = 'lose';
    message = `Dealer wins. You lose ${formatMoney(wager)}.`;
  }

  showResult(label, kind);
  if (kind === 'win') audio.win();
  else if (kind === 'lose') audio.lose();
  setStatus(message);
  wager = 0;
  updateMoney();
  updateButtons();
}

async function startHand() {
  if (phase === 'player' || phase === 'dealer' || phase === 'dealing') return;
  if (bankroll < selectedBet) {
    setStatus('Not enough balance. Reset the play bankroll to keep going.');
    updateButtons();
    return;
  }

  ensureShoe();
  wager = selectedBet;
  bankroll -= wager;
  saveBankroll(bankroll);
  playerCards = [];
  dealerCards = [];
  dealerHidden = true;
  el.playerCards.replaceChildren();
  el.dealerCards.replaceChildren();
  el.result.classList.remove('show');
  setPhase('dealing');
  updateMoney(true);
  setStatus('Dealing...');

  const sequence = [
    [el.playerCards, false],
    [el.dealerCards, false],
    [el.playerCards, false],
    [el.dealerCards, true],
  ];
  for (const [row, faceDown] of sequence) {
    const card = drawCard();
    if (row === el.playerCards) playerCards.push(card);
    else dealerCards.push(card);
    await dealTo(row, card, faceDown);
    updateScores();
  }

  const playerBJ = isBlackjack(playerCards);
  const dealerBJ = isBlackjack(dealerCards);
  if (playerBJ || dealerBJ) {
    revealDealerHole();
    audio.chip();
    setStatus(playerBJ && dealerBJ ? 'Both blackjack. Push.' : playerBJ ? 'Blackjack!' : 'Dealer has blackjack.');
    await sleep(REDUCED_MOTION ? 100 : 500);
    await settleCurrentHand();
    return;
  }

  setPhase('player');
  setStatus('Your move. Hit, stand, or double.');
}

async function hit() {
  if (phase !== 'player') return;
  setPhase('busy');
  const card = drawCard();
  playerCards.push(card);
  await dealTo(el.playerCards, card);
  updateScores();
  const total = handValue(playerCards).total;
  if (total > 21) {
    revealDealerHole();
    await sleep(REDUCED_MOTION ? 60 : 320);
    await settleCurrentHand();
    return;
  }
  if (total === 21) {
    setStatus('Twenty-one. Standing.');
    await sleep(REDUCED_MOTION ? 80 : 380);
    await dealerPlay();
    return;
  }
  setPhase('player');
  setStatus('Your move. Hit or stand.');
}

async function dealerPlay() {
  if (phase === 'dealer' || phase === 'dealing') return;
  setPhase('dealer');
  setStatus('Dealer reveals...');
  revealDealerHole();
  await sleep(REDUCED_MOTION ? 80 : 520);

  while (dealerShouldHit(dealerCards)) {
    const card = drawCard();
    dealerCards.push(card);
    await dealTo(el.dealerCards, card);
    updateScores();
    setStatus(`Dealer draws ${card.rank}.`);
    await sleep(REDUCED_MOTION ? 80 : 520);
  }

  await settleCurrentHand();
}

async function stand() {
  if (phase !== 'player') return;
  await dealerPlay();
}

async function doubleDown() {
  if (phase !== 'player' || playerCards.length !== 2 || bankroll < wager) return;
  bankroll -= wager;
  wager *= 2;
  saveBankroll(bankroll);
  updateMoney(true);
  setPhase('busy');
  setStatus('Double down. One card coming.');
  const card = drawCard();
  playerCards.push(card);
  await dealTo(el.playerCards, card);
  updateScores();
  if (handValue(playerCards).total > 21) {
    revealDealerHole();
    await sleep(REDUCED_MOTION ? 60 : 320);
    await settleCurrentHand();
    return;
  }
  await dealerPlay();
}

function resetBankroll() {
  if (phase === 'player' || phase === 'dealer' || phase === 'dealing') return;
  bankroll = 1000;
  saveBankroll(bankroll);
  updateMoney(true);
  updateButtons();
  setStatus('Play bankroll reset to $1,000.');
}

el.deal.addEventListener('click', () => {
  audio.ensure();
  audio.click();
  startHand();
});
el.hit.addEventListener('click', () => {
  audio.click();
  hit();
});
el.stand.addEventListener('click', () => {
  audio.click();
  stand();
});
el.double.addEventListener('click', () => {
  audio.click();
  doubleDown();
});
el.reset.addEventListener('click', () => {
  audio.click();
  resetBankroll();
});
el.chipRow.addEventListener('click', (event) => {
  const button = event.target.closest('.chip-btn');
  if (!button || button.disabled) return;
  selectedBet = Number(button.dataset.bet);
  audio.chip();
  updateMoney();
  updateButtons();
  setStatus(`Bet set to ${formatMoney(selectedBet)}. Deal when ready.`);
});
el.sound.addEventListener('click', () => {
  soundOn = !soundOn;
  audio.setEnabled(soundOn);
  el.sound.setAttribute('aria-pressed', String(soundOn));
  el.sound.classList.toggle('muted', !soundOn);
  el.sound.textContent = soundOn ? 'Sound' : 'Muted';
});

window.addEventListener('keydown', (event) => {
  if (event.target.closest('button')) return;
  if (event.key.toLowerCase() === 'h' && phase === 'player') hit();
  if (event.key.toLowerCase() === 's' && phase === 'player') stand();
  if (event.key.toLowerCase() === 'd' && phase === 'player') doubleDown();
  if (event.key === ' ' && (phase === 'idle' || phase === 'done')) {
    event.preventDefault();
    startHand();
  }
});

updateMoney();
setPhase('idle');
setStatus('Place your bet and deal.');
