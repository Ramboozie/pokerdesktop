import { describe, it, expect } from 'vitest'
import { handKey, openSpot, rangeStats, checkOpens } from './referenceCheck.js'
import { RANGE_SOURCES, FREQUENCY_BENCHMARKS, SEATS } from './referenceData.js'

const c = (rank, suit) => ({ rank, suit })
const hand = (position, cards, preflop, over = {}) => ({ id: position + cards.map(x => x.rank + x.suit).join(''), position, heroCards: cards, streetActions: { preflop, flop: [], turn: [], river: [] }, ...over })

describe('handKey', () => {
  it('names pairs, suited and offsuit hands high card first', () => {
    expect(handKey([c('K', 'h'), c('K', 'd')])).toBe('KK')
    expect(handKey([c('9', 'h'), c('A', 'h')])).toBe('A9s')
    expect(handKey([c('2', 'c'), c('7', 'd')])).toBe('72o')
  })
  it('is null without two valid cards', () => {
    expect(handKey([])).toBeNull()
    expect(handKey(undefined)).toBeNull()
    expect(handKey([c('A', 's')])).toBeNull()
  })
})

describe('openSpot', () => {
  const aks = [c('A', 's'), c('K', 's')]
  it('finds a raise first in after folds', () => {
    expect(openSpot(hand('CO', aks, [{ actor: 'UTG', type: 'fold' }, { actor: 'CO', type: 'raise', size: 15 }]))).toEqual({ seat: 'CO', key: 'AKs' })
  })
  it('is not an open when someone limped or raised first', () => {
    expect(openSpot(hand('CO', aks, [{ actor: 'UTG', type: 'call' }, { actor: 'CO', type: 'raise', size: 20 }]))).toBeNull()
    expect(openSpot(hand('CO', aks, [{ actor: 'UTG', type: 'raise', size: 15 }, { actor: 'CO', type: 'raise', size: 45 }]))).toBeNull()
  })
  it('is not an open when hero limps, folds, or sits in the big blind', () => {
    expect(openSpot(hand('CO', aks, [{ actor: 'CO', type: 'call' }]))).toBeNull()
    expect(openSpot(hand('CO', aks, [{ actor: 'CO', type: 'fold' }]))).toBeNull()
    expect(openSpot(hand('BB', aks, [{ actor: 'BB', type: 'raise', size: 15 }]))).toBeNull()
  })
  it('counts an all-in over the blinds as an open', () => {
    const h = hand('BTN', aks, [{ actor: 'BTN', type: 'allin', size: 200 }], { session: { stakes: '2/5' } })
    expect(openSpot(h)).toEqual({ seat: 'BTN', key: 'AKs' })
  })
  it('needs known hole cards', () => {
    expect(openSpot(hand('CO', [], [{ actor: 'CO', type: 'raise', size: 15 }]))).toBeNull()
  })
})

describe('checkOpens', () => {
  const utg = rangeStats(RANGE_SOURCES['preflopwizard-9max'].ranges.UTG).keys
  const open = (cards) => hand('UTG', cards, [{ actor: 'UTG', type: 'raise', size: 15 }])
  it('splits opens into inside and outside the range per seat', () => {
    const rows = checkOpens([open([c('A', 's'), c('K', 's')]), open([c('7', 'h'), c('2', 'd')]), open([c('Q', 'h'), c('Q', 'd')])], { UTG: utg })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ seat: 'UTG', opens: 3, inRange: 2 })
    expect(rows[0].out.map(o => o.key)).toEqual(['72o'])
  })
  it('ignores seats with no reference range', () => {
    expect(checkOpens([open([c('7', 'h'), c('2', 'd')])], { CO: utg })).toEqual([])
  })
})

describe('reference data', () => {
  const source = RANGE_SOURCES['preflopwizard-9max']
  it('every range parses and nests: later seats open at least what earlier seats open', () => {
    const order = ['UTG', 'MP', 'HJ', 'CO', 'BTN']
    for (let i = 1; i < order.length; i++) {
      const prev = rangeStats(source.ranges[order[i - 1]]).keys
      const cur = rangeStats(source.ranges[order[i]]).keys
      for (const k of prev) expect(cur.has(k), `${order[i]} should open ${k}`).toBe(true)
    }
  })
  it('stays within 6 points of the published open frequencies (the page shows each gap)', () => {
    for (const bench of FREQUENCY_BENCHMARKS) {
      for (const [seat, pct] of Object.entries(bench.pct)) {
        if (!source.ranges[seat]) continue
        const mine = rangeStats(source.ranges[seat]).pct
        expect(Math.abs(mine - pct), `${seat} vs ${bench.label}: ${mine.toFixed(1)} vs ${pct}`).toBeLessThan(6)
      }
    }
  })
  it('only names known seats', () => {
    for (const seat of Object.keys(source.ranges)) expect(SEATS).toContain(seat)
    for (const b of FREQUENCY_BENCHMARKS) for (const seat of Object.keys(b.pct)) expect(SEATS).toContain(seat)
  })
})
