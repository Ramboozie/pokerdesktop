import { useMemo, useState } from 'react'
import { cardInt, intToStr } from '../lib/cards.js'
import { parseRange, expandKeys } from '../lib/rangeParser.js'
import { computeEquityMulti } from '../lib/equity.js'
import { summarizeRange } from '../lib/handClass.js'
import { getReplayRanges, setReplayRange } from '../lib/replayRanges.js'
import { heroCardsOf } from '../lib/handContext.js'
import { useReference } from '../store/ReferenceContext.jsx'
import { openSpot } from '../lib/referenceCheck.js'
import { Link } from 'react-router-dom'
import RangeGrid from './RangeGrid.jsx'
import { Copy, Check, ChevronDown, ChevronRight } from 'lucide-react'

const DEFAULT_RANGE = '22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,AJo+,KQo'
const ITERATIONS = 8000

function hashStr(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function combosFromText(text, dead) {
  let keys = []
  for (const t of (text || '').split(/[\s,]+/).filter(Boolean)) {
    try { keys.push(...parseRange(t)) } catch { /* skip */ }
  }
  keys = [...new Set(keys)]
  return keys.length ? expandKeys(keys, dead) : []
}

const pct = (x) => `${(x * 100).toFixed(1)}%`

function VillainRangeEditor({ handId, seat, text, onText }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-1.5">
      <div className="flex items-center gap-2">
        <input
          value={text}
          onChange={(e) => onText(e.target.value)}
          placeholder="Range e.g. TT+,AJs+ (empty = excluded)"
          className="flex-1 min-w-0 bg-gray-800 border border-gray-700 rounded-lg text-[11px] text-gray-200 px-2 py-1.5 font-mono"
        />
        <button
          onClick={() => setOpen(!open)}
          className="text-gray-500 hover:text-gray-300 shrink-0"
          aria-label={`${open ? 'Hide' : 'Show'} range grid for ${seat}`}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
      </div>
      {open && (
        <div className="mt-2 max-w-sm">
          <RangeGrid compact value={text} onChange={onText} />
        </div>
      )}
    </div>
  )
}

// Copy-spot text: everything needed to set the same spot up in GTO+ quickly.
export function spotText(hand, step, board) {
  const lines = []
  lines.push(`Board: ${board.map(intToStr).join(' ') || '(preflop)'}`)
  lines.push(`Positions: ${[hand.position, ...(hand.villainPositions || [])].filter(Boolean).join(' vs ')}`)
  if (hand.session?.stakes) lines.push(`Stakes: ${hand.session.stakes}`)
  lines.push(`Pot: $${Math.round(step.pot)}`)
  const eff = hand.effStack || hand.heroStack
  if (eff) lines.push(`Effective stack: $${eff}`)
  if (hand.heroCards?.length) lines.push(`Hero: ${hand.heroCards.map((c) => c.rank + c.suit).join(' ')}`)
  return lines.join('\n')
}

export default function ReplayAnalysis({ hand, replay, step }) {
  const { ranges: refRanges } = useReference()
  const spot = openSpot(hand)
  const outsideRef = spot && refRanges[spot.seat] && !refRanges[spot.seat].keys.has(spot.key) ? spot : null
  const [rangesVersion, setRangesVersion] = useState(0)
  const [copied, setCopied] = useState(false)
  const [breakdownSeat, setBreakdownSeat] = useState(null)
  const stored = getReplayRanges(hand.id) // re-read on rangesVersion change
  void rangesVersion

  const heroCards = useMemo(() => heroCardsOf(hand), [hand])
  const board = useMemo(() => {
    const out = []
    for (const s of ['flop', 'turn', 'river']) {
      for (const c of step.board?.[s] || []) {
        try { out.push(cardInt(c)) } catch { /* skip */ }
      }
    }
    return out
  }, [step])

  const villainSeats = useMemo(
    () => replay.seats.filter((s) => s !== hand.position),
    [replay, hand]
  )

  // live villains at this step: not folded, and still in the hand
  // excluded once folded - but at a villain's own fold step they still count,
  // because that decision (what equity did they fold?) is the interesting one
  const liveVillains = villainSeats.filter((s) => !step.folded?.includes(s) || step.actor === s)

  const villains = useMemo(() => liveVillains.map((seat) => {
    const known = hand.villainHands?.[seat]
    let knownCards = null
    if (Array.isArray(known) && known.length === 2) {
      try { knownCards = known.map(cardInt) } catch { knownCards = null }
    }
    const rangeText = stored[seat] ?? (knownCards ? '' : DEFAULT_RANGE)
    return { seat, knownCards, rangeText }
  }), [liveVillains, hand, stored])

  const analysis = useMemo(() => {
    if (heroCards.length !== 2) return { error: 'Hero cards not recorded' }
    if (!villains.length) return { error: 'No opponents in the hand at this point' }

    const fixedCards = villains.flatMap((v) => v.knownCards || [])
    const perPlayer = []
    perPlayer.push({ combos: [heroCards], label: 'hero' })
    const deadBase = [...board, ...heroCards]
    for (const v of villains) {
      const dead = [...deadBase, ...fixedCards.filter((c) => !(v.knownCards || []).includes(c))]
      if (v.knownCards) {
        perPlayer.push({ combos: [v.knownCards], label: v.seat })
      } else {
        const combos = combosFromText(v.rangeText, dead)
        if (!combos.length) {
          perPlayer.push({ combos: [], label: v.seat, empty: true })
        } else {
          perPlayer.push({ combos, label: v.seat })
        }
      }
    }
    const included = perPlayer.filter((p) => p.combos.length)
    if (included.length < 2) return { error: 'Set a range for at least one villain' }

    const seed = hashStr(hand.id + board.join(',') + villains.map((v) => v.rangeText + (v.knownCards || '')).join('|'))
    const r = computeEquityMulti({
      players: included.map((p) => ({ combos: p.combos })),
      board,
      iterations: ITERATIONS,
      seed,
    })
    return { result: r, labels: included.map((p) => p.label), emptySeats: perPlayer.filter((p) => p.empty).map((p) => p.label) }
  }, [heroCards, villains, board, hand])

  // range breakdown for the selected villain (first range-mode villain by default)
  const rangeVillains = villains.filter((v) => !v.knownCards && v.rangeText.trim())
  const activeBreakdown = breakdownSeat && rangeVillains.some((v) => v.seat === breakdownSeat)
    ? breakdownSeat
    : rangeVillains[0]?.seat

  const breakdown = useMemo(() => {
    if (!activeBreakdown || board.length < 3) return null
    const v = villains.find((x) => x.seat === activeBreakdown)
    const combos = combosFromText(v.rangeText, [...board, ...heroCards])
    if (!combos.length) return null
    return summarizeRange(combos, board)
  }, [activeBreakdown, villains, board, heroCards])

  const copySpot = async () => {
    try {
      await navigator.clipboard.writeText(spotText(hand, step, board))
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    } catch { /* clipboard unavailable */ }
  }

  const setRange = (seat, text) => {
    setReplayRange(hand.id, seat, text)
    setRangesVersion((v) => v + 1)
  }

  return (
    <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-bold text-amber-400 uppercase tracking-wide">Analysis at this spot</h2>
        <button
          onClick={copySpot}
          className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-emerald-300"
          title="Copy the spot setup (board, pot, stacks) for GTO+"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />} Copy spot
        </button>
      </div>

      {outsideRef && (
        <Link to="/analysis/reference" className="inline-flex items-center gap-1.5 mb-3 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 hover:bg-amber-500/20">
          Open outside the reference range: {outsideRef.key} from {outsideRef.seat}
        </Link>
      )}

      {/* villain inputs */}
      <div className="space-y-2 mb-4">
        {villains.map((v) => (
          <div key={v.seat} className="text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-orange-300">{v.seat}</span>
              {v.knownCards ? (
                <span className="text-gray-400">cards known: {v.knownCards.map(intToStr).join(' ')}</span>
              ) : (
                <span className="text-gray-500">range:</span>
              )}
              {step.allIn?.includes(v.seat) && <span className="text-amber-400/80">all-in</span>}
            </div>
            {!v.knownCards && (
              <VillainRangeEditor
                handId={hand.id}
                seat={v.seat}
                text={v.rangeText}
                onText={(t) => setRange(v.seat, t)}
              />
            )}
          </div>
        ))}
        {villainSeats.some((s) => step.folded?.includes(s) && step.actor !== s) && (
          <div className="text-[11px] text-gray-600">
            Excluded (folded): {villainSeats.filter((s) => step.folded?.includes(s) && step.actor !== s).join(', ')}
          </div>
        )}
      </div>

      {/* equity */}
      {analysis.error ? (
        <div className="text-xs text-gray-500">{analysis.error}</div>
      ) : (
        <div className="space-y-2 mb-4">
          {analysis.result.players.map((p, i) => {
            const isHero = analysis.labels[i] === 'hero'
            return (
              <div key={i} className="flex items-center gap-2">
                <div className={`w-16 text-xs font-semibold shrink-0 ${isHero ? 'text-blue-300' : 'text-orange-300'}`}>
                  {isHero ? 'You' : analysis.labels[i]}
                </div>
                <div className="flex-1 h-2.5 rounded-full bg-gray-800 overflow-hidden">
                  <div className={`h-full ${isHero ? 'bg-blue-500' : 'bg-orange-500/70'}`} style={{ width: pct(p.equity) }} />
                </div>
                <div className="w-14 text-right text-xs font-bold text-white tabular-nums">{pct(p.equity)}</div>
              </div>
            )
          })}
          <div className="text-[10px] text-gray-600">{ITERATIONS.toLocaleString()} trials at this spot{board.length ? '' : ' (preflop)'}{analysis.emptySeats?.length ? ` · no range set for ${analysis.emptySeats.join(', ')}` : ''}</div>
        </div>
      )}

      {/* range breakdown */}
      {rangeVillains.length > 0 && board.length >= 3 && (
        <div>
          <div className="flex items-center gap-2 mb-2">
            <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">Range breakdown</h3>
            {rangeVillains.length > 1 && (
              <select
                value={activeBreakdown || ''}
                onChange={(e) => setBreakdownSeat(e.target.value)}
                className="bg-gray-800 border border-gray-700 rounded-lg text-[11px] text-gray-300 px-1.5 py-1"
              >
                {rangeVillains.map((v) => <option key={v.seat} value={v.seat}>{v.seat}</option>)}
              </select>
            )}
          </div>
          {breakdown && (
            <>
              <div className="flex h-4 rounded-full overflow-hidden bg-gray-800 mb-2">
                {[
                  ['two pair or better', 'bg-emerald-500'],
                  ['strong pair', 'bg-emerald-700'],
                  ['weak pair', 'bg-amber-600/80'],
                  ['no made hand', 'bg-gray-600'],
                ].map(([k, cls]) => (
                  <div key={k} className={cls} style={{ width: pct(breakdown.madeGroups[k]) }} title={`${k}: ${pct(breakdown.madeGroups[k])}`} />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-gray-400">
                {Object.entries(breakdown.madeDetail)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v]) => (
                    <div key={k} className="flex justify-between">
                      <span className="capitalize">{k}</span>
                      <span className="tabular-nums text-gray-300">{pct(v)}</span>
                    </div>
                  ))}
              </div>
              {board.length < 5 && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px]">
                <span className="text-sky-300">Flush draw {pct(breakdown.draws.flushDraw)}</span>
                <span className="text-sky-300/80">OESD {pct(breakdown.draws.oesd)}</span>
                <span className="text-sky-300/60">Gutshot {pct(breakdown.draws.gutshot)}</span>
                <span className="text-fuchsia-300/90">Combo draw {pct(breakdown.draws.comboDraw)}</span>
              </div>
              )}
            </>
          )}
        </div>
      )}
      {board.length < 3 && rangeVillains.length > 0 && (
        <div className="text-[11px] text-gray-600">Range breakdown appears once the flop is out.</div>
      )}
    </section>
  )
}
