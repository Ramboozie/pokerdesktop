import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward, Star, Eye, EyeOff , Calculator } from 'lucide-react'
import { useBridge } from '../store/BridgeContext.jsx'
import { useFilters } from '../store/FilterContext.jsx'
import { buildReplay } from '../lib/replay.js'
import { RESULT_STYLES } from '../constants/gameConstants.js'
import ReplayTable from '../components/ReplayTable.jsx'
import ReplayAnalysis from '../components/ReplayAnalysis.jsx'

const STREET_NAMES = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' }
const PLAY_MS = 1300
const money = (n) => `$${Math.round(n * 100) / 100}`
const formatDate = (iso) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
const BTN = 'inline-flex items-center justify-center w-10 h-10 rounded-xl border border-gray-800 bg-gray-900 text-gray-300 hover:text-white hover:border-gray-700 disabled:opacity-30 disabled:hover:text-gray-300'

// Keyed by hand, so moving to another hand starts a fresh replay (step 1, paused) instead of keeping the old step number.
export default function Replay() {
  const { handId } = useParams()
  return <ReplayView key={handId} handId={handId} />
}

function ReplayView({ handId }) {
  const navigate = useNavigate()
  const { hands: allHands } = useBridge()
  const { handsView } = useFilters()
  const hand = allHands.find(h => h.id === handId) || null

  const replay = useMemo(() => (hand ? buildReplay(hand) : null), [hand])
  const [stepIndex, setStepIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [showVillain, setShowVillain] = useState(true)
  const activeRef = useRef(null)
  const last = replay ? replay.steps.length - 1 : 0

  const go = (i) => setStepIndex(Math.max(0, Math.min(i, last)))

  useEffect(() => {
    if (!playing) return undefined
    if (stepIndex >= last) { setPlaying(false); return undefined }
    const t = setTimeout(() => setStepIndex(i => Math.min(i + 1, last)), PLAY_MS)
    return () => clearTimeout(t)
  }, [playing, stepIndex, last])

  // keyboard: arrows, home / end, space, and "k" for the key spot
  useEffect(() => {
    if (!replay) return undefined
    const onKey = (e) => {
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === 'ArrowRight') { e.preventDefault(); go(stepIndex + 1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(stepIndex - 1) }
      else if (e.key === 'Home') { e.preventDefault(); go(0) }
      else if (e.key === 'End') { e.preventDefault(); go(last) }
      else if (e.key === ' ') { e.preventDefault(); setPlaying(p => !p) }
      else if (e.key === 'k' || e.key === 'K') jumpToKeySpot()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => { if (activeRef.current && activeRef.current.scrollIntoView) activeRef.current.scrollIntoView({ block: 'nearest' }) }, [stepIndex])

  if (!hand) {
    return (
      <div>
        <Link to="/hands" className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white mb-4"><ArrowLeft size={15} /> All hands</Link>
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center text-gray-500 text-sm">That hand is not in the data you have loaded.</div>
      </div>
    )
  }

  const step = replay.steps[stepIndex]
  const keyIds = replay.keyStepIds
  const jumpToKeySpot = () => {
    if (!keyIds.length) return
    const next = keyIds.find(id => id > stepIndex)
    setPlaying(false)
    go(next !== undefined ? next : keyIds[0])
  }

  // previous / next hand within whatever the Hands page is currently filtered to
  const list = handsView.some(h => h.id === hand.id) ? handsView : allHands
  const at = list.findIndex(h => h.id === hand.id)
  const neighbour = (d) => { const h = list[at + d]; if (h) navigate(`/replay/${h.id}`) }

  const rStyle = RESULT_STYLES[hand.result]
  const read = hand.liveRead
  const grouped = replay.steps.reduce((acc, s) => {
    const key = s.kind === 'result' ? 'result' : s.street
    ;(acc[key] = acc[key] || []).push(s)
    return acc
  }, {})

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <Link to="/hands" className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white"><ArrowLeft size={15} /> All hands</Link>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <button onClick={() => neighbour(-1)} disabled={at <= 0} aria-label="Previous hand" className={BTN}><ChevronLeft size={18} /></button>
          <span className="min-w-[7rem] text-center">{at >= 0 ? `Hand ${at + 1} of ${list.length}` : ''}</span>
          <button onClick={() => neighbour(1)} disabled={at < 0 || at >= list.length - 1} aria-label="Next hand" className={BTN}><ChevronRight size={18} /></button>
          <Link
            to={`/analysis/equity?hand=${hand.id}&street=${step.kind === 'result' ? 'river' : step.street}`}
            className="ml-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-600/30 hover:bg-emerald-600/30"
            title="Open this spot in the analysis tools"
          >
            <Calculator size={14} /> Analyze
          </Link>
        </div>
      </div>

      <header className="mb-5">
        <h1 className="text-2xl font-bold text-white">Hand replay</h1>
        <p className="text-sm text-gray-500 mt-1">
          {hand.session ? `${hand.session.stakes} · ${hand.session.venue || ''} · ` : ''}{formatDate(hand.timestamp)} · you were {hand.position}
          {rStyle && <span className={`ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-lg ${rStyle.bg} text-white`}>{rStyle.label}</span>}
        </p>
      </header>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_24rem] gap-6 items-start">
        <div className="min-w-0">
          <section className="bg-gray-900 border border-gray-800 rounded-2xl p-3 sm:p-5">
            <ReplayTable hand={hand} replay={replay} step={step} showVillainCards={showVillain} />

            <div className="mt-5 text-center min-h-[3rem]" aria-live="polite">
              <div className="text-xs uppercase tracking-wide text-gray-500">{STREET_NAMES[step.street]}{step.kind === 'result' ? ' · result' : ''}</div>
              <div className="text-lg font-semibold text-white">
                {step.actor ? <><span className={step.actor === hand.position ? 'text-blue-300' : 'text-orange-300'}>{step.actor === hand.position ? `You (${step.actor})` : step.actor}</span> {step.text}</> : step.text}
                {step.starred && <Star size={16} className="inline ml-2 -mt-1 fill-amber-400 text-amber-400" aria-label="Key spot" />}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button onClick={() => go(0)} disabled={stepIndex === 0} aria-label="First step" className={BTN}><SkipBack size={17} /></button>
              <button onClick={() => go(stepIndex - 1)} disabled={stepIndex === 0} aria-label="Previous step" className={BTN}><ChevronLeft size={19} /></button>
              <button onClick={() => (stepIndex >= last ? (go(0), setPlaying(true)) : setPlaying(p => !p))} aria-label={playing ? 'Pause' : 'Play'} className={`${BTN} !w-12 !bg-emerald-600/20 !border-emerald-500/40 !text-emerald-300`}>
                {playing ? <Pause size={19} /> : <Play size={19} />}
              </button>
              <button onClick={() => go(stepIndex + 1)} disabled={stepIndex >= last} aria-label="Next step" className={BTN}><ChevronRight size={19} /></button>
              <button onClick={() => go(last)} disabled={stepIndex >= last} aria-label="Last step" className={BTN}><SkipForward size={17} /></button>
              {keyIds.length > 0 && (
                <button onClick={jumpToKeySpot} className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 text-sm font-semibold hover:bg-amber-500/20">
                  <Star size={15} className="fill-amber-400" /> Key spot
                </button>
              )}
              <button onClick={() => setShowVillain(v => !v)} aria-pressed={showVillain} className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-gray-800 bg-gray-900 text-gray-400 hover:text-white text-sm">
                {showVillain ? <Eye size={15} /> : <EyeOff size={15} />} Villain cards
              </button>
            </div>

            <div className="mt-4 flex items-center gap-3 px-1">
              <input type="range" min={0} max={last} value={stepIndex} onChange={e => { setPlaying(false); go(Number(e.target.value)) }} aria-label="Step" className="flex-1 accent-emerald-500" />
              <span className="text-xs text-gray-500 tabular-nums whitespace-nowrap">Step {stepIndex + 1} / {last + 1}</span>
            </div>
            <p className="mt-2 text-center text-[11px] text-gray-600 hidden sm:block">Arrow keys step through the hand · Space plays · K jumps to the key spot</p>
          </section>

          <div className="mt-6">
            <ReplayAnalysis hand={hand} replay={replay} step={step} />
          </div>
        </div>

        <aside className="space-y-6 min-w-0">
          <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-amber-400 mb-3">Action</h2>
            <div className="max-h-[22rem] overflow-y-auto pr-1 space-y-3">
              {['preflop', 'flop', 'turn', 'river', 'result'].filter(k => grouped[k]).map(key => (
                <div key={key}>
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">{key === 'result' ? 'Result' : STREET_NAMES[key]}</div>
                  <ol className="space-y-0.5">
                    {grouped[key].map(s => {
                      const current = s.id === stepIndex
                      return (
                        <li key={s.id}>
                          <button ref={current ? activeRef : null} onClick={() => { setPlaying(false); go(s.id) }} aria-current={current ? 'step' : undefined}
                            className={`w-full text-left flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm ${current ? 'bg-emerald-600/20 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'} ${s.id > stepIndex ? 'opacity-60' : ''}`}>
                            <span className="flex-1 min-w-0 truncate">
                              {s.actor && <span className={`font-semibold ${s.actor === hand.position ? 'text-blue-300' : 'text-orange-300'}`}>{s.actor === hand.position ? 'You' : s.actor} </span>}
                              {s.text}
                            </span>
                            {s.starred && <Star size={13} className="fill-amber-400 text-amber-400 shrink-0" aria-label="Key spot" />}
                            <span className="text-[11px] text-gray-600 tabular-nums shrink-0">{money(s.pot)}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              ))}
            </div>
          </section>

          {(read || hand.notes || (hand.session && hand.session.gameStyle && hand.session.gameStyle.length > 0)) && (
            <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wide text-amber-400">About this hand</h2>
              {hand.session && hand.session.gameStyle && hand.session.gameStyle.length > 0 && (
                <div><div className="text-[11px] uppercase tracking-wide text-gray-500 mb-0.5">Game style</div><div className="text-sm text-gray-200 capitalize">{hand.session.gameStyle.join(' · ')}</div></div>
              )}
              {read && (
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-0.5">Live read · {read.category}{read.confidence ? ` · confidence ${read.confidence}/5` : ''}</div>
                  <p className="text-sm text-gray-200">{read.finding}</p>
                  {read.outcome && <p className="text-xs text-gray-500 mt-0.5">{read.outcome === 'correct' ? 'The read was right.' : read.outcome === 'incorrect' ? 'The read was wrong.' : 'Not marked right or wrong.'}</p>}
                </div>
              )}
              {hand.notes && (
                <div><div className="text-[11px] uppercase tracking-wide text-gray-500 mb-0.5">Notes</div><p className="text-sm text-gray-300 whitespace-pre-wrap">{hand.notes}</p></div>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
