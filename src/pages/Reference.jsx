import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useBridge } from '../store/BridgeContext.jsx'
import { useReference, CUSTOM } from '../store/ReferenceContext.jsx'
import { RANGE_SOURCES, FREQUENCY_BENCHMARKS, SEATS, REFERENCE_CAVEAT } from '../lib/referenceData.js'
import { checkOpens } from '../lib/referenceCheck.js'
import RangeGrid from '../components/RangeGrid.jsx'
import Card from '../components/Card.jsx'
import { ExternalLink, PlayCircle } from 'lucide-react'

const pct1 = (x) => `${x.toFixed(1)}%`
const signed = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`

function Switch({ on, onChange, label }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex items-center gap-3 text-left">
      <span className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-600' : 'bg-gray-700'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[1.375rem]' : 'left-0.5'}`} />
      </span>
      <span className="text-sm font-semibold text-white">{label}</span>
    </button>
  )
}

export default function Reference() {
  const { hands } = useBridge()
  const { settings, enabled, source, sourceRanges, setEnabled, setSource, setCustomRange } = useReference()
  const [seat, setSeat] = useState('UTG')
  const [outSeat, setOutSeat] = useState(null)

  const builtIn = RANGE_SOURCES[source]
  const range = sourceRanges[seat]
  const keysBySeat = useMemo(() => Object.fromEntries(Object.entries(sourceRanges).map(([s, r]) => [s, r.keys])), [sourceRanges])
  const rows = useMemo(() => (enabled ? checkOpens(hands, keysBySeat) : []), [enabled, hands, keysBySeat])
  const order = (s) => SEATS.indexOf(s)
  const sorted = [...rows].sort((a, b) => order(a.seat) - order(b.seat))
  const openOut = sorted.find((r) => r.seat === outSeat)
  const text = source === CUSTOM ? (settings.custom[seat] || '') : (builtIn?.ranges[seat] || '')
  const benchmarks = FREQUENCY_BENCHMARKS.filter((b) => b.pct[seat] != null)

  return (
    <div className="space-y-4">
      <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Switch on={enabled} onChange={setEnabled} label="Use reference ranges" />
          <p className="text-xs text-gray-500 mt-1.5 max-w-xl">
            Published opening ranges to compare your play against. Turn this off if they are not useful for your games: they disappear from the equity calculator and replayer, and your own ranges stay saved.
          </p>
        </div>
        {enabled && (
          <div className="flex rounded-lg overflow-hidden border border-gray-700 text-xs" role="group" aria-label="Range source">
            {[['preflopwizard-9max', 'Published chart'], [CUSTOM, 'My own ranges']].map(([id, label]) => (
              <button key={id} onClick={() => setSource(id)} aria-pressed={source === id}
                className={`px-3 py-1.5 ${source === id ? 'bg-emerald-600/20 text-emerald-400' : 'text-gray-400 hover:text-gray-200'}`}>{label}</button>
            ))}
          </div>
        )}
      </section>

      {!enabled ? (
        <p className="text-sm text-gray-500 px-1">Reference ranges are off.</p>
      ) : (
        <>
          <p className="text-xs text-amber-400/80 px-1">{REFERENCE_CAVEAT}</p>

          <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4">
            <div className="flex flex-wrap gap-1.5 mb-4" role="tablist" aria-label="Seat">
              {SEATS.map((s) => (
                <button key={s} role="tab" aria-selected={seat === s} onClick={() => setSeat(s)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${seat === s ? 'bg-emerald-600/20 text-emerald-300 border-emerald-600/40' : sourceRanges[s] ? 'text-gray-300 border-gray-700 hover:border-gray-500' : 'text-gray-600 border-gray-800'}`}>
                  {s}
                </button>
              ))}
            </div>

            <div className="grid lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] gap-6">
              <div>
                {source === CUSTOM ? (
                  <>
                    <input value={text} onChange={(e) => setCustomRange(seat, e.target.value)} placeholder={`Your ${seat} opening range, e.g. 22+,ATs+,KQo`} aria-label={`${seat} range`}
                      className="w-full bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-200 px-2.5 py-2 font-mono mb-2" />
                    <RangeGrid value={text} onChange={(t) => setCustomRange(seat, t)} />
                  </>
                ) : range ? (
                  <>
                    <div className="w-full bg-gray-800/60 border border-gray-800 rounded-lg text-xs text-gray-300 px-2.5 py-2 font-mono mb-2 break-words">{text}</div>
                    <RangeGrid value={text} onChange={() => {}} readOnly />
                  </>
                ) : (
                  <p className="text-sm text-gray-500 py-8 text-center">This source has no {seat} chart. Switch to My own ranges to add one.</p>
                )}
              </div>

              <div className="space-y-4 text-sm">
                {range && (
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Opens {pct1(range.pct)} of hands</div>
                    {benchmarks.length > 0 ? (
                      <ul className="space-y-1">
                        {benchmarks.map((b) => (
                          <li key={b.id} className="text-gray-300">
                            <span className="text-gray-500">{b.label}:</span> {b.pct[seat]}%{' '}
                            <span className={Math.abs(range.pct - b.pct[seat]) > 3 ? 'text-amber-400' : 'text-gray-500'}>({signed(range.pct - b.pct[seat])} pts)</span>
                            <a href={b.url} target="_blank" rel="noreferrer" className="inline-flex ml-1.5 text-gray-600 hover:text-emerald-300 align-middle" aria-label={`Open ${b.label}`}><ExternalLink size={12} /></a>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="text-gray-600 text-xs">No published frequency to compare for this seat.</p>}
                    {source !== CUSTOM && benchmarks.some((b) => Math.abs(range.pct - b.pct[seat]) > 3) && (
                      <p className="text-xs text-gray-500 mt-1.5">A bigger gap in later seats is expected: this chart is for 100bb and the solver figure is for 200bb, where late positions open more.</p>
                    )}
                  </div>
                )}

                <div className="rounded-xl bg-gray-800/50 border border-gray-800 p-3 text-xs text-gray-400">
                  {source === CUSTOM ? (
                    <>Ranges you type here are saved in this browser and used everywhere reference ranges appear. Paste a coach's chart in the same format as the equity calculator (<span className="font-mono">22+,ATs+,KQo</span>).</>
                  ) : (
                    <>
                      <div className="font-semibold text-gray-200">{builtIn.label}</div>
                      <div>{builtIn.kind}</div>
                      <p className="mt-1">{builtIn.note}</p>
                      <a href={builtIn.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 mt-1.5 text-emerald-400 hover:text-emerald-300">Source <ExternalLink size={11} /></a>
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-white">Your opens against this range</h2>
            <p className="text-xs text-gray-500 mt-1 mb-3">Counts hands where you were first to raise (everyone before you folded) and your cards were logged. Limped and raised pots are different spots and are skipped.</p>
            {sorted.length === 0 ? (
              <p className="text-sm text-gray-500">No opens to check yet.{Object.keys(sourceRanges).length === 0 ? ' Add a range above first.' : ''}</p>
            ) : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-500"><th className="py-1 font-medium">Seat</th><th className="py-1 font-medium text-right">Opens</th><th className="py-1 font-medium text-right">In range</th><th className="py-1 font-medium text-right">Outside</th></tr></thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={r.seat} className="border-t border-gray-800">
                      <td className="py-1.5 font-semibold text-gray-200">{r.seat}</td>
                      <td className="py-1.5 text-right tabular-nums text-gray-300">{r.opens}</td>
                      <td className="py-1.5 text-right tabular-nums text-gray-300">{Math.round((r.inRange / r.opens) * 100)}%</td>
                      <td className="py-1.5 text-right tabular-nums">
                        {r.out.length ? <button onClick={() => setOutSeat(outSeat === r.seat ? null : r.seat)} aria-expanded={outSeat === r.seat} className="text-amber-300 hover:text-amber-200 underline underline-offset-2">{r.out.length}</button> : <span className="text-gray-600">0</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {openOut && (
              <ul className="mt-3 divide-y divide-gray-800 border-t border-gray-800">
                {openOut.out.map(({ hand, key }) => (
                  <li key={hand.id} className="flex items-center gap-3 py-2 text-xs">
                    <span className="text-gray-500 w-14 shrink-0">{hand.timestamp ? new Date(hand.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</span>
                    <span className="flex gap-0.5">{(hand.heroCards || []).map((c, i) => <Card key={i} card={c} />)}</span>
                    <span className="text-gray-300 font-mono">{key}</span>
                    <span className="text-gray-500 flex-1">from {openOut.seat}</span>
                    <Link to={`/replay/${hand.id}`} aria-label="Replay hand" className="text-gray-500 hover:text-emerald-300"><PlayCircle size={16} /></Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
