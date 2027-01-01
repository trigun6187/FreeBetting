import { cardLabel, rankValue } from './cards.js';

const RANK_LABELS = {
  14: 'Aces', 13: 'Kings', 12: 'Queens', 11: 'Jacks', 10: 'Tens',
  9: 'Nines', 8: 'Eights', 7: 'Sevens', 6: 'Sixes', 5: 'Fives', 4: 'Fours', 3: 'Threes', 2: 'Twos',
};

function rankLabel(value) {
  return RANK_LABELS[value] || `${value}s`;
}

export const HAND_NAMES = [
  'High card',
  'Pair',
  'Two pair',
  'Three of a kind',
  'Straight',
  'Flush',
  'Full house',
  'Four of a kind',
  'Straight flush',
];

function scoreSort(a, b) {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function compareScores(a, b) {
  return scoreSort(a, b);
}

function evaluate5(cards) {
  const ranks = cards.map((card) => rankValue(card.rank)).sort((a, b) => b - a);
  const suits = cards.map((card) => card.suit);
  const flush = suits.every((suit) => suit === suits[0]);
  const counts = new Map();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => (b[1] - a[1]) || (b[0] - a[0]));
  const unique = [...counts.keys()].sort((a, b) => b - a);

  let straightHigh = 0;
  if (unique.length === 5) {
    if (unique[0] - unique[4] === 4) straightHigh = unique[0];
    else if (unique[0] === 14 && unique[1] === 5 && unique[2] === 4 && unique[3] === 3 && unique[4] === 2) straightHigh = 5;
  }

  if (flush && straightHigh) {
    return {
      rank: 8,
      name: straightHigh === 14 ? 'Royal flush' : 'Straight flush',
      label: straightHigh === 14 ? 'Royal flush' : `Straight flush, ${rankLabel(straightHigh)} high`,
      score: [8, straightHigh],
      cards,
    };
  }
  if (groups[0][1] === 4) {
    const quad = groups[0][0];
    const kicker = groups[1][0];
    return { rank: 7, name: 'Four of a kind', label: `Four of a kind, ${rankLabel(quad)}`, score: [7, quad, kicker], cards };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { rank: 6, name: 'Full house', label: `Full house, ${rankLabel(groups[0][0])} full of ${rankLabel(groups[1][0])}`, score: [6, groups[0][0], groups[1][0]], cards };
  }
  if (flush) {
    return { rank: 5, name: 'Flush', label: `Flush, ${rankLabel(ranks[0])} high`, score: [5, ...ranks], cards };
  }
  if (straightHigh) {
    return { rank: 4, name: 'Straight', label: `Straight, ${rankLabel(straightHigh)} high`, score: [4, straightHigh], cards };
  }
  if (groups[0][1] === 3) {
    const trips = groups[0][0];
    const kickers = groups.slice(1).map((group) => group[0]).sort((a, b) => b - a);
    return { rank: 3, name: 'Three of a kind', label: `Three of a kind, ${rankLabel(trips)}`, score: [3, trips, ...kickers], cards };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const pairs = [groups[0][0], groups[1][0]].sort((a, b) => b - a);
    const kicker = groups[2][0];
    return { rank: 2, name: 'Two pair', label: `Two pair, ${rankLabel(pairs[0])} and ${rankLabel(pairs[1])}`, score: [2, pairs[0], pairs[1], kicker], cards };
  }
  if (groups[0][1] === 2) {
    const pair = groups[0][0];
    const kickers = groups.slice(1).map((group) => group[0]).sort((a, b) => b - a);
    return { rank: 1, name: 'Pair', label: `Pair of ${rankLabel(pair)}`, score: [1, pair, ...kickers], cards };
  }
  return { rank: 0, name: 'High card', label: `High card, ${rankLabel(ranks[0])}`, score: [0, ...ranks], cards };
}

function combinations(cards, choose) {
  const result = [];
  const current = [];
  function walk(start) {
    if (current.length === choose) {
      result.push([...current]);
      return;
    }
    for (let i = start; i <= cards.length - (choose - current.length); i += 1) {
      current.push(cards[i]);
      walk(i + 1);
      current.pop();
    }
  }
  walk(0);
  return result;
}

export function evaluateHand(cards) {
  if (!cards || cards.length < 5) throw new Error('evaluateHand needs at least five cards');
  if (cards.length === 5) return evaluate5(cards);
  let best = null;
  for (const combo of combinations(cards, 5)) {
    const hand = evaluate5(combo);
    if (!best || compareScores(hand.score, best.score) > 0) best = hand;
  }
  return best;
}

export function compareHands(cardsA, cardsB) {
  return compareScores(evaluateHand(cardsA).score, evaluateHand(cardsB).score);
}

export function preflopStrength(hole) {
  if (!hole || hole.length !== 2) return 0.3;
  const [a, b] = hole.map((card) => rankValue(card.rank)).sort((x, y) => y - x);
  const pair = a === b;
  const suited = hole[0].suit === hole[1].suit;
  const gap = a - b;
  let strength = 0.2;
  if (pair) strength = a >= 12 ? 0.92 : a >= 9 ? 0.72 : a >= 6 ? 0.56 : 0.4;
  else {
    strength = (a + b) / 40;
    if (suited) strength += 0.06;
    if (gap === 1) strength += 0.07;
    else if (gap === 2) strength += 0.03;
    if (a === 14 && b >= 10) strength += 0.12;
    if (a < 9) strength -= 0.05;
  }
  return Math.max(0, Math.min(1, strength));
}

export function postflopStrength(hole, board) {
  if (!board || board.length < 3) return preflopStrength(hole);
  const hand = evaluateHand([...hole, ...board]);
  const rankScore = hand.rank / 8;
  const highScore = (hand.score[1] || 0) / 14;
  return Math.min(1, 0.18 + rankScore * 0.78 + highScore * 0.12);
}

function straightDrawType(cards) {
  const seen = new Set(cards.map((card) => rankValue(card.rank)));
  const missing = new Set();
  for (let high = 5; high <= 14; high += 1) {
    const ranks = high === 5 ? [14, 2, 3, 4, 5] : [high, high - 1, high - 2, high - 3, high - 4];
    if (ranks.every((rank) => seen.has(rank))) return null;
    if (ranks.filter((rank) => seen.has(rank)).length === 4) {
      const missingRank = ranks.find((rank) => !seen.has(rank));
      if (missingRank) missing.add(missingRank);
    }
  }
  if (missing.size >= 2) return 'open-ended straight draw';
  if (missing.size === 1) return 'straight draw';
  return null;
}

export function findDraws(hole, board) {
  if (!hole || hole.length !== 2 || !board || board.length < 3 || board.length >= 5) return [];
  const cards = [...hole, ...board];
  const draws = [];
  const suitCounts = new Map();
  for (const card of cards) suitCounts.set(card.suit, (suitCounts.get(card.suit) || 0) + 1);
  if ([...suitCounts.values()].some((count) => count === 4)) draws.push('flush draw');
  const hand = evaluateHand(cards);
  if (hand.rank < 4) {
    const straight = straightDrawType(cards);
    if (straight) draws.push(straight);
  }
  return draws;
}

export function analyzeHand(hole, board = []) {
  if (!hole || hole.length !== 2) {
    return { tier: 'idle', title: 'Waiting for a hand.', text: 'Deal a hand and I will read your cards. I only use your cards and the board.' };
  }

  if (!board || board.length < 3) {
    const strength = preflopStrength(hole);
    const ordered = [...hole].sort((a, b) => rankValue(b.rank) - rankValue(a.rank));
    const high = rankValue(ordered[0].rank);
    const pair = high === rankValue(ordered[1].rank);
    const suited = ordered[0].suit === ordered[1].suit;
    const title = pair
      ? `Pocket ${rankLabel(high)}`
      : `${cardLabel(ordered[0])} ${cardLabel(ordered[1])} ${suited ? 'suited' : 'offsuit'}`;
    if (strength >= 0.75) return { tier: 'premium', title, text: 'Premium. Raise it and be willing to play a big pot.' };
    if (strength >= 0.55) return { tier: 'strong', title, text: 'Strong. Worth raising or calling a raise.' };
    if (strength >= 0.4) return { tier: 'playable', title, text: 'Playable. See a cheap flop, but do not overpay.' };
    return { tier: 'weak', title, text: 'Weak. Fold if it costs much to see the flop.' };
  }

  const hand = evaluateHand([...hole, ...board]);
  const draws = findDraws(hole, board);
  const drawText = draws.length ? ` Also ${draws.join(' and ')}.` : '';
  if (hand.rank >= 2 || (hand.rank === 1 && draws.length)) {
    return { tier: 'strong', title: hand.label || hand.name, text: `Strong made hand. Build the pot.${drawText}` };
  }
  if (hand.rank === 1) {
    return { tier: 'good', title: hand.label || hand.name, text: `You have a pair. Good, but not unbeatable.${drawText}` };
  }
  if (draws.length) {
    return { tier: 'draw', title: hand.label || hand.name, text: `Not there yet. Call cheaply and fold to big bets.${drawText}` };
  }
  return { tier: 'weak', title: hand.label || hand.name, text: 'Nothing strong yet. Check or fold if it costs much.' };
}
