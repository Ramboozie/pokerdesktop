import { X } from 'lucide-react'
import { useFilters } from '../store/FilterContext.jsx'
import { useBridge } from '../store/BridgeContext.jsx'
import { POSITIONS, RESULT_STYLES } from '../constants/gameConstants.js'
import { KIND_LABELS, formatRange } from '../lib/goalPeriods.js'
import { ALL, STREETS, DECISION_ACTIONS, CONTEXT_LABELS, STAT_ROWS } from '../lib/dashboardData.js'
import { moneyPerHr } from '../lib/format.js'

const SELECT = 'bg-gray-900 border border-gray-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-600 max-w-full'
const DATE = `${SELECT} [color-scheme:dark]`
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const READ_TYPES = ['physical', 'timing', 'verbal', 'sizing']

const Labeled = ({ label, children }) => (
  <label className="flex flex-col gap-1 min-w-0">
    <span className="text-[10px] uppercase tracking-wide text-gray-500 px-1">{label}</span>
    {children}
  </label>
)

const Chip = ({ children, onRemove }) => (
  <span className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full text-xs font-medium bg-emerald-600/15 text-emerald-300 border border-emerald-600/30">
    {children}
    <button onClick={onRemove} aria-label="Remove filter" className="p-0.5 rounded-full hover:bg-emerald-600/30"><X size={12} /></button>
  </span>
)

// Base filters: period (all time / a goal / a custom range), stakes, venue, game style and seat.
// `hand` adds the hand-level filters used on the Hands page: result, a decision, a read, and the chips
// for a stat or session that was opened from the Dashboard.
export default function FilterBar({ hand = false }) {
  const { filters, setFilter, setFilters, resetFilters, activeCount, periods, activePeriod, options, filtered,
    handFilters, setHandFilter, setHandFilters, clearHandFilters, activeHandCount } = useFilters()
  const { sessions } = useBridge()
  const { from, to } = filtered.range
  const grouped = Object.keys(KIND_LABELS).map(kind => ({ kind, items: periods.filter(p => p.kind === kind) })).filter(g => g.items.length)
  const choosePeriod = (id) => setFilters({ periodId: id, ...(id === 'custom' ? { from: from || '', to: to || '' } : {}) })

  const statChip = handFilters.stat && STAT_ROWS.find(r => r.key === handFilters.stat.key)
  const sessionChip = handFilters.sessionId !== ALL && sessions.find(s => s.id === handFilters.sessionId)

  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-end gap-3">
        <Labeled label="Period">
          <select value={filters.periodId} onChange={e => choosePeriod(e.target.value)} className={SELECT}>
            <option value={ALL}>All time</option>
            <option value="custom">Custom range…</option>
            {grouped.map(g => (
              <optgroup key={g.kind} label={KIND_LABELS[g.kind]}>
                {g.items.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </optgroup>
            ))}
          </select>
        </Labeled>

        {filters.periodId === 'custom' && (
          <>
            <Labeled label="From"><input type="date" value={filters.from} max={filters.to || undefined} onChange={e => setFilter('from', e.target.value)} className={DATE} /></Labeled>
            <Labeled label="To"><input type="date" value={filters.to} min={filters.from || undefined} onChange={e => setFilter('to', e.target.value)} className={DATE} /></Labeled>
          </>
        )}

        {options.stakes.length > 0 && (
          <Labeled label="Stakes">
            <select value={filters.stakes} onChange={e => setFilter('stakes', e.target.value)} className={SELECT}>
              <option value={ALL}>All stakes</option>
              {options.stakes.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Labeled>
        )}
        {options.venues.length > 1 && (
          <Labeled label="Venue">
            <select value={filters.venue} onChange={e => setFilter('venue', e.target.value)} className={SELECT}>
              <option value={ALL}>All venues</option>
              {options.venues.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </Labeled>
        )}
        {options.gameStyles.length > 0 && (
          <Labeled label="Game style">
            <select value={filters.gameStyle} onChange={e => setFilter('gameStyle', e.target.value)} className={`${SELECT} capitalize`}>
              <option value={ALL}>Any style</option>
              {options.gameStyles.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </Labeled>
        )}
        <Labeled label="Position">
          <select value={filters.position} onChange={e => setFilter('position', e.target.value)} className={SELECT}>
            <option value={ALL}>All positions</option>
            {POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </Labeled>

        {activeCount > 0 && (
          <button onClick={resetFilters} className="flex items-center gap-1 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-transparent hover:border-gray-800">
            <X size={14} /> Clear {activeCount > 1 ? `${activeCount} filters` : 'filter'}
          </button>
        )}
      </div>

      {hand && (
        <div className="mt-4 pt-4 border-t border-gray-800/70">
          <div className="flex flex-wrap items-end gap-3">
            <Labeled label="Result">
              <select value={handFilters.result} onChange={e => setHandFilter('result', e.target.value)} className={SELECT}>
                <option value={ALL}>All results</option>
                <option value="win">Winning (won + bluff worked)</option>
                <option value="loss">Losing (lost + bluff failed)</option>
                {Object.keys(RESULT_STYLES).map(r => <option key={r} value={r}>{RESULT_STYLES[r].label}</option>)}
              </select>
            </Labeled>
            <Labeled label="You acted on">
              <select value={handFilters.street} onChange={e => setHandFilter('street', e.target.value)} className={SELECT}>
                <option value={ALL}>Any street</option>
                {STREETS.map(s => <option key={s} value={s}>{cap(s)}</option>)}
              </select>
            </Labeled>
            <Labeled label="Situation">
              <select value={handFilters.context} onChange={e => setHandFilter('context', e.target.value)} className={SELECT}>
                <option value={ALL}>Any</option>
                {Object.entries(CONTEXT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Labeled>
            <Labeled label="You">
              <select value={handFilters.action} onChange={e => setHandFilter('action', e.target.value)} className={SELECT}>
                <option value={ALL}>Any action</option>
                {DECISION_ACTIONS.map(a => <option key={a} value={a}>{cap(a)}</option>)}
              </select>
            </Labeled>
            <Labeled label="Read">
              <select value={handFilters.readCategory} onChange={e => setHandFilter('readCategory', e.target.value)} className={SELECT}>
                <option value={ALL}>Any hand</option>
                <option value="any">Has a read</option>
                {READ_TYPES.map(c => <option key={c} value={c}>{cap(c)}</option>)}
              </select>
            </Labeled>
            <Labeled label="Read was">
              <select value={handFilters.readOutcome} onChange={e => setHandFilter('readOutcome', e.target.value)} className={SELECT}>
                <option value={ALL}>Any</option>
                <option value="correct">Right</option>
                <option value="incorrect">Wrong</option>
                <option value="pending">Not marked</option>
              </select>
            </Labeled>
            {activeHandCount > 0 && (
              <button onClick={clearHandFilters} className="flex items-center gap-1 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-transparent hover:border-gray-800">
                <X size={14} /> Clear hand filters
              </button>
            )}
          </div>

          {(statChip || sessionChip) && (
            <div className="flex flex-wrap gap-2 mt-3">
              {statChip && (
                <Chip onRemove={() => setHandFilters({ stat: null })}>
                  {statChip.label}: {handFilters.stat.kind === 'made' ? 'hands where you did it' : 'hands where you had the chance'}
                </Chip>
              )}
              {sessionChip && (
                <Chip onRemove={() => setHandFilters({ sessionId: ALL })}>
                  Session {new Date(sessionChip.startedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {sessionChip.stakes}
                </Chip>
              )}
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-gray-500 mt-2.5 px-1">
        {activePeriod ? <><span className="text-gray-300 font-medium">{activePeriod.label}</span> · </> : null}
        {formatRange(from, to)}
        {activePeriod && activePeriod.targetDollarHr != null ? ` · target ${moneyPerHr(activePeriod.targetDollarHr)}` : ''}
        {' · '}{filtered.sessions.length} sessions, {filtered.hands.length} hands
      </p>
    </div>
  )
}
