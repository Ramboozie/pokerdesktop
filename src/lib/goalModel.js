// A goal is a dated stretch of play with optional targets, and a choice of what its page shows.
//   { id, title, kind: 'season' | 'phase' | 'month' | 'custom', description, start, end,   (days as YYYY-MM-DD)
//     targets:    { net, dollarPerHr, bbPerHr, sessions, hours, hands, winningSessionPct, studyHours }  (only the ones set)
//     show:       { progress, graphs, timeline, milestones, resources, notes }
//     charts:     [{ id, metric, kind, group, mode, target }]   (see CHART_* below)
//     stages:     [{ id, label, start, end, color }]            (bars on the timeline)
//     milestones: [{ id, text, date, done }]
//     resources:  [{ id, type: 'curriculum' | 'link' | 'note', title, url, hours, done, refId }]
//     notes }
// Goals are the source of truth for the date ranges used as filters across the app.
import { v4 as uuid } from 'uuid'
import { deriveGoalPeriods, isoDay, seasonDate } from './goalPeriods.js'

export const GOAL_KINDS = [
  { id: 'season', label: 'Season' },
  { id: 'phase', label: 'Phase' },
  { id: 'month', label: 'Month' },
  { id: 'custom', label: 'Custom' },
]

// kind 'cumulative' adds up over the period (compared against how much of the time has passed);
// kind 'rate' is an average (compared straight against its target).
export const GOAL_METRICS = [
  { key: 'net', label: 'Net profit', unit: '$', kind: 'cumulative', step: 100, hint: 'Total won or lost' },
  { key: 'dollarPerHr', label: '$ per hour', unit: '$/hr', kind: 'rate', step: 5, hint: 'Net divided by hours played' },
  { key: 'bbPerHr', label: 'BB per hour', unit: 'BB/hr', kind: 'rate', step: 1, hint: '$/hr in big blinds of the stakes played' },
  { key: 'sessions', label: 'Sessions played', unit: '', kind: 'cumulative', step: 1, hint: 'Finished sessions' },
  { key: 'hours', label: 'Hours played', unit: 'h', kind: 'cumulative', step: 1, hint: 'Time at the table' },
  { key: 'hands', label: 'Hands logged', unit: '', kind: 'cumulative', step: 10, hint: 'Hands recorded in pokerapp' },
  { key: 'winningSessionPct', label: 'Winning sessions', unit: '%', kind: 'rate', step: 5, hint: 'Share of sessions that ended up' },
  { key: 'studyHours', label: 'Study hours', unit: 'h', kind: 'cumulative', step: 1, hint: 'Hours of linked study items marked done' },
]

export const GOAL_SECTIONS = [
  { key: 'progress', label: 'Progress', hint: 'Targets against what you have done' },
  { key: 'graphs', label: 'Graphs', hint: 'Trend charts for the period' },
  { key: 'timeline', label: 'Timeline', hint: 'The period with milestones and sessions on it' },
  { key: 'milestones', label: 'Milestones', hint: 'A dated checklist' },
  { key: 'resources', label: 'Resources', hint: 'Study items and links, with hours' },
  { key: 'notes', label: 'Notes', hint: 'Free text' },
]

export const DEFAULT_SHOW = { progress: true, graphs: true, timeline: true, milestones: true, resources: true, notes: true }

// ── charts ──────────────────────────────────────────────────────────────────────────────────────
// A goal has a list of charts. Each one: { id, metric, kind, group, mode, target }
//   metric: what is plotted        kind:  line | bar | area
//   group:  one point per session / week / month
//   mode:   'per' (each period on its own) or 'cumulative' (running total; for rates, the running average)
//   target: draw the goal's target for that metric (a pace line for running totals)
export const CHART_METRICS = [
  { key: 'net', label: 'Net profit', unit: '$' },
  { key: 'dollarPerHr', label: '$ per hour', unit: '$/hr' },
  { key: 'bbPerHr', label: 'BB per hour', unit: 'BB/hr' },
  { key: 'sessions', label: 'Sessions', unit: '' },
  { key: 'hours', label: 'Hours played', unit: 'h' },
  { key: 'hands', label: 'Hands logged', unit: '' },
  { key: 'winningSessionPct', label: 'Winning sessions', unit: '%' },
]
export const CHART_KINDS = [{ id: 'line', label: 'Line' }, { id: 'bar', label: 'Bars' }, { id: 'area', label: 'Area' }]
export const CHART_GROUPS = [{ id: 'session', label: 'Each session' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]
export const CHART_MODES = [{ id: 'per', label: 'Per period' }, { id: 'cumulative', label: 'Running total / average' }]

export const CHART_PRESETS = [
  { id: 'net', label: 'Net result vs. pace', chart: { metric: 'net', kind: 'line', group: 'session', mode: 'cumulative', target: true } },
  { id: 'rate', label: '$/hr by week', chart: { metric: 'dollarPerHr', kind: 'line', group: 'week', mode: 'per', target: true } },
  { id: 'sessions', label: 'Sessions per week', chart: { metric: 'sessions', kind: 'bar', group: 'week', mode: 'per', target: true } },
  { id: 'hours', label: 'Hours per week', chart: { metric: 'hours', kind: 'bar', group: 'week', mode: 'per', target: true } },
  { id: 'bb', label: 'BB/hr by week', chart: { metric: 'bbPerHr', kind: 'line', group: 'week', mode: 'per', target: true } },
  { id: 'win', label: 'Winning sessions, running', chart: { metric: 'winningSessionPct', kind: 'line', group: 'session', mode: 'cumulative', target: true } },
  { id: 'hands', label: 'Hands logged per week', chart: { metric: 'hands', kind: 'bar', group: 'week', mode: 'per', target: false } },
]
export const DEFAULT_CHART_PRESETS = ['net', 'rate', 'sessions']

const oneOf = (list, value, fallback) => (list.some(x => (x.id || x.key) === value) ? value : fallback)

export function normalizeChart(c = {}) {
  return {
    id: c.id || uuid(),
    metric: oneOf(CHART_METRICS, c.metric, 'net'),
    kind: oneOf(CHART_KINDS, c.kind, 'line'),
    group: oneOf(CHART_GROUPS, c.group, 'week'),
    mode: c.mode === 'cumulative' ? 'cumulative' : 'per',
    target: c.target !== false,
  }
}

export const chartsFromPresets = (ids) => ids.map(id => CHART_PRESETS.find(p => p.id === id)).filter(Boolean).map(p => normalizeChart(p.chart))

// Goals saved before charts were configurable stored three on/off flags.
export function chartsFromLegacyGraphs(graphs) {
  const g = { net: true, rate: true, volume: true, ...(graphs || {}) }
  return chartsFromPresets([g.net && 'net', g.rate && 'rate', g.volume && 'sessions', g.volume && 'hours'].filter(Boolean))
}

// ── timeline stages: labelled bars inside a goal's dates ───────────────────────────────────────
export const STAGE_COLORS = ['emerald', 'sky', 'amber', 'violet', 'rose', 'teal']

export function normalizeStage(st = {}, index = 0) {
  return {
    id: st.id || uuid(),
    label: st.label || '',
    start: st.start || '',
    end: st.end || '',
    color: STAGE_COLORS.includes(st.color) ? st.color : STAGE_COLORS[index % STAGE_COLORS.length],
  }
}

// ── dates ───────────────────────────────────────────────────────────────────────────────────────
const toDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (iso, n) => { const d = toDate(iso); return isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)) }
export const daysBetween = (a, b) => {
  const [ay, am, ad] = a.split('-').map(Number), [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}
export const monthStart = (iso) => `${iso.slice(0, 7)}-01`
export const monthEnd = (iso) => { const d = toDate(iso); return isoDay(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }

// ── building and cleaning goals ─────────────────────────────────────────────────────────────────
const METRIC_KEYS = GOAL_METRICS.map(m => m.key)

export function cleanTargets(targets) {
  const out = {}
  METRIC_KEYS.forEach(k => {
    const v = Number(targets && targets[k])
    if (targets && targets[k] != null && targets[k] !== '' && Number.isFinite(v) && v > 0) out[k] = v
  })
  return out
}

// Fills in anything missing, so goals from older saves or from forms are always complete.
export function normalizeGoal(g) {
  return {
    id: g.id || uuid(),
    title: g.title || '',
    kind: GOAL_KINDS.some(k => k.id === g.kind) ? g.kind : 'custom',
    description: g.description || '',
    start: g.start || '',
    end: g.end || '',
    targets: cleanTargets(g.targets),
    show: { ...DEFAULT_SHOW, ...(g.show || {}) },
    charts: Array.isArray(g.charts) ? g.charts.map(normalizeChart) : g.graphs ? chartsFromLegacyGraphs(g.graphs) : chartsFromPresets(DEFAULT_CHART_PRESETS),
    stages: (g.stages || []).map(normalizeStage),
    milestones: (g.milestones || []).map(m => ({ id: m.id || uuid(), text: m.text || '', date: m.date || '', done: !!m.done })),
    resources: (g.resources || []).map(r => ({
      id: r.id || uuid(), type: r.type || 'link', title: r.title || '', url: r.url || '',
      hours: r.hours != null && Number.isFinite(Number(r.hours)) && Number(r.hours) >= 0 ? Number(r.hours) : null,
      done: !!r.done, refId: r.refId || '',
    })),
    notes: g.notes || '',
  }
}

export const newGoal = (overrides = {}) => normalizeGoal(overrides)

export function validateGoal(g) {
  const errors = []
  if (!String(g.title || '').trim()) errors.push('Give the goal a name.')
  if (!g.start || !g.end) errors.push('Choose a start and an end date.')
  else if (g.end < g.start) errors.push('The end date is before the start date.')
  return errors
}

// ── starting points offered when creating a goal ───────────────────────────────────────────────
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const GOAL_TEMPLATES = [
  {
    id: 'blank', label: 'Blank', hint: 'Start from nothing',
    build: (today) => ({ title: '', kind: 'custom', start: today, end: addDays(today, 29) }),
  },
  {
    id: 'monthProfit', label: 'Monthly profit', hint: 'Profit, hourly rate and volume for one month',
    build: (today) => ({
      title: `${MONTH_NAMES[toDate(today).getMonth()]} profit goal`, kind: 'month', start: monthStart(today), end: monthEnd(today),
      targets: { net: 4000, dollarPerHr: 100, sessions: 6, hours: 36 },
    }),
  },
  {
    id: 'volume', label: 'Volume', hint: 'Sessions and hours, no money target',
    build: (today) => ({
      title: 'Volume goal', kind: 'custom', start: today, end: addDays(today, 27), targets: { sessions: 6, hours: 36 },
      charts: chartsFromPresets(['sessions', 'hours']), show: { resources: false },
    }),
  },
  {
    id: 'study', label: 'Study', hint: 'Study hours with linked courses and links',
    build: (today) => ({
      title: 'Study goal', kind: 'custom', start: today, end: addDays(today, 27), targets: { studyHours: 10 },
      show: { graphs: false },
    }),
  },
  {
    id: 'season', label: 'Season', hint: 'The whole season',
    build: (today, plan) => ({
      title: (plan && plan.name) || 'Season goal', kind: 'season',
      start: (plan && plan.seasonStart) || today, end: (plan && plan.seasonEnd) || addDays(today, 179), targets: { dollarPerHr: 100 },
    }),
  },
]

export function goalFromTemplate(templateId, today, plan) {
  const t = GOAL_TEMPLATES.find(x => x.id === templateId) || GOAL_TEMPLATES[0]
  return newGoal(t.build(today, plan))
}

// Quick date ranges for the builder.
export const RANGE_PRESETS = [
  { id: 'month', label: 'This month', range: (today) => [monthStart(today), monthEnd(today)] },
  { id: '4w', label: 'Next 4 weeks', range: (today) => [today, addDays(today, 27)] },
  { id: '90d', label: 'Next 90 days', range: (today) => [today, addDays(today, 89)] },
  { id: 'season', label: 'Plan season', range: (today, plan) => (plan && plan.seasonStart && plan.seasonEnd ? [plan.seasonStart, plan.seasonEnd] : null) },
]

// ── goals as filter periods ─────────────────────────────────────────────────────────────────────
export const goalsToPeriods = (goals) => (goals || []).filter(g => g.start && g.end).map(g => ({
  id: g.id, kind: g.kind, label: g.title || 'Untitled goal', start: g.start, end: g.end,
  targetDollarHr: g.targets && g.targets.dollarPerHr != null ? g.targets.dollarPerHr : null,
  targetNet: g.targets && g.targets.net != null ? g.targets.net : null,
  note: g.description || '',
}))

// ── turning the existing plan text into goals (done once, when a plan has no goals yet) ─────────
export function parseRuntimeHours(text) {
  const h = String(text || '').match(/(\d+)\s*h/), m = String(text || '').match(/(\d+)\s*m/)
  if (!h && !m) return null
  return Math.round((((h ? Number(h[1]) : 0) + (m ? Number(m[1]) / 60 : 0)) * 10)) / 10
}

// The curriculum rows of a plan, ready to link to a goal. refId is stable ("sectionId:rowIndex").
export function curriculumItems(plan) {
  const sections = (plan && plan.content && plan.content.sections) || []
  const items = []
  const add = (sectionId, group, titleOf, hoursCell) => {
    const s = sections.find(x => x.id === sectionId)
    ;((s && s.rows) || []).forEach((row, i) => {
      const cells = Array.isArray(row) ? row : (row.cells || [])
      items.push({ refId: `${sectionId}:${i}`, group, sectionId, title: titleOf(cells), hours: parseRuntimeHours(cells[hoursCell]) })
    })
  }
  add('phase1-curriculum', 'Phase 1 · Fast Track Poker', c => `Week ${c[0]}: ${c[1]}`, 2)
  add('phase2-curriculum', 'Phase 2 · Blueprint / Crushing NL', c => `Weeks ${c[0]}: ${c[1]}`, 2)
  add('phase3-curriculum', 'Phase 3 · Leak-driven modules', c => `${c[1]} (${c[2]} lessons)`, 3)
  add('clp-roadmap', 'CrushLivePoker courses', c => String(c[0] || '').split(' — ')[0], 2)
  return items
}

const SEED_RESOURCE_GOALS = { 'phase-1': 'phase1-curriculum', 'phase-2': 'phase2-curriculum', 'phase-3': 'phase3-curriculum', season: 'clp-roadmap' }

// A season goal shows its phases as stages on its timeline.
export const stagesFromPhases = (goals) => goals
  .filter(g => g.kind === 'phase' && g.start && g.end)
  .sort((a, b) => a.start.localeCompare(b.start))
  .map((g, i) => normalizeStage({ label: g.title, start: g.start, end: g.end }, i))

// Saved season goals that predate stages get their phases as stages (once).
export const withSeasonStages = (goals) => goals.map(g =>
  g.kind === 'season' && !Array.isArray(g.stages) ? { ...g, stages: stagesFromPhases(goals) } : g)

export function seedGoals(plan) {
  const periods = deriveGoalPeriods(plan)
  const items = curriculumItems(plan)
  const sections = (plan && plan.content && plan.content.sections) || []

  const milestones = []
  const ms = sections.find(s => s.id === 'milestones')
  ;((ms && ms.items) || []).forEach(item => {
    const dates = [...String(item.date || '').matchAll(/([A-Za-z]{3,})\s+(\d{1,2})/g)]
    dates.forEach(m => {
      const date = plan.seasonStart ? seasonDate(m[1], m[2], plan.seasonStart) : null
      if (date) milestones.push({ text: item.text, date, done: !!item.done })
    })
  })

  const seeded = periods.map(p => {
    const sectionId = SEED_RESOURCE_GOALS[p.id]
    return newGoal({
      id: p.id, title: p.label, kind: p.kind, start: p.start, end: p.end,
      description: p.kind === 'month' && p.note ? `Plan target: ${p.note}` : '',
      targets: { dollarPerHr: p.targetDollarHr, net: p.targetNet },
      milestones: p.id === 'season' ? milestones : [],
      resources: items.filter(i => i.sectionId === sectionId).map(i => ({ type: 'curriculum', title: i.title, hours: i.hours, refId: i.refId })),
    })
  })
  const phaseStages = stagesFromPhases(seeded)
  return seeded.map(g => (g.kind === 'season' ? { ...g, stages: phaseStages } : g))
}
