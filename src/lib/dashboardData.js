// Everything the Dashboard (and the shared filters) compute from the imported sessions and hands.
// Pure functions: filters in, numbers out.
import { dayOf, isoDay } from './goalPeriods.js'
import { aggregateStats, heroDecisions, handMatchesStat, LOW_SAMPLE_THRESHOLD } from './statsEngine.js'
import { sessionHours, sessionNet, sessionBigBlind } from './pokerBridge.js'
import { POSITIONS } from '../constants/gameConstants.js'

export const ALL = 'all'
export const STREETS = ['preflop', 'flop', 'turn', 'river']

// ── Base filters: shared by the Dashboard and the Hands page ───────────────────────────────────
export const EMPTY_FILTERS = { periodId: ALL, from: '', to: '', stakes: ALL, venue: ALL, gameStyle: ALL, position: ALL }

// The date range a filter selects: a goal period, a custom range, or everything.
export function resolveRange(filters, periods = []) {
  if (filters.periodId === 'custom') return { from: filters.from || '', to: filters.to || '' }
  const p = periods.find(x => x.id === filters.periodId)
  return p ? { from: p.start, to: p.end } : { from: '', to: '' }
}

const sessionFilterActive = (f) => f.periodId !== ALL || f.stakes !== ALL || f.venue !== ALL || f.gameStyle !== ALL

export function filterData({ sessions, hands }, filters, periods = []) {
  const { from, to } = resolveRange(filters, periods)
  const keep = sessions.filter(s => {
    const day = dayOf(s.startedAt)
    if (from && day < from) return false
    if (to && day > to) return false
    if (filters.stakes !== ALL && s.stakes !== filters.stakes) return false
    if (filters.venue !== ALL && (s.venue || '') !== filters.venue) return false
    if (filters.gameStyle !== ALL && !(s.gameStyle || []).includes(filters.gameStyle)) return false
    return true
  })
  const ids = new Set(keep.map(s => s.id))
  const sessionScoped = sessionFilterActive(filters)
  const keepHands = hands.filter(h => {
    if (filters.position !== ALL && h.position !== filters.position) return false
    return sessionScoped ? ids.has(h.sessionId) : true
  })
  return { sessions: keep, hands: keepHands, range: { from, to } }
}

export function filterOptions(sessions) {
  const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort()
  return {
    stakes: uniq(sessions.map(s => s.stakes)),
    venues: uniq(sessions.map(s => s.venue)),
    gameStyles: uniq(sessions.flatMap(s => s.gameStyle || [])),
  }
}

// A remembered filter may point at something that no longer exists (another plan, other data).
// Anything unknown falls back to "all" so the Dashboard can never be stuck on an empty view.
export function sanitizeFilters(filters, periods, options) {
  const f = { ...EMPTY_FILTERS, ...filters }
  if (f.periodId !== ALL && f.periodId !== 'custom' && !periods.some(p => p.id === f.periodId)) f.periodId = ALL
  if (f.stakes !== ALL && !options.stakes.includes(f.stakes)) f.stakes = ALL
  if (f.venue !== ALL && !options.venues.includes(f.venue)) f.venue = ALL
  if (f.gameStyle !== ALL && !options.gameStyles.includes(f.gameStyle)) f.gameStyle = ALL
  if (f.position !== ALL && !POSITIONS.includes(f.position)) f.position = ALL
  return f
}

export const activeFilterCount = (f) =>
  [f.periodId !== ALL, f.stakes !== ALL, f.venue !== ALL, f.gameStyle !== ALL, f.position !== ALL].filter(Boolean).length

// ── Results ─────────────────────────────────────────────────────────────────────────────────────
const isFinished = (s) => (s.endedAt || s.manualMinutes != null) && sessionHours(s) > 0

// Results over finished sessions: money, time, and rates.
export function summarizeResults(sessions, hands) {
  const done = sessions.filter(isFinished)
  const nets = done.map(s => sessionNet(s, hands))
  const hours = done.reduce((t, s) => t + sessionHours(s), 0)
  const net = nets.reduce((t, n) => t + n, 0)
  const bbWeighted = done.reduce((t, s) => t + sessionBigBlind(s) * sessionHours(s), 0)
  const dollarPerHr = hours > 0 ? net / hours : null
  const avgBb = hours > 0 ? bbWeighted / hours : 0
  const handIds = new Set(hands.map(h => h.id))
  return {
    sessions: done.length,
    hours,
    net,
    dollarPerHr,
    bbPerHr: dollarPerHr != null && avgBb > 0 ? dollarPerHr / avgBb : null,
    avgSession: done.length ? net / done.length : null,
    winningSessionPct: done.length ? (nets.filter(n => n > 0).length / done.length) * 100 : null,
    bestSession: nets.length ? Math.max(...nets) : null,
    worstSession: nets.length ? Math.min(...nets) : null,
    hands: handIds.size,
    handsPerHour: hours > 0 ? handIds.size / hours : null,
  }
}

// ── Trend charts: finished sessions grouped by month, week (Mon-Sun) or single session ─────────
export const GRANULARITIES = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'session', label: 'Session' },
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = n => String(n).padStart(2, '0')

function bucketOf(session, granularity) {
  const d = new Date(session.startedAt)
  const y = d.getFullYear(), m = d.getMonth()
  if (granularity === 'month') {
    return { key: `${y}-${pad(m + 1)}`, label: `${MONTHS[m]} '${String(y).slice(2)}`, start: `${y}-${pad(m + 1)}-01`, end: isoDay(new Date(y, m + 1, 0)) }
  }
  if (granularity === 'week') {
    const monday = new Date(y, m, d.getDate() - ((d.getDay() + 6) % 7))
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
    return { key: isoDay(monday), label: `${MONTHS[monday.getMonth()]} ${monday.getDate()}`, start: isoDay(monday), end: isoDay(sunday) }
  }
  const day = isoDay(d)
  return { key: session.id, label: `${MONTHS[m]} ${d.getDate()}`, start: day, end: day }
}

// Month buckets also carry that month's $/hr goal; months with a goal but no play are included (empty)
// when they overlap `range`, so the target line is visible before the sessions exist.
export function aggregateBuckets(sessions, hands, granularity, { periods = [], range = { from: '', to: '' } } = {}) {
  const buckets = new Map()
  const ordered = sessions.filter(isFinished).sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))
  ordered.forEach(s => {
    const b = bucketOf(s, granularity)
    if (!buckets.has(b.key)) buckets.set(b.key, { ...b, sessions: 0, hours: 0, net: 0, bbWeighted: 0, sessionIds: [], stakes: s.stakes, venue: s.venue })
    const acc = buckets.get(b.key)
    const hours = sessionHours(s)
    acc.sessions += 1
    acc.hours += hours
    acc.net += sessionNet(s, hands)
    acc.bbWeighted += sessionBigBlind(s) * hours
    acc.sessionIds.push(s.id)
  })

  if (granularity === 'month') {
    periods.filter(p => p.kind === 'month' && (!range.to || p.start <= range.to) && (!range.from || p.end >= range.from)).forEach(p => {
      const key = p.start.slice(0, 7)
      if (!buckets.has(key)) {
        const [y, m] = key.split('-').map(Number)
        buckets.set(key, { key, label: `${MONTHS[m - 1]} '${String(y).slice(2)}`, start: p.start, end: p.end, sessions: 0, hours: 0, net: 0, bbWeighted: 0, sessionIds: [] })
      }
    })
  }

  return [...buckets.values()].sort((a, b) => a.start.localeCompare(b.start) || a.key.localeCompare(b.key)).map(b => {
    const dollarPerHr = b.hours > 0 ? b.net / b.hours : null
    const avgBb = b.hours > 0 ? b.bbWeighted / b.hours : 0
    const target = granularity === 'month' ? periods.find(p => p.kind === 'month' && p.start.slice(0, 7) === b.key) : null
    return {
      key: b.key, label: b.label, start: b.start, end: b.end, sessions: b.sessions, sessionIds: b.sessionIds,
      stakes: b.stakes, venue: b.venue,
      hours: b.hours, net: b.net, dollarPerHr, bbPerHr: dollarPerHr != null && avgBb > 0 ? dollarPerHr / avgBb : null,
      targetDollarHr: target ? target.targetDollarHr : null,
    }
  })
}

// ── Poker stats ─────────────────────────────────────────────────────────────────────────────────
// VPIP and PFR are deliberately not here: only hands you were involved in are logged, so "how often did I
// play a hand" is close to 100% by construction. Every stat below is measured against its own chances.
const sumStat = (stats, keys) => {
  const t = keys.reduce((a, k) => ({ made: a.made + (stats[k]?.made || 0), opportunity: a.opportunity + (stats[k]?.opportunity || 0) }), { made: 0, opportunity: 0 })
  return t.opportunity > 0 ? { ...t, pct: (t.made / t.opportunity) * 100, lowSample: t.opportunity < LOW_SAMPLE_THRESHOLD } : null
}

export const STAT_ROWS = [
  { key: 'threeBet', label: '3-Bet', hint: 'Re-raised a single open', keys: ['threeBet'] },
  { key: 'foldToThreeBet', label: 'Fold to 3-Bet', hint: 'Folded after opening and being 3-bet', keys: ['foldToThreeBet'] },
  { key: 'cbet', label: 'C-Bet (flop)', hint: 'Bet the flop as the preflop aggressor', keys: ['cbet'] },
  { key: 'foldToCbet', label: 'Fold to C-Bet', hint: 'Folded to a flop c-bet', keys: ['foldToCbet'] },
  { key: 'delayed', label: 'Delayed C-Bet (turn)', hint: 'Checked the flop as aggressor, bet the turn', keys: ['delayedCbet_turn'] },
  { key: 'donk', label: 'Donk Bet', hint: "Led into the previous street's aggressor (flop, turn, river)", keys: ['donk_flop', 'donk_turn', 'donk_river'] },
  { key: 'probe', label: 'Probe Bet', hint: 'Bet after the aggressor checked (flop, turn, river)', keys: ['probe_flop', 'probe_turn', 'probe_river'] },
]

export function statRows(hands) {
  const stats = aggregateStats(hands)
  return STAT_ROWS.map(r => ({ ...r, ...(sumStat(stats, r.keys) || { made: 0, opportunity: 0, pct: null, lowSample: false }) }))
}

// One row per seat: how many hands from there, how they ended, and the situational stats.
export function positionTable(hands) {
  const rows = POSITIONS.map(position => {
    const group = hands.filter(h => h.position === position)
    const stats = aggregateStats(group)
    const won = group.filter(h => h.result === 'won' || h.result === 'bluff-success').length
    const lost = group.filter(h => h.result === 'lost' || h.result === 'bluff-fail').length
    return {
      position, hands: group.length, won, lost,
      threeBet: sumStat(stats, ['threeBet']), foldToThreeBet: sumStat(stats, ['foldToThreeBet']),
      cbet: sumStat(stats, ['cbet']), foldToCbet: sumStat(stats, ['foldToCbet']),
    }
  })
  return rows.filter(r => r.hands > 0)
}

// Every decision you made, by street and by whether you were facing a bet: what you did each time.
export const DECISION_ACTIONS = ['fold', 'call', 'check', 'bet', 'raise']
export const CONTEXT_LABELS = { open: 'Not facing a bet', facing: 'Facing a bet' }

export function decisionTable(hands) {
  const rows = {}
  hands.forEach(h => heroDecisions(h).forEach(d => {
    const r = (rows[`${d.street}|${d.context}`] = rows[`${d.street}|${d.context}`] || { street: d.street, context: d.context, n: 0, counts: Object.fromEntries(DECISION_ACTIONS.map(a => [a, 0])) })
    if (r.counts[d.action] != null) { r.counts[d.action] += 1; r.n += 1 }
  }))
  return STREETS.flatMap(street => ['open', 'facing'].map(c => rows[`${street}|${c}`])).filter(Boolean)
    .map(r => ({ ...r, lowSample: r.n < LOW_SAMPLE_THRESHOLD }))
}

// How reliable the live reads were, by category.
export function readsSummary(hands) {
  const by = {}
  hands.forEach(h => {
    const r = h.liveRead
    if (!r || !r.category) return
    const c = (by[r.category] = by[r.category] || { category: r.category, reads: 0, correct: 0, incorrect: 0 })
    c.reads += 1
    if (r.outcome === 'correct') c.correct += 1
    else if (r.outcome === 'incorrect') c.incorrect += 1
  })
  return Object.values(by).map(c => {
    const decided = c.correct + c.incorrect
    return { ...c, pending: c.reads - decided, accuracy: decided > 0 ? (c.correct / decided) * 100 : null, lowSample: decided < LOW_SAMPLE_THRESHOLD }
  }).sort((a, b) => b.reads - a.reads)
}

// ── Hand filters: what the Hands page adds on top of the base filters ──────────────────────────
// Every clickable number on the Dashboard opens the Hands page with one of these set, so the hands
// listed are exactly the ones behind the number.
export const EMPTY_HAND_FILTERS = {
  result: ALL,          // 'won' | 'lost' | 'chopped' | 'folded' | 'bluff-success' | 'bluff-fail' | 'win' (won + bluff-success) | 'loss' (lost + bluff-fail)
  sessionId: ALL,
  street: ALL, context: ALL, action: ALL,   // a decision you made: on this street, facing / not facing a bet, this action
  readCategory: ALL,    // a read type, or 'any' (hands that have a read)
  readOutcome: ALL,     // 'correct' | 'incorrect' | 'pending'
  stat: null,           // { key, kind: 'made' | 'chance' } of a STAT_ROWS row
}

const WIN = new Set(['won', 'bluff-success'])
const LOSS = new Set(['lost', 'bluff-fail'])

function resultMatches(hand, want) {
  if (want === ALL) return true
  if (want === 'win') return WIN.has(hand.result)
  if (want === 'loss') return LOSS.has(hand.result)
  return hand.result === want
}

export function applyHandFilters(hands, filters) {
  const f = { ...EMPTY_HAND_FILTERS, ...filters }
  const needsDecisions = f.street !== ALL || f.context !== ALL || f.action !== ALL
  const statRow = f.stat ? STAT_ROWS.find(r => r.key === f.stat.key) : null
  return hands.filter(h => {
    if (!resultMatches(h, f.result)) return false
    if (f.sessionId !== ALL && h.sessionId !== f.sessionId) return false
    if (f.readCategory !== ALL || f.readOutcome !== ALL) {
      const read = h.liveRead
      if (!read || !read.category) return false
      if (f.readCategory !== ALL && f.readCategory !== 'any' && read.category !== f.readCategory) return false
      if (f.readOutcome !== ALL) {
        const outcome = read.outcome === 'correct' || read.outcome === 'incorrect' ? read.outcome : 'pending'
        if (outcome !== f.readOutcome) return false
      }
    }
    if (needsDecisions && !heroDecisions(h).some(d =>
      (f.street === ALL || d.street === f.street) && (f.context === ALL || d.context === f.context) && (f.action === ALL || d.action === f.action))) return false
    if (statRow && !handMatchesStat(h, statRow.keys, f.stat.kind)) return false
    return true
  })
}

export const activeHandFilterCount = (filters) => {
  const f = { ...EMPTY_HAND_FILTERS, ...filters }
  return [
    f.result !== ALL, f.sessionId !== ALL, f.street !== ALL || f.context !== ALL || f.action !== ALL,
    f.readCategory !== ALL || f.readOutcome !== ALL, !!f.stat,
  ].filter(Boolean).length
}
