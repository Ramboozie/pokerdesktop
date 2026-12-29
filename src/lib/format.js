// Number formatting shared by the Dashboard and Goals pages. Missing numbers show as an em dash.
const DASH = '—'
const num = n => n != null && Number.isFinite(n)

export const money = (n, { sign = false } = {}) => {
  if (!num(n)) return DASH
  const r = Math.round(n)
  const body = `$${Math.abs(r).toLocaleString('en-US')}`
  return r < 0 ? `-${body}` : sign && r > 0 ? `+${body}` : body
}
export const moneyPerHr = n => (num(n) ? `${money(n)}/hr` : DASH)
export const decimal = (n, places = 1) => (num(n) ? n.toFixed(places) : DASH)
export const percent = (n, places = 0) => (num(n) ? `${n.toFixed(places)}%` : DASH)
export const hoursText = n => (num(n) ? `${n.toFixed(1)} h` : DASH)

// A goal metric value in its own unit (see GOAL_METRICS in goalModel.js).
export const formatMetric = (key, v) => {
  if (!num(v)) return DASH
  switch (key) {
    case 'net': return money(v)
    case 'dollarPerHr': return moneyPerHr(v)
    case 'bbPerHr': return `${decimal(v)} BB/hr`
    case 'hours': case 'studyHours': return hoursText(v)
    case 'winningSessionPct': return percent(v)
    default: return Math.round(v).toLocaleString('en-US')
  }
}

// Only http(s) links are ever made clickable; anything else (javascript:, file:, ...) is dropped.
export const safeUrl = (raw) => {
  const text = String(raw || '').trim()
  if (!text) return ''
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''
  } catch { return '' }
}
