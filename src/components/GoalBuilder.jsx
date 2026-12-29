import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  GOAL_KINDS, GOAL_METRICS, GOAL_SECTIONS, CHART_PRESETS, DEFAULT_CHART_PRESETS, chartsFromPresets, GOAL_TEMPLATES, RANGE_PRESETS, goalFromTemplate, newGoal, validateGoal, cleanTargets,
} from '../lib/goalModel.js'
import { isoDay } from '../lib/goalPeriods.js'

const FIELD = 'w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-600 [color-scheme:dark]'

const Section = ({ title, hint, children }) => (
  <fieldset className="border-t border-gray-800 pt-5">
    <legend className="text-sm font-bold uppercase tracking-wide text-amber-400 pr-3">{title}</legend>
    {hint && <p className="text-xs text-gray-500 mb-3 -mt-1">{hint}</p>}
    {children}
  </fieldset>
)

// Turns a goal into form state (targets as text so a half-typed number is fine) and back.
const toForm = (g) => ({ ...g, targets: Object.fromEntries(Object.entries(g.targets).map(([k, v]) => [k, String(v)])) })
const fromForm = (f) => ({ ...f, targets: cleanTargets(f.targets) })

// Create or edit a goal. `initial` is null for a new goal.
export default function GoalBuilder({ initial, plan, onSave, onClose }) {
  const today = isoDay(new Date())
  const editing = !!(initial && initial.id)
  const [templateId, setTemplateId] = useState('')
  const [startingCharts, setStartingCharts] = useState(DEFAULT_CHART_PRESETS)
  const [form, setForm] = useState(() => toForm(initial || goalFromTemplate('blank', today, plan)))
  const [errors, setErrors] = useState([])
  const titleRef = useRef(null)

  useEffect(() => {
    titleRef.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  const toggleStartingChart = (id) => setStartingCharts(list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]))
  const set = (patch) => setForm(f => ({ ...f, ...patch }))
  const setTarget = (key, value) => setForm(f => ({ ...f, targets: { ...f.targets, [key]: value } }))
  const toggleTarget = (key, on) => setForm(f => {
    const targets = { ...f.targets }
    if (on) targets[key] = targets[key] ?? ''
    else delete targets[key]
    return { ...f, targets }
  })

  const applyTemplate = (id) => {
    setTemplateId(id)
    const g = goalFromTemplate(id, today, plan)
    setForm(toForm(g))
    setStartingCharts(CHART_PRESETS.filter(p => g.charts.some(c => c.metric === p.chart.metric && c.group === p.chart.group && c.mode === p.chart.mode)).map(p => p.id))
    setErrors([])
    titleRef.current?.focus()
  }

  const enabledMissing = useMemo(
    () => GOAL_METRICS.filter(m => form.targets[m.key] !== undefined && !(Number(form.targets[m.key]) > 0)).map(m => m.label),
    [form.targets],
  )

  const submit = (e) => {
    e.preventDefault()
    const problems = validateGoal(form)
    if (enabledMissing.length) problems.push(`Enter a number above zero for ${enabledMissing.join(', ')}, or untick it.`)
    setErrors(problems)
    if (problems.length) return
    onSave(newGoal({ ...fromForm(form), id: editing ? form.id : undefined, charts: editing ? form.charts : chartsFromPresets(startingCharts) }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/70 sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label={editing ? 'Edit goal' : 'New goal'}
        className="w-full sm:max-w-3xl max-h-dvh sm:max-h-[92dvh] overflow-y-auto bg-gray-900 sm:border sm:border-gray-800 sm:rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">{editing ? 'Edit goal' : 'New goal'}</h2>
            <p className="text-sm text-gray-500 mt-1">Pick what you want to track and what its page shows. You can change all of this later.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 -m-1.5 text-gray-500 hover:text-white"><X size={20} /></button>
        </div>

        {!editing && (
          <div>
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-2">Start from</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {GOAL_TEMPLATES.map(t => (
                <button key={t.id} type="button" onClick={() => applyTemplate(t.id)} aria-pressed={templateId === t.id}
                  className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${templateId === t.id ? 'border-emerald-500/60 bg-emerald-600/15' : 'border-gray-800 bg-gray-950 hover:border-gray-700'}`}>
                  <div className="text-sm font-semibold text-white">{t.label}</div>
                  <div className="text-[11px] text-gray-500 leading-snug mt-0.5">{t.hint}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <Section title="Basics">
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <label className="block">
              <span className="text-xs text-gray-400">Name</span>
              <input ref={titleRef} value={form.title} onChange={e => set({ title: e.target.value })} placeholder="e.g. January profit goal" className={`${FIELD} mt-1`} />
            </label>
            <label className="block">
              <span className="text-xs text-gray-400">Type</span>
              <select value={form.kind} onChange={e => set({ kind: e.target.value })} className={`${FIELD} mt-1`}>
                {GOAL_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
          </div>
          <label className="block mt-4">
            <span className="text-xs text-gray-400">Description (optional)</span>
            <textarea value={form.description} onChange={e => set({ description: e.target.value })} rows={2} placeholder="What is this goal about?" className={`${FIELD} mt-1`} />
          </label>
          <div className="grid gap-4 grid-cols-2 mt-4">
            <label className="block"><span className="text-xs text-gray-400">Starts</span>
              <input type="date" value={form.start} max={form.end || undefined} onChange={e => set({ start: e.target.value })} className={`${FIELD} mt-1`} /></label>
            <label className="block"><span className="text-xs text-gray-400">Ends</span>
              <input type="date" value={form.end} min={form.start || undefined} onChange={e => set({ end: e.target.value })} className={`${FIELD} mt-1`} /></label>
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            {RANGE_PRESETS.map(p => {
              const range = p.range(today, plan)
              return range && (
                <button key={p.id} type="button" onClick={() => set({ start: range[0], end: range[1] })}
                  className="px-3 py-1 rounded-full text-xs font-medium border border-gray-800 bg-gray-950 text-gray-300 hover:text-white hover:border-gray-700">{p.label}</button>
              )
            })}
          </div>
        </Section>

        <Section title="Targets" hint="Tick what you want to aim for. Leave the rest off.">
          <div className="grid gap-3 sm:grid-cols-2">
            {GOAL_METRICS.map(m => {
              const on = form.targets[m.key] !== undefined
              return (
                <div key={m.key} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${on ? 'border-emerald-600/40 bg-emerald-600/5' : 'border-gray-800 bg-gray-950'}`}>
                  <input type="checkbox" id={`t-${m.key}`} checked={on} onChange={e => toggleTarget(m.key, e.target.checked)} className="accent-emerald-500 w-4 h-4 shrink-0" />
                  <label htmlFor={`t-${m.key}`} className="flex-1 min-w-0 cursor-pointer">
                    <div className="text-sm text-white">{m.label}</div>
                    <div className="text-[11px] text-gray-500 truncate">{m.hint}</div>
                  </label>
                  {on && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input type="number" min="0" step={m.step} inputMode="decimal" value={form.targets[m.key]} onChange={e => setTarget(m.key, e.target.value)}
                        aria-label={`${m.label} target`} className="w-24 bg-gray-950 border border-gray-800 rounded-lg px-2 py-1.5 text-sm text-right text-white focus:outline-none focus:border-emerald-600" />
                      {m.unit && <span className="text-xs text-gray-500 w-9">{m.unit}</span>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Section>

        <Section title="What this goal's page shows">
          <div className="grid gap-2 sm:grid-cols-2">
            {GOAL_SECTIONS.map(s => (
              <label key={s.key} className="flex items-start gap-3 rounded-xl border border-gray-800 bg-gray-950 px-3 py-2.5 cursor-pointer">
                <input type="checkbox" checked={form.show[s.key]} onChange={e => set({ show: { ...form.show, [s.key]: e.target.checked } })} className="accent-emerald-500 w-4 h-4 mt-0.5 shrink-0" />
                <span><span className="block text-sm text-white">{s.label}</span><span className="block text-[11px] text-gray-500">{s.hint}</span></span>
              </label>
            ))}
          </div>
          {form.show.graphs && (
            <div className="mt-3 ml-1 pl-4 border-l border-gray-800">
              {editing ? (
                <p className="text-xs text-gray-500">Add, remove and change charts from the goal's page.</p>
              ) : (
                <>
                  <p className="text-xs text-gray-500 mb-2">Charts to start with (you can add and change charts later):</p>
                  <div className="flex flex-wrap gap-x-6 gap-y-2">
                    {CHART_PRESETS.map(p => (
                      <label key={p.id} className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                        <input type="checkbox" checked={startingCharts.includes(p.id)} onChange={() => toggleStartingChart(p.id)} className="accent-emerald-500 w-4 h-4" />
                        {p.label}
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </Section>

        {errors.length > 0 && (
          <ul role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300 space-y-1">
            {errors.map(e => <li key={e}>{e}</li>)}
          </ul>
        )}

        <div className="flex flex-wrap justify-end gap-3 pt-1 sticky bottom-0 bg-gray-900 py-3 -mb-3">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium text-gray-300 border border-gray-700 hover:text-white">Cancel</button>
          <button type="submit" className="px-5 py-2 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-500">{editing ? 'Save changes' : 'Create goal'}</button>
        </div>
      </form>
    </div>
  )
}
