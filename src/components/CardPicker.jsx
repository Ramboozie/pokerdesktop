import { useState } from 'react'
import { RANK_CHARS, SUIT_CHARS, intToObj } from '../lib/cards.js'
import Card, { CardBack } from './Card.jsx'
import { X } from 'lucide-react'

// Popup grid of all 52 cards. `taken` is a Set of integer cards unavailable
// (already chosen elsewhere). onPick receives the integer card.
export function CardPickerPopup({ taken, onPick, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onClick={onClose}>
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-5 max-w-xl w-full max-h-[96vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <div className="text-base font-semibold text-white">Pick a card</div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-300"><X size={16} /></button>
        </div>
        <div className="grid grid-cols-4 gap-2 justify-items-center">
          {[...RANK_CHARS].reverse().map((rank) =>
            SUIT_CHARS.split('').map((suit) => {
              const c = (RANK_CHARS.indexOf(rank)) * 4 + SUIT_CHARS.indexOf(suit)
              const used = taken?.has(c)
              return (
                <button
                  key={c}
                  disabled={used}
                  onClick={() => onPick(c)}
                  className={`flex justify-center rounded-lg py-0.5 ${used ? 'opacity-20 cursor-not-allowed' : 'hover:bg-gray-800'}`}
                >
                  <Card card={intToObj(c)} size="xl" />
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

// A row of up to `max` card slots. `value` = array of ints; click an empty
// slot to pick a card, click a filled slot to remove it.
export default function CardSlotRow({ value = [], onChange, max, taken = [], label, size = 'xl' }) {
  const [picking, setPicking] = useState(false)
  const slots = []
  for (let i = 0; i < max; i++) slots.push(value[i] ?? null)

  const pick = (c) => {
    onChange([...value, c])
    setPicking(false)
  }
  const clearAt = (idx) => onChange(value.filter((_, i) => i !== idx))

  return (
    <div>
      {label && <div className="text-sm text-gray-400 mb-2">{label}</div>}
      <div className="flex items-center gap-2 flex-wrap">
        {slots.map((c, i) =>
          c !== null ? (
            <button key={i} onClick={() => clearAt(i)} title="Click to remove">
              <Card card={intToObj(c)} size={size} />
            </button>
          ) : (
            <button key={i} onClick={() => setPicking(true)} className="rounded-md" title="Click to add a card">
              <CardBack size={size} unknown />
            </button>
          )
        )}
      </div>
      {picking && (
        <CardPickerPopup
          taken={new Set([...taken, ...value])}
          onPick={pick}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  )
}
