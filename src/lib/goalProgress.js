// How a goal is going: what was done in its dates, set against its targets.
import { filterData, summarizeResults, aggregateBuckets, EMPTY_FILTERS } from './dashboardData.js'
import { GOAL_METRICS, daysBetween } from './goalModel.js'
import { sessionHours, sessionNet, sessionBigBlind } from './pokerBridge.js'

export const PACE_LABELS = {
  done: 'Reached', ahead: 'Ahead of pace', on: 'On pace', behind: 'Behind pace', missed: 'Missed',
  met: 'Meeting target', below: 'Below target', upcoming: 'Not started', none: 'No data yet',
}

export function goalStatus(goal, today) {
  if (today < goal.start) return 'upcoming'
  if (today > goal.end) return 'done'
  return 'active'
}

// Share of the goal's days that have passed (the first and last day both count), from 0 to 1.
export function elapsedFraction(goal, today) {
  const total = daysBetween(goal.start, goal.end) + 1
  if (today < goal.start) return 0
  if (today > goal.end) return 1
  return (daysBetween(goal.start, today) + 1) / total
}

const AHEAD = 1.05
const ON_PACE = 0.9

function cumulativePace(actual, target, status, elapsed) {
  if (actual >= target) return 'done'
  if (status === 'upcoming') return 'upcoming'
  if (status === 'done') return 'missed'
  const expected = target * elapsed
  if (actual >= expected * AHEAD && actual > 0) return 'ahead'
  return actual >= expected * ON_PACE ? 'on' : 'behind'
}

function ratePace(actual, target, status) {
  if (status === 'upcoming') return 'upcoming'
  if (actual == null) return 'none'
  return actual >= target ? 'met' : 'below'
}

export const studyHoursDone = (goal) =>
  (goal.resources || []).reduce((t, r) => t + (r.done && r.hours ? r.hours : 0), 0)

// Sessions and hands that fall inside the goal's dates.
export function goalData(goal, data) {
  return filterData(data, { ...EMPTY_FILTERS, periodId: 'custom', from: goal.start, to: goal.end }, [])
}

export function computeGoalProgress(goal, data, today) {
  const scoped = goalData(goal, data)
  const results = summarizeResults(scoped.sessions, scoped.hands)
  const status = goalStatus(goal, today)
  const elapsed = elapsedFraction(goal, today)
  const daysTotal = daysBetween(goal.start, goal.end) + 1
  const daysLeft = status === 'active' ? daysBetween(today, goal.end) : status === 'upcoming' ? daysTotal : 0
  const daysToStart = status === 'upcoming' ? daysBetween(today, goal.start) : 0
  const weeksLeft = daysLeft / 7

  const actuals = {
    net: results.net, dollarPerHr: results.dollarPerHr, bbPerHr: results.bbPerHr, sessions: results.sessions, hours: results.hours,
    hands: results.hands, winningSessionPct: results.winningSessionPct, studyHours: studyHoursDone(goal),
  }

  const metrics = GOAL_METRICS.filter(m => goal.targets[m.key] != null).map(m => {
    const target = goal.targets[m.key]
    const actual = actuals[m.key]
    const cumulative = m.kind === 'cumulative'
    const remaining = cumulative ? Math.max(target - (actual || 0), 0) : null
    return {
      ...m, target, actual, remaining,
      ratio: actual == null ? null : actual / target,
      expected: cumulative ? target * elapsed : null,
      projected: cumulative && status === 'active' && elapsed >= 0.1 ? (actual || 0) / elapsed : null,
      neededPerWeek: cumulative && remaining > 0 && status === 'active' && weeksLeft > 0 ? remaining / weeksLeft : null,
      pace: cumulative ? cumulativePace(actual || 0, target, status, elapsed) : ratePace(actual, target, status),
    }
  })

  return { status, elapsed, daysTotal, daysLeft, daysToStart, results, sessions: scoped.sessions, hands: scoped.hands, metrics }
}

// Overall read of a goal from its metrics: the worst pace wins, so "ahead" only shows if nothing is behind.
const SEVERITY = { missed: 5, behind: 4, below: 4, on: 2, ahead: 1, met: 1, done: 0, none: 3, upcoming: 0 }
export function overallPace(metrics) {
  if (!metrics.length) return null
  return metrics.reduce((worst, m) => (SEVERITY[m.pace] > SEVERITY[worst] ? m.pace : worst), metrics[0].pace)
}

// ── charts ──────────────────────────────────────────────────────────────────────────────────────
const CUMULATIVE_METRICS = new Set(['net', 'sessions', 'hours', 'hands'])
const ROUND = { net: 0, dollarPerHr: 0, bbPerHr: 1, sessions: 0, hours: 1, hands: 0, winningSessionPct: 0 }
const round = (v, places) => (v == null ? null : Math.round(v * 10 ** places) / 10 ** places)

// Points for one configured chart (see CHART_* in goalModel.js): one point per session, week or month.
//   mode 'per'        each period on its own
//   mode 'cumulative' running total (or the running average, for rates)
// The target comes with each point: a rate target is a flat line; a running total's target is the
// straight path to it (what a steady pace would be at the end of that period); a per-period target is the
// total split evenly over the goal's weeks or months (there is none per single session).
export function chartSeries(goal, sessions, hands, chart) {
  const buckets = aggregateBuckets(sessions, hands, chart.group)
  const byId = Object.fromEntries(sessions.map(s => [s.id, s]))
  const handsBySession = {}
  hands.forEach(h => { handsBySession[h.sessionId] = (handsBySession[h.sessionId] || 0) + 1 })

  const cumulativeMetric = CUMULATIVE_METRICS.has(chart.metric)
  const targetValue = chart.target && goal.targets[chart.metric] != null ? goal.targets[chart.metric] : null
  const totalDays = daysBetween(goal.start, goal.end) + 1
  const throughFraction = (end) => Math.max(0, Math.min((daysBetween(goal.start, end) + 1) / totalDays, 1))

  let targetNote = ''
  if (chart.target && targetValue == null) targetNote = 'no-target'
  else if (targetValue != null && cumulativeMetric && chart.mode === 'per' && chart.group === 'session') targetNote = 'no-per-session'

  const run = { net: 0, hours: 0, sessions: 0, hands: 0, bbWeighted: 0, wins: 0 }
  const points = buckets.map(b => {
    const list = b.sessionIds.map(id => byId[id])
    const per = {
      net: b.net, sessions: b.sessions, hours: b.hours,
      hands: b.sessionIds.reduce((t, id) => t + (handsBySession[id] || 0), 0),
      wins: list.filter(x => sessionNet(x, hands) > 0).length,
      bbWeighted: list.reduce((t, x) => t + sessionBigBlind(x) * sessionHours(x), 0),
    }
    Object.keys(run).forEach(k => { run[k] += per[k] })

    const rates = (t) => {
      const perHr = t.hours > 0 ? t.net / t.hours : null
      const avgBb = t.hours > 0 ? t.bbWeighted / t.hours : 0
      return { dollarPerHr: perHr, bbPerHr: perHr != null && avgBb > 0 ? perHr / avgBb : null, winningSessionPct: t.sessions > 0 ? (t.wins / t.sessions) * 100 : null }
    }
    const source = chart.mode === 'cumulative' ? run : per
    const values = { net: source.net, sessions: source.sessions, hours: source.hours, hands: source.hands, ...rates(source) }

    let target = null
    if (targetValue != null) {
      if (!cumulativeMetric) target = targetValue
      else if (chart.mode === 'cumulative') target = targetValue * throughFraction(b.end)
      else if (chart.group === 'week') target = targetValue / (totalDays / 7)
      else if (chart.group === 'month') target = targetValue / (totalDays / 30.4375)
    }

    return {
      key: b.key, label: b.label, start: b.start, end: b.end, sessions: b.sessions, hours: b.hours, net: b.net,
      value: round(values[chart.metric], ROUND[chart.metric]), target: round(target, ROUND[chart.metric] + (target != null && target < 10 ? 1 : 0)),
    }
  })

  return { points, targetValue, targetNote, metric: chart.metric }
}
