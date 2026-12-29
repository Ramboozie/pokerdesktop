import { useMemo, useState } from 'react'
import { BookOpen, ExternalLink, StickyNote, Plus, Trash2, Link2 } from 'lucide-react'
import { v4 as uuid } from 'uuid'
import CommitInput from './CommitInput.jsx'
import { curriculumItems } from '../lib/goalModel.js'
import { safeUrl, hoursText } from '../lib/format.js'

const ICON = { curriculum: BookOpen, link: ExternalLink, note: StickyNote }
const BTN = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-gray-800 bg-gray-950 text-gray-300 hover:text-white hover:border-gray-700'
const INPUT = 'bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-600'

// Study items and links attached to a goal. Ticking one as done counts its hours as study hours.
// `onChange` receives the whole new list.
export default function GoalResources({ goal, plan, onChange }) {
  const [panel, setPanel] = useState('') // '' | 'curriculum' | 'link' | 'note'
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [hours, setHours] = useState('')

  const items = useMemo(() => curriculumItems(plan), [plan])
  const linked = new Set(goal.resources.map(r => r.refId).filter(Boolean))
  const groups = useMemo(() => [...new Set(items.map(i => i.group))].map(g => ({ group: g, items: items.filter(i => i.group === g) })), [items])
  const total = goal.resources.reduce((t, r) => t + (r.hours || 0), 0)
  const doneHours = goal.resources.reduce((t, r) => t + (r.done && r.hours ? r.hours : 0), 0)

  const patch = (id, p) => onChange(goal.resources.map(r => (r.id === id ? { ...r, ...p } : r)))
  const remove = (id) => onChange(goal.resources.filter(r => r.id !== id))
  const addResource = (r) => onChange([...goal.resources, { id: uuid(), url: '', hours: null, done: false, refId: '', ...r }])
  const close = () => { setPanel(''); setTitle(''); setUrl(''); setHours('') }
  const hoursValue = () => (Number(hours) > 0 ? Number(hours) : null)

  const submitLink = (e) => {
    e.preventDefault()
    const clean = safeUrl(url)
    if (!title.trim() || !clean) return
    addResource({ type: 'link', title: title.trim(), url: clean, hours: hoursValue() })
    close()
  }
  const submitNote = (e) => {
    e.preventDefault()
    if (!title.trim()) return
    addResource({ type: 'note', title: title.trim(), hours: hoursValue() })
    close()
  }

  return (
    <div>
      {goal.resources.length > 0 && (
        <p className="text-xs text-gray-500 mb-3">
          {goal.resources.filter(r => r.done).length} of {goal.resources.length} done
          {total > 0 && <> · {hoursText(doneHours)} of {hoursText(total)} studied</>}
        </p>
      )}

      <ul className="space-y-2">
        {goal.resources.map(r => {
          const Icon = ICON[r.type] || Link2
          const href = r.type === 'link' ? safeUrl(r.url) : ''
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-gray-800 bg-gray-950 px-3 py-2">
              <input type="checkbox" checked={r.done} onChange={e => patch(r.id, { done: e.target.checked })} aria-label={`Mark "${r.title}" done`} className="accent-emerald-500 w-4 h-4 shrink-0" />
              <Icon size={15} className="text-gray-500 shrink-0" aria-hidden />
              <div className="flex-1 min-w-[10rem]">
                {href
                  ? <a href={href} target="_blank" rel="noopener noreferrer" className={`text-sm hover:text-emerald-300 hover:underline break-words ${r.done ? 'text-gray-500 line-through' : 'text-white'}`}>{r.title}</a>
                  : <span className={`text-sm break-words ${r.done ? 'text-gray-500 line-through' : 'text-white'}`}>{r.title}</span>}
              </div>
              <label className="flex items-center gap-1.5 text-xs text-gray-500">
                <CommitInput type="number" min="0" step="0.5" value={r.hours ?? ''} onCommit={v => patch(r.id, { hours: Number(v) > 0 ? Number(v) : null })} aria-label="Hours" placeholder="–" className="w-16 text-right" /> h
              </label>
              <button onClick={() => remove(r.id)} aria-label={`Remove "${r.title}"`} className="p-1 text-gray-600 hover:text-red-400"><Trash2 size={15} /></button>
            </li>
          )
        })}
        {goal.resources.length === 0 && <li className="text-sm text-gray-500">Nothing linked yet.</li>}
      </ul>

      <div className="flex flex-wrap gap-2 mt-4">
        <button onClick={() => setPanel(panel === 'curriculum' ? '' : 'curriculum')} aria-expanded={panel === 'curriculum'} className={BTN}><BookOpen size={14} /> From curriculum</button>
        <button onClick={() => setPanel(panel === 'link' ? '' : 'link')} aria-expanded={panel === 'link'} className={BTN}><ExternalLink size={14} /> Add link</button>
        <button onClick={() => setPanel(panel === 'note' ? '' : 'note')} aria-expanded={panel === 'note'} className={BTN}><StickyNote size={14} /> Add note</button>
      </div>

      {panel === 'curriculum' && (
        <div className="mt-3 rounded-xl border border-gray-800 bg-gray-950 p-3 max-h-80 overflow-y-auto space-y-4">
          {items.length === 0 && <p className="text-sm text-gray-500">This goal set has no curriculum. Add a link or a note instead.</p>}
          {groups.map(g => (
            <div key={g.group}>
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1.5">{g.group}</div>
              <ul className="space-y-1">
                {g.items.map(i => (
                  <li key={i.refId} className="flex items-center gap-3 text-sm">
                    <span className="flex-1 min-w-0 text-gray-300 break-words">{i.title}{i.hours ? <span className="text-gray-600"> · {hoursText(i.hours)}</span> : null}</span>
                    {linked.has(i.refId)
                      ? <span className="text-xs text-gray-600 shrink-0">Added</span>
                      : <button onClick={() => addResource({ type: 'curriculum', title: i.title, hours: i.hours, refId: i.refId })} className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"><Plus size={13} /> Add</button>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {panel === 'link' && (
        <form onSubmit={submitLink} className="mt-3 flex flex-wrap gap-2">
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Title" aria-label="Link title" className={`${INPUT} flex-1 min-w-[10rem]`} autoFocus />
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…" aria-label="Link address" className={`${INPUT} flex-1 min-w-[12rem]`} />
          <input type="number" min="0" step="0.5" value={hours} onChange={e => setHours(e.target.value)} placeholder="hours" aria-label="Hours" className={`${INPUT} w-24`} />
          <button type="submit" disabled={!title.trim() || !safeUrl(url)} className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40">Add</button>
          {url && !safeUrl(url) && <p className="w-full text-xs text-amber-400">Use a web address (http or https).</p>}
        </form>
      )}

      {panel === 'note' && (
        <form onSubmit={submitNote} className="mt-3 flex flex-wrap gap-2">
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Re-watch the 3-bet lesson" aria-label="Note" className={`${INPUT} flex-1 min-w-[12rem]`} autoFocus />
          <input type="number" min="0" step="0.5" value={hours} onChange={e => setHours(e.target.value)} placeholder="hours" aria-label="Hours" className={`${INPUT} w-24`} />
          <button type="submit" disabled={!title.trim()} className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40">Add</button>
        </form>
      )}
    </div>
  )
}
