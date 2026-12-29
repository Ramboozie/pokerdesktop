import { describe, it, expect } from 'vitest'
import { createDefaultPlan } from '../data/defaultPlan.js'
import { deriveGoalPeriods, firstDollarAmount, periodsContaining, formatRange, dayOf } from './goalPeriods.js'

const periods = deriveGoalPeriods(createDefaultPlan())
const get = id => periods.find(p => p.id === id)

describe('firstDollarAmount', () => {
  it('reads the first number after a $', () => {
    expect(firstDollarAmount('~$85-100/hr')).toBe(85)
    expect(firstDollarAmount('$4,000')).toBe(4000)
    expect(firstDollarAmount('~$103/hr (~21 BB/hr)')).toBe(103)
  })
  it('is null when there is no dollar amount', () => {
    expect(firstDollarAmount('n/a — skill-building')).toBe(null)
    expect(firstDollarAmount(undefined)).toBe(null)
  })
})

describe('deriveGoalPeriods (default Winter Season plan)', () => {
  it('has a season, 4 phases and 7 months', () => {
    expect(periods.filter(p => p.kind === 'season')).toHaveLength(1)
    expect(periods.filter(p => p.kind === 'phase')).toHaveLength(4)
    expect(periods.filter(p => p.kind === 'month')).toHaveLength(7)
  })
  it('season covers the plan dates and carries the $/hr needed', () => {
    expect(get('season')).toMatchObject({ start: '2026-09-29', end: '2027-04-25', targetDollarHr: 103 })
  })
  it('phase dates are read from the tags, with the right year across New Year', () => {
    expect(get('phase-1')).toMatchObject({ start: '2026-10-05', end: '2026-11-01', label: 'Phase 1 · Ramp-Up' })
    expect(get('phase-2')).toMatchObject({ start: '2026-11-02', end: '2026-12-27' })
    expect(get('phase-3')).toMatchObject({ start: '2026-12-28', end: '2027-03-28' })
    expect(get('phase-4')).toMatchObject({ start: '2027-03-29', end: '2027-04-25' })
  })
  it('phase $/hr target is the average of its months, and null when its months have none', () => {
    expect(get('phase-2').targetDollarHr).toBe(Math.round((85 + 95) / 2))
    expect(get('phase-1').targetDollarHr).toBe(null)
  })
  it('months span the whole month, except the last which ends with the season', () => {
    expect(get('month-2026-10')).toMatchObject({ start: '2026-10-01', end: '2026-10-31', label: 'Oct 2026' })
    expect(get('month-2027-02').end).toBe('2027-02-28')
    expect(get('month-2027-04').end).toBe('2027-04-25')
  })
  it('month targets: $/hr from the win-rate cell, net only when it is an exact figure', () => {
    expect(get('month-2027-01')).toMatchObject({ targetDollarHr: 103, targetNet: 4000 })
    expect(get('month-2026-11')).toMatchObject({ targetDollarHr: 85, targetNet: null })
    expect(get('month-2026-10')).toMatchObject({ targetDollarHr: null, targetNet: null })
  })
  it('ids are unique', () => {
    expect(new Set(periods.map(p => p.id)).size).toBe(periods.length)
  })
  it('a plan with nothing parseable still yields the season, and a missing plan yields none', () => {
    const plan = createDefaultPlan()
    plan.content.sections = []
    expect(deriveGoalPeriods(plan).map(p => p.id)).toEqual(['season'])
    expect(deriveGoalPeriods(null)).toEqual([])
  })
  it('follows edits to the plan text', () => {
    const plan = createDefaultPlan()
    plan.content.sections.find(s => s.id === 'phase-overview').items[0].tag = 'Phase 1 · Oct 8 – Nov 3'
    expect(deriveGoalPeriods(plan).find(p => p.id === 'phase-1')).toMatchObject({ start: '2026-10-08', end: '2026-11-03' })
  })
})

describe('helpers', () => {
  it('periodsContaining finds every period that covers a day', () => {
    expect(periodsContaining(periods, '2026-12-05').map(p => p.id).sort()).toEqual(['month-2026-12', 'phase-2', 'season'])
    expect(periodsContaining(periods, '2026-09-01')).toEqual([])
  })
  it('dayOf uses the local calendar day', () => {
    expect(dayOf(new Date(2026, 11, 5, 23, 30).toISOString())).toBe('2026-12-05')
  })
  it('formatRange', () => {
    expect(formatRange('2026-10-05', '2026-11-01')).toBe('Oct 5, 2026 – Nov 1, 2026')
    expect(formatRange('', '')).toBe('all time')
  })
})
