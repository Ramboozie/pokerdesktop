import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, X, Star, PlayCircle , Calculator } from 'lucide-react'
import { useBridge } from '../store/BridgeContext.jsx'
import { useFilters } from '../store/FilterContext.jsx'
import FilterBar from '../components/FilterBar.jsx'
import { RESULT_STYLES, POSITION_COLORS } from '../constants/gameConstants.js'
import Card from '../components/Card.jsx'

const STREET_LABELS = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' }

// Starred ("key spot") actions are marked with a star so the decision to review stands out.
function formatStreet(actions, starred = new Set()) {
  if (!actions || actions.length === 0) return null
  return actions.map((a, i) => `${starred.has(i) ? '\u2605 ' : ''}${a.actor} ${a.type}${a.size ? ` ${a.size}` : ''}`).join(' \u2192 ')
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function Hands() {
  const { hands: allHands, source, loadSample, isSample } = useBridge()
  const { handsView } = useFilters()
  const [search, setSearch] = useState('')
  const [keyOnly, setKeyOnly] = useState(false)
  const [selectedId, setSelectedId] = useState(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return handsView.filter(h => {
      if (keyOnly && !(h.keySpots && h.keySpots.length)) return false
      if (q && !(h.notes || '').toLowerCase().includes(q) && !(h.liveRead?.finding || '').toLowerCase().includes(q)) return false
      return true
    })
  }, [handsView, search, keyOnly])

  const selected = selectedId ? filtered.find(h => h.id === selectedId) || null : null

  if (source === 'none') {
    return (
      <div>
        <h1 className="text-2xl font-bold text-white mb-2">Hand Review</h1>
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center text-gray-500 mt-6">
          <p className="text-sm">No hands yet. Import a backup from pokerapp's History &rarr; Backup button on the Dashboard to review your logged hands here.</p>
          <button onClick={() => loadSample().catch(err => alert(err.message))} className="mt-4 px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-sm text-gray-300 hover:text-white">Or load sample data</button>
        </div>
      </div>
    )
  }

  return (
    <div className="lg:flex lg:gap-6 lg:items-start">
      <div className="flex-1 min-w-0">
        <header className="mb-5">
          <h1 className="text-2xl font-bold text-white">Hand Review</h1>
          <p className="text-gray-500 text-sm mt-1">{filtered.length} of {allHands.length} hands{isSample ? ' · sample data (not real hands)' : ''}</p>
        </header>

        <FilterBar hand />

        <div className="flex flex-wrap gap-2 mb-5">
          <div className="relative flex-1 min-w-[180px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search notes / reads..."
              className="w-full bg-gray-900 border border-gray-800 rounded-xl pl-9 pr-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-600"
            />
          </div>
          <button onClick={() => setKeyOnly(v => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${keyOnly ? 'border-amber-500/60 bg-amber-500/15 text-amber-300' : 'border-gray-800 bg-gray-900 text-gray-400 hover:text-white'}`}>
            <Star size={14} className={keyOnly ? 'fill-amber-400 text-amber-400' : ''} /> Key spots
          </button>
        </div>

        <div className="space-y-2">
          {filtered.map(h => {
            const rStyle = RESULT_STYLES[h.result]
            const posCls = POSITION_COLORS[h.position] || 'bg-gray-700/20 text-gray-400 border-gray-600/40'
            return (
              <button
                key={h.id}
                onClick={() => setSelectedId(h.id)}
                className={`w-full text-left bg-gray-900 border rounded-xl p-3 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 transition-colors ${selectedId === h.id ? 'border-emerald-600/50' : 'border-gray-800 hover:border-gray-700'}`}
              >
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${posCls} shrink-0`}>{h.position || '—'}</span>
                <div className="flex gap-1 shrink-0">{(h.heroCards || []).map((c, i) => <Card key={i} card={c} />)}</div>
                <div className="flex-1 min-w-[10rem] text-xs text-gray-500 truncate">
                  {h.session ? `${h.session.stakes} \u00b7 ${formatDate(h.timestamp)}` : formatDate(h.timestamp)}
                  {h.notes ? ` \u00b7 ${h.notes}` : ''}
                </div>
                {h.keySpots && h.keySpots.length > 0 && <Star size={14} className="fill-amber-400 text-amber-400 shrink-0" />}
                {rStyle && <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${rStyle.bg} text-white shrink-0`}>{rStyle.label}</span>}
                {Number(h.amount) > 0 && (
                  <span className={`text-xs font-semibold shrink-0 ${h.result === 'won' || h.result === 'bluff-success' ? 'text-emerald-400' : 'text-red-400'}`}>
                    {h.result === 'won' || h.result === 'bluff-success' ? '+' : '-'}${h.amount}
                  </span>
                )}
              </button>
            )
          })}
          {filtered.length === 0 && (
            <div className="text-center py-16 text-gray-600 text-sm">No hands match those filters.</div>
          )}
        </div>
      </div>

      {selected && (
        <>
          <aside className="hidden lg:block w-80 xl:w-96 shrink-0 lg:sticky lg:top-6">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 max-h-[calc(100dvh-3rem)] overflow-y-auto">
              <HandDetail hand={selected} onClose={() => setSelectedId(null)} />
            </div>
          </aside>
          <div className="lg:hidden fixed inset-0 z-50 bg-gray-950 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-xl mx-auto bg-gray-900 border border-gray-800 rounded-2xl p-5">
              <HandDetail hand={selected} onClose={() => setSelectedId(null)} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function HandDetail({ hand, onClose }) {
  const villainHands = Object.entries(hand.villainHands || {}).filter(([, c]) => c?.length)
  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-white">Hand Detail</h3>
        <button onClick={onClose} aria-label="Close hand detail" className="p-1 -m-1 text-gray-500 hover:text-white"><X size={18} /></button>
      </div>

      <div className="flex gap-2 mb-4">
        <Link to={`/replay/${hand.id}`} className="flex items-center justify-center gap-2 flex-1 px-4 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-500">
          <PlayCircle size={17} /> Replay
        </Link>
        <Link to={`/analysis/equity?hand=${hand.id}&street=river`} className="flex items-center justify-center gap-2 flex-1 px-4 py-2.5 rounded-xl text-sm font-bold bg-gray-800 border border-gray-700 text-gray-200 hover:border-emerald-600/40 hover:text-emerald-300">
          <Calculator size={17} /> Analyze
        </Link>
      </div>

      <div className="space-y-3 text-sm">
        <Row label="Date">{formatDate(hand.timestamp)}</Row>
        {hand.session && <Row label="Stakes">{hand.session.stakes} · {hand.session.venue}</Row>}
        {hand.session && hand.session.gameStyle && hand.session.gameStyle.length > 0 && (
          <Row label="Game style"><span className="capitalize">{hand.session.gameStyle.join(' · ')}</span></Row>
        )}
        <Row label="Position">{hand.position || '—'}</Row>
        <Row label="Players">{hand.numPlayers}</Row>
        <Row label="Hero"><div className="flex gap-1">{(hand.heroCards || []).map((c, i) => <Card key={i} card={c} />)}</div></Row>
        {villainHands.length > 0
          ? villainHands.map(([pos, c]) => (
              <Row key={pos} label={`Villain ${pos}`}><div className="flex gap-1">{c.map((card, i) => <Card key={i} card={card} />)}</div></Row>
            ))
          : hand.villainCards?.length > 0 && (
              <Row label="Villain"><div className="flex gap-1">{hand.villainCards.map((c, i) => <Card key={i} card={c} />)}</div></Row>
            )}
        <Row label="Board">
          <div className="flex gap-1 flex-wrap justify-end">
            {[...(hand.boardCards?.flop || []), ...(hand.boardCards?.turn || []), ...(hand.boardCards?.river || [])].map((c, i) => <Card key={i} card={c} />)}
          </div>
        </Row>
        {Object.entries(STREET_LABELS).map(([key, label]) => {
          const starred = new Set((hand.keySpots || []).filter(k => k.street === key).map(k => k.index))
          const line = formatStreet(hand.streetActions?.[key], starred)
          return line ? <Row key={key} label={label}><span className="text-gray-400 text-xs">{line}</span></Row> : null
        })}
        <Row label="Result">{RESULT_STYLES[hand.result]?.label || '—'}{Number(hand.amount) > 0 ? ` ($${hand.amount})` : ''}</Row>
        {hand.liveRead?.finding && (
          <div className="pt-2 border-t border-gray-800">
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Live Read</div>
            <p className="text-gray-300 text-xs">{hand.liveRead.finding}</p>
          </div>
        )}
        {hand.notes && (
          <div className="pt-2 border-t border-gray-800">
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Notes</div>
            <p className="text-gray-300 text-xs whitespace-pre-wrap">{hand.notes}</p>
          </div>
        )}
      </div>
    </>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-gray-500 text-xs shrink-0 pt-0.5">{label}</span>
      <span className="text-gray-200 text-right min-w-0">{children}</span>
    </div>
  )
}
