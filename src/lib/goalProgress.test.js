import { describe, it, expect } from 'vitest'
import { newGoal } from './goalModel.js'
import { goalStatus, elapsedFraction, computeGoalProgress, overallPace, chartSeries, studyHoursDone } from './goalProgress.js'

const at = (y, m, d, h = 19) => new Date(y, m - 1, d, h).toISOString()
const S = (id, start, net, extra = {}) => ({ id, startedAt: start, endedAt: new Date(new Date(start).getTime() + 4 * 3600000).toISOString(), stakes: '2/5', venue: 'V', sessionNet: net, ...extra })
const H = (id, sessionId) => ({ id, sessionId, position: 'BTN', streetActions: {}, result: 'won' })

const sessions = [S('a', at(2026, 12, 2), 300), S('b', at(2026, 12, 9), -100), S('c', at(2026, 12, 16), 400), S('out', at(2027, 1, 5), 999)]
const hands = [H('1', 'a'), H('2', 'a'), H('3', 'b'), H('4', 'c'), H('5', 'out')]
const data = { sessions, hands }
const goal = (targets, extra = {}) => newGoal({ id: 'g', title: 'Dec', kind: 'month', start: '2026-12-01', end: '2026-12-31', targets, ...extra })
const get = (p, key) => p.metrics.find(m => m.key === key)

describe('status and elapsed time', () => {
  const g = goal({})
  it('upcoming / active / done', () => {
    expect(goalStatus(g, '2026-11-30')).toBe('upcoming')
    expect(goalStatus(g, '2026-12-01')).toBe('active')
    expect(goalStatus(g, '2026-12-31')).toBe('active')
    expect(goalStatus(g, '2027-01-01')).toBe('done')
  })
  it('elapsed fraction counts both the first and last day', () => {
    expect(elapsedFraction(g, '2026-11-30')).toBe(0)
    expect(elapsedFraction(g, '2026-12-01')).toBeCloseTo(1 / 31, 5)
    expect(elapsedFraction(g, '2026-12-16')).toBeCloseTo(16 / 31, 5)
    expect(elapsedFraction(g, '2026-12-31')).toBe(1)
    expect(elapsedFraction(g, '2027-02-01')).toBe(1)
  })
})

describe('computeGoalProgress', () => {
  it('counts days until a goal starts', () => {
    expect(computeGoalProgress(goal({}), data, '2026-11-20').daysToStart).toBe(11)
    expect(computeGoalProgress(goal({}), data, '2026-12-05').daysToStart).toBe(0)
  })

  it('only goal-period sessions count, and only targets that are set are tracked', () => {
    const p = computeGoalProgress(goal({ net: 1000, sessions: 6 }), data, '2026-12-16')
    expect(p.metrics.map(m => m.key)).toEqual(['net', 'sessions'])
    expect(get(p, 'net').actual).toBe(600)          // 300 - 100 + 400, not the January session
    expect(get(p, 'sessions').actual).toBe(3)
    expect(p.hands).toHaveLength(4)
  })

  it('cumulative targets: pace compares against the share of time passed', () => {
    // 16 of 31 days gone: 6 sessions target -> expected ~3.1; 3 played is on pace
    const p = computeGoalProgress(goal({ sessions: 6 }), data, '2026-12-16')
    expect(get(p, 'sessions')).toMatchObject({ pace: 'on', remaining: 3 })
    expect(get(p, 'sessions').expected).toBeCloseTo(6 * 16 / 31, 5)
  })
  it('ahead, behind and reached', () => {
    expect(get(computeGoalProgress(goal({ sessions: 4 }), data, '2026-12-10'), 'sessions').pace).toBe('ahead')   // expected 1.3, have 3
    expect(get(computeGoalProgress(goal({ sessions: 12 }), data, '2026-12-16'), 'sessions').pace).toBe('behind') // expected 6.2
    expect(get(computeGoalProgress(goal({ sessions: 3 }), data, '2026-12-16'), 'sessions').pace).toBe('done')
  })
  it('a finished goal that fell short is missed; one not started is upcoming', () => {
    expect(get(computeGoalProgress(goal({ sessions: 10 }), data, '2027-01-02'), 'sessions').pace).toBe('missed')
    expect(get(computeGoalProgress(goal({ sessions: 10 }), data, '2026-11-20'), 'sessions').pace).toBe('upcoming')
  })
  it('projects the final total from the current pace, and says what is needed per week', () => {
    const m = get(computeGoalProgress(goal({ sessions: 8 }), data, '2026-12-16'), 'sessions')
    expect(m.projected).toBeCloseTo(3 / (16 / 31), 5)
    expect(m.neededPerWeek).toBeCloseTo(5 / (15 / 7), 5)
  })
  it('no projection in the first days, none once finished', () => {
    expect(get(computeGoalProgress(goal({ sessions: 8 }), data, '2026-12-02'), 'sessions').projected).toBe(null)
    expect(get(computeGoalProgress(goal({ sessions: 8 }), data, '2027-02-01'), 'sessions').projected).toBe(null)
  })

  it('rate targets compare straight against the target', () => {
    // 600 net over 12 hours = $50/hr
    const p = computeGoalProgress(goal({ dollarPerHr: 40, bbPerHr: 20 }), data, '2026-12-16')
    expect(get(p, 'dollarPerHr')).toMatchObject({ actual: 50, pace: 'met' })
    expect(get(p, 'bbPerHr').pace).toBe('below')      // $50/hr at a $5 big blind = 10 BB/hr
  })
  it('a rate with no sessions has no data', () => {
    const p = computeGoalProgress(goal({ dollarPerHr: 40 }), { sessions: [], hands: [] }, '2026-12-16')
    expect(get(p, 'dollarPerHr')).toMatchObject({ actual: null, pace: 'none' })
  })
  it('net with no sessions counts as zero, not missing', () => {
    expect(get(computeGoalProgress(goal({ net: 500 }), { sessions: [], hands: [] }, '2026-12-16'), 'net')).toMatchObject({ actual: 0, pace: 'behind' })
  })

  it('study hours come from linked items marked done', () => {
    const g = goal({ studyHours: 10 }, { resources: [
      { title: 'a', hours: 3.5, done: true }, { title: 'b', hours: 4, done: false }, { title: 'c', hours: null, done: true }, { title: 'd', hours: 2, done: true },
    ] })
    expect(studyHoursDone(g)).toBe(5.5)
    const m = get(computeGoalProgress(g, { sessions: [], hands: [] }, '2026-12-16'), 'studyHours')
    expect(m.actual).toBe(5.5)
    expect(m.ratio).toBe(0.55)
  })
})

describe('overallPace', () => {
  const pace = (...p) => p.map(x => ({ pace: x }))
  it('the worst pace wins', () => {
    expect(overallPace(pace('ahead', 'behind', 'on'))).toBe('behind')
    expect(overallPace(pace('ahead', 'met'))).toBe('ahead')
    expect(overallPace(pace('done', 'missed'))).toBe('missed')
  })
  it('no targets, no verdict', () => {
    expect(overallPace([])).toBe(null)
  })
})

describe('chartSeries', () => {
  // Dec 2 (+300), Dec 9 (-100), Dec 16 (+400): each 4 hours, 2/5, in three different weeks
  const inGoal = data.sessions.filter(s => s.id !== 'out')
  const chart = (over) => ({ id: 'c', metric: 'net', kind: 'line', group: 'session', mode: 'per', target: true, ...over })
  const series = (g, over) => chartSeries(g, inGoal, data.hands, chart(over))
  const values = (r) => r.points.map(p => p.value)

  it('per period: one point per session, week or month', () => {
    expect(values(series(goal({}), { group: 'session' }))).toEqual([300, -100, 400])
    expect(values(series(goal({}), { group: 'week' }))).toEqual([300, -100, 400])
    expect(values(series(goal({}), { group: 'month' }))).toEqual([600])
  })
  it('running total adds up as it goes', () => {
    expect(values(series(goal({}), { mode: 'cumulative' }))).toEqual([300, 200, 600])
    expect(values(series(goal({}), { metric: 'sessions', mode: 'cumulative' }))).toEqual([1, 2, 3])
    expect(values(series(goal({}), { metric: 'hours', mode: 'cumulative' }))).toEqual([4, 8, 12])
  })
  it('rates: per period, and the running average to date', () => {
    expect(values(series(goal({}), { metric: 'dollarPerHr' }))).toEqual([75, -25, 100])
    expect(values(series(goal({}), { metric: 'dollarPerHr', mode: 'cumulative' }))).toEqual([75, 25, 50])    // 300/4, 200/8, 600/12
    expect(values(series(goal({}), { metric: 'bbPerHr', mode: 'cumulative' }))).toEqual([15, 5, 10])         // at a $5 big blind
  })
  it('winning sessions: share per period and running', () => {
    expect(values(series(goal({}), { metric: 'winningSessionPct', group: 'month' }))).toEqual([67])
    expect(values(series(goal({}), { metric: 'winningSessionPct', mode: 'cumulative' }))).toEqual([100, 50, 67])
  })
  it('hands are counted per bucket', () => {
    expect(values(series(goal({}), { metric: 'hands', group: 'week' }))).toEqual([2, 1, 1])
    expect(values(series(goal({}), { metric: 'hands', mode: 'cumulative', group: 'session' }))).toEqual([2, 3, 4])
  })

  it('a running total has a straight pace line to its target (31-day goal, so 2/31 through on Dec 2)', () => {
    const r = series(goal({ net: 3100 }), { mode: 'cumulative' })
    expect(r.points.map(p => p.target)).toEqual([200, 900, 1600])
    expect(r.targetNote).toBe('')
  })
  it('a rate target is a flat line', () => {
    const r = series(goal({ dollarPerHr: 100 }), { metric: 'dollarPerHr' })
    expect(r.points.map(p => p.target)).toEqual([100, 100, 100])
  })
  it('a per-week total target is the target spread over the weeks of the goal', () => {
    const r = series(goal({ sessions: 8.857 }), { metric: 'sessions', group: 'week' })   // 31 days = 4.43 weeks
    expect(r.points[0].target).toBeCloseTo(2, 1)
  })
  it('says why there is no target line', () => {
    expect(series(goal({}), { metric: 'sessions', group: 'week' }).targetNote).toBe('no-target')
    expect(series(goal({ sessions: 6 }), { metric: 'sessions', group: 'session' }).targetNote).toBe('no-per-session')
    expect(series(goal({ sessions: 6 }), { metric: 'sessions', group: 'session' }).points[0].target).toBe(null)
    expect(series(goal({ net: 500 }), { target: false }).targetNote).toBe('')
  })
  it('no sessions, no points', () => {
    expect(chartSeries(goal({ net: 100 }), [], [], chart()).points).toEqual([])
  })
})
