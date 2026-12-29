import { useMemo, useRef, useState } from 'react'
import { RANK_CHARS } from '../lib/cards.js'
import { parseRange, compactRange, countCombos, TOTAL_COMBOS } from '../lib/rangeParser.js'

// 13x13 Flopzilla-style range grid. Rows/cols run A..2; the upper-right
// triangle holds suited cells, lower-left offsuit, diagonal pairs.
// value/onChange = range text in Flopzilla format (e.g. 'TT+,AJs+,KQo').

function cellAt(rowIdx, colIdx) {
  // indexes 0..12 in display order (A first)
  const rowRank = 12 - rowIdx
  const colRank = 12 - colIdx
  if (rowRank === colRank) return { key: RANK_CHARS[rowRank] + RANK_CHARS[colRank], kind: 'pair' }
  if (rowRank > colRank) return { key: RANK_CHARS[rowRank] + RANK_CHARS[colRank] + 's', kind: 'suited' }
  return { key: RANK_CHARS[colRank] + RANK_CHARS[rowRank] + 'o', kind: 'offsuit' }
}

export default function RangeGrid({ value, onChange, compact = false, readOnly = false }) {
  const [paintMode, setPaintMode] = useState(null) // 'add' | 'remove' | null
  const gridRef = useRef(null)

  const keys = useMemo(() => {
    try {
      return new Set(parseRange(value))
    } catch {
      return new Set()
    }
  }, [value])

  const combos = useMemo(() => {
    try {
      return countCombos(parseRange(value))
    } catch {
      return 0
    }
  }, [value])

  const setCell = (key, on) => {
    const next = new Set(keys)
    if (on) next.add(key)
    else next.delete(key)
    onChange(compactRange([...next]))
  }

  const toggle = (key) => {
    const on = !keys.has(key)
    setCell(key, on)
    setPaintMode(on ? 'add' : 'remove')
  }

  const paint = (key) => {
    if (!paintMode) return
    if (paintMode === 'add' && !keys.has(key)) setCell(key, true)
    if (paintMode === 'remove' && keys.has(key)) setCell(key, false)
  }

  const endPaint = () => setPaintMode(null)

  const sizeCls = compact ? 'h-6 text-[9px]' : 'h-7 sm:h-8 text-[10px] sm:text-[11px]'

  return (
    <div onMouseUp={endPaint} onMouseLeave={endPaint}>
      <div ref={gridRef} className="grid grid-cols-13 gap-px bg-gray-800 rounded-lg overflow-hidden select-none" style={{ gridTemplateColumns: 'repeat(13, minmax(0,1fr))' }}>
        {Array.from({ length: 13 }, (_, r) =>
          Array.from({ length: 13 }, (_, c) => {
            const { key, kind } = cellAt(r, c)
            const on = keys.has(key)
            const base =
              kind === 'pair'
                ? on ? 'bg-emerald-500 text-white' : 'bg-gray-900 text-gray-300'
                : kind === 'suited'
                  ? on ? 'bg-emerald-600/80 text-white' : 'bg-gray-900/80 text-gray-400'
                  : on ? 'bg-teal-700/80 text-white' : 'bg-gray-900/60 text-gray-500'
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onMouseDown={readOnly ? undefined : (e) => { e.preventDefault(); toggle(key) }}
                onMouseEnter={readOnly ? undefined : () => paint(key)}
                className={`flex items-center justify-center font-mono font-semibold ${sizeCls} ${base} ${readOnly ? 'cursor-default' : 'hover:brightness-125'} transition-colors`}
              >
                {key}
              </button>
            )
          })
        )}
      </div>
      <div className="flex items-center justify-between mt-1.5 text-xs text-gray-500">
        <span>{combos} combos · {((combos / TOTAL_COMBOS) * 100).toFixed(1)}% of hands</span>
        {!readOnly && <button type="button" onClick={() => onChange('')} className="text-gray-500 hover:text-gray-300 underline underline-offset-2">clear</button>}
      </div>
    </div>
  )
}
