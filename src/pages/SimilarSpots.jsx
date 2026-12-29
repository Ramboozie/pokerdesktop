import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useBridge } from '../store/BridgeContext.jsx'
import Card from '../components/Card.jsx'
import {
  ANY, EMPTY_SPOT, SPOT_STREETS, POT_TYPES, PLAYER_TYPES, ROLE_TYPES, TEXTURES, HIGH_CARDS, FACING_TYPES,
  spotSignature, criteriaFromSignature, findSimilar, summarizeSpots, actionShare,
} from '../lib/spots.js'
import { SEAT_ORDER } from '../lib/replay.js'
import { LOW_SAMPLE_THRESHOLD } from '../lib/statsEngine.js'
import { PlayCircle, RotateCcw } from 'lucide-react'

const STREET_LABELS = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' }
const ACTION_COLORS = { fold: 'bg-gray-500', call: 'bg-sky-500', check: 'bg-emerald-600', bet: 'bg-amber-500', raise: 'bg-red-500' }
const RESULT_COLORS = { won: 'bg-emerald-500', lost: 'bg-red-500/80', chopped: 'bg-amber-500', folded: 'bg-gray-600' }
const ACTION_ORDER = ['fold', 'call', 'check', 'bet', 'raise']
const POSITIONS = [...SEAT_ORDER].reverse()
const pct = (x) => `${Math.round(x * 100)}%`
const label = (pairs, v) => (pairs.find(([k]) => k === v) || [v, v])[1]

function Select({ name, value, onChange, children }) {
  return (
    <label className="block">
      <span className="block text-[11px] uppercase tracking-wide text-gray-500 mb-1">{name}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className={`w-full bg-gray-800 border rounded-lg text-sm px-2 py-1.5 ${value === ANY ? 'border-gray-700 text-gray-400' : 'border-emerald-600/40 text-emerald-300'}`}>
        {children}
      </select>
    </label>
  )
}
const Options = ({ pairs }) => <><option value={ANY}>Any</option>{pairs.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</>

function Chip({ children }) {
  return <span className="px-2 py-0.5 rounded-lg bg-gray-800 border border-gray-700 text-xs text-gray-300">{children}</span>
}

function describeSig(sig) {
  if (!sig) return []
  return [
    sig.position, label(POT_TYPES, sig.potType), `${sig.playerCount} players`,
    sig.role === 'aggressor' ? 'you raised preflop' : sig.role === 'caller' ? 'you called preflop' : null,
    sig.texture && `${sig.texture} board`, sig.highCard && label(HIGH_CARDS, sig.highCard),
    sig.facing && label(FACING_TYPES, sig.facing).toLowerCase(),
  ].filter(Boolean)
}

export default function SimilarSpots() {
  const { hands } = useBridge()
  const [params, setParams] = useSearchParams()
  const handId = params.get('hand')
  const streetParam = params.get('street') || 'river'
  const hand = handId ? hands.find((h) => h.id === handId) : null
  const [criteria, setCriteria] = useState(EMPTY_SPOT)
  const [actionFilter, setActionFilter] = useState(null)
  const [showAll, setShowAll] = useState(false)

  const targetSig = useMemo(() => spotSignature(hand, streetParam), [hand, streetParam])

  useEffect(() => {
    if (!hand) return
    setCriteria(targetSig ? criteriaFromSignature(targetSig) : { ...EMPTY_SPOT, street: streetParam })
    setActionFilter(null)
    setShowAll(false)
  }, [hand, streetParam, targetSig])

  const set = (key) => (value) => { setCriteria((c) => ({ ...c, [key]: value })); setActionFilter(null); setShowAll(false) }
  const matches = useMemo(() => findSimilar(hands, criteria, { excludeId: handId }), [hands, criteria, handId])
  const summary = useMemo(() => summarizeSpots(matches), [matches])
  const shown = actionFilter ? matches.filter((m) => m.sig.action === actionFilter) : matches
  const visible = showAll ? shown : shown.slice(0, 40)

  const myAction = targetSig?.action
  const share = myAction ? actionShare(summary, myAction) : null
  const loadHand = (id) => { params.set('hand', id); params.set('street', criteria.street); setParams(params, { replace: true }) }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">
        Finds your other hands that reached the same kind of spot, and shows what you did there and how it turned out.
        {hand ? '' : ' Load a hand above to start from its spot, or set the situation yourself.'}
      </p>

      {hand && (
        <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4">
          <div className="text-xs font-bold text-amber-400 uppercase tracking-wide mb-2">This hand on the {STREET_LABELS[streetParam].toLowerCase()}</div>
          {targetSig ? (
            <>
              <div className="flex flex-wrap gap-1.5">{describeSig(targetSig).map((t) => <Chip key={t}>{t}</Chip>)}</div>
              <div className="text-sm text-gray-300 mt-2">
                {myAction ? <>You <span className="font-semibold text-white">{myAction === 'check' ? 'checked' : myAction === 'fold' ? 'folded' : myAction === 'call' ? 'called' : myAction === 'bet' ? 'bet' : 'raised'}</span> here.</> : 'You did not get to act here.'}
              </div>
            </>
          ) : <div className="text-sm text-gray-500">You were not in this hand on the {streetParam}, so there is no spot to compare. Pick an earlier street.</div>}
        </section>
      )}

      <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-white">Spot to match</h2>
          <div className="flex gap-3 text-xs">
            {targetSig && <button onClick={() => setCriteria(criteriaFromSignature(targetSig))} className="flex items-center gap-1 text-gray-400 hover:text-emerald-300"><RotateCcw size={12} /> Reset to this hand</button>}
            <button onClick={() => { setCriteria({ ...EMPTY_SPOT, street: criteria.street }); setActionFilter(null) }} className="text-gray-400 hover:text-white">Clear all</button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8 gap-3">
          <Select name="Street" value={criteria.street} onChange={set('street')}>{SPOT_STREETS.map((s) => <option key={s} value={s}>{STREET_LABELS[s]}</option>)}</Select>
          <Select name="Your seat" value={criteria.position} onChange={set('position')}><option value={ANY}>Any</option>{POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}</Select>
          <Select name="Players" value={criteria.players} onChange={set('players')}><Options pairs={PLAYER_TYPES} /></Select>
          <Select name="Pot type" value={criteria.potType} onChange={set('potType')}><Options pairs={POT_TYPES} /></Select>
          <Select name="Your role" value={criteria.role} onChange={set('role')}><Options pairs={ROLE_TYPES} /></Select>
          <Select name="Board" value={criteria.texture} onChange={set('texture')}><Options pairs={TEXTURES} /></Select>
          <Select name="High card" value={criteria.highCard} onChange={set('highCard')}><Options pairs={HIGH_CARDS} /></Select>
          <Select name="Situation" value={criteria.facing} onChange={set('facing')}><Options pairs={FACING_TYPES} /></Select>
        </div>
        {criteria.street === 'preflop' && (criteria.texture !== ANY || criteria.highCard !== ANY) && (
          <p className="text-xs text-amber-400/80 mt-2">Board filters do not apply preflop, so no hands will match. Set Board and High card to Any.</p>
        )}
      </section>

      <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4">
        <div className="flex items-baseline justify-between flex-wrap gap-2 mb-3">
          <h2 className="text-sm font-semibold text-white">{summary.n} similar {summary.n === 1 ? 'spot' : 'spots'}</h2>
          {summary.lowSample && <span className="text-xs text-amber-400/80">Low sample (under {LOW_SAMPLE_THRESHOLD}): treat as a hint, not a pattern</span>}
        </div>

        {summary.n === 0 ? (
          <p className="text-sm text-gray-500">No other hands match. Loosen a filter by setting it to Any.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-2">What you did {summary.acted < summary.n ? `(${summary.acted} acted)` : ''}</div>
              <div className="space-y-1.5">
                {ACTION_ORDER.filter((a) => summary.actions[a] > 0 || a === myAction).map((a) => {
                  const f = summary.acted ? summary.actions[a] / summary.acted : 0
                  const on = actionFilter === a
                  return (
                    <button key={a} onClick={() => { setActionFilter(on ? null : a); setShowAll(false) }} aria-pressed={on}
                      className={`w-full flex items-center gap-2 rounded-lg px-1.5 py-1 text-left ${on ? 'bg-gray-800 ring-1 ring-emerald-500/50' : 'hover:bg-gray-800/60'}`}>
                      <span className="w-12 text-xs capitalize text-gray-300">{a}{a === myAction ? ' •' : ''}</span>
                      <span className="flex-1 h-2.5 rounded-full bg-gray-800 overflow-hidden"><span className={`block h-full ${ACTION_COLORS[a]}`} style={{ width: pct(f) }} /></span>
                      <span className="w-20 text-right text-xs tabular-nums text-gray-300">{pct(f)} <span className="text-gray-600">({summary.actions[a]})</span></span>
                    </button>
                  )
                })}
              </div>
              {myAction && <div className="text-[11px] text-gray-600 mt-1.5">• = what you did in this hand. Click a row to list only those hands.</div>}
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-2">How the hands ended</div>
              <div className="flex h-4 rounded-full overflow-hidden bg-gray-800">
                {Object.keys(RESULT_COLORS).map((r) => <div key={r} className={RESULT_COLORS[r]} style={{ width: pct(summary.results[r] / summary.n) }} title={`${r}: ${summary.results[r]}`} />)}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-gray-400">
                {Object.keys(RESULT_COLORS).map((r) => <span key={r}><span className={`inline-block w-2.5 h-2.5 rounded-sm mr-1.5 ${RESULT_COLORS[r]}`} />{r} {summary.results[r]}</span>)}
              </div>
            </div>
          </div>
        )}

        {share != null && summary.n > 0 && (
          <div className="mt-4 rounded-xl bg-gray-800/60 border border-gray-700 px-3 py-2 text-sm text-gray-300">
            In {summary.n} similar spots you {myAction === 'check' ? 'checked' : myAction === 'fold' ? 'folded' : myAction === 'call' ? 'called' : myAction === 'bet' ? 'bet' : 'raised'}{' '}
            <span className="font-semibold text-white">{pct(share)}</span> of the time.{' '}
            {share < 0.2 ? 'This hand was an unusual line for you.' : share > 0.7 ? 'This is your usual play here.' : 'You mix it up here.'}
          </div>
        )}
      </section>

      {shown.length > 0 && (
        <section className="bg-gray-900 border border-gray-800 rounded-2xl p-2 sm:p-3">
          <ul className="divide-y divide-gray-800">
            {visible.map(({ hand: h, sig }) => (
              <li key={h.id} className="flex items-center gap-2 sm:gap-3 px-2 py-2 flex-wrap">
                <span className="text-xs text-gray-500 w-14 shrink-0">{h.timestamp ? new Date(h.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</span>
                <span className="text-xs font-semibold text-gray-300 w-10 shrink-0">{h.position}</span>
                <span className="flex gap-0.5 shrink-0">{(h.heroCards || []).map((c, i) => <Card key={i} card={c} />)}</span>
                <span className="flex gap-0.5 shrink-0">{[...(h.boardCards?.flop || []), ...(h.boardCards?.turn || []), ...(h.boardCards?.river || [])].map((c, i) => <Card key={i} card={c} />)}</span>
                <span className="text-xs text-gray-300 capitalize flex-1 min-w-[4rem]">{sig.action || 'no action'}</span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-lg capitalize ${sig.result === 'won' ? 'text-emerald-300 bg-emerald-600/15' : sig.result === 'lost' ? 'text-red-300 bg-red-600/15' : 'text-gray-400 bg-gray-800'}`}>{sig.result}</span>
                <button onClick={() => loadHand(h.id)} className="text-xs text-gray-400 hover:text-emerald-300">Load</button>
                <Link to={`/replay/${h.id}`} aria-label="Replay hand" className="text-gray-500 hover:text-emerald-300"><PlayCircle size={16} /></Link>
              </li>
            ))}
          </ul>
          {shown.length > visible.length && <button onClick={() => setShowAll(true)} className="w-full text-xs text-gray-400 hover:text-white py-2">Show all {shown.length}</button>}
        </section>
      )}
    </div>
  )
}
