import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { v4 as uuid } from 'uuid'

const STORAGE_KEY = 'poker-planner-notes-v1'

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export default function StudyNotes() {
  const [notes, setNotes] = useState(load)
  const [selectedId, setSelectedId] = useState(() => load()[0]?.id ?? null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
  }, [notes])

  const selected = notes.find(n => n.id === selectedId) || null

  const addNote = () => {
    const note = { id: uuid(), title: 'Untitled note', body: '', updatedAt: new Date().toISOString() }
    setNotes(prev => [note, ...prev])
    setSelectedId(note.id)
  }

  const updateNote = (id, patch) =>
    setNotes(prev => prev.map(n => n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n))

  const deleteNote = (id) => {
    if (!confirm('Delete this note?')) return
    const remaining = notes.filter(n => n.id !== id)
    setNotes(remaining)
    setSelectedId(remaining[0]?.id ?? null)
  }

  return (
    <div className="flex flex-col md:flex-row gap-6">
      <div className="md:w-64 shrink-0">
        <button
          onClick={addNote}
          className="w-full flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold py-2.5 rounded-xl mb-3"
        >
          <Plus size={15} /> New Note
        </button>
        <div className="space-y-2">
          {notes.map(n => (
            <button
              key={n.id}
              onClick={() => setSelectedId(n.id)}
              className={`w-full text-left bg-gray-900 border rounded-xl px-3 py-2.5 ${n.id === selectedId ? 'border-emerald-600/50' : 'border-gray-800 hover:border-gray-700'}`}
            >
              <div className="text-sm font-semibold text-white truncate">{n.title || 'Untitled note'}</div>
              <div className="text-[11px] text-gray-500 mt-0.5">{new Date(n.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</div>
            </button>
          ))}
          {notes.length === 0 && <p className="text-xs text-gray-600 text-center py-6">No notes yet.</p>}
        </div>
      </div>

      <div className="flex-1 min-w-0">
        {selected ? (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
            <div className="flex items-center gap-3 mb-4">
              <input
                value={selected.title}
                onChange={e => updateNote(selected.id, { title: e.target.value })}
                placeholder="Title"
                className="flex-1 bg-transparent text-lg font-bold text-white placeholder-gray-600 focus:outline-none"
              />
              <button onClick={() => deleteNote(selected.id)} className="text-gray-500 hover:text-red-400 p-1" title="Delete note">
                <Trash2 size={16} />
              </button>
            </div>
            <textarea
              value={selected.body}
              onChange={e => updateNote(selected.id, { body: e.target.value })}
              placeholder="Write your study notes here..."
              className="w-full min-h-[360px] bg-gray-950 border border-gray-800 rounded-xl p-4 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-emerald-600 resize-y"
            />
          </div>
        ) : (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center text-gray-500 text-sm">
            Create a note to get started.
          </div>
        )}
      </div>
    </div>
  )
}
