import { describe, it, expect } from 'vitest'
import {
  statRows, decisionTable, applyHandFilters, activeHandFilterCount, EMPTY_HAND_FILTERS, aggregateBuckets,
} from './dashboardData.js'

const H = (id, sessionId, extra = {}) => ({ id, sessionId, position: 'BTN', streetActions: { preflop: [], flop: [], turn: [], river: [] }, boardCards: {}, result: 'won', ...extra })
const act = (streetActions) => ({ preflop: [], flop: [], turn: [], river: [], ...streetActions })

describe('statRows', () => {
  // Hero (pos) calls a raise: one 3-bet chance, not taken.
  const flat = (pos) => H('x' + Math.random(), 's', {
    position: pos, session: { stakes: '2/5' },
    streetActions: act({ preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: pos, type: 'call' }] }),
  })
  const threeBet = (pos) => H('y' + Math.random(), 's', {
    position: pos, session: { stakes: '2/5' },
    streetActions: act({ preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: pos, type: 'raise', size: 50 }] }),
  })

  it('has no VPIP or PFR: you only log hands you play, so they would always look huge', () => {
    const keys = statRows([flat('BTN')]).map(r => r.key)
    expect(keys).not.toContain('vpip')
    expect(keys).not.toContain('pfr')
    expect(keys).toEqual(['threeBet', 'foldToThreeBet', 'cbet', 'foldToCbet', 'delayed', 'donk', 'probe'])
  })
  it('each row has made / chances / pct', () => {
    const row = statRows([flat('BTN'), threeBet('BTN'), flat('BB')]).find(r => r.key === 'threeBet')
    expect(row).toMatchObject({ made: 1, opportunity: 3 })
    expect(row.pct).toBeCloseTo(33.33, 1)
  })
  it('stats with no chances are shown as empty, not hidden', () => {
    expect(statRows([flat('BTN')]).find(r => r.key === 'foldToCbet')).toMatchObject({ made: 0, opportunity: 0, pct: null, lowSample: false })
  })
  it('a stat is flagged low-sample under 10 chances and not at 10', () => {
    const row = n => statRows(Array.from({ length: n }, () => flat('BTN'))).find(r => r.key === 'threeBet')
    expect(row(9).lowSample).toBe(true)
    expect(row(10).lowSample).toBe(false)
  })
})

describe('decisionTable', () => {
  const hand = (streetActions) => H('d' + Math.random(), 's', { position: 'BB', session: { stakes: '2/5' }, streetActions: act(streetActions) })

  it('counts your actions by street and by whether you faced a bet', () => {
    const rows = decisionTable([
      hand({ flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 20 }, { actor: 'BB', type: 'fold' }] }),
      hand({ flop: [{ actor: 'BTN', type: 'bet', size: 20 }, { actor: 'BB', type: 'call' }] }),
      hand({ flop: [{ actor: 'BB', type: 'bet', size: 20 }, { actor: 'BTN', type: 'fold' }] }),
    ])
    const get = (street, context) => rows.find(r => r.street === street && r.context === context)
    expect(get('flop', 'open')).toMatchObject({ n: 2, counts: { check: 1, bet: 1 } })
    expect(get('flop', 'facing')).toMatchObject({ n: 2, counts: { fold: 1, call: 1 } })
  })
  it('lists only rows that exist, in street order', () => {
    const rows = decisionTable([hand({ river: [{ actor: 'BB', type: 'check' }] }), hand({ flop: [{ actor: 'BTN', type: 'bet', size: 5 }, { actor: 'BB', type: 'fold' }] })])
    expect(rows.map(r => `${r.street}:${r.context}`)).toEqual(['flop:facing', 'river:open'])
  })
  it('flags small rows', () => {
    expect(decisionTable([hand({ flop: [{ actor: 'BB', type: 'check' }] })])[0].lowSample).toBe(true)
  })
})

describe('applyHandFilters', () => {
  const sample = [
    H('w', 'a', { result: 'won', position: 'BB', session: { stakes: '2/5' }, streetActions: act({ flop: [{ actor: 'BTN', type: 'bet', size: 20 }, { actor: 'BB', type: 'call' }] }), liveRead: { category: 'timing', outcome: 'correct' } }),
    H('b', 'a', { result: 'bluff-success', position: 'BB', session: { stakes: '2/5' }, streetActions: act({ river: [{ actor: 'BB', type: 'bet', size: 50 }] }), liveRead: { category: 'verbal', outcome: 'incorrect' } }),
    H('l', 'b', { result: 'lost', position: 'BB', session: { stakes: '2/5' }, streetActions: act({ flop: [{ actor: 'BTN', type: 'bet', size: 20 }, { actor: 'BB', type: 'fold' }] }), liveRead: { category: 'timing', outcome: 'pending' } }),
    H('f', 'b', { result: 'folded', position: 'BB', session: { stakes: '2/5' }, streetActions: act({ preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BB', type: 'call' }] }) }),
  ]
  const ids = f => applyHandFilters(sample, f).map(h => h.id)

  it('defaults keep everything', () => {
    expect(ids(EMPTY_HAND_FILTERS)).toEqual(['w', 'b', 'l', 'f'])
    expect(ids({})).toEqual(['w', 'b', 'l', 'f'])
  })
  it('result: exact, and the win / loss groups include bluffs', () => {
    expect(ids({ result: 'lost' })).toEqual(['l'])
    expect(ids({ result: 'win' })).toEqual(['w', 'b'])
    expect(ids({ result: 'loss' })).toEqual(['l'])
  })
  it('session', () => {
    expect(ids({ sessionId: 'b' })).toEqual(['l', 'f'])
  })
  it('a decision: street, facing or not, and action, alone or together', () => {
    expect(ids({ street: 'flop' })).toEqual(['w', 'l'])
    expect(ids({ street: 'flop', context: 'facing', action: 'fold' })).toEqual(['l'])
    expect(ids({ street: 'flop', context: 'facing', action: 'call' })).toEqual(['w'])
    expect(ids({ street: 'river', context: 'open', action: 'bet' })).toEqual(['b'])
    expect(ids({ action: 'call' })).toEqual(['w', 'f'])
  })
  it('reads: a type, any read, and right / wrong / still open', () => {
    expect(ids({ readCategory: 'timing' })).toEqual(['w', 'l'])
    expect(ids({ readCategory: 'any' })).toEqual(['w', 'b', 'l'])
    expect(ids({ readCategory: 'timing', readOutcome: 'correct' })).toEqual(['w'])
    expect(ids({ readOutcome: 'incorrect' })).toEqual(['b'])
    expect(ids({ readOutcome: 'pending' })).toEqual(['l'])
  })
  it('a stat: the hands where you did it, or had the chance to', () => {
    expect(ids({ stat: { key: 'threeBet', kind: 'chance' } })).toEqual(['f'])
    expect(ids({ stat: { key: 'threeBet', kind: 'made' } })).toEqual([])
  })
  it('filters combine', () => {
    expect(ids({ result: 'win', readCategory: 'timing' })).toEqual(['w'])
  })
  it('counts the hand filters that are on (a decision or a read counts once)', () => {
    expect(activeHandFilterCount(EMPTY_HAND_FILTERS)).toBe(0)
    expect(activeHandFilterCount({ street: 'flop', action: 'fold', result: 'loss', readCategory: 'timing', readOutcome: 'correct' })).toBe(3)
  })
})

describe('aggregateBuckets', () => {
  const at = (y, m, d, h = 19) => new Date(y, m - 1, d, h).toISOString()
  const S2 = (id, start, net, extra = {}) => ({ id, startedAt: start, endedAt: new Date(new Date(start).getTime() + 4 * 3600000).toISOString(), stakes: '2/5', venue: 'V', sessionNet: net, ...extra })
  const list = [
    S2('a', at(2026, 12, 7), 100),    // Monday
    S2('b', at(2026, 12, 13), 50),    // Sunday of the same week
    S2('c', at(2026, 12, 14), -30),   // next Monday
    S2('d', at(2027, 1, 3), 200),
  ]

  it('month: groups by calendar month with totals and rates', () => {
    const b = aggregateBuckets(list, [], 'month')
    expect(b.map(x => x.key)).toEqual(['2026-12', '2027-01'])
    expect(b[0]).toMatchObject({ sessions: 3, net: 120, hours: 12, start: '2026-12-01', end: '2026-12-31', label: "Dec '26" })
    expect(b[0].dollarPerHr).toBe(10)
  })
  it('week: weeks run Monday to Sunday', () => {
    const b = aggregateBuckets(list, [], 'week')
    expect(b.map(x => x.start)).toEqual(['2026-12-07', '2026-12-14', '2026-12-28'])
    expect(b[0]).toMatchObject({ sessions: 2, net: 150, end: '2026-12-13' })
    expect(b[1].end).toBe('2026-12-20')
  })
  it('session: one bucket per session, with its id', () => {
    const b = aggregateBuckets(list, [], 'session')
    expect(b).toHaveLength(4)
    expect(b[0]).toMatchObject({ key: 'a', sessionIds: ['a'], start: '2026-12-07', end: '2026-12-07' })
  })
  it('unfinished sessions are left out', () => {
    expect(aggregateBuckets([S2('live', at(2026, 12, 7), 0, { endedAt: null })], [], 'session')).toEqual([])
  })
  it('month buckets carry the goal target, and goal months with no play appear empty inside the range', () => {
    const periods = [
      { id: 'month-2026-12', kind: 'month', start: '2026-12-01', end: '2026-12-31', targetDollarHr: 95 },
      { id: 'month-2027-02', kind: 'month', start: '2027-02-01', end: '2027-02-28', targetDollarHr: 111 },
      { id: 'month-2027-09', kind: 'month', start: '2027-09-01', end: '2027-09-30', targetDollarHr: 50 },
    ]
    const b = aggregateBuckets(list, [], 'month', { periods, range: { from: '', to: '2027-03-01' } })
    expect(b.map(x => x.key)).toEqual(['2026-12', '2027-01', '2027-02'])
    expect(b[0].targetDollarHr).toBe(95)
    expect(b[2]).toMatchObject({ sessions: 0, dollarPerHr: null, targetDollarHr: 111 })
  })
  it('week buckets have no per-bucket target', () => {
    const periods = [{ id: 'month-2026-12', kind: 'month', start: '2026-12-01', end: '2026-12-31', targetDollarHr: 95 }]
    expect(aggregateBuckets(list, [], 'week', { periods })[0].targetDollarHr).toBe(null)
  })
})
