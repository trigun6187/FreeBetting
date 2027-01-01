import { createDeck, shuffle } from './cards.js';

export const DEALER_STANDS_ON_SOFT_17 = true;

export function createShoe(deckCount = 6, rng = Math.random) {
  return shuffle(createDeck(deckCount), rng);
}

export function cardPoints(rank) {
  if (rank === 'A') return 11;
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return Number(rank);
}

export function handValue(cards) {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === 'A') {
      total += 11;
      aces += 1;
    } else {
      total += cardPoints(card.rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 && total <= 21 };
}

export function isBlackjack(cards) {
  return cards.length === 2 && handValue(cards).total === 21;
}

export function dealerShouldHit(cards) {
  const { total, soft } = handValue(cards);
  if (total < 17) return true;
  if (total === 17 && soft && !DEALER_STANDS_ON_SOFT_17) return true;
  return false;
}

// Wager is the full amount at risk. Payout includes the returned stake.
export function settleHand(wager, playerCards, dealerCards) {
  const player = handValue(playerCards).total;
  const dealer = handValue(dealerCards).total;
  const playerBJ = isBlackjack(playerCards);
  const dealerBJ = isBlackjack(dealerCards);

  if (player > 21) return { outcome: 'bust', payout: 0, net: -wager, player, dealer };
  if (playerBJ && dealerBJ) return { outcome: 'push', payout: wager, net: 0, player, dealer };
  if (playerBJ) return { outcome: 'blackjack', payout: wager * 2.5, net: wager * 1.5, player, dealer };
  if (dealerBJ) return { outcome: 'dealer-blackjack', payout: 0, net: -wager, player, dealer };
  if (dealer > 21) return { outcome: 'dealer-bust', payout: wager * 2, net: wager, player, dealer };
  if (player > dealer) return { outcome: 'win', payout: wager * 2, net: wager, player, dealer };
  if (player < dealer) return { outcome: 'lose', payout: 0, net: -wager, player, dealer };
  return { outcome: 'push', payout: wager, net: 0, player, dealer };
}
