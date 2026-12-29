import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { v4 as uuid } from 'uuid'
import CommitInput from './CommitInput.jsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const label = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}` }

// A dated checklist. `onChange` receives the whole new list.
export default function GoalMilestones({ goal, today, onChange }) {
  const [text, setText] = useState('')
  const [date, setDate] = useState('')
  const sorted = [...goal.milestones].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
  const done = goal.milestones.filter(m => m.done).length

  const patch = (id, p) => onChange(goal.milestones.map(m => (m.id === id ? { ...m, ...p } : m)))
  const remove = (id) => onChange(goal.milestones.filter(m => m.id !== id))
  const add = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onChange([...goal.milestones, { id: uuid(), text: text.trim(), date, done: false }])
    setText(''); setDate('')
  }

  return (
    <div>
      {goal.milestones.length > 0 && <p className="text-xs text-gray-500 mb-3">{done} of {goal.milestones.length} done</p>}

      <ul className="space-y-2">
        {sorted.map(m => {
          const overdue = !m.done && m.date && m.date < today
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-gray-800 bg-gray-950 px-3 py-2">
              <input type="checkbox" checked={m.done} onChange={e => patch(m.id, { done: e.target.checked })} aria-label={`Mark "${m.text}" done`} className="accent-emerald-500 w-4 h-4 shrink-0" />
              <CommitInput value={m.text} onCommit={v => patch(m.id, { text: v })} aria-label="Milestone" className={`flex-1 min-w-[10rem] border-transparent bg-transparent ${m.done ? 'line-through text-gray-500' : ''}`} />
              <CommitInput type="date" value={m.date} onCommit={v => patch(m.id, { date: v })} aria-label="Milestone date" className="w-[9.5rem]" />
              {overdue && <span className="text-[11px] font-semibold text-red-400">Overdue</span>}
              <button onClick={() => remove(m.id)} aria-label={`Delete milestone "${m.text}"`} className="p-1 text-gray-600 hover:text-red-400"><Trash2 size={15} /></button>
              {m.date && <span className="sr-only">{label(m.date)}</span>}
            </li>
          )
        })}
        {goal.milestones.length === 0 && <li className="text-sm text-gray-500">No milestones yet.</li>}
      </ul>

      <form onSubmit={add} className="flex flex-wrap gap-2 mt-4">
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Add a milestone, e.g. Review my first 4 sessions" aria-label="New milestone"
          className="flex-1 min-w-[12rem] bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-600" />
        <input type="date" value={date} min={goal.start} max={goal.end} onChange={e => setDate(e.target.value)} aria-label="New milestone date"
          className="bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-600 [color-scheme:dark]" />
        <button type="submit" disabled={!text.trim()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40">
          <Plus size={15} /> Add
        </button>
      </form>
    </div>
  )
}
