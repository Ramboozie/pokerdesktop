import { describe, it, expect } from 'vitest'
import { computeEquity, exactEquity, computeEquityMulti } from './equity.js'
import { cardInt } from './cards.js'
import { parseRange, expandKeys } from './rangeParser.js'

const combo = (s) => s.split(' ').map(cardInt)
const range = (t, dead = []) => expandKeys(parseRange(t), dead)

describe('computeEquity', () => {
  it('AA vs KK preflop is about 81%', () => {
    const r = computeEquity({
      heroCombos: [combo('Ah Ac')],
      villainCombos: [combo('Kh Kc')],
      iterations: 30000,
    })
    expect(r.equity).toBeGreaterThan(0.78)
    expect(r.equity).toBeLessThan(0.85)
  })

  it('AKs vs QQ preflop is a slight underdog (~46%)', () => {
    const r = computeEquity({
      heroCombos: [combo('As Ks')],
      villainCombos: [combo('Qh Qc')],
      iterations: 30000,
    })
    expect(r.equity).toBeGreaterThan(0.42)
    expect(r.equity).toBeLessThan(0.50)
  })

  it('flush draw vs a set on the flop is about 26%', () => {
    // hero AsQs, villain KhKd (a set) on Ks 7s 2d
    const r = computeEquity({
      heroCombos: [combo('As Qs')],
      villainCombos: [combo('Kh Kd')],
      board: ['Ks', '7s', '2d'].map(cardInt),
      iterations: 30000,
    })
    expect(r.equity).toBeGreaterThan(0.20)
    expect(r.equity).toBeLessThan(0.32)
  })

  it('flush draw + overcard vs top pair on the flop is a slight dog', () => {
    // hero AsQs vs villain KdQh (top pair) on Ks 7s 2d
    const r = computeEquity({
      heroCombos: [combo('As Qs')],
      villainCombos: [combo('Kd Qh')],
      board: ['Ks', '7s', '2d'].map(cardInt),
      iterations: 30000,
    })
    expect(r.equity).toBeGreaterThan(0.38)
    expect(r.equity).toBeLessThan(0.50)
  })

  it('range vs range: AA vs random-ish top range crushes', () => {
    const dead = []
    const r = computeEquity({
      heroCombos: range('AA', dead),
      villainCombos: range('TT+,AJs+,KQo', dead),
      iterations: 20000,
    })
    expect(r.equity).toBeGreaterThan(0.75)
  })

  it('is deterministic for a fixed seed', () => {
    const args = {
      heroCombos: [combo('Ah Ac')],
      villainCombos: [combo('Kh Kc')],
      iterations: 5000,
    }
    const a = computeEquity(args)
    const b = computeEquity(args)
    expect(a.equity).toBe(b.equity)
  })

  it('ties happen for identical boards playing', () => {
    // both have AK on a royal-flush board: always tie
    const board = ['As', 'Ks', 'Qs', 'Js', 'Ts'].map(cardInt)
    const r = computeEquity({
      heroCombos: [combo('Ah Kd')],
      villainCombos: [combo('Ad Kh')],
      board,
      iterations: 2000,
    })
    expect(r.tie).toBe(1)
  })
})

describe('exactEquity', () => {
  it('enumerates the river exactly', () => {
    // hero has the nuts on the river: exact 100%
    const board = ['As', 'Ks', 'Qs', 'Js', '2d'].map(cardInt)
    const r = exactEquity(combo('Ts 9s'), range('AA,KK,QQ', board), board)
    expect(r.exact).toBe(true)
    expect(r.equity).toBe(1)
  })

  it('returns null preflop (too big)', () => {
    expect(exactEquity(combo('Ah Ac'), range('KK'), [])).toBeNull()
  })

  it('turn enumeration roughly matches monte carlo', () => {
    const board = ['Ks', '7s', '2d', '3c'].map(cardInt)
    const exact = exactEquity(combo('As Qs'), [combo('Kh Kd')], board)
    const mc = computeEquity({
      heroCombos: [combo('As Qs')],
      villainCombos: [combo('Kh Kd')],
      board,
      iterations: 20000,
    })
    expect(Math.abs(exact.equity - mc.equity)).toBeLessThan(0.03)
  })
})

describe('computeEquityMulti', () => {
  it('three identical ranges split equity evenly', () => {
    const r = computeEquityMulti({
      players: [
        { combos: range('22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,AJo+,KQo') },
        { combos: range('22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,AJo+,KQo') },
        { combos: range('22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,AJo+,KQo') },
      ],
      iterations: 15000,
    })
    for (const p of r.players) {
      expect(p.equity).toBeGreaterThan(0.29)
      expect(p.equity).toBeLessThan(0.37)
    }
    const total = r.players.reduce((a, p) => a + p.equity, 0)
    expect(total).toBeGreaterThan(0.98)
    expect(total).toBeLessThan(1.02)
  })

  it('AA vs KK vs QQ preflop: AA strong favorite but worse than heads-up', () => {
    const r = computeEquityMulti({
      players: [
        { combos: [combo('Ah Ac')] },
        { combos: [combo('Kh Kc')] },
        { combos: [combo('Qh Qc')] },
      ],
      iterations: 20000,
    })
    expect(r.players[0].equity).toBeGreaterThan(0.58)
    expect(r.players[0].equity).toBeLessThan(0.72)
    // each of KK/QQ should be well below AA
    expect(r.players[1].equity).toBeLessThan(r.players[0].equity)
    expect(r.players[2].equity).toBeLessThan(r.players[0].equity)
  })

  it('two-player multiway matches the heads-up calculator', () => {
    const multi = computeEquityMulti({
      players: [{ combos: [combo('Ah Ac')] }, { combos: [combo('Kh Kc')] }],
      iterations: 15000,
    })
    expect(multi.players[0].equity).toBeGreaterThan(0.78)
    expect(multi.players[0].equity).toBeLessThan(0.85)
  })
})
