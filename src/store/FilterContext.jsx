import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePlans } from './PlanContext.jsx'
import { useBridge } from './BridgeContext.jsx'
import { goalsToPeriods } from '../lib/goalModel.js'
import {
  EMPTY_FILTERS, EMPTY_HAND_FILTERS, filterData, filterOptions, sanitizeFilters, activeFilterCount, applyHandFilters, activeHandFilterCount,
} from '../lib/dashboardData.js'

const FilterContext = createContext(null)
const STORAGE_KEY = 'poker-planner-filters-v1'

const loadSaved = () => {
  try { return { ...EMPTY_FILTERS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } } catch { return EMPTY_FILTERS }
}

// Two layers of filters:
//  - base filters (period, stakes, venue, game style, position): shared by the Dashboard and the Hands page.
//    A goal period (season, phase or month from the active goals) is just a date range.
//  - hand filters (result, session, a decision, a read, a stat): only narrow the Hands page. Clicking a number
//    on the Dashboard sets one of these and opens the Hands page, which then lists exactly the hands behind it.
export function FilterProvider({ children }) {
  const { activePlan } = usePlans()
  const { sessions, hands } = useBridge()
  const [saved, setSaved] = useState(loadSaved)
  const [handFilters, setHandFiltersState] = useState(EMPTY_HAND_FILTERS)

  const periods = useMemo(() => goalsToPeriods(activePlan.goals), [activePlan.goals])
  const options = useMemo(() => filterOptions(sessions), [sessions])
  const filters = useMemo(() => sanitizeFilters(saved, periods, options), [saved, periods, options])
  const filtered = useMemo(() => filterData({ sessions, hands }, filters, periods), [sessions, hands, filters, periods])
  const handsView = useMemo(() => applyHandFilters(filtered.hands, handFilters), [filtered.hands, handFilters])
  const activePeriod = periods.find(p => p.id === filters.periodId) || null

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(filters)) } catch { /* ignore */ }
  }, [filters])

  const setFilter = (key, value) => setSaved(prev => ({ ...prev, ...filters, [key]: value }))
  const setFilters = (patch) => setSaved(prev => ({ ...prev, ...filters, ...patch }))
  const resetFilters = () => setSaved(EMPTY_FILTERS)

  const setHandFilter = (key, value) => setHandFiltersState(prev => ({ ...prev, [key]: value }))
  const setHandFilters = (patch) => setHandFiltersState(prev => ({ ...prev, ...patch }))
  const replaceHandFilters = (next) => setHandFiltersState({ ...EMPTY_HAND_FILTERS, ...next })
  const clearHandFilters = () => setHandFiltersState(EMPTY_HAND_FILTERS)

  return (
    <FilterContext.Provider value={{
      filters, setFilter, setFilters, resetFilters, activeCount: activeFilterCount(filters),
      periods, activePeriod, options, filtered,
      handFilters, setHandFilter, setHandFilters, replaceHandFilters, clearHandFilters,
      activeHandCount: activeHandFilterCount(handFilters), handsView,
    }}>
      {children}
    </FilterContext.Provider>
  )
}

export const useFilters = () => {
  const ctx = useContext(FilterContext)
  if (!ctx) throw new Error('useFilters must be used within FilterProvider')
  return ctx
}

// Opens the Hands page showing the hands behind a number. `base` adjusts the shared filters (e.g. a seat),
// `hand` sets the hand filters (e.g. a stat or a decision). Anything not mentioned is reset.
export function useDrill() {
  const { setFilters, replaceHandFilters } = useFilters()
  const navigate = useNavigate()
  return ({ base = {}, hand = {} } = {}) => {
    if (Object.keys(base).length) setFilters(base)
    replaceHandFilters(hand)
    navigate('/hands')
  }
}
