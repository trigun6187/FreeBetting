import assert from 'node:assert/strict';
import { createDeck, shuffle, rankValue } from '../cards.js';
import { handValue, isBlackjack, dealerShouldHit, settleHand } from '../blackjack-engine.js';
import { evaluateHand, compareScores, compareHands, analyzeHand, findDraws } from '../poker-engine.js';

const card = (rank, suit) => ({ rank, suit });
const deck = createDeck(2);
assert.equal(deck.length, 104);
assert.equal(rankValue('A'), 14);
assert.equal(rankValue('K'), 13);
assert.equal(rankValue('2'), 2);

// Blackjack values
assert.deepEqual(handValue([card('A', 's'), card('K', 'h')]), { total: 21, soft: true });
assert.deepEqual(handValue([card('A', 's'), card('A', 'h'), card('9', 'd')]), { total: 21, soft: true });
assert.deepEqual(handValue([card('K', 's'), card('Q', 'h'), card('5', 'd')]), { total: 25, soft: false });
assert.equal(isBlackjack([card('A', 's'), card('K', 'h')]), true);
assert.equal(isBlackjack([card('7', 's'), card('7', 'h'), card('7', 'd')]), false);
assert.equal(dealerShouldHit([card('K', 's'), card('6', 'h')]), true);
assert.equal(dealerShouldHit([card('K', 's'), card('7', 'h')]), false);
assert.equal(dealerShouldHit([card('A', 's'), card('6', 'h')]), false);

// Blackjack settlement
let s = settleHand(10, [card('A', 's'), card('K', 'h')], [card('9', 's'), card('8', 'h')]);
assert.equal(s.outcome, 'blackjack');
assert.equal(s.payout, 25);
assert.equal(s.net, 15);
s = settleHand(10, [card('10', 's'), card('8', 'h')], [card('9', 's'), card('8', 'h'), card('6', 'c')]);
assert.equal(s.outcome, 'dealer-bust');
assert.equal(s.payout, 20);
s = settleHand(10, [card('10', 's'), card('8', 'h')], [card('9', 's'), card('9', 'h')]);
assert.equal(s.outcome, 'push');
assert.equal(s.payout, 10);
s = settleHand(10, [card('10', 's'), card('7', 'h'), card('5', 'd')], [card('9', 's'), card('8', 'h')]);
assert.equal(s.outcome, 'bust');
assert.equal(s.payout, 0);

// Poker hand rankings
const flush = evaluateHand([card('A', 'h'), card('K', 'h'), card('9', 'h'), card('5', 'h'), card('2', 'h')]);
assert.equal(flush.rank, 5);
assert.equal(flush.name, 'Flush');
const straight = evaluateHand([card('9', 's'), card('8', 'h'), card('7', 'd'), card('6', 'c'), card('5', 's')]);
assert.equal(straight.name, 'Straight');
const wheel = evaluateHand([card('A', 's'), card('2', 'h'), card('3', 'd'), card('4', 'c'), card('5', 's')]);
assert.equal(wheel.name, 'Straight');
assert.equal(wheel.score[1], 5);
const full = evaluateHand([card('K', 's'), card('K', 'h'), card('K', 'd'), card('4', 'c'), card('4', 's')]);
assert.equal(full.name, 'Full house');
const quads = evaluateHand([card('Q', 's'), card('Q', 'h'), card('Q', 'd'), card('Q', 'c'), card('2', 's')]);
assert.equal(quads.name, 'Four of a kind');
const royal = evaluateHand([card('A', 's'), card('K', 's'), card('Q', 's'), card('J', 's'), card('10', 's')]);
assert.equal(royal.name, 'Royal flush');
const twoPair = evaluateHand([card('J', 's'), card('J', 'h'), card('8', 'd'), card('8', 'c'), card('3', 's')]);
assert.equal(twoPair.name, 'Two pair');
const pair = evaluateHand([card('7', 's'), card('7', 'h'), card('A', 'd'), card('K', 'c'), card('3', 's')]);
assert.equal(pair.name, 'Pair');

// Best five of seven
const seven = evaluateHand([
  card('A', 's'), card('K', 's'), card('Q', 's'), card('J', 's'), card('10', 's'),
  card('2', 'h'), card('3', 'd'),
]);
assert.equal(seven.name, 'Royal flush');
assert.ok(compareScores(royal.score, flush.score) > 0);
assert.ok(compareHands(
  [card('A', 's'), card('A', 'h'), card('A', 'd'), card('K', 'c'), card('2', 's')],
  [card('K', 's'), card('K', 'h'), card('K', 'd'), card('A', 'c'), card('2', 's')],
) > 0);

// Hand coach
const coachAA = analyzeHand([card('A', 's'), card('A', 'h')], []);
assert.equal(coachAA.tier, 'premium');
assert.equal(coachAA.title, 'Pocket Aces');
const coachWeak = analyzeHand([card('7', 's'), card('2', 'h')], []);
assert.equal(coachWeak.tier, 'weak');
assert.match(coachWeak.title, /7♠ 2♥ offsuit/);

const coachPair = analyzeHand([card('A', 's'), card('K', 'h')], [card('A', 'd'), card('7', 'c'), card('2', 's')]);
assert.equal(coachPair.tier, 'good');
assert.equal(coachPair.title, 'Pair of Aces');

const coachFlushDraw = analyzeHand([card('A', 'h'), card('K', 'h')], [card('Q', 'h'), card('7', 'h'), card('2', 'c')]);
assert.equal(coachFlushDraw.tier, 'draw');
assert.deepEqual(findDraws([card('A', 'h'), card('K', 'h')], [card('Q', 'h'), card('7', 'h'), card('2', 'c')]), ['flush draw']);
assert.match(coachFlushDraw.text, /flush draw/);

const coachOpenEnded = analyzeHand([card('9', 's'), card('8', 'h')], [card('7', 'd'), card('6', 'c'), card('2', 's')]);
assert.equal(coachOpenEnded.tier, 'draw');
assert.deepEqual(findDraws([card('9', 's'), card('8', 'h')], [card('7', 'd'), card('6', 'c'), card('2', 's')]), ['open-ended straight draw']);

const coachGutshot = findDraws([card('9', 's'), card('8', 'h')], [card('7', 'd'), card('5', 'c'), card('2', 's')]);
assert.deepEqual(coachGutshot, ['straight draw']);

const coachCombined = analyzeHand([card('9', 'h'), card('8', 'h')], [card('7', 'h'), card('6', 'h'), card('2', 'c')]);
assert.equal(coachCombined.tier, 'draw');
assert.match(coachCombined.text, /flush draw/);
assert.match(coachCombined.text, /open-ended straight draw/);

const madeFlush = analyzeHand([card('A', 'h'), card('K', 'h')], [card('9', 'h'), card('7', 'h'), card('2', 'h')]);
assert.equal(madeFlush.tier, 'strong');
assert.equal(madeFlush.title, 'Flush, Aces high');
assert.deepEqual(findDraws([card('A', 'h'), card('K', 'h')], [card('9', 'h'), card('7', 'h'), card('2', 'h')]), []);

console.log('card game tests passed');
