// Villain range assignments for the replayer, persisted per hand+seat:
// localStorage 'pp-replay-ranges' = { [handId]: { [seat]: rangeText } }
const KEY = 'pp-replay-ranges'

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {}
  } catch {
    return {}
  }
}

export function getReplayRanges(handId) {
  return readAll()[handId] || {}
}

export function setReplayRange(handId, seat, text) {
  const all = readAll()
  const forHand = { ...(all[handId] || {}) }
  if (text) forHand[seat] = text
  else delete forHand[seat]
  all[handId] = forHand
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch { /* storage unavailable */ }
  return forHand
}
