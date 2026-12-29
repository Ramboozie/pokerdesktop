// Shared context for the Analysis tab: which logged hand is loaded, and at
// which street. The contract is URL search params (?hand=<id>&street=<street>)
// so entry points (replayer, hand detail) can deep-link into the tools and
// the tools stay usable standalone.

import { cardInt } from './cards.js'

export const ANALYSIS_STREETS = ['preflop', 'flop', 'turn', 'river']

// Board cards (integer encoded) visible at the start of a street, taken from
// the hand's recorded board. Missing cards are simply skipped.
export function boardAtStreet(hand, street) {
  const bc = hand?.boardCards || {}
  const order = ['flop', 'turn', 'river']
  const upto = street === 'preflop' ? -1 : order.indexOf(street)
  if (upto < 0) return []
  const out = []
  for (let i = 0; i <= upto; i++) {
    for (const c of bc[order[i]] || []) {
      try { out.push(cardInt(c)) } catch { /* skip malformed */ }
    }
  }
  return out
}

export function heroCardsOf(hand) {
  try {
    return (hand?.heroCards || []).map(cardInt)
  } catch {
    return []
  }
}

// Exactly one known villain hand -> its cards, otherwise null (multiway or
// unknown villain cards stay a range decision for the user).
export function singleVillainCards(hand) {
  const vh = hand?.villainHands || {}
  const entries = Object.entries(vh).filter(([, cards]) => Array.isArray(cards) && cards.length === 2)
  try {
    if (entries.length === 1) return { seat: entries[0][0], cards: entries[0][1].map(cardInt) }
    if (!entries.length && Array.isArray(hand?.villainCards) && hand.villainCards.length === 2 && (hand?.villainPositions || []).length === 1) {
      return { seat: hand.villainPositions[0], cards: hand.villainCards.map(cardInt) }
    }
  } catch { /* malformed cards */ }
  return null
}

export function handSummaryLine(hand) {
  if (!hand) return ''
  const date = hand.timestamp ? new Date(hand.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''
  const cards = (hand.heroCards || []).map((c) => `${c.rank}${c.suit}`).join(' ')
  const result = hand.result ? ` · ${hand.result}` : ''
  return `${date} · ${hand.position || '?'} · ${cards}${result}`
}
