import { useMemo, useRef, useState } from 'react'
import { LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, ResponsiveContainer } from 'recharts'
import { FileUp, FlaskConical, Trash2, Wifi, WifiOff, MousePointerClick } from 'lucide-react'
import { useBridge } from '../store/BridgeContext.jsx'
import { useFilters, useDrill } from '../store/FilterContext.jsx'
import FilterBar from '../components/FilterBar.jsx'
import { sessionHours, sessionNet } from '../lib/pokerBridge.js'
import {
  summarizeResults, statRows, positionTable, decisionTable, readsSummary, aggregateBuckets, GRANULARITIES, DECISION_ACTIONS, CONTEXT_LABELS,
} from '../lib/dashboardData.js'
import { formatRange } from '../lib/goalPeriods.js'
import { money, moneyPerHr, decimal, percent, hoursText } from '../lib/format.js'
import { LOW_SAMPLE_THRESHOLD } from '../lib/statsEngine.js'

const TOOLTIP_STYLE = { background: '#111827', border: '1px solid #1f2937', borderRadius: 8, fontSize: 12 }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayLabel = (iso) => { const d = new Date(iso); return `${MONTHS[d.getMonth()]} ${d.getDate()}` }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const CHART_BOX = 'h-60 sm:h-64 xl:h-72'

function Panel({ title, note, children, className = '' }) {
  return (
    <section className={`bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-5 min-w-0 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-amber-400">{title}</h2>
        {note && <span className="text-[11px] text-gray-500">{note}</span>}
      </div>
      {children}
    </section>
  )
}

function Kpi({ label, value, sub, tone }) {
  const color = tone === 'good' ? 'text-emerald-400' : tone === 'bad' ? 'text-red-400' : 'text-white'
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">{label}</div>
      <div className={`text-xl sm:text-2xl font-bold ${color} truncate`}>{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </div>
  )
}

// A number that opens the Hands page on the hands behind it.
function Drill({ onClick, title, children, className = '' }) {
  return (
    <button type="button" onClick={onClick} title={title || 'Show these hands'}
      className={`rounded px-1.5 -mx-1.5 py-0.5 hover:bg-emerald-600/15 hover:text-emerald-300 hover:underline underline-offset-2 focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-500 ${className}`}>
      {children}
    </button>
  )
}

const LowSample = ({ n }) => (
  <span title={`Fewer than ${LOW_SAMPLE_THRESHOLD} (${n}): treat as a hint, not a trend`}
    className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-amber-500 border border-amber-600/40 rounded px-1.5 py-0.5 whitespace-nowrap">low sample</span>
)

const toneOf = (n) => (n == null ? undefined : n > 0 ? 'good' : n < 0 ? 'bad' : undefined)

function Table({ columns, children }) {
  return (
    <div className="overflow-x-auto -mx-1 px-1">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500">
            {columns.map((c, i) => <th key={c} className={`px-3 py-2 whitespace-nowrap ${i > 0 ? 'text-right' : ''}`}>{c}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

// One stat: percentage with its made/chances, both clickable, and a low-sample hint.
function StatCell({ stat, onMade, onChance }) {
  if (!stat || stat.pct == null) return <span className="text-gray-600">—</span>
  return (
    <span className={`whitespace-nowrap ${stat.lowSample ? 'text-amber-400/90' : 'text-gray-200'}`}>
      {percent(stat.pct)}
      <span className="text-gray-600 text-xs ml-1">(<Drill onClick={onMade} title="Hands where you did it">{stat.made}</Drill>/<Drill onClick={onChance} title="Hands where you had the chance">{stat.opportunity}</Drill>)</span>
    </span>
  )
}

function BucketTooltip({ active, payload, hint }) {
  if (!active || !payload || !payload.length) return null
  const b = payload[0].payload
  return (
    <div style={TOOLTIP_STYLE} className="px-3 py-2 text-gray-200">
      <div className="font-semibold text-white mb-1">{b.label}{b.start && b.end && b.start !== b.end ? <span className="text-gray-500 font-normal"> · {formatRange(b.start, b.end)}</span> : null}</div>
      <div>{b.sessions} session{b.sessions === 1 ? '' : 's'} · {hoursText(b.hours)}</div>
      <div>Net {money(b.net, { sign: true })} · {moneyPerHr(b.dollarPerHr)}</div>
      {b.targetDollarHr != null && <div className="text-amber-400">Target {moneyPerHr(b.targetDollarHr)}</div>}
      {hint && <div className="text-emerald-400 mt-1">{hint}</div>}
    </div>
  )
}

export default function Dashboard() {
  const { source, sessions: allSessions, importBackup, loadSample, clearImport, isSample } = useBridge()
  const { filtered, activePeriod, periods, setFilters } = useFilters()
  const drill = useDrill()
  const fileRef = useRef(null)
  const [granularity, setGranularity] = useState('month')

  const results = useMemo(() => summarizeResults(filtered.sessions, filtered.hands), [filtered])
  const stats = useMemo(() => statRows(filtered.hands), [filtered.hands])
  const byPosition = useMemo(() => positionTable(filtered.hands), [filtered.hands])
  const decisions = useMemo(() => decisionTable(filtered.hands), [filtered.hands])
  const reads = useMemo(() => readsSummary(filtered.hands), [filtered.hands])

  const seasonTarget = periods.find(p => p.kind === 'season')?.targetDollarHr ?? null
  const target = activePeriod ? activePeriod.targetDollarHr : seasonTarget
  const targetLabel = activePeriod ? activePeriod.label : 'season'
  const dollarDelta = target != null && results.dollarPerHr != null ? results.dollarPerHr - target : null

  const buckets = useMemo(
    () => aggregateBuckets(filtered.sessions, filtered.hands, granularity, { periods, range: filtered.range }),
    [filtered, granularity, periods],
  )
  const chartData = useMemo(() => buckets.map(b => ({
    ...b, net: Math.round(b.net), hours: Number(b.hours.toFixed(1)),
    dollarPerHr: b.dollarPerHr == null ? null : Math.round(b.dollarPerHr),
    bbPerHr: b.bbPerHr == null ? null : Number(b.bbPerHr.toFixed(1)),
  })), [buckets])

  const cumulative = useMemo(() => {
    let running = 0
    return filtered.sessions
      .filter(s => (s.endedAt || s.manualMinutes != null) && sessionHours(s) > 0)
      .sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))
      .map(s => {
        const net = sessionNet(s, filtered.hands)
        running += net
        return { key: s.id, label: dayLabel(s.startedAt), sessionId: s.id, start: dayLabel(s.startedAt), end: dayLabel(s.startedAt), sessions: 1, hours: sessionHours(s), net: Math.round(net), dollarPerHr: sessionHours(s) > 0 ? net / sessionHours(s) : null, total: Math.round(running) }
      })
  }, [filtered])

  // Clicking a point or bar zooms in: month -> that month's weeks -> that week's sessions -> that session's hands.
  const pickBucket = (state) => state && state.activePayload && state.activePayload[0] && state.activePayload[0].payload
  const zoomInto = (state) => {
    const b = pickBucket(state)
    if (!b) return
    if (granularity === 'month') {
      const goal = periods.find(p => p.kind === 'month' && p.start.slice(0, 7) === b.key)
      setFilters(goal ? { periodId: goal.id } : { periodId: 'custom', from: b.start, to: b.end })
      setGranularity('week')
    } else if (granularity === 'week') {
      setFilters({ periodId: 'custom', from: b.start, to: b.end })
      setGranularity('session')
    } else {
      drill({ hand: { sessionId: b.sessionIds[0] } })
    }
  }
  const openSession = (state) => { const b = pickBucket(state); if (b) drill({ hand: { sessionId: b.sessionId } }) }
  const zoomHint = granularity === 'month' ? 'Click to see its weeks' : granularity === 'week' ? 'Click to see its sessions' : 'Click to see its hands'
  const unit = granularity === 'session' ? 'session' : granularity

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try { await importBackup(file) } catch (err) { alert('Could not read that file: ' + err.message) }
    e.target.value = ''
  }

  const hasData = allSessions.length > 0
  const badge = source === 'live' ? 'Live from pokerapp' : isSample ? 'Sample data (not real hands)' : source === 'import' ? 'Imported backup' : 'No data yet'
  const pointer = { cursor: 'pointer' }

  return (
    <div>
      <header className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">Results and stats from your logged sessions. Pick a goal as the period to see how you did in it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {source !== 'live' && (
            <>
              <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleFile} />
              <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 border border-gray-800 text-sm text-gray-300 hover:text-white">
                <FileUp size={14} /> Import pokerapp Backup
              </button>
              <button onClick={() => loadSample().catch(err => alert(err.message))} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 border border-gray-800 text-sm text-gray-300 hover:text-white">
                <FlaskConical size={14} /> Load sample data
              </button>
            </>
          )}
          {source === 'import' && (
            <button onClick={clearImport} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 border border-gray-800 text-sm text-gray-400 hover:text-red-400">
              <Trash2 size={14} /> Clear
            </button>
          )}
          <span className={`flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl border ${source === 'live' ? 'border-emerald-600/40 text-emerald-400' : source === 'import' ? 'border-amber-600/40 text-amber-400' : 'border-gray-800 text-gray-500'}`}>
            {source === 'none' ? <WifiOff size={13} /> : <Wifi size={13} />} {badge}
          </span>
        </div>
      </header>

      {!hasData ? (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center text-gray-500">
          <p className="text-sm">No session data yet. Import a backup from pokerapp's History &rarr; Backup button, or load the sample data, to see your results here.</p>
        </div>
      ) : (
        <>
          <FilterBar />

          {filtered.sessions.length === 0 && filtered.hands.length === 0 ? (
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center text-gray-500">
              <p className="text-sm">Nothing matches these filters. Try a wider period or clear a filter.</p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 2xl:grid-cols-8 gap-3">
                <Kpi label="Net result" value={money(results.net, { sign: true })} tone={toneOf(results.net)} sub={`${results.sessions} finished session${results.sessions === 1 ? '' : 's'}`} />
                <Kpi label="$ per hour" value={moneyPerHr(results.dollarPerHr)} tone={dollarDelta == null ? undefined : dollarDelta >= 0 ? 'good' : 'bad'}
                  sub={target != null ? `${targetLabel} target ${moneyPerHr(target)}${dollarDelta != null ? ` (${money(dollarDelta, { sign: true })}/hr)` : ''}` : 'no target for this period'} />
                <Kpi label="BB per hour" value={decimal(results.bbPerHr)} sub="at the stakes you played" />
                <Kpi label="Hours played" value={hoursText(results.hours)} sub={results.handsPerHour != null ? `${decimal(results.handsPerHour)} logged hands/hr` : undefined} />
                <Kpi label="Avg session" value={money(results.avgSession, { sign: true })} tone={toneOf(results.avgSession)} sub={results.bestSession != null ? `best ${money(results.bestSession, { sign: true })} · worst ${money(results.worstSession, { sign: true })}` : undefined} />
                <Kpi label="Winning sessions" value={percent(results.winningSessionPct)} sub={`of ${results.sessions} finished`} />
                <Kpi label="Hands logged" value={results.hands.toLocaleString('en-US')} sub="in this view" />
                <Kpi label="Sessions" value={filtered.sessions.length} sub={`${allSessions.length} on record in total`} />
              </div>

              <p className="flex items-center gap-1.5 text-xs text-gray-500"><MousePointerClick size={13} /> Click any number, row or chart point to see the hands behind it.</p>

              <div className="grid xl:grid-cols-2 gap-6">
                <Panel title="Poker stats" note={`each measured against its own chances · flagged under ${LOW_SAMPLE_THRESHOLD}`}>
                  <Table columns={['Stat', 'Result', 'Made / chances']}>
                    {stats.map(r => (
                      <tr key={r.key} className="border-t border-gray-800 text-gray-300">
                        <td className="px-3 py-2" title={r.hint}>
                          <Drill onClick={() => drill({ hand: { stat: { key: r.key, kind: 'chance' } } })} title="Hands where you had the chance">{r.label}</Drill>
                          {r.lowSample && <LowSample n={r.opportunity} />}
                        </td>
                        <td className={`px-3 py-2 text-right font-semibold ${r.lowSample ? 'text-amber-400/90' : 'text-white'}`}>{r.pct == null ? '—' : percent(r.pct)}</td>
                        <td className="px-3 py-2 text-right text-gray-500 whitespace-nowrap">
                          {r.opportunity ? (
                            <>
                              <Drill onClick={() => drill({ hand: { stat: { key: r.key, kind: 'made' } } })} title="Hands where you did it">{r.made}</Drill>
                              {' / '}
                              <Drill onClick={() => drill({ hand: { stat: { key: r.key, kind: 'chance' } } })} title="Hands where you had the chance">{r.opportunity}</Drill>
                            </>
                          ) : '—'}
                        </td>
                      </tr>
                    ))}
                  </Table>
                </Panel>

                <Panel title="By position" note="your seat">
                  {byPosition.length === 0 ? <p className="text-sm text-gray-500">No hands in this view.</p> : (
                    <Table columns={['Seat', 'Hands', 'Won', 'Lost', '3-Bet', 'Fold to 3-Bet', 'C-Bet', 'Fold to C-Bet']}>
                      {byPosition.map(r => {
                        const base = { position: r.position }
                        const stat = (key, kind) => () => drill({ base, hand: { stat: { key, kind } } })
                        return (
                          <tr key={r.position} className="border-t border-gray-800 text-gray-300">
                            <td className="px-3 py-2 font-semibold text-white"><Drill onClick={() => drill({ base })} title={`All your ${r.position} hands`}>{r.position}</Drill></td>
                            <td className="px-3 py-2 text-right"><Drill onClick={() => drill({ base })}>{r.hands}</Drill></td>
                            <td className="px-3 py-2 text-right text-emerald-400"><Drill onClick={() => drill({ base, hand: { result: 'win' } })} title="Hands you won">{r.won}</Drill></td>
                            <td className="px-3 py-2 text-right text-red-400"><Drill onClick={() => drill({ base, hand: { result: 'loss' } })} title="Hands you lost">{r.lost}</Drill></td>
                            <td className="px-3 py-2 text-right"><StatCell stat={r.threeBet} onMade={stat('threeBet', 'made')} onChance={stat('threeBet', 'chance')} /></td>
                            <td className="px-3 py-2 text-right"><StatCell stat={r.foldToThreeBet} onMade={stat('foldToThreeBet', 'made')} onChance={stat('foldToThreeBet', 'chance')} /></td>
                            <td className="px-3 py-2 text-right"><StatCell stat={r.cbet} onMade={stat('cbet', 'made')} onChance={stat('cbet', 'chance')} /></td>
                            <td className="px-3 py-2 text-right"><StatCell stat={r.foldToCbet} onMade={stat('foldToCbet', 'made')} onChance={stat('foldToCbet', 'chance')} /></td>
                          </tr>
                        )
                      })}
                    </Table>
                  )}
                </Panel>

                <Panel title="Your actions by street" note="share of your decisions · small rows flagged">
                  {decisions.length === 0 ? <p className="text-sm text-gray-500">No actions in this view.</p> : (
                    <Table columns={['Street', 'Situation', ...DECISION_ACTIONS.map(cap), 'Decisions']}>
                      {decisions.map(r => (
                        <tr key={`${r.street}-${r.context}`} className="border-t border-gray-800 text-gray-300">
                          <td className="px-3 py-2 font-semibold text-white capitalize">{r.street}</td>
                          <td className="px-3 py-2 text-right text-gray-500 whitespace-nowrap">{CONTEXT_LABELS[r.context]}</td>
                          {DECISION_ACTIONS.map(a => (
                            <td key={a} className={`px-3 py-2 text-right ${r.lowSample ? 'text-amber-400/90' : ''}`}>
                              {r.counts[a] > 0
                                ? <Drill onClick={() => drill({ hand: { street: r.street, context: r.context, action: a } })} title={`${r.counts[a]} times`}>{percent((r.counts[a] / r.n) * 100)}</Drill>
                                : <span className="text-gray-700">·</span>}
                            </td>
                          ))}
                          <td className="px-3 py-2 text-right text-gray-500 whitespace-nowrap">
                            <Drill onClick={() => drill({ hand: { street: r.street, context: r.context } })}>{r.n}</Drill>{r.lowSample && <LowSample n={r.n} />}
                          </td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Panel>

                <Panel title="Reads" note="how often your live reads were right">
                  {reads.length === 0 ? <p className="text-sm text-gray-500">No live reads logged in this view.</p> : (
                    <Table columns={['Type', 'Reads', 'Right', 'Wrong', 'Accuracy']}>
                      {reads.map(r => (
                        <tr key={r.category} className="border-t border-gray-800 text-gray-300">
                          <td className="px-3 py-2 capitalize font-semibold text-white"><Drill onClick={() => drill({ hand: { readCategory: r.category } })}>{r.category}</Drill></td>
                          <td className="px-3 py-2 text-right">
                            <Drill onClick={() => drill({ hand: { readCategory: r.category } })}>{r.reads}</Drill>
                            {r.pending > 0 && <span className="text-gray-600 text-xs ml-1">(<Drill onClick={() => drill({ hand: { readCategory: r.category, readOutcome: 'pending' } })} title="Reads not marked right or wrong">{r.pending}</Drill> open)</span>}
                          </td>
                          <td className="px-3 py-2 text-right text-emerald-400"><Drill onClick={() => drill({ hand: { readCategory: r.category, readOutcome: 'correct' } })}>{r.correct}</Drill></td>
                          <td className="px-3 py-2 text-right text-red-400"><Drill onClick={() => drill({ hand: { readCategory: r.category, readOutcome: 'incorrect' } })}>{r.incorrect}</Drill></td>
                          <td className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${r.lowSample ? 'text-amber-400/90' : 'text-white'}`}>
                            {r.accuracy == null ? '—' : percent(r.accuracy)}{r.lowSample && r.accuracy != null && <LowSample n={r.correct + r.incorrect} />}
                          </td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Panel>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wide text-amber-400">Trends</h2>
                    <p className="text-xs text-gray-500 mt-0.5">Group by month, week or session. Click a bar or point to zoom in, down to the hands of a single session.</p>
                  </div>
                  <div className="inline-flex rounded-xl border border-gray-800 bg-gray-900 p-0.5" role="group" aria-label="Group trends by">
                    {GRANULARITIES.map(g => (
                      <button key={g.id} onClick={() => setGranularity(g.id)} aria-pressed={granularity === g.id}
                        className={`px-3.5 py-1.5 rounded-[10px] text-sm font-semibold transition-colors ${granularity === g.id ? 'bg-emerald-600/20 text-emerald-300' : 'text-gray-400 hover:text-white'}`}>
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid xl:grid-cols-2 gap-6">
                  <Panel title="Cumulative result" note="click a session to see its hands" className="xl:col-span-2">
                    {cumulative.length === 0 ? <p className="text-sm text-gray-500">No finished sessions in this view.</p> : (
                      <div className={CHART_BOX}>
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={cumulative} onClick={openSession} style={pointer}>
                            <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                            <XAxis dataKey="label" stroke="#6b7280" fontSize={12} minTickGap={16} />
                            <YAxis stroke="#6b7280" fontSize={12} />
                            <Tooltip content={<BucketTooltip hint="Click to see its hands" />} />
                            <Line type="monotone" dataKey="total" name="Running total" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </Panel>

                  <Panel title={`Net result by ${unit}`} note={zoomHint}>
                    <div className={CHART_BOX}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} onClick={zoomInto} style={pointer}>
                          <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                          <XAxis dataKey="label" stroke="#6b7280" fontSize={12} minTickGap={12} />
                          <YAxis stroke="#6b7280" fontSize={12} />
                          <Tooltip content={<BucketTooltip hint={zoomHint} />} cursor={{ fill: 'rgba(52,211,153,0.08)' }} />
                          <ReferenceLine y={0} stroke="#374151" />
                          <Bar dataKey="net" name="Net" radius={[4, 4, 0, 0]}>
                            {chartData.map(d => <Cell key={d.key} fill={d.net >= 0 ? '#34d399' : '#f87171'} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Panel>

                  <Panel title={`$/hr by ${unit}`} note={target != null && granularity !== 'month' ? `dashed line = ${targetLabel} target` : zoomHint}>
                    <div className={CHART_BOX}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} onClick={zoomInto} style={pointer}>
                          <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                          <XAxis dataKey="label" stroke="#6b7280" fontSize={12} minTickGap={12} />
                          <YAxis stroke="#6b7280" fontSize={12} domain={[(min) => Math.min(min, 0), (max) => Math.max(max, granularity === 'month' ? 0 : target || 0)]} />
                          <Tooltip content={<BucketTooltip hint={zoomHint} />} />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Line type="monotone" dataKey="dollarPerHr" name="Actual $/hr" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} connectNulls />
                          {granularity === 'month'
                            ? <Line type="monotone" dataKey="targetDollarHr" name="Target $/hr" stroke="#d97706" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls />
                            : target != null && <ReferenceLine y={target} stroke="#d97706" strokeDasharray="5 4" label={{ value: 'target', fill: '#d97706', fontSize: 11, position: 'insideTopRight' }} />}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </Panel>

                  <Panel title={`BB/hr by ${unit}`} note={zoomHint}>
                    <div className={CHART_BOX}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} onClick={zoomInto} style={pointer}>
                          <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                          <XAxis dataKey="label" stroke="#6b7280" fontSize={12} minTickGap={12} />
                          <YAxis stroke="#6b7280" fontSize={12} />
                          <Tooltip content={<BucketTooltip hint={zoomHint} />} />
                          <Line type="monotone" dataKey="bbPerHr" name="BB/hr" stroke="#60a5fa" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} connectNulls />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </Panel>

                  <Panel title={granularity === 'session' ? 'Hours by session' : `Sessions and hours by ${unit}`} note={zoomHint}>
                    <div className={CHART_BOX}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} onClick={zoomInto} style={pointer}>
                          <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                          <XAxis dataKey="label" stroke="#6b7280" fontSize={12} minTickGap={12} />
                          <YAxis stroke="#6b7280" fontSize={12} />
                          <Tooltip content={<BucketTooltip hint={zoomHint} />} cursor={{ fill: 'rgba(52,211,153,0.08)' }} />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          {granularity !== 'session' && <Bar dataKey="sessions" name="Sessions" fill="#34d399" radius={[4, 4, 0, 0]} />}
                          <Bar dataKey="hours" name="Hours" fill="#d97706" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Panel>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
