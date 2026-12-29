import { describe, it, expect } from 'vitest'
import { positionPercent, dateAtFraction, stageSpan, assignLanes, monthTicks } from './timelineLayout.js'

const goal = { start: '2026-12-01', end: '2026-12-31' }   // 30 days apart

describe('positionPercent', () => {
  it('start is 0, end is 100, and the middle is in between', () => {
    expect(positionPercent(goal, '2026-12-01')).toBe(0)
    expect(positionPercent(goal, '2026-12-31')).toBe(100)
    expect(positionPercent(goal, '2026-12-16')).toBe(50)
  })
  it('dates outside the goal are pinned to the ends', () => {
    expect(positionPercent(goal, '2026-11-01')).toBe(0)
    expect(positionPercent(goal, '2027-02-01')).toBe(100)
  })
  it('a one-day goal does not divide by zero', () => {
    expect(positionPercent({ start: '2026-12-05', end: '2026-12-05' }, '2026-12-05')).toBe(0)
  })
})

describe('dateAtFraction', () => {
  it('snaps to whole days and stays inside the goal', () => {
    expect(dateAtFraction(goal, 0)).toBe('2026-12-01')
    expect(dateAtFraction(goal, 1)).toBe('2026-12-31')
    expect(dateAtFraction(goal, 0.5)).toBe('2026-12-16')
    expect(dateAtFraction(goal, 0.52)).toBe('2026-12-17')
    expect(dateAtFraction(goal, -0.4)).toBe('2026-12-01')
    expect(dateAtFraction(goal, 3)).toBe('2026-12-31')
  })
  it('is the inverse of positionPercent', () => {
    for (const d of ['2026-12-01', '2026-12-09', '2026-12-24', '2026-12-31']) expect(dateAtFraction(goal, positionPercent(goal, d) / 100)).toBe(d)
  })
})

describe('stageSpan', () => {
  it('gives left and width in percent', () => {
    expect(stageSpan(goal, { start: '2026-12-01', end: '2026-12-16' })).toEqual({ left: 0, width: 50 })
  })
  it('clips to the goal and drops stages fully outside', () => {
    expect(stageSpan(goal, { start: '2026-11-15', end: '2026-12-16' })).toEqual({ left: 0, width: 50 })
    expect(stageSpan(goal, { start: '2026-11-01', end: '2026-11-30' })).toBe(null)
    expect(stageSpan(goal, { start: '2027-01-01', end: '2027-01-10' })).toBe(null)
  })
  it('a one-day stage is still wide enough to see; undated and reversed stages are handled', () => {
    expect(stageSpan(goal, { start: '2026-12-10', end: '2026-12-10' }).width).toBe(1.5)
    expect(stageSpan(goal, { start: '', end: '' })).toBe(null)
    expect(stageSpan(goal, { start: '2026-12-16', end: '2026-12-01' }).width).toBe(1.5)
  })
})

describe('assignLanes', () => {
  const st = (id, start, end) => ({ id, start, end })
  it('stages that do not overlap share a row', () => {
    const r = assignLanes([st('a', '2026-12-01', '2026-12-10'), st('b', '2026-12-11', '2026-12-20')])
    expect(r.laneCount).toBe(1)
    expect(r.stages.map(s => s.lane)).toEqual([0, 0])
  })
  it('overlapping stages go on separate rows, and a later one can reuse a freed row', () => {
    const r = assignLanes([st('a', '2026-12-01', '2026-12-15'), st('b', '2026-12-10', '2026-12-20'), st('c', '2026-12-16', '2026-12-25')])
    expect(Object.fromEntries(r.stages.map(s => [s.id, s.lane]))).toEqual({ a: 0, b: 1, c: 0 })
    expect(r.laneCount).toBe(2)
  })
  it('stages touching on the same day overlap', () => {
    expect(assignLanes([st('a', '2026-12-01', '2026-12-10'), st('b', '2026-12-10', '2026-12-20')]).laneCount).toBe(2)
  })
  it('input order does not matter, undated stages are skipped', () => {
    const r = assignLanes([st('b', '2026-12-11', '2026-12-20'), st('x', '', ''), st('a', '2026-12-01', '2026-12-10')])
    expect(r.stages.map(s => s.id)).toEqual(['a', 'b'])
  })
  it('no stages, no rows', () => {
    expect(assignLanes([])).toEqual({ stages: [], laneCount: 0 })
  })
})

describe('monthTicks', () => {
  it('lists the first of each month inside a long goal', () => {
    expect(monthTicks({ start: '2026-09-29', end: '2027-01-15' })).toEqual(['2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01'])
  })
  it('none for a short goal', () => {
    expect(monthTicks(goal)).toEqual([])
  })
})
