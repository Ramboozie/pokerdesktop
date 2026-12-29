// Named range library in localStorage: [{name, text}] in Flopzilla format.
const KEY = 'pp-named-ranges'

export function loadNamedRanges() {
  try {
    const raw = localStorage.getItem(KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr.filter((r) => r && r.name && typeof r.text === 'string') : []
  } catch {
    return []
  }
}

export function saveNamedRange(name, text) {
  const all = loadNamedRanges().filter((r) => r.name !== name)
  all.push({ name, text })
  all.sort((a, b) => a.name.localeCompare(b.name))
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch { /* storage full or unavailable */ }
  return all
}

export function deleteNamedRange(name) {
  const all = loadNamedRanges().filter((r) => r.name !== name)
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch { /* ignore */ }
  return all
}
