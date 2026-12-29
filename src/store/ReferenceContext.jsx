import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { RANGE_SOURCES, SEATS } from '../lib/referenceData.js'
import { rangeStats } from '../lib/referenceCheck.js'

// Reference-range settings, kept in this browser. `enabled` is the master switch: when it is off, nothing that
// uses reference ranges (equity dropdown, replayer chip, the opens check) shows or runs.
const KEY = 'poker-planner-reference-v1'
export const CUSTOM = 'custom'
const DEFAULTS = { enabled: true, source: 'preflopwizard-9max', custom: {} }

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!raw || typeof raw !== 'object') return DEFAULTS
    const source = raw.source === CUSTOM || RANGE_SOURCES[raw.source] ? raw.source : DEFAULTS.source
    const custom = {}
    for (const seat of SEATS) if (raw.custom && typeof raw.custom[seat] === 'string') custom[seat] = raw.custom[seat]
    return { enabled: raw.enabled !== false, source, custom }
  } catch { return DEFAULTS }
}

// Text -> { text, keys, combos, pct } or null when empty / not a valid range.
function parseSeat(text) {
  if (!text || !text.trim()) return null
  try {
    const stats = rangeStats(text)
    return stats.combos ? { text, ...stats } : null
  } catch { return null }
}

const ReferenceContext = createContext(null)

export function ReferenceProvider({ children }) {
  const [settings, setSettings] = useState(load)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* storage full or unavailable */ } }, [settings])

  // seat -> { text, keys, combos, pct } for the chosen source, for every seat that has a valid range.
  const sourceRanges = useMemo(() => {
    const texts = settings.source === CUSTOM ? settings.custom : (RANGE_SOURCES[settings.source] || {}).ranges || {}
    const out = {}
    for (const seat of SEATS) { const parsed = parseSeat(texts[seat]); if (parsed) out[seat] = parsed }
    return out
  }, [settings.source, settings.custom])

  const value = useMemo(() => ({
    settings,
    enabled: settings.enabled,
    source: settings.source,
    sourceRanges,
    // What the rest of the app should use: nothing at all while the master switch is off.
    ranges: settings.enabled ? sourceRanges : {},
    setEnabled: (enabled) => setSettings((s) => ({ ...s, enabled })),
    setSource: (source) => setSettings((s) => ({ ...s, source })),
    setCustomRange: (seat, text) => setSettings((s) => ({ ...s, custom: { ...s.custom, [seat]: text } })),
  }), [settings, sourceRanges])

  return <ReferenceContext.Provider value={value}>{children}</ReferenceContext.Provider>
}

export const useReference = () => {
  const ctx = useContext(ReferenceContext)
  if (!ctx) throw new Error('useReference must be used within ReferenceProvider')
  return ctx
}
