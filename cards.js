export const SUITS = [
  { key: 's', symbol: '♠', name: 'Spades', red: false },
  { key: 'h', symbol: '♥', name: 'Hearts', red: true },
  { key: 'd', symbol: '♦', name: 'Diamonds', red: true },
  { key: 'c', symbol: '♣', name: 'Clubs', red: false },
];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT_BY_KEY = Object.fromEntries(SUITS.map((suit) => [suit.key, suit]));

export function createDeck(deckCount = 1) {
  const cards = [];
  for (let d = 0; d < deckCount; d += 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) cards.push({ rank, suit: suit.key, deck: d });
    }
  }
  return cards;
}

export function shuffle(cards, rng = Math.random) {
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function rankValue(rank) {
  if (rank === 'A') return 14;
  if (rank === 'K') return 13;
  if (rank === 'Q') return 12;
  if (rank === 'J') return 11;
  return Number(rank);
}

export function cardLabel(card) {
  return `${card.rank}${SUIT_BY_KEY[card.suit].symbol}`;
}

export function makeCard(card, options = {}) {
  const suit = SUIT_BY_KEY[card.suit];
  const el = document.createElement('div');
  el.className = 'playing-card';
  if (suit.red) el.classList.add('red');
  if (options.small) el.classList.add('small');
  if (options.faceDown) {
    el.classList.add('face-down');
    el.innerHTML = '<span class="pc-back-mark">FB</span><span class="pc-back-line"></span>';
  } else {
    el.innerHTML = `
      <span class="pc-corner pc-tl"><b>${card.rank}</b><i>${suit.symbol}</i></span>
      <span class="pc-center"><b>${card.rank}</b><i>${suit.symbol}</i></span>
      <span class="pc-corner pc-br"><b>${card.rank}</b><i>${suit.symbol}</i></span>
    `;
  }
  el.dataset.rank = card.rank;
  el.dataset.suit = card.suit;
  el.setAttribute('aria-label', options.faceDown ? 'Face down card' : `${card.rank} of ${suit.name}`);
  return el;
}
