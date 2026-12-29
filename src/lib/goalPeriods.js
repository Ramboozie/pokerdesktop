// Goal periods: the dated stretches of a plan that results are measured against, and that can be used
// as a date filter anywhere in the app. They are derived from the plan's own content, so editing the
// plan text (phase dates, monthly targets) changes the periods:
//   - Season: the plan's season start/end
//   - Phases: from the "Phase 1 · Oct 5 – Nov 1" tags in the Phase Overview cards
//   - Months: from the Monthly Targets rows (monthKey), with the $/hr and $ targets in their cells

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = n => String(n).padStart(2, '0')
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const dayOf = (iso) => isoDay(new Date(iso))

const lastDayOfMonth = (year, month1) => new Date(year, month1, 0).getDate()

// First dollar amount in a cell, e.g. "~$85-100/hr" -> 85, "$4,000" -> 4000, "n/a" -> null.
export function firstDollarAmount(text) {
  const m = String(text || '').replace(/,/g, '').match(/\$\s*([\d.]+)/)
  return m ? parseFloat(m[1]) : null
}

// A month name + day, placed in the season: months on/after the season's start month belong to the
// start year, earlier ones to the following year (a season runs Sep/Oct -> Apr).
export function seasonDate(monthName, day, seasonStart) {
  const month = MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) + 1
  if (!month) return null
  const [sy, sm] = seasonStart.split('-').map(Number)
  const year = month >= sm ? sy : sy + 1
  return `${year}-${pad(month)}-${pad(Number(day))}`
}

const PHASE_TAG = /^Phase\s+(\d+)\s*[·•|-]\s*([A-Za-z]+)\s+(\d{1,2})\s*[–—-]\s*([A-Za-z]+)\s+(\d{1,2})/

export function deriveGoalPeriods(plan) {
  if (!plan || !plan.content) return []
  const { seasonStart, seasonEnd } = plan
  const sections = plan.content.sections || []
  const periods = []

  const strip = (plan.content.goalStrip || []).find(g => /\$\s*\/\s*hr/i.test(g.label || ''))
  periods.push({
    id: 'season', kind: 'season', label: plan.name || 'Season', start: seasonStart, end: seasonEnd,
    targetDollarHr: strip ? firstDollarAmount(strip.value) : null, targetNet: null, note: '',
  })

  const monthly = sections.find(s => s.type === 'monthly')
  const monthRows = monthly ? monthly.rows : []
  const monthTargetByPhase = {}
  monthRows.forEach(r => {
    const phase = String((r.cells || [])[1] || '').trim()
    const t = firstDollarAmount((r.cells || [])[5])
    if (phase && t != null) (monthTargetByPhase[phase] = monthTargetByPhase[phase] || []).push(t)
  })

  const phaseCards = sections.find(s => s.id === 'phase-overview')
  ;((phaseCards && phaseCards.items) || []).forEach(item => {
    const m = String(item.tag || '').match(PHASE_TAG)
    if (!m || !seasonStart) return
    const start = seasonDate(m[2], m[3], seasonStart)
    const end = seasonDate(m[4], m[5], seasonStart)
    if (!start || !end) return
    const targets = monthTargetByPhase[m[1]] || []
    periods.push({
      id: `phase-${m[1]}`, kind: 'phase', label: `Phase ${m[1]} · ${item.title}`, start, end,
      targetDollarHr: targets.length ? Math.round(targets.reduce((a, b) => a + b, 0) / targets.length) : null,
      targetNet: null, note: targets.length ? 'average of the monthly $/hr targets' : '',
    })
  })

  monthRows.forEach(r => {
    if (!r.monthKey) return
    const [y, mo] = r.monthKey.split('-').map(Number)
    if (!y || !mo) return
    const monthEnd = `${y}-${pad(mo)}-${pad(lastDayOfMonth(y, mo))}`
    const netText = String((r.cells || [])[6] || '')
    const exactNet = /^\s*\$[\d,]+\s*$/.test(netText) ? firstDollarAmount(netText) : null
    periods.push({
      id: `month-${r.monthKey}`, kind: 'month', label: `${MONTH_NAMES[mo - 1]} ${y}`,
      start: `${y}-${pad(mo)}-01`, end: seasonEnd && seasonEnd < monthEnd ? seasonEnd : monthEnd,
      targetDollarHr: firstDollarAmount((r.cells || [])[5]), targetNet: exactNet, note: netText,
    })
  })

  return periods
}

export const KIND_LABELS = { season: 'Season', phase: 'Phases', month: 'Months', custom: 'Your goals' }

export const periodById = (periods, id) => periods.find(p => p.id === id) || null

export function periodsContaining(periods, day) {
  return periods.filter(p => p.start <= day && day <= p.end)
}

export const formatRange = (start, end) => {
  const f = d => { const [y, m, day] = d.split('-').map(Number); return `${MONTH_NAMES[m - 1]} ${day}, ${y}` }
  return start && end ? `${f(start)} – ${f(end)}` : start ? `from ${f(start)}` : end ? `until ${f(end)}` : 'all time'
}
