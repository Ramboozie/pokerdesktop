import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useBridge } from '../store/BridgeContext.jsx'
import { boardAtStreet, heroCardsOf } from '../lib/handContext.js'
import { intToStr, cardInt } from '../lib/cards.js'
import { parseRange, expandKeys } from '../lib/rangeParser.js'
import { exactEquity, computeEquityMulti } from '../lib/equity.js'
import { loadNamedRanges, saveNamedRange, deleteNamedRange } from '../lib/namedRanges.js'
import { useReference } from '../store/ReferenceContext.jsx'
import { RANGE_SOURCES } from '../lib/referenceData.js'
import RangeGrid from '../components/RangeGrid.jsx'
import CardSlotRow from '../components/CardPicker.jsx'
import { Play, Copy, Check, Plus, X } from 'lucide-react'

const MAX_PLAYERS = 6

function newPlayer(mode = 'range') {
  return {
    mode,
    cards: [],
    rangeText: '22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,AJo+,KQo',
  }
}

function playerLabel(i) {
  return i === 0 ? 'Hero' : `Villain ${i}`
}

function SidePanel({ index, side, setSide, takenCards, onRemove }) {
  const isHand = side.mode === 'hand'
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          {playerLabel(index)}
          {onRemove && (
            <button onClick={onRemove} aria-label={`Remove ${playerLabel(index)}`} className="text-gray-600 hover:text-red-400">
              <X size={14} />
            </button>
          )}
        </h3>
        <div className="flex rounded-lg overflow-hidden border border-gray-700 text-xs">
          {['hand', 'range'].map((m) => (
            <button
              key={m}
              onClick={() => setSide({ ...side, mode: m })}
              className={`px-3 py-1 capitalize ${isHand === (m === 'hand') ? 'bg-emerald-600/20 text-emerald-400' : 'text-gray-400 hover:text-gray-200'}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {isHand ? (
        <CardSlotRow
          value={side.cards}
          onChange={(cards) => setSide({ ...side, cards })}
          max={2}
          taken={takenCards}
        />
      ) : (
        <RangeEditor side={side} setSide={setSide} />
      )}
    </div>
  )
}

function RangeEditor({ side, setSide }) {
  const { ranges: refRanges, source: refSource } = useReference()
  const refSeats = Object.keys(refRanges)
  const refLabel = RANGE_SOURCES[refSource]?.label || 'My own ranges'
  const [named, setNamed] = useState(loadNamedRanges)
  const [saving, setSaving] = useState(false)
  const [saveName, setSaveName] = useState('')
  const [copied, setCopied] = useState(false)

  const invalid = useMemo(() => {
    if (!side.rangeText.trim()) return false
    try {
      const tokens = side.rangeText.split(/[\s,]+/).filter(Boolean)
      for (const t of tokens) parseRange(t)
      return false
    } catch {
      return true
    }
  }, [side.rangeText])

  return (
    <div>
      <div className="flex items-center gap-2 mb-2 flex-wrap">
        <select
          value=""
          onChange={(e) => {
            const v = e.target.value
            if (v.startsWith('ref:')) { const r = refRanges[v.slice(4)]; if (r) setSide({ ...side, rangeText: r.text }); return }
            const r = named.find((x) => x.name === v)
            if (r) setSide({ ...side, rangeText: r.text })
          }}
          className="bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-300 px-2 py-1.5 min-w-0"
        >
          <option value="">Load saved range…</option>
          {named.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
          {refSeats.length > 0 && (
            <optgroup label={`Reference: ${refLabel}`}>
              {refSeats.map((seat) => <option key={seat} value={`ref:${seat}`}>{seat} open</option>)}
            </optgroup>
          )}
        </select>
        <button
          onClick={() => setSaving(!saving)}
          className="text-xs text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
        >
          Save as…
        </button>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(side.rangeText)
              setCopied(true)
              setTimeout(() => setCopied(false), 1200)
            } catch { /* clipboard unavailable */ }
          }}
          className="text-xs text-gray-400 hover:text-gray-200 flex items-center gap-1 whitespace-nowrap"
          title="Copy in Flopzilla/GTO+ format"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />} Copy
        </button>
        {named.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) setNamed(deleteNamedRange(e.target.value))
            }}
            className="bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-500 px-2 py-1.5 min-w-0"
          >
            <option value="">Delete…</option>
            {named.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
          </select>
        )}
      </div>
      {saving && (
        <div className="flex items-center gap-2 mb-2">
          <input
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Range name"
            className="bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-200 px-2 py-1.5 flex-1 min-w-0"
          />
          <button
            onClick={() => {
              if (!saveName.trim()) return
              setNamed(saveNamedRange(saveName.trim(), side.rangeText))
              setSaving(false)
              setSaveName('')
            }}
            className="text-xs bg-emerald-600/20 text-emerald-400 border border-emerald-600/30 rounded-lg px-2.5 py-1.5"
          >
            Save
          </button>
        </div>
      )}
      <input
        value={side.rangeText}
        onChange={(e) => setSide({ ...side, rangeText: e.target.value })}
        placeholder="TT+,AJs+,KQo"
        className={`w-full bg-gray-800 border rounded-lg text-xs text-gray-200 px-2.5 py-2 font-mono mb-2 ${invalid ? 'border-red-500/60' : 'border-gray-700'}`}
      />
      {invalid && <div className="text-[11px] text-red-400 mb-1.5">Some tokens are not valid range syntax — they will be ignored.</div>}
      <RangeGrid value={side.rangeText} onChange={(t) => setSide({ ...side, rangeText: t })} />
    </div>
  )
}

function combosFor(side, deadCards) {
  if (side.mode === 'hand') {
    if (side.cards.length < 2) return { combos: [], error: 'pick two cards' }
    return { combos: [[...side.cards]] }
  }
  let keys = []
  for (const t of (side.rangeText || '').split(/[\s,]+/).filter(Boolean)) {
    try { keys.push(...parseRange(t)) } catch { /* skip bad token */ }
  }
  keys = [...new Set(keys)]
  if (!keys.length) return { combos: [], error: 'enter a range' }
  return { combos: expandKeys(keys, deadCards), keys }
}

export default function Equity() {
  const { hands } = useBridge()
  const [params] = useSearchParams()
  const handId = params.get('hand')
  const streetParam = params.get('street') || 'river'
  const [players, setPlayers] = useState(() => [
    { ...newPlayer('hand'), rangeText: 'TT+,AJs+,KQo' },
    newPlayer('range'),
  ])
  const [board, setBoard] = useState([])
  const [iterations, setIterations] = useState(30000)
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  const handCards = players.flatMap((p) => (p.mode === 'hand' ? p.cards : []))

  // Prefill inputs when a hand is loaded from the strip (or deep-linked).
  // Villains from the hand each get their own player panel: known cards as a
  // fixed hand, unknown as a range to fill in.
  useEffect(() => {
    if (!handId) return
    const hand = hands.find((h) => h.id === handId)
    if (!hand) return
    const hc = heroCardsOf(hand)
    const villainMap = hand.villainHands || {}
    const seats = (hand.villainPositions || []).filter((s) => s)
    const panels = [{ mode: hc.length === 2 ? 'hand' : 'range', cards: hc.length === 2 ? hc : [], rangeText: 'TT+,AJs+,KQo' }]
    const roster = seats.length ? seats : Object.keys(villainMap)
    for (const seat of roster) {
      const vc = villainMap[seat]
      let cards = []
      if (Array.isArray(vc) && vc.length === 2) {
        try { cards = vc.map(cardInt) } catch { cards = [] }
      }
      panels.push({
        mode: cards.length === 2 ? 'hand' : 'range',
        cards,
        rangeText: '22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,AJo+,KQo',
        seat,
      })
    }
    // legacy single-villain field when no per-seat data exists
    if (!roster.length && Array.isArray(hand.villainCards) && hand.villainCards.length === 2) {
      try { panels.push({ mode: 'hand', cards: hand.villainCards.map(cardInt), rangeText: '' }) } catch { /* skip */ }
    }
    while (panels.length < 2) panels.push(newPlayer('range'))
    setPlayers(panels.slice(0, MAX_PLAYERS))
    setBoard(boardAtStreet(hand, streetParam))
    setResult(null)
    setError('')
  }, [handId, streetParam, hands])

  const setPlayer = (i, side) => setPlayers((ps) => ps.map((p, j) => (j === i ? side : p)))

  const calculate = () => {
    setError('')
    setRunning(true)
    setTimeout(() => {
      try {
        // dead cards for each player = board + every other player's fixed cards
        const perPlayer = players.map((p, i) => {
          const otherCards = players.flatMap((q, j) => (j !== i && q.mode === 'hand' ? q.cards : []))
          return combosFor(p, [...board, ...otherCards])
        })
        for (let i = 0; i < players.length; i++) {
          if (perPlayer[i].error) { setError(`${playerLabel(i)}: ${perPlayer[i].error}`); return }
          if (!perPlayer[i].combos.length) { setError(`${playerLabel(i)}: no combos left after removing board/dead cards`); return }
        }

        let perPlayerResults = null
        let exact = false
        let trials = 0

        if (players.length === 2 && players[0].mode === 'hand' && board.length >= 3) {
          const runouts = board.length === 3 ? 990 : board.length === 4 ? 44 : 1
          if (perPlayer[1].combos.length * runouts <= 400000) {
            const r = exactEquity(players[0].cards, perPlayer[1].combos, board)
            if (r) {
              exact = true
              trials = r.iterations
              perPlayerResults = [
                { equity: r.equity, win: r.win, tie: r.tie, loss: r.loss },
                { equity: 1 - r.equity, win: r.loss, tie: r.tie, loss: r.win },
              ]
            }
          }
        }

        if (!perPlayerResults) {
          const r = computeEquityMulti({
            players: perPlayer.map((p) => ({ combos: p.combos })),
            board,
            iterations,
            seed: (Math.random() * 1e9) | 0,
          })
          perPlayerResults = r.players
          trials = r.iterations
        }
        setResult({ players: perPlayerResults, exact, trials })
      } finally {
        setRunning(false)
      }
    }, 30)
  }

  const pct = (x) => `${(x * 100).toFixed(1)}%`

  const takenFor = (i) => [
    ...board,
    ...players.flatMap((p, j) => (j !== i && p.mode === 'hand' ? p.cards : [])),
  ]

  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-2">
        {players.map((p, i) => (
          <SidePanel
            key={i}
            index={i}
            side={p}
            setSide={(side) => setPlayer(i, side)}
            takenCards={takenFor(i)}
            onRemove={players.length > 2 ? () => setPlayers((ps) => ps.filter((_, j) => j !== i)) : null}
          />
        ))}
        {players.length < MAX_PLAYERS && (
          <button
            onClick={() => setPlayers((ps) => [...ps, newPlayer('range')])}
            className="flex items-center justify-center gap-2 border-2 border-dashed border-gray-800 rounded-2xl p-4 text-sm text-gray-500 hover:text-emerald-400 hover:border-emerald-600/40 min-h-[6rem]"
          >
            <Plus size={16} /> Add a player
          </button>
        )}
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 sm:p-6 mt-4">
        <CardSlotRow value={board} onChange={setBoard} max={5} taken={handCards} size="xxl" label="Board (optional — leave empty for preflop)" />
      </div>

      <div className="flex items-center gap-3 mt-4 flex-wrap">
        <button
          onClick={calculate}
          disabled={running}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold rounded-xl px-5 py-2.5"
        >
          <Play size={15} /> {running ? 'Calculating…' : 'Calculate equity'}
        </button>
        <select
          value={iterations}
          onChange={(e) => setIterations(Number(e.target.value))}
          className="bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-300 px-2 py-2"
        >
          <option value={10000}>Fast (10k trials)</option>
          <option value={30000}>Normal (30k trials)</option>
          <option value={100000}>Accurate (100k trials)</option>
        </select>
        {error && <div className="text-sm text-red-400">{error}</div>}
      </div>

      {result && (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 mt-4">
          <div className="text-xs text-gray-500 mb-3">
            {result.exact ? 'exact enumeration' : `${result.trials.toLocaleString()} Monte Carlo trials`}
          </div>
          <div className="space-y-3">
            {result.players.map((r, i) => {
              const side = players[i]
              const label = side?.seat ? `${playerLabel(i)} (${side.seat})` : playerLabel(i)
              const sub = side?.mode === 'hand' && side.cards.length === 2
                ? side.cards.map(intToStr).join(' ')
                : 'range'
              return (
                <div key={i}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="text-sm text-gray-300">
                      <span className={i === 0 ? 'text-blue-300 font-semibold' : 'text-orange-300 font-semibold'}>{label}</span>
                      <span className="text-gray-500 text-xs ml-2">{sub}</span>
                    </div>
                    <div className="text-lg font-bold text-white tabular-nums">{pct(r.equity)}</div>
                  </div>
                  <div className="flex h-3 rounded-full overflow-hidden mt-1 bg-gray-800">
                    <div className={i === 0 ? 'bg-blue-500' : 'bg-orange-500/80'} style={{ width: pct(r.win) }} />
                    <div className="bg-gray-500" style={{ width: pct(r.tie) }} />
                    <div className="bg-gray-800" style={{ width: pct(r.loss) }} />
                  </div>
                  <div className="text-[11px] text-gray-500 mt-0.5">
                    wins {pct(r.win)} · ties {pct(r.tie)} · loses {pct(r.loss)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
