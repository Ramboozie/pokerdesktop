import { useMemo, useState } from 'react'
import { ComposedChart, Line, Bar, Area, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { Plus, SlidersHorizontal, X } from 'lucide-react'
import { CHART_METRICS, CHART_KINDS, CHART_GROUPS, CHART_PRESETS, GOAL_METRICS, normalizeChart } from '../lib/goalModel.js'
import { chartSeries } from '../lib/goalProgress.js'
import { formatMetric } from '../lib/format.js'

const TOOLTIP_STYLE = { background: '#111827', border: '1px solid #1f2937', borderRadius: 8, fontSize: 12 }
const SELECT = 'w-full bg-gray-950 border border-gray-800 rounded-lg px-2.5 py-1.5 text-sm text-white focus:outline-none focus:border-emerald-600'
const CUMULATIVE_METRICS = ['net', 'sessions', 'hours', 'hands']

const metricLabel = (key) => CHART_METRICS.find(m => m.key === key)?.label || key
const groupLabel = (g) => (g === 'session' ? 'session' : g)

// "Net profit by week" / "Net profit, running total by session" / "$ per hour, running average by session"
export function chartTitle(c) {
  const running = c.mode === 'cumulative' ? (CUMULATIVE_METRICS.includes(c.metric) ? ', running total' : ', running average') : ''
  return `${metricLabel(c.metric)}${running} by ${groupLabel(c.group)}`
}

const NOTES = {
  'no-target': (c) => `Set a target for ${GOAL_METRICS.find(m => m.key === c.metric)?.label.toLowerCase() || 'this'} on the goal (Edit) to see a target line.`,
  'no-per-session': () => 'A single session has no share of the target. Group by week or month, or use a running total, to see the target line.',
}

function ChartCard({ goal, sessions, hands, chart, optionsOpen, onToggleOptions, onChange, onRemove }) {
  const series = useMemo(() => chartSeries(goal, sessions, hands, chart), [goal, sessions, hands, chart])
  const { points } = series
  const hasTarget = points.some(p => p.target != null)
  const maxTarget = Math.max(0, ...points.map(p => p.target || 0))
  const money = chart.metric === 'net' || chart.metric === 'dollarPerHr'
  const fmt = (v) => formatMetric(chart.metric, v)
  const set = (patch) => onChange(normalizeChart({ ...chart, ...patch }))

  const common = { dataKey: 'value', name: metricLabel(chart.metric), stroke: '#34d399', strokeWidth: 2.5 }
  const valueSeries = chart.kind === 'bar'
    ? <Bar dataKey="value" name={metricLabel(chart.metric)} radius={[4, 4, 0, 0]} fill="#34d399">
        {money && points.map(p => <Cell key={p.key} fill={p.value != null && p.value < 0 ? '#f87171' : '#34d399'} />)}
      </Bar>
    : chart.kind === 'area'
      ? <Area type="monotone" {...common} fill="#34d399" fillOpacity={0.18} dot={{ r: 3 }} connectNulls />
      : <Line type="monotone" {...common} dot={{ r: 3 }} activeDot={{ r: 6 }} connectNulls />

  return (
    <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-5 min-w-0">
      <div className="flex items-start justify-between gap-3 mb-3">
        <h3 className="text-sm font-bold uppercase tracking-wide text-amber-400 min-w-0 break-words">{chartTitle(chart)}</h3>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={onToggleOptions} aria-expanded={optionsOpen} aria-label="Chart options" title="Chart options"
            className={`p-1.5 rounded-lg border ${optionsOpen ? 'border-emerald-500/60 text-emerald-300 bg-emerald-600/10' : 'border-transparent text-gray-500 hover:text-white'}`}><SlidersHorizontal size={16} /></button>
          <button onClick={onRemove} aria-label="Remove chart" title="Remove chart" className="p-1.5 rounded-lg text-gray-500 hover:text-red-400"><X size={16} /></button>
        </div>
      </div>

      {optionsOpen && (
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-4 rounded-xl border border-gray-800 bg-gray-950/60 p-3">
          <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">Show</span>
            <select value={chart.metric} onChange={e => set({ metric: e.target.value })} className={`${SELECT} mt-1`}>
              {CHART_METRICS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select></label>
          <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">Chart type</span>
            <select value={chart.kind} onChange={e => set({ kind: e.target.value })} className={`${SELECT} mt-1`}>
              {CHART_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select></label>
          <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">One point per</span>
            <select value={chart.group} onChange={e => set({ group: e.target.value })} className={`${SELECT} mt-1`}>
              {CHART_GROUPS.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select></label>
          <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">Values</span>
            <select value={chart.mode} onChange={e => set({ mode: e.target.value })} className={`${SELECT} mt-1`}>
              <option value="per">Each period on its own</option>
              <option value="cumulative">{CUMULATIVE_METRICS.includes(chart.metric) ? 'Running total' : 'Running average'}</option>
            </select></label>
          <label className="col-span-2 lg:col-span-4 flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
            <input type="checkbox" checked={chart.target} onChange={e => set({ target: e.target.checked })} className="accent-emerald-500 w-4 h-4" /> Show the target line
          </label>
        </div>
      )}

      {series.targetNote && chart.target && <p className="text-xs text-amber-400/90 mb-3">{NOTES[series.targetNote](chart)}</p>}

      {points.length === 0 ? (
        <p className="text-sm text-gray-500">No finished sessions in these dates yet.</p>
      ) : (
        <div className="h-60 sm:h-64 xl:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={points}>
              <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
              <XAxis dataKey="label" stroke="#6b7280" fontSize={12} minTickGap={14} />
              <YAxis stroke="#6b7280" fontSize={12} domain={[(min) => Math.min(min, 0), (max) => Math.max(max, maxTarget)]} />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v, name) => [fmt(v), name]} labelFormatter={(label, items) => { const p = items && items[0] && items[0].payload; return p && p.start !== p.end ? `${label} (${p.start} to ${p.end})` : label }} />
              {hasTarget && <Legend wrapperStyle={{ fontSize: 12 }} />}
              {valueSeries}
              {hasTarget && <Line type="linear" dataKey="target" name={chart.mode === 'cumulative' && CUMULATIVE_METRICS.includes(chart.metric) ? 'Pace to target' : 'Target'} stroke="#d97706" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

// The goal's charts, each with its own options, plus a menu to add more. `onChange` receives the whole new list.
export default function GoalCharts({ goal, sessions, hands, onChange }) {
  const [open, setOpen] = useState(() => new Set())
  const [menu, setMenu] = useState(false)

  const toggleOptions = (id) => setOpen(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const update = (id, next) => onChange(goal.charts.map(c => (c.id === id ? next : c)))
  const remove = (id) => onChange(goal.charts.filter(c => c.id !== id))
  const add = (chart) => {
    const c = normalizeChart(chart)
    onChange([...goal.charts, c])
    setOpen(prev => new Set(prev).add(c.id))
    setMenu(false)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 relative">
        <h2 className="text-sm font-bold uppercase tracking-wide text-amber-400">Graphs</h2>
        <div className="relative">
          <button onClick={() => setMenu(v => !v)} aria-expanded={menu} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold border border-gray-800 bg-gray-900 text-gray-300 hover:text-white hover:border-gray-700">
            <Plus size={15} /> Add chart
          </button>
          {menu && (
            <div className="absolute right-0 mt-2 w-64 max-w-[85vw] z-20 rounded-xl border border-gray-700 bg-gray-900 shadow-xl p-1.5">
              {CHART_PRESETS.map(p => (
                <button key={p.id} onClick={() => add(p.chart)} className="w-full text-left px-3 py-2 rounded-lg text-sm text-gray-200 hover:bg-gray-800">{p.label}</button>
              ))}
              <div className="my-1 border-t border-gray-800" />
              <button onClick={() => add({ metric: 'net', kind: 'line', group: 'week', mode: 'per', target: true })} className="w-full text-left px-3 py-2 rounded-lg text-sm text-emerald-300 hover:bg-gray-800">Custom chart…</button>
            </div>
          )}
        </div>
      </div>

      {goal.charts.length === 0 ? (
        <p className="text-sm text-gray-500 bg-gray-900 border border-gray-800 rounded-2xl p-6">No charts yet. Use Add chart to pick one.</p>
      ) : (
        <div className="grid xl:grid-cols-2 gap-6">
          {goal.charts.map(chart => (
            <ChartCard key={chart.id} goal={goal} sessions={sessions} hands={hands} chart={chart}
              optionsOpen={open.has(chart.id)} onToggleOptions={() => toggleOptions(chart.id)}
              onChange={next => update(chart.id, next)} onRemove={() => remove(chart.id)} />
          ))}
        </div>
      )}
    </div>
  )
}
