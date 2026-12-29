import { describe, it, expect } from 'vitest'
import { spotSignature, criteriaFromSignature, findSimilar, summarizeSpots, actionShare, matchesCriteria, resultGroup, EMPTY_SPOT } from './spots.js'

const c = (rank, suit) => ({ rank, suit })
const FLOP_DRY = [c('K', 's'), c('7', 'd'), c('2', 'c')]
const FLOP_WET = [c('9', 'h'), c('8', 'h'), c('7', 'd')]

function hand(over = {}) {
  return {
    id: 'h', timestamp: '2026-11-01T20:00:00Z', position: 'BTN', villainPositions: ['BB'], result: 'won',
    boardCards: { flop: FLOP_DRY },
    streetActions: {
      preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }],
      flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 5 }, { actor: 'BB', type: 'fold' }],
      turn: [], river: [],
    },
    ...over,
  }
}

describe('spotSignature', () => {
  it('describes a single-raised heads-up c-bet spot', () => {
    const s = spotSignature(hand(), 'flop')
    expect(s).toMatchObject({ position: 'BTN', players: 'headsup', potType: 'srp', role: 'aggressor', texture: 'dry', highCard: 'broadway', facing: 'open', action: 'bet', result: 'won' })
  })
  it('knows when hero faced a bet', () => {
    const h = hand({ position: 'BB', villainPositions: ['BTN'], streetActions: { preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }], flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 5 }, { actor: 'BB', type: 'call' }], turn: [], river: [] } })
    expect(spotSignature(h, 'flop')).toMatchObject({ role: 'caller', facing: 'open', action: 'check' })
    const h2 = hand({ position: 'BB', villainPositions: ['BTN'], streetActions: { preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }], flop: [{ actor: 'BTN', type: 'bet', size: 5 }, { actor: 'BB', type: 'raise', size: 15 }], turn: [], river: [] } })
    expect(spotSignature(h2, 'flop')).toMatchObject({ facing: 'facing', action: 'raise' })
  })
  it('classifies pot types by preflop raise count', () => {
    const mk = (n) => hand({ streetActions: { preflop: Array.from({ length: n }, (_, i) => ({ actor: i % 2 ? 'BB' : 'BTN', type: 'raise', size: 6 * (i + 1) })).concat([{ actor: n % 2 ? 'BB' : 'BTN', type: 'call' }]), flop: [{ actor: 'BB', type: 'check' }], turn: [], river: [] } })
    expect(spotSignature(mk(0), 'flop').potType).toBe('limped')
    expect(spotSignature(mk(1), 'flop').potType).toBe('srp')
    expect(spotSignature(mk(2), 'flop').potType).toBe('3bet')
    expect(spotSignature(mk(3), 'flop').potType).toBe('4bet')
  })
  it('counts multiway by players still in at the start of the street', () => {
    const h = hand({ villainPositions: ['BB', 'SB'], streetActions: { preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'SB', type: 'call' }, { actor: 'BB', type: 'call' }], flop: [{ actor: 'SB', type: 'check' }], turn: [], river: [] } })
    expect(spotSignature(h, 'flop')).toMatchObject({ players: 'multiway', playerCount: 3 })
  })
  it('drops players who folded on an earlier street', () => {
    const h = hand({ villainPositions: ['BB', 'SB'], streetActions: { preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'SB', type: 'call' }, { actor: 'BB', type: 'call' }], flop: [{ actor: 'SB', type: 'fold' }, { actor: 'BB', type: 'check' }], turn: [{ actor: 'BB', type: 'check' }], river: [] } })
    expect(spotSignature(h, 'flop').players).toBe('multiway')
    expect(spotSignature(h, 'turn').players).toBe('headsup')
  })
  it('is null when the street was not reached or hero already folded', () => {
    expect(spotSignature(hand({ boardCards: {}, streetActions: { preflop: [{ actor: 'BTN', type: 'fold' }], flop: [], turn: [], river: [] } }), 'flop')).toBeNull()
    const folded = hand({ streetActions: { preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }], flop: [{ actor: 'BB', type: 'bet', size: 5 }, { actor: 'BTN', type: 'fold' }], turn: [{ actor: 'BB', type: 'bet', size: 9 }], river: [] } })
    expect(spotSignature(folded, 'turn')).toBeNull()
  })
  it('treats an all-in as the bet or raise it was', () => {
    const h = hand({ streetActions: { preflop: [{ actor: 'BTN', type: 'allin', size: 100 }, { actor: 'BB', type: 'call' }], flop: [], turn: [], river: [] } })
    expect(spotSignature(h, 'flop').potType).toBe('srp')
  })
  it('buckets board texture and high card', () => {
    expect(spotSignature(hand({ boardCards: { flop: FLOP_WET } }), 'flop')).toMatchObject({ texture: 'wet', highCard: 'low' })
    expect(spotSignature(hand({ boardCards: { flop: [c('A', 's'), c('A', 'd'), c('4', 'c')] } }), 'flop')).toMatchObject({ texture: 'paired', highCard: 'ace' })
  })
  it('preflop has no board features', () => {
    expect(spotSignature(hand(), 'preflop')).toMatchObject({ texture: null, highCard: null, action: 'raise', facing: 'open' })
  })
})

describe('findSimilar and summaries', () => {
  const pool = [
    hand({ id: 'a', timestamp: '2026-11-03T20:00:00Z' }),
    hand({ id: 'b', timestamp: '2026-11-02T20:00:00Z', result: 'lost', streetActions: { preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }], flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }], turn: [], river: [] } }),
    hand({ id: 'c', boardCards: { flop: FLOP_WET } }),
    hand({ id: 'd', position: 'CO', villainPositions: ['BB'], streetActions: { preflop: [{ actor: 'CO', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }], flop: [{ actor: 'BB', type: 'check' }, { actor: 'CO', type: 'bet', size: 5 }], turn: [], river: [] } }),
  ]
  const crit = { ...EMPTY_SPOT, street: 'flop', potType: 'srp', players: 'headsup', texture: 'dry', facing: 'open' }

  it('matches on the chosen criteria only', () => {
    expect(findSimilar(pool, crit).map(m => m.hand.id)).toEqual(['a', 'b', 'd'])
    expect(findSimilar(pool, { ...crit, position: 'BTN' }).map(m => m.hand.id)).toEqual(['a', 'b'])
    expect(findSimilar(pool, { ...crit, texture: 'any' }).map(m => m.hand.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('excludes the hand being studied', () => {
    expect(findSimilar(pool, crit, { excludeId: 'a' }).map(m => m.hand.id)).toEqual(['b', 'd'])
  })
  it('summarises actions and results', () => {
    const s = summarizeSpots(findSimilar(pool, crit))
    expect(s).toMatchObject({ n: 3, acted: 3, lowSample: true })
    expect(s.actions).toMatchObject({ bet: 2, check: 1 })
    expect(s.results).toMatchObject({ won: 2, lost: 1 })
    expect(actionShare(s, 'bet')).toBeCloseTo(2 / 3)
    expect(actionShare(summarizeSpots([]), 'bet')).toBeNull()
  })
  it('prefills criteria from a signature without seat or role', () => {
    const crit2 = criteriaFromSignature(spotSignature(pool[0], 'flop'))
    expect(crit2).toMatchObject({ street: 'flop', potType: 'srp', players: 'headsup', texture: 'dry', facing: 'open', position: 'any', role: 'any' })
    expect(matchesCriteria(spotSignature(pool[0], 'flop'), crit2)).toBe(true)
  })
  it('groups results', () => {
    expect(resultGroup('bluff-success')).toBe('won')
    expect(resultGroup('bluff-fail')).toBe('lost')
    expect(resultGroup('folded')).toBe('folded')
  })
})
