import { describe, it, expect } from 'vitest'
import { createDefaultPlan } from '../data/defaultPlan.js'
import {
  newGoal, normalizeGoal, normalizeChart, normalizeStage, chartsFromLegacyGraphs, chartsFromPresets, CHART_PRESETS, DEFAULT_CHART_PRESETS, withSeasonStages, cleanTargets, validateGoal, goalFromTemplate, GOAL_TEMPLATES, goalsToPeriods, seedGoals, curriculumItems, parseRuntimeHours,
  addDays, daysBetween, monthStart, monthEnd, DEFAULT_SHOW, GOAL_METRICS, RANGE_PRESETS,
} from './goalModel.js'

describe('dates', () => {
  it('addDays crosses month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('daysBetween', () => {
    expect(daysBetween('2026-12-01', '2026-12-31')).toBe(30)
    expect(daysBetween('2026-12-31', '2026-12-01')).toBe(-30)
    expect(daysBetween('2026-03-28', '2026-03-29')).toBe(1)
  })
  it('month start and end', () => {
    expect(monthStart('2026-02-17')).toBe('2026-02-01')
    expect(monthEnd('2026-02-17')).toBe('2026-02-28')
    expect(monthEnd('2028-02-01')).toBe('2028-02-29')
  })
})

describe('cleanTargets', () => {
  it('keeps positive numbers for known metrics only', () => {
    expect(cleanTargets({ net: '4000', sessions: 6, hours: 0, hands: '', bbPerHr: -2, nonsense: 5, dollarPerHr: null })).toEqual({ net: 4000, sessions: 6 })
  })
  it('handles nothing', () => {
    expect(cleanTargets(undefined)).toEqual({})
  })
})

describe('normalizeGoal / newGoal', () => {
  it('fills in every field with defaults', () => {
    const g = newGoal({ title: 'X', start: '2026-12-01', end: '2026-12-31' })
    expect(g.id).toBeTruthy()
    expect(g).toMatchObject({ kind: 'custom', description: '', targets: {}, show: DEFAULT_SHOW, milestones: [], resources: [], notes: '' })
    expect(g.charts.map(c => `${c.metric}/${c.group}/${c.mode}`)).toEqual(['net/session/cumulative', 'dollarPerHr/week/per', 'sessions/week/per'])
    expect(g.stages).toEqual([])
    expect(g).not.toHaveProperty('graphs')
  })
  it('keeps overrides, and a partial show setting keeps the other defaults', () => {
    const g = newGoal({ id: 'keep', kind: 'month', show: { graphs: false } })
    expect(g.id).toBe('keep')
    expect(g.show).toEqual({ ...DEFAULT_SHOW, graphs: false })
  })
  it('an unknown kind becomes custom, and bad resource hours become null', () => {
    const g = normalizeGoal({ kind: 'weird', resources: [{ title: 'a', hours: 'abc' }, { title: 'b', hours: '2.5' }, { title: 'c', hours: -1 }] })
    expect(g.kind).toBe('custom')
    expect(g.resources.map(r => r.hours)).toEqual([null, 2.5, null])
    expect(new Set(g.resources.map(r => r.id)).size).toBe(3)
  })
  it('normalizing twice changes nothing', () => {
    const g = newGoal({ title: 'T', targets: { net: 100 }, milestones: [{ text: 'm', date: '2026-12-02' }] })
    expect(normalizeGoal(g)).toEqual(g)
  })
})

describe('validateGoal', () => {
  const ok = { title: 'Goal', start: '2026-12-01', end: '2026-12-31' }
  it('a complete goal has no errors', () => expect(validateGoal(ok)).toEqual([]))
  it('needs a name and dates', () => {
    expect(validateGoal({ ...ok, title: '  ' })).toHaveLength(1)
    expect(validateGoal({ ...ok, start: '' })).toHaveLength(1)
  })
  it('the end cannot be before the start, but a one-day goal is fine', () => {
    expect(validateGoal({ ...ok, end: '2026-11-30' })[0]).toMatch(/before/)
    expect(validateGoal({ ...ok, end: '2026-12-01' })).toEqual([])
  })
})

describe('templates', () => {
  const today = '2026-12-16'
  it('every template builds a valid, complete goal', () => {
    GOAL_TEMPLATES.forEach(t => {
      const g = goalFromTemplate(t.id, today, { name: 'Winter', seasonStart: '2026-09-29', seasonEnd: '2027-04-25' })
      expect(g.start && g.end).toBeTruthy()
      expect(g.end >= g.start).toBe(true)
      expect(Object.keys(g.show)).toEqual(Object.keys(DEFAULT_SHOW))
    })
  })
  it('monthly profit covers the current month with profit and volume targets', () => {
    const g = goalFromTemplate('monthProfit', today)
    expect(g).toMatchObject({ kind: 'month', start: '2026-12-01', end: '2026-12-31', title: 'December profit goal' })
    expect(Object.keys(g.targets).sort()).toEqual(['dollarPerHr', 'hours', 'net', 'sessions'])
  })
  it('volume starts with sessions and hours charts, and study hides graphs', () => {
    expect(goalFromTemplate('volume', today).charts.map(c => c.metric)).toEqual(['sessions', 'hours'])
    expect(goalFromTemplate('study', today).show.graphs).toBe(false)
  })
  it('season takes its dates from the plan', () => {
    expect(goalFromTemplate('season', today, { name: 'Winter', seasonStart: '2026-09-29', seasonEnd: '2027-04-25' })).toMatchObject({ kind: 'season', start: '2026-09-29', end: '2027-04-25', title: 'Winter' })
  })
  it('range presets', () => {
    const plan = { seasonStart: '2026-09-29', seasonEnd: '2027-04-25' }
    expect(RANGE_PRESETS.find(p => p.id === 'month').range(today)).toEqual(['2026-12-01', '2026-12-31'])
    expect(RANGE_PRESETS.find(p => p.id === '4w').range(today)).toEqual(['2026-12-16', '2027-01-12'])
    expect(RANGE_PRESETS.find(p => p.id === 'season').range(today, plan)).toEqual(['2026-09-29', '2027-04-25'])
    expect(RANGE_PRESETS.find(p => p.id === 'season').range(today)).toBe(null)
  })
  it('every metric has a unique key', () => {
    expect(new Set(GOAL_METRICS.map(m => m.key)).size).toBe(GOAL_METRICS.length)
  })
})

describe('goalsToPeriods', () => {
  it('maps goals to filter periods with their $/hr and net targets', () => {
    const [p] = goalsToPeriods([newGoal({ id: 'g1', title: 'Dec', kind: 'month', start: '2026-12-01', end: '2026-12-31', targets: { dollarPerHr: 95, net: 3500 } })])
    expect(p).toMatchObject({ id: 'g1', kind: 'month', label: 'Dec', start: '2026-12-01', end: '2026-12-31', targetDollarHr: 95, targetNet: 3500 })
  })
  it('skips goals without dates, names untitled ones, and tolerates nothing', () => {
    expect(goalsToPeriods([{ id: 'x', title: 'No dates' }])).toEqual([])
    expect(goalsToPeriods([{ id: 'y', title: '', start: '2026-12-01', end: '2026-12-02', kind: 'custom' }])[0].label).toBe('Untitled goal')
    expect(goalsToPeriods(undefined)).toEqual([])
  })
})

describe('parseRuntimeHours', () => {
  it('reads hours and minutes', () => {
    expect(parseRuntimeHours('~3h 40m')).toBe(3.7)
    expect(parseRuntimeHours('~4h')).toBe(4)
    expect(parseRuntimeHours('45m')).toBe(0.8)
    expect(parseRuntimeHours('n/a')).toBe(null)
  })
})

describe('seeding goals from the default plan', () => {
  const plan = createDefaultPlan()
  const goals = seedGoals(plan)
  const get = id => goals.find(g => g.id === id)

  it('turns the season, phases and months into goals, keeping their ids', () => {
    expect(goals.filter(g => g.kind === 'season')).toHaveLength(1)
    expect(goals.filter(g => g.kind === 'phase')).toHaveLength(4)
    expect(goals.filter(g => g.kind === 'month')).toHaveLength(7)
    expect(get('phase-2')).toMatchObject({ start: '2026-11-02', end: '2026-12-27', title: 'Phase 2 · Build Volume' })
    expect(get('month-2027-01')).toMatchObject({ targets: { dollarPerHr: 103, net: 4000 } })
  })
  it('the season goal gets the plan\'s milestones as dated checklist items', () => {
    const ms = get('season').milestones
    expect(ms.length).toBe(8)       // 6 entries, one of which lists three dates
    expect(ms[0]).toMatchObject({ date: '2026-10-04', done: false })
    expect(ms.filter(m => /Monthly reviews/.test(m.text)).map(m => m.date)).toEqual(['2027-01-31', '2027-02-28', '2027-03-28'])
  })
  it('phases get their curriculum as linked resources with hours', () => {
    const r = get('phase-1').resources
    expect(r).toHaveLength(4)
    expect(r[0]).toMatchObject({ type: 'curriculum', refId: 'phase1-curriculum:0', hours: 3.7 })
    expect(r[0].title).toMatch(/^Week 1 \(Oct 5\): M1 Pre Flop/)
    expect(get('phase-3').resources[0].title).toBe('Module 3: WINNING at the Low Stakes (16 lessons)')
    expect(get('season').resources[0].title).toBe('Fast Track Poker (Ki Lee)')
    expect(get('phase-3').resources).toHaveLength(4)
    expect(get('season').resources.map(x => x.refId)).toEqual(['clp-roadmap:0', 'clp-roadmap:1', 'clp-roadmap:2'])
  })
  it('every seeded goal is valid and complete', () => {
    goals.forEach(g => { expect(validateGoal(g)).toEqual([]); expect(normalizeGoal(g)).toEqual(g) })
  })
  it('curriculumItems lists all the study rows with stable ref ids', () => {
    const items = curriculumItems(plan)
    expect(items).toHaveLength(15)
    expect(new Set(items.map(i => i.refId)).size).toBe(15)
  })
})

describe('charts', () => {
  it('normalizeChart fills in defaults and rejects unknown options', () => {
    const c = normalizeChart({ metric: 'bogus', kind: 'pie', group: 'year', mode: 'weird' })
    expect(c).toMatchObject({ metric: 'net', kind: 'line', group: 'week', mode: 'per', target: true })
    expect(c.id).toBeTruthy()
    expect(normalizeChart({ metric: 'hours', kind: 'bar', group: 'month', mode: 'cumulative', target: false })).toMatchObject({ metric: 'hours', kind: 'bar', group: 'month', mode: 'cumulative', target: false })
  })
  it('every preset is a valid chart', () => {
    CHART_PRESETS.forEach(p => { const c = normalizeChart(p.chart); expect(c.metric).toBe(p.chart.metric); expect(c.kind).toBe(p.chart.kind); expect(c.group).toBe(p.chart.group); expect(c.mode).toBe(p.chart.mode) })
    expect(DEFAULT_CHART_PRESETS.every(id => CHART_PRESETS.some(p => p.id === id))).toBe(true)
  })
  it('chartsFromPresets skips unknown ids', () => {
    expect(chartsFromPresets(['net', 'nope', 'hours']).map(c => c.metric)).toEqual(['net', 'hours'])
  })
  it('old on/off graph flags become charts', () => {
    expect(chartsFromLegacyGraphs({ net: true, rate: false, volume: true }).map(c => c.metric)).toEqual(['net', 'sessions', 'hours'])
    expect(chartsFromLegacyGraphs({ net: false, rate: false, volume: false })).toEqual([])
  })
  it('a saved goal with legacy graphs is converted when normalized, and charts survive a second pass', () => {
    const g = normalizeGoal({ id: 'old', title: 'Old', start: '2026-12-01', end: '2026-12-31', graphs: { net: false, rate: true, volume: false } })
    expect(g.charts.map(c => c.metric)).toEqual(['dollarPerHr'])
    expect(normalizeGoal(g)).toEqual(g)
  })
  it('an explicit empty chart list stays empty', () => {
    expect(normalizeGoal({ charts: [] }).charts).toEqual([])
  })
})

describe('timeline stages', () => {
  it('normalizeStage keeps its fields and picks a colour', () => {
    expect(normalizeStage({ label: 'Ramp-up', start: '2026-10-05', end: '2026-11-01', color: 'sky' })).toMatchObject({ label: 'Ramp-up', color: 'sky' })
    expect(normalizeStage({ color: 'neon' }, 1).color).toBe('sky')
  })
  it('the season goal gets its phases as stages, in date order', () => {
    const season = seedGoals(createDefaultPlan()).find(g => g.id === 'season')
    expect(season.stages.map(s => s.label)).toEqual(['Phase 1 · Ramp-Up', 'Phase 2 · Build Volume', 'Phase 3 · Full Grind', 'Phase 4 · Taper & Review'])
    expect(season.stages[0]).toMatchObject({ start: '2026-10-05', end: '2026-11-01' })
  })
  it('older saved season goals receive stages once; goals that already have stages (even none) are left alone', () => {
    const saved = [
      { id: 'season', kind: 'season', title: 'S', start: '2026-09-29', end: '2027-04-25' },
      { id: 'phase-1', kind: 'phase', title: 'P1', start: '2026-10-05', end: '2026-11-01' },
    ]
    const migrated = withSeasonStages(saved)
    expect(migrated[0].stages.map(s => s.label)).toEqual(['P1'])
    expect(withSeasonStages([{ ...saved[0], stages: [] }, saved[1]])[0].stages).toEqual([])
    expect(migrated[1]).toBe(saved[1])
  })
})
