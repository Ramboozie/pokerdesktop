// Layout maths for a goal's timeline: where a date sits on the bar, which row each stage gets,
// and the date under a click or drag position.
import { daysBetween, addDays } from './goalModel.js'

const clamp01 = (n) => Math.max(0, Math.min(n, 1))
const spanDays = (goal) => Math.max(daysBetween(goal.start, goal.end), 1)

// 0 at the goal's first day, 100 at its last. Dates outside are pinned to the ends.
export const positionPercent = (goal, iso) => clamp01(daysBetween(goal.start, iso) / spanDays(goal)) * 100

// The date at a fraction (0..1) along the bar, snapped to a whole day.
export const dateAtFraction = (goal, fraction) => addDays(goal.start, Math.round(clamp01(fraction) * spanDays(goal)))

// A stage as a bar on the timeline: left edge and width in percent, clipped to the goal's dates.
// null when it lies completely outside, or has no dates.
export function stageSpan(goal, stage) {
  if (!stage.start || !stage.end) return null
  const end = stage.end >= stage.start ? stage.end : stage.start
  if (end < goal.start || stage.start > goal.end) return null
  const left = positionPercent(goal, stage.start)
  const right = positionPercent(goal, end)
  return { left, width: Math.max(right - left, 1.5) }
}

// Puts stages on rows so that overlapping ones do not sit on top of each other.
export function assignLanes(stages) {
  const dated = stages.filter(s => s.start && s.end).map(s => ({ ...s, end: s.end >= s.start ? s.end : s.start }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
  const laneEnds = []
  const placed = dated.map(s => {
    let lane = laneEnds.findIndex(end => end < s.start)
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(s.end) } else laneEnds[lane] = s.end
    return { ...s, lane }
  })
  return { stages: placed, laneCount: laneEnds.length }
}

// Month starts inside the goal, for tick marks (only when the goal is long enough to read them).
export function monthTicks(goal, minDays = 40) {
  if (daysBetween(goal.start, goal.end) < minDays) return []
  const out = []
  let [y, m] = goal.start.split('-').map(Number)
  for (let i = 0; i < 72; i++) {
    m += 1
    if (m > 12) { m = 1; y += 1 }
    const iso = `${y}-${String(m).padStart(2, '0')}-01`
    if (iso > goal.end) break
    out.push(iso)
  }
  return out
}
