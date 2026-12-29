// Bridges data from the `pokerapp` session tracker into the planner.
//
// Two paths, in priority order:
//   1. LIVE  — if this app is ever served from the same origin as pokerapp
//      (see README for the same-origin hosting note), pokerapp's data sits in
//      localStorage under POKERAPP_STORAGE_KEY and we can read it directly.
//   2. IMPORT — otherwise, the user exports a JSON backup from pokerapp
//      (History -> Backup) and imports it here. We cache the imported blob
//      in our own localStorage key so it persists across reloads.
//
// NOTE on the CSV export: pokerapp's CSV export is per-hand, not per-session,
// so it has no session duration or session-level net result. The JSON backup
// is the only source with accurate hours/$ needed for win-rate math.

export const POKERAPP_STORAGE_KEY = 'poker-notes-v1'
export const IMPORTED_DATA_KEY = 'poker-planner-imported-data-v1'

export function readLivePokerAppData() {
  try {
    const raw = localStorage.getItem(POKERAPP_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed.sessions)) return null
    return { sessions: parsed.sessions, hands: parsed.hands || [], tells: parsed.tells || [] }
  } catch {
    return null
  }
}

export function readImportedData() {
  try {
    const raw = localStorage.getItem(IMPORTED_DATA_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function storeImportedData(data) {
  localStorage.setItem(IMPORTED_DATA_KEY, JSON.stringify(data))
}

export function clearImportedData() {
  localStorage.removeItem(IMPORTED_DATA_KEY)
}

export function parseBackupFile(text) {
  const parsed = JSON.parse(text)
  if (!Array.isArray(parsed.sessions)) throw new Error('Not a valid pokerapp backup file (missing "sessions" array).')
  return { sessions: parsed.sessions, hands: parsed.hands || [], tells: parsed.tells || [], isSample: !!(parsed.meta && parsed.meta.sample) }
}

// Bundled simulated season for trying the pages out (public/sample-data). Flagged so it is never mistaken for real hands.
export const SAMPLE_DATA_URL = `${(import.meta.env && import.meta.env.BASE_URL) || './'}sample-data/pokerapp-sample.json`

export function sessionPnLFromHands(sessionId, hands) {
  return hands.filter(h => h.sessionId === sessionId).reduce((sum, h) => {
    const amt = Number(h.amount) || 0
    if (h.result === 'won' || h.result === 'bluff-success') return sum + amt
    if (h.result === 'lost' || h.result === 'bluff-fail' || h.result === 'folded') return sum - amt
    return sum
  }, 0)
}

export function sessionHours(session) {
  if (session.manualMinutes != null) return Math.max(session.manualMinutes, 0) / 60
  if (!session.endedAt) return 0
  const ms = new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()
  return Math.max(ms, 0) / 3600000
}

export function sessionNet(session, hands) {
  return session.sessionNet != null ? Number(session.sessionNet) : sessionPnLFromHands(session.id, hands)
}

export function sessionBigBlind(session) {
  const parts = (session.stakes || '').split('/').map(Number)
  return parts[1] || 5
}

export function monthKeyOf(iso) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Aggregates completed sessions into per-month rollups: sessions, hours, net,
// $/hr, and an hours-weighted average BB/hr.
export function aggregateByMonth(sessions, hands) {
  const byMonth = {}
  sessions.forEach(s => {
    if (!s.endedAt && s.manualMinutes == null) return
    const hours = sessionHours(s)
    if (hours <= 0) return
    const net = sessionNet(s, hands)
    const bb = sessionBigBlind(s)
    const key = monthKeyOf(s.startedAt)
    if (!byMonth[key]) byMonth[key] = { sessions: 0, hours: 0, net: 0, bbWeighted: 0 }
    byMonth[key].sessions += 1
    byMonth[key].hours += hours
    byMonth[key].net += net
    byMonth[key].bbWeighted += bb * hours
  })
  const result = {}
  for (const [key, m] of Object.entries(byMonth)) {
    const dollarPerHr = m.hours > 0 ? m.net / m.hours : 0
    const avgBb = m.hours > 0 ? m.bbWeighted / m.hours : 5
    result[key] = {
      sessions: m.sessions,
      hours: m.hours,
      net: m.net,
      dollarPerHr,
      bbPerHr: avgBb > 0 ? dollarPerHr / avgBb : 0,
    }
  }
  return result
}

// Flat, sorted list of hands enriched with their parent session's context
// (stakes, venue, date) for display in the Hand Review page.
export function enrichHands(sessions, hands) {
  const sessionById = Object.fromEntries(sessions.map(s => [s.id, s]))
  return hands
    .map(h => ({ ...h, session: sessionById[h.sessionId] || null }))
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
}
