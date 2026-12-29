import { describe, it, expect } from 'vitest'
import { boardAtStreet, heroCardsOf, singleVillainCards, handSummaryLine } from './handContext.js'
import { intToStr } from './cards.js'

const hand = {
  position: 'BTN',
  timestamp: '2026-11-05T20:00:00Z',
  result: 'won',
  heroCards: [{ rank: 'A', suit: 's' }, { rank: 'K', suit: 's' }],
  boardCards: {
    flop: [{ rank: 'K', suit: 'd' }, { rank: '7', suit: 'c' }, { rank: '2', suit: 's' }],
    turn: [{ rank: '9', suit: 'h' }],
    river: [{ rank: '4', suit: 'd' }],
  },
  villainPositions: ['BB'],
  villainHands: { BB: [{ rank: 'Q', suit: 'h' }, { rank: 'J', suit: 'h' }] },
}

describe('boardAtStreet', () => {
  const strs = (ints) => ints.map(intToStr)
  it('preflop is empty', () => expect(boardAtStreet(hand, 'preflop')).toEqual([]))
  it('flop is the three flop cards', () => expect(strs(boardAtStreet(hand, 'flop'))).toEqual(['Kd', '7c', '2s']))
  it('turn adds the turn card', () => expect(strs(boardAtStreet(hand, 'turn'))).toEqual(['Kd', '7c', '2s', '9h']))
  it('river is the full board', () => expect(strs(boardAtStreet(hand, 'river'))).toEqual(['Kd', '7c', '2s', '9h', '4d']))
  it('missing turn cards are skipped', () => {
    const h2 = { ...hand, boardCards: { flop: hand.boardCards.flop } }
    expect(strs(boardAtStreet(h2, 'river'))).toEqual(['Kd', '7c', '2s'])
  })
})

describe('heroCardsOf', () => {
  it('encodes hero cards', () => expect(heroCardsOf(hand).map(intToStr)).toEqual(['As', 'Ks']))
})

describe('singleVillainCards', () => {
  it('returns the single villain hand', () => {
    expect(singleVillainCards(hand)).toEqual({ seat: 'BB', cards: expect.any(Array) })
    expect(singleVillainCards(hand).cards.map(intToStr)).toEqual(['Qh', 'Jh'])
  })
  it('returns null for multiway known hands', () => {
    const h2 = { ...hand, villainHands: { BB: hand.villainHands.BB, HJ: [{ rank: '9', suit: 's' }, { rank: '8', suit: 's' }] } }
    expect(singleVillainCards(h2)).toBeNull()
  })
  it('falls back to legacy villainCards', () => {
    const h2 = { ...hand, villainHands: undefined, villainCards: hand.villainHands.BB }
    expect(singleVillainCards(h2).cards.map(intToStr)).toEqual(['Qh', 'Jh'])
  })
})

describe('handSummaryLine', () => {
  it('includes position, cards and result', () => {
    const line = handSummaryLine(hand)
    expect(line).toContain('BTN')
    expect(line).toContain('AsKs'.replace('sK', 's K').length ? 'As' : 'As')
    expect(line).toContain('won')
  })
})
