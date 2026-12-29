import { Trash2, Plus } from 'lucide-react'
import EditableText from './EditableText.jsx'

const PHASE_BORDER = {
  p1: 'border-t-sky-500',
  p2: 'border-t-amber-500',
  p3: 'border-t-emerald-500',
  p4: 'border-t-red-500',
}

function Panel({ children }) {
  return <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 overflow-x-auto">{children}</div>
}

function Callout({ text, editing, onCommit }) {
  return (
    <div className="mt-4 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 text-sm text-amber-200/90">
      <EditableText value={text} editing={editing} onCommit={onCommit} />
    </div>
  )
}

function AddButton({ editing, onClick, label }) {
  if (!editing) return null
  return (
    <button onClick={onClick} className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300">
      <Plus size={13} /> {label}
    </button>
  )
}

function DelButton({ editing, onClick }) {
  if (!editing) return null
  return (
    <button onClick={onClick} className="text-red-500/70 hover:text-red-400 p-1">
      <Trash2 size={13} />
    </button>
  )
}

function CardsSection({ section, editing, mutate }) {
  return (
    <Panel>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        {section.items.map((item, i) => (
          <div key={i} className={`relative bg-gray-950/60 border border-gray-800 border-t-[3px] ${PHASE_BORDER[item.colorClass] || 'border-t-emerald-500'} rounded-xl p-4`}>
            {editing && (
              <button onClick={() => mutate(s => s.items.splice(i, 1))} className="absolute top-2 right-2 text-red-500/70 hover:text-red-400">
                <Trash2 size={12} />
              </button>
            )}
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">
              <EditableText value={item.tag} editing={editing} onCommit={v => mutate(s => { s.items[i].tag = v })} />
            </div>
            <h3 className="text-sm font-semibold text-white mb-1.5">
              <EditableText value={item.title} editing={editing} onCommit={v => mutate(s => { s.items[i].title = v })} />
            </h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              <EditableText value={item.body} editing={editing} onCommit={v => mutate(s => { s.items[i].body = v })} />
            </p>
          </div>
        ))}
      </div>
      <AddButton editing={editing} label="Add Phase Card" onClick={() => mutate(s => s.items.push({ colorClass: '', tag: 'New Phase', title: 'Title', body: 'Description...' }))} />
    </Panel>
  )
}

function TableSection({ section, editing, mutate }) {
  return (
    <Panel>
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr>
            {section.columns.map((c, i) => (
              <th key={i} className="text-left text-[11px] uppercase tracking-wide text-gray-500 border-b border-gray-800 px-3 py-2">{c}</th>
            ))}
            {editing && <th className="border-b border-gray-800 w-6" />}
          </tr>
        </thead>
        <tbody>
          {section.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c} className="border-b border-gray-800 px-3 py-2 align-top text-gray-300">
                  <EditableText value={cell} editing={editing} onCommit={v => mutate(s => { s.rows[r][c] = v })} />
                </td>
              ))}
              {editing && (
                <td className="border-b border-gray-800 px-1 py-2 align-top">
                  <DelButton editing={editing} onClick={() => mutate(s => s.rows.splice(r, 1))} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <AddButton editing={editing} label="Add Row" onClick={() => mutate(s => s.rows.push(s.columns.map(() => '\u2014')))} />
      {section.callout != null && (
        <Callout text={section.callout} editing={editing} onCommit={v => mutate(s => { s.callout = v })} />
      )}
    </Panel>
  )
}

function monthLabel(monthKey) {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) return monthKey
  return new Date(y, m - 1, 1).toLocaleDateString([], { month: 'short', year: 'numeric' })
}

function MonthlySection({ section, editing, mutate, actualsByMonth }) {
  return (
    <Panel>
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr>
            {section.columns.map((c, i) => (
              <th key={i} className="text-left text-[11px] uppercase tracking-wide text-gray-500 border-b border-gray-800 px-3 py-2">{c}</th>
            ))}
            {editing && <th className="border-b border-gray-800 w-6" />}
          </tr>
        </thead>
        <tbody>
          {section.rows.map((row, r) => {
            const actual = actualsByMonth?.[row.monthKey]
            const targetMatch = (row.cells[5] || '').match(/\$([\d.]+)/)
            const targetDollarHr = targetMatch ? parseFloat(targetMatch[1]) : null
            const behind = targetDollarHr != null && actual && actual.dollarPerHr < targetDollarHr
            return (
              <>
                <tr key={r}>
                  {row.cells.map((cell, c) => (
                    <td key={c} className="border-b border-gray-800 px-3 py-2 align-top text-gray-300">
                      <EditableText value={cell} editing={editing} onCommit={v => mutate(s => { s.rows[r].cells[c] = v })} />
                    </td>
                  ))}
                  {editing && (
                    <td className="border-b border-gray-800 px-1 py-2 align-top">
                      <DelButton editing={editing} onClick={() => mutate(s => s.rows.splice(r, 1))} />
                    </td>
                  )}
                </tr>
                {actual && (
                  <tr key={`${r}-actual`} className={behind ? 'bg-red-500/5' : 'bg-emerald-500/5'}>
                    <td colSpan={section.columns.length + (editing ? 1 : 0)} className="border-b border-gray-800 px-3 py-1.5 text-xs">
                      <span className="text-[10px] uppercase tracking-wide text-gray-500 mr-2">Imported</span>
                      <span className={behind ? 'text-red-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                        {monthLabel(row.monthKey)} actual: {actual.sessions} sessions \u00b7 {actual.hours.toFixed(1)} hrs \u00b7 {actual.net >= 0 ? '+' : ''}${actual.net.toFixed(0)} net \u00b7 ${actual.dollarPerHr.toFixed(0)}/hr \u00b7 {actual.bbPerHr.toFixed(1)} BB/hr
                      </span>
                    </td>
                  </tr>
                )}
              </>
            )
          })}
          {section.totalRow && (
            <tr>
              {section.totalRow.map((v, i) => (
                <td key={i} className="border-t-2 border-gray-800 px-3 py-2 font-bold text-amber-400">{v}</td>
              ))}
              {editing && <td className="border-t-2 border-gray-800" />}
            </tr>
          )}
        </tbody>
      </table>
      <AddButton editing={editing} label="Add Month Row" onClick={() => mutate(s => s.rows.push({ monthKey: '', cells: s.columns.map(() => '\u2014'), bb: 5 }))} />
      {section.callout != null && (
        <Callout text={section.callout} editing={editing} onCommit={v => mutate(s => { s.callout = v })} />
      )}
    </Panel>
  )
}

function ChecklistSection({ section, editing, mutate }) {
  return (
    <Panel>
      <ul className="divide-y divide-gray-800">
        {section.items.map((item, i) => (
          <li key={i} className="flex items-start gap-3 py-3 text-sm">
            <input
              type="checkbox"
              checked={!!item.done}
              onChange={e => mutate(s => { s.items[i].done = e.target.checked })}
              className="mt-0.5 accent-emerald-500 w-4 h-4"
            />
            <span className="flex-1 text-gray-300">
              <span className="text-amber-400 font-semibold mr-1 whitespace-nowrap">
                <EditableText value={item.date} editing={editing} onCommit={v => mutate(s => { s.items[i].date = v })} />
              </span>
              <EditableText value={item.text} editing={editing} onCommit={v => mutate(s => { s.items[i].text = v })} />
            </span>
            <DelButton editing={editing} onClick={() => mutate(s => s.items.splice(i, 1))} />
          </li>
        ))}
      </ul>
      <AddButton editing={editing} label="Add Milestone" onClick={() => mutate(s => s.items.push({ date: 'Date', text: 'New milestone...', done: false }))} />
    </Panel>
  )
}

function ListSection({ section, editing, mutate }) {
  return (
    <Panel>
      <ul className="divide-y divide-gray-800">
        {section.items.map((item, i) => (
          <li key={i} className="flex items-start gap-3 py-3 text-sm text-gray-300">
            <span className="flex-1">
              <EditableText value={item} editing={editing} onCommit={v => mutate(s => { s.items[i] = v })} />
            </span>
            <DelButton editing={editing} onClick={() => mutate(s => s.items.splice(i, 1))} />
          </li>
        ))}
      </ul>
      <AddButton editing={editing} label="Add Item" onClick={() => mutate(s => s.items.push('New item...'))} />
    </Panel>
  )
}

// section: one entry of plan.content.sections
// editing: bool
// onMutate(mutatorOfThisSection): applies a mutation scoped to this section
// actualsByMonth: only used by the 'monthly' section type
export default function SectionRenderer({ section, editing, onMutate, onTitleChange, actualsByMonth }) {
  return (
    <section className="mb-10">
      <div className="flex items-center justify-between border-b border-gray-800 pb-2.5 mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-amber-400">
          <EditableText value={section.title} editing={editing} onCommit={onTitleChange} />
        </h2>
      </div>
      {section.type === 'cards' && <CardsSection section={section} editing={editing} mutate={onMutate} />}
      {section.type === 'table' && <TableSection section={section} editing={editing} mutate={onMutate} />}
      {section.type === 'monthly' && <MonthlySection section={section} editing={editing} mutate={onMutate} actualsByMonth={actualsByMonth} />}
      {section.type === 'checklist' && <ChecklistSection section={section} editing={editing} mutate={onMutate} />}
      {section.type === 'list' && <ListSection section={section} editing={editing} mutate={onMutate} />}
    </section>
  )
}
