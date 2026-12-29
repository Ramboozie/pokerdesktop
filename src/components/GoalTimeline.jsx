import { useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { v4 as uuid } from 'uuid'
import { addDays, normalizeStage, STAGE_COLORS } from '../lib/goalModel.js'
import { dayOf, formatRange } from '../lib/goalPeriods.js'
import { positionPercent, dateAtFraction, stageSpan, assignLanes, monthTicks } from '../lib/timelineLayout.js'
import CommitInput from './CommitInput.jsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const label = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}` }

const STAGE_STYLE = {
  emerald: 'bg-emerald-600/35 border-emerald-500/60 text-emerald-100',
  sky: 'bg-sky-600/35 border-sky-500/60 text-sky-100',
  amber: 'bg-amber-600/35 border-amber-500/60 text-amber-100',
  violet: 'bg-violet-600/35 border-violet-500/60 text-violet-100',
  rose: 'bg-rose-600/35 border-rose-500/60 text-rose-100',
  teal: 'bg-teal-600/35 border-teal-500/60 text-teal-100',
}
const SWATCH = { emerald: 'bg-emerald-500', sky: 'bg-sky-500', amber: 'bg-amber-500', violet: 'bg-violet-500', rose: 'bg-rose-500', teal: 'bg-teal-500' }

const LANE_H = 26
const FIELD = 'bg-gray-950 border border-gray-800 rounded-lg px-2.5 py-1.5 text-sm text-white focus:outline-none focus:border-emerald-600 [color-scheme:dark]'
const SMALL_BTN = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-gray-800 bg-gray-950 text-gray-300 hover:text-white hover:border-gray-700'

// The goal's dates as a bar: stages (labelled stretches), a tick for every session played, milestones and today.
// With `editable`, the timeline can be changed in place; `onChange(patch)` receives the goal fields that changed.
export default function GoalTimeline({ goal, sessions, today, editable = false, onChange }) {
  const barRef = useRef(null)
  const dragStartX = useRef(0)
  const [sel, setSel] = useState(null)          // { type: 'milestone' | 'stage' | 'new', id?, text?, date? }
  const [drag, setDragState] = useState(null)   // { id, date, moved }, for drawing
  const dragRef = useRef(null)                  // the same, always current inside event handlers
  const setDrag = (next) => { dragRef.current = next; setDragState(next) }
  const [dateError, setDateError] = useState('')

  const { stages, laneCount } = useMemo(() => assignLanes(goal.stages), [goal.stages])
  const ticks = useMemo(() => monthTicks(goal), [goal.start, goal.end])
  const sessionDays = useMemo(() => [...new Set(sessions.map(s => dayOf(s.startedAt)))].filter(d => d >= goal.start && d <= goal.end), [sessions, goal.start, goal.end])
  const milestones = goal.milestones.filter(m => m.date)
  const inside = (iso) => iso >= goal.start && iso <= goal.end

  const barTop = 24 + laneCount * LANE_H + (laneCount ? 10 : 0)
  const height = barTop + 44
  const pos = (iso) => positionPercent(goal, iso)
  const fractionAt = (clientX) => { const r = barRef.current.getBoundingClientRect(); return (clientX - r.left) / r.width }

  const selectedMilestone = sel && sel.type === 'milestone' ? goal.milestones.find(m => m.id === sel.id) : null
  const selectedStage = sel && sel.type === 'stage' ? goal.stages.find(s => s.id === sel.id) : null

  const patchMilestone = (id, p) => onChange({ milestones: goal.milestones.map(m => (m.id === id ? { ...m, ...p } : m)) })
  const patchStage = (id, p) => {
    const cur = goal.stages.find(s => s.id === id)
    const next = { ...cur, ...p }
    if (next.start && next.end && next.end < next.start) { setDateError('A stage cannot end before it starts.'); return }
    setDateError('')
    onChange({ stages: goal.stages.map(s => (s.id === id ? next : s)) })
  }
  const changeGoalDates = (patch) => {
    if (!Object.values(patch)[0]) return
    const next = { start: goal.start, end: goal.end, ...patch }
    if (next.end < next.start) { setDateError('The goal cannot end before it starts.'); return }
    setDateError('')
    onChange(patch)
  }

  const addStage = () => {
    const end = addDays(goal.start, 13)
    const st = normalizeStage({ label: 'New stage', start: goal.start, end: end > goal.end ? goal.end : end }, goal.stages.length)
    onChange({ stages: [...goal.stages, st] })
    setSel({ type: 'stage', id: st.id })
  }
  const addMilestone = () => setSel({ type: 'new', text: '', date: inside(today) ? today : goal.start })
  const commitNew = (e) => {
    e.preventDefault()
    if (!sel.text.trim()) return
    onChange({ milestones: [...goal.milestones, { id: uuid(), text: sel.text.trim(), date: sel.date, done: false }] })
    setSel(null)
  }

  // dragging a milestone diamond along the bar
  const startDrag = (e, m) => {
    if (!editable) return
    e.stopPropagation()
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* dragging still works without capture */ }
    dragStartX.current = e.clientX
    setDrag({ id: m.id, date: m.date, moved: false })
  }
  const moveDrag = (e) => {
    const d = dragRef.current
    if (!d) return
    setDrag({ ...d, date: dateAtFraction(goal, fractionAt(e.clientX)), moved: d.moved || Math.abs(e.clientX - dragStartX.current) > 3 })
  }
  const endDrag = () => {
    const d = dragRef.current
    if (!d) return
    if (d.moved) patchMilestone(d.id, { date: d.date })
    else setSel({ type: 'milestone', id: d.id })
    setDrag(null)
  }

  const onBarClick = (e) => { if (editable) setSel({ type: 'new', text: '', date: dateAtFraction(goal, fractionAt(e.clientX)) }) }

  return (
    <div>
      <div className="relative mx-1" style={{ height }}>
        {stages.map(st => {
          const span = stageSpan(goal, st)
          if (!span) return null
          const active = sel && sel.type === 'stage' && sel.id === st.id
          return (
            <button key={st.id} type="button" title={`${st.label || 'Stage'} · ${label(st.start)} to ${label(st.end)}`}
              onClick={(e) => { e.stopPropagation(); if (editable) { setSel({ type: 'stage', id: st.id }); setDateError('') } }}
              className={`absolute overflow-hidden whitespace-nowrap text-left text-[11px] font-semibold leading-none px-2 rounded-md border ${STAGE_STYLE[st.color]} ${active ? 'ring-2 ring-white/70' : ''} ${editable ? 'cursor-pointer' : 'cursor-default'}`}
              style={{ top: 20 + st.lane * LANE_H, height: LANE_H - 6, left: `${span.left}%`, width: `${span.width}%` }}>
              <span className="block truncate">{st.label || 'Stage'}</span>
            </button>
          )
        })}

        <div ref={barRef} className="absolute left-0 right-0" style={{ top: barTop, height: 12 }}>
          <div className="absolute inset-0 rounded-full bg-gray-800" />
          {today >= goal.start && <div className="absolute inset-y-0 left-0 rounded-full bg-emerald-600/30" style={{ width: `${today > goal.end ? 100 : pos(today)}%` }} />}
          {ticks.map(t => (
            <div key={t} className="absolute top-0 h-3 border-l border-gray-600/70" style={{ left: `${pos(t)}%` }}>
              <span className="absolute top-4 -translate-x-1/2 text-[10px] text-gray-600">{MONTHS[Number(t.slice(5, 7)) - 1]}</span>
            </div>
          ))}
          {sessionDays.map(d => <div key={d} title={`Session · ${label(d)}`} className="absolute top-0 h-3 w-1 -ml-0.5 rounded-sm bg-emerald-400" style={{ left: `${pos(d)}%` }} />)}
          {editable && <div onClick={onBarClick} className="absolute -inset-x-1 -inset-y-3 cursor-copy" title="Click to add a milestone here" aria-label="Timeline: click to add a milestone" />}

          {milestones.filter(m => inside(drag && drag.id === m.id ? drag.date : m.date)).map(m => {
            const date = drag && drag.id === m.id ? drag.date : m.date
            const overdue = !m.done && date < today
            const active = sel && sel.type === 'milestone' && sel.id === m.id
            return (
              <div key={m.id} role={editable ? 'button' : undefined} tabIndex={editable ? 0 : undefined}
                aria-label={`Milestone ${m.text}, ${label(date)}`}
                title={`${label(date)} · ${m.text}${m.done ? ' (done)' : overdue ? ' (overdue)' : ''}${editable ? ' · drag to move' : ''}`}
                onPointerDown={e => startDrag(e, m)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)}
                onClick={e => e.stopPropagation()}
                onKeyDown={e => { if (editable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSel({ type: 'milestone', id: m.id }) } }}
                className={`absolute -top-1 -ml-2 w-4 h-4 rotate-45 rounded-sm border-2 ${editable ? 'cursor-grab active:cursor-grabbing' : ''} ${active ? 'ring-2 ring-white/80' : ''} ${m.done ? 'bg-emerald-500 border-emerald-300' : overdue ? 'bg-red-500/80 border-red-300' : 'bg-gray-900 border-sky-400'}`}
                style={{ left: `${pos(date)}%`, touchAction: 'none' }} />
            )
          })}
        </div>

        {inside(today) && (
          <div className="absolute top-3 bottom-0 w-px bg-amber-400 pointer-events-none" style={{ left: `${pos(today)}%` }}>
            <span className="absolute top-0 -translate-x-1/2 -translate-y-full text-[10px] font-semibold text-amber-400 whitespace-nowrap">Today</span>
          </div>
        )}
      </div>

      <div className="flex justify-between text-[11px] text-gray-500 mt-1 px-1">
        <span>{label(goal.start)}</span>
        <span className="text-gray-600 hidden sm:inline">{formatRange(goal.start, goal.end)}</span>
        <span>{label(goal.end)}</span>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-[11px] text-gray-500">
        <span className="inline-flex items-center gap-1.5"><span className="w-1 h-3 rounded-sm bg-emerald-400" /> Session played</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rotate-45 border-2 border-sky-400 bg-gray-900" /> Milestone</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rotate-45 bg-emerald-500 border-2 border-emerald-300" /> Done</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rotate-45 bg-red-500/80 border-2 border-red-300" /> Overdue</span>
        {goal.stages.length > 0 && <span className="inline-flex items-center gap-1.5"><span className="w-4 h-2.5 rounded-sm border border-sky-500/60 bg-sky-600/35" /> Stage</span>}
      </div>

      {editable && (
        <div className="mt-5 rounded-xl border border-gray-800 bg-gray-950/60 p-4 space-y-4">
          <p className="text-xs text-gray-500">Click the bar to add a milestone, drag a diamond to move it, click a stage or a diamond to edit it.</p>

          <div className="grid gap-3 grid-cols-2 max-w-md">
            <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">Goal starts</span>
              <CommitInput type="date" value={goal.start} onCommit={v => changeGoalDates({ start: v })} className="w-full mt-1" aria-label="Goal start date" /></label>
            <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">Goal ends</span>
              <CommitInput type="date" value={goal.end} onCommit={v => changeGoalDates({ end: v })} className="w-full mt-1" aria-label="Goal end date" /></label>
          </div>
          {dateError && <p role="alert" className="text-sm text-red-400">{dateError}</p>}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addMilestone} className={SMALL_BTN}><Plus size={14} /> Add milestone</button>
            <button type="button" onClick={addStage} className={SMALL_BTN}><Plus size={14} /> Add stage</button>
          </div>

          {goal.stages.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Stages">
              {goal.stages.map(st => (
                <button key={st.id} type="button" onClick={() => { setSel({ type: 'stage', id: st.id }); setDateError('') }}
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs border ${sel && sel.id === st.id ? 'border-white/70 text-white' : 'border-gray-700 text-gray-300 hover:text-white'}`}>
                  <span className={`w-2.5 h-2.5 rounded-full ${SWATCH[st.color]}`} />{st.label || 'Stage'}
                </button>
              ))}
            </div>
          )}

          {sel && sel.type === 'new' && (
            <form onSubmit={commitNew} className="flex flex-wrap items-end gap-3 border-t border-gray-800 pt-4">
              <label className="block flex-1 min-w-[12rem]"><span className="text-[11px] uppercase tracking-wide text-gray-500">New milestone</span>
                <input autoFocus value={sel.text} onChange={e => setSel({ ...sel, text: e.target.value })} placeholder="What needs to happen?" className={`${FIELD} w-full mt-1`} aria-label="New milestone text" /></label>
              <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">Date</span>
                <input type="date" value={sel.date} min={goal.start} max={goal.end} onChange={e => setSel({ ...sel, date: e.target.value })} className={`${FIELD} mt-1 block`} aria-label="New milestone date" /></label>
              <button type="submit" disabled={!sel.text.trim()} className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40">Add</button>
              <button type="button" onClick={() => setSel(null)} className="px-3 py-2 text-sm text-gray-400 hover:text-white">Cancel</button>
            </form>
          )}

          {selectedMilestone && (
            <div className="flex flex-wrap items-end gap-3 border-t border-gray-800 pt-4">
              <label className="block flex-1 min-w-[12rem]"><span className="text-[11px] uppercase tracking-wide text-gray-500">Milestone</span>
                <CommitInput value={selectedMilestone.text} onCommit={v => patchMilestone(selectedMilestone.id, { text: v })} className="w-full mt-1" aria-label="Milestone text" /></label>
              <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">Date</span>
                <CommitInput type="date" value={selectedMilestone.date} onCommit={v => v && patchMilestone(selectedMilestone.id, { date: v })} className="mt-1 block" aria-label="Milestone date" /></label>
              <label className="flex items-center gap-2 text-sm text-gray-300 pb-2"><input type="checkbox" checked={selectedMilestone.done} onChange={e => patchMilestone(selectedMilestone.id, { done: e.target.checked })} className="accent-emerald-500 w-4 h-4" /> Done</label>
              <button type="button" onClick={() => { onChange({ milestones: goal.milestones.filter(m => m.id !== selectedMilestone.id) }); setSel(null) }} className="p-2 text-gray-500 hover:text-red-400" aria-label="Delete milestone"><Trash2 size={16} /></button>
              <button type="button" onClick={() => setSel(null)} className="px-3 py-2 text-sm text-gray-400 hover:text-white">Close</button>
            </div>
          )}

          {selectedStage && (
            <div className="flex flex-wrap items-end gap-3 border-t border-gray-800 pt-4">
              <label className="block flex-1 min-w-[12rem]"><span className="text-[11px] uppercase tracking-wide text-gray-500">Stage name</span>
                <CommitInput value={selectedStage.label} onCommit={v => patchStage(selectedStage.id, { label: v })} className="w-full mt-1" aria-label="Stage name" /></label>
              <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">From</span>
                <CommitInput type="date" value={selectedStage.start} onCommit={v => v && patchStage(selectedStage.id, { start: v })} className="mt-1 block" aria-label="Stage start" /></label>
              <label className="block"><span className="text-[11px] uppercase tracking-wide text-gray-500">To</span>
                <CommitInput type="date" value={selectedStage.end} onCommit={v => v && patchStage(selectedStage.id, { end: v })} className="mt-1 block" aria-label="Stage end" /></label>
              <div>
                <span className="text-[11px] uppercase tracking-wide text-gray-500 block mb-1.5">Colour</span>
                <div className="flex gap-1.5">
                  {STAGE_COLORS.map(c => (
                    <button key={c} type="button" onClick={() => patchStage(selectedStage.id, { color: c })} aria-label={`Colour ${c}`} aria-pressed={selectedStage.color === c}
                      className={`w-6 h-6 rounded-full ${SWATCH[c]} ${selectedStage.color === c ? 'ring-2 ring-white' : 'opacity-70 hover:opacity-100'}`} />
                  ))}
                </div>
              </div>
              <button type="button" onClick={() => { onChange({ stages: goal.stages.filter(s => s.id !== selectedStage.id) }); setSel(null) }} className="p-2 text-gray-500 hover:text-red-400" aria-label="Delete stage"><Trash2 size={16} /></button>
              <button type="button" onClick={() => setSel(null)} className="px-3 py-2 text-sm text-gray-400 hover:text-white">Close</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
