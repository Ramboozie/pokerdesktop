import { describe, it, expect } from 'vitest'
import {
  EMPTY_FILTERS, resolveRange, filterData, filterOptions, activeFilterCount, summarizeResults, positionTable, readsSummary, sanitizeFilters,
} from './dashboardData.js'

const at = (y, m, d, h = 19) => new Date(y, m - 1, d, h).toISOString()
const S = (id, day, extra = {}) => ({
  id, startedAt: at(2026, 12, day), endedAt: at(2026, 12, day, 23), stakes: '2/5', venue: 'Lucky Ace', gameStyle: ['loose'], sessionNet: 100, ...extra,
})
const H = (id, sessionId, extra = {}) => ({ id, sessionId, position: 'BTN', streetActions: { preflop: [], flop: [], turn: [], river: [] }, boardCards: {}, result: 'won', ...extra })

const sessions = [
  S('a', 5, { sessionNet: 200 }),
  S('b', 12, { stakes: '1/2', venue: 'Other', gameStyle: ['tight', 'passive'], sessionNet: -50 }),
  S('c', 20, { sessionNet: 90 }),
]
const hands = [H('h1', 'a'), H('h2', 'a', { position: 'BB' }), H('h3', 'b'), H('h4', 'c', { position: 'BB' })]
const data = { sessions, hands }
const periods = [{ id: 'month-dec-first', start: '2026-12-01', end: '2026-12-15' }]

describe('filterData', () => {
  it('no filters keeps everything', () => {
    const r = filterData(data, EMPTY_FILTERS, periods)
    expect(r.sessions).toHaveLength(3)
    expect(r.hands).toHaveLength(4)
  })
  it('a goal period filters sessions by their start day (inclusive) and brings their hands', () => {
    const r = filterData(data, { ...EMPTY_FILTERS, periodId: 'month-dec-first' }, periods)
    expect(r.sessions.map(s => s.id)).toEqual(['a', 'b'])
    expect(r.hands.map(h => h.id)).toEqual(['h1', 'h2', 'h3'])
  })
  it('a custom range works, and open ends are fine', () => {
    expect(filterData(data, { ...EMPTY_FILTERS, periodId: 'custom', from: '2026-12-12' }).sessions.map(s => s.id)).toEqual(['b', 'c'])
    expect(filterData(data, { ...EMPTY_FILTERS, periodId: 'custom', to: '2026-12-12' }).sessions.map(s => s.id)).toEqual(['a', 'b'])
    expect(filterData(data, { ...EMPTY_FILTERS, periodId: 'custom', from: '2026-12-05', to: '2026-12-05' }).sessions.map(s => s.id)).toEqual(['a'])
  })
  it('the boundary day counts even for a late-night session', () => {
    const late = [S('x', 15, { startedAt: new Date(2026, 11, 15, 23, 50).toISOString() })]
    expect(filterData({ sessions: late, hands: [] }, { ...EMPTY_FILTERS, periodId: 'month-dec-first' }, periods).sessions).toHaveLength(1)
  })
  it('stakes, venue and game style narrow the sessions', () => {
    expect(filterData(data, { ...EMPTY_FILTERS, stakes: '1/2' }).sessions.map(s => s.id)).toEqual(['b'])
    expect(filterData(data, { ...EMPTY_FILTERS, venue: 'Lucky Ace' }).sessions.map(s => s.id)).toEqual(['a', 'c'])
    expect(filterData(data, { ...EMPTY_FILTERS, gameStyle: 'passive' }).sessions.map(s => s.id)).toEqual(['b'])
  })
  it('position narrows hands but not sessions', () => {
    const r = filterData(data, { ...EMPTY_FILTERS, position: 'BB' })
    expect(r.hands.map(h => h.id)).toEqual(['h2', 'h4'])
    expect(r.sessions).toHaveLength(3)
  })
  it('filters combine', () => {
    const r = filterData(data, { ...EMPTY_FILTERS, stakes: '2/5', position: 'BB', periodId: 'month-dec-first' }, periods)
    expect(r.hands.map(h => h.id)).toEqual(['h2'])
  })
  it('an unknown goal period falls back to all time', () => {
    expect(resolveRange({ ...EMPTY_FILTERS, periodId: 'gone' }, periods)).toEqual({ from: '', to: '' })
  })
})

describe('filterOptions / activeFilterCount', () => {
  it('lists the distinct values present', () => {
    expect(filterOptions(sessions)).toEqual({ stakes: ['1/2', '2/5'], venues: ['Lucky Ace', 'Other'], gameStyles: ['loose', 'passive', 'tight'] })
  })
  it('counts the filters in use', () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0)
    expect(activeFilterCount({ ...EMPTY_FILTERS, stakes: '2/5', position: 'BB' })).toBe(2)
  })
})

describe('summarizeResults', () => {
  it('totals money and time over finished sessions and derives the rates', () => {
    const r = summarizeResults(sessions, hands)
    expect(r.sessions).toBe(3)
    expect(r.hours).toBe(12)                     // 4 hours each
    expect(r.net).toBe(240)
    expect(r.dollarPerHr).toBe(20)
    expect(r.avgSession).toBe(80)
    expect(r.winningSessionPct).toBeCloseTo(66.67, 1)
    expect(r.bestSession).toBe(200)
    expect(r.worstSession).toBe(-50)
    expect(r.hands).toBe(4)
    expect(r.handsPerHour).toBeCloseTo(4 / 12, 5)
  })
  it('bb/hr is weighted by the stakes played', () => {
    const r = summarizeResults([S('a', 5, { sessionNet: 400 }), S('b', 6, { stakes: '1/2', sessionNet: 0 })], [])
    // 400 over 8 hours = $50/hr; average big blind = (5*4 + 2*4) / 8 = 3.5
    expect(r.bbPerHr).toBeCloseTo(50 / 3.5, 5)
  })
  it('an unfinished session is ignored; with nothing finished the rates are null, not NaN', () => {
    expect(summarizeResults([S('live', 5, { endedAt: null })], []).sessions).toBe(0)
    const none = summarizeResults([], [])
    expect(none.dollarPerHr).toBe(null)
    expect(none.bbPerHr).toBe(null)
    expect(none.avgSession).toBe(null)
    expect(none.bestSession).toBe(null)
  })
  it('falls back to hand results when a session has no recorded net', () => {
    const s = S('a', 5, { sessionNet: undefined })
    const hs = [H('h1', 'a', { amount: 50 }), H('h2', 'a', { amount: 20, result: 'lost' })]
    expect(summarizeResults([s], hs).net).toBe(30)
  })
})

describe('positionTable', () => {
  it('lists only seats that were played, in seat order, with counts', () => {
    const rows = positionTable([H('1', 's', { position: 'BTN' }), H('2', 's', { position: 'SB', result: 'lost' }), H('3', 's', { position: 'BTN' })])
    expect(rows.map(r => r.position)).toEqual(['SB', 'BTN'])
    expect(rows.find(r => r.position === 'BTN')).toMatchObject({ hands: 2, won: 2, lost: 0 })
    expect(rows.find(r => r.position === 'SB')).toMatchObject({ hands: 1, lost: 1 })
  })
})

describe('readsSummary', () => {
  const R = (category, outcome) => H(category + outcome + Math.random(), 's', { liveRead: { category, outcome } })
  it('accuracy is correct / decided, and undecided reads are counted as pending', () => {
    const out = readsSummary([R('timing', 'correct'), R('timing', 'correct'), R('timing', 'incorrect'), R('timing', 'pending'), R('verbal', 'incorrect')])
    expect(out[0]).toMatchObject({ category: 'timing', reads: 4, correct: 2, incorrect: 1, pending: 1 })
    expect(out[0].accuracy).toBeCloseTo(66.67, 1)
    expect(out[1]).toMatchObject({ category: 'verbal', accuracy: 0 })
  })
  it('no decided reads means no accuracy, and every small sample is flagged', () => {
    const out = readsSummary([R('sizing', 'pending')])
    expect(out[0].accuracy).toBe(null)
    expect(out[0].lowSample).toBe(true)
  })
  it('ignores hands without reads', () => {
    expect(readsSummary([H('1', 's')])).toEqual([])
  })
})
