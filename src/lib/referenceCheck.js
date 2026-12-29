// Checks your preflop opens against a reference range for your seat.
import { normalizeAllIns, handBlinds } from './statsEngine.js'
import { RANK_CHARS } from './cards.js'
import { parseRange, countCombos, TOTAL_COMBOS } from './rangeParser.js'

// Two logged cards -> the grid cell they belong to: 'AA', 'AKs', 'T9o'. null if the cards are missing.
export function handKey(cards) {
  if (!cards || cards.length !== 2) return null
  const [a, b] = cards
  const ra = RANK_CHARS.indexOf(a && a.rank), rb = RANK_CHARS.indexOf(b && b.rank)
  if (ra < 0 || rb < 0) return null
  if (ra === rb) return RANK_CHARS[ra] + RANK_CHARS[rb]
  return RANK_CHARS[Math.max(ra, rb)] + RANK_CHARS[Math.min(ra, rb)] + (a.suit === b.suit ? 's' : 'o')
}

// A raise-first-in: everyone before you folded and your first action is a raise (an all-in over the blinds counts).
// The big blind cannot open, and limped or raised pots are different spots, so those return null.
export function openSpot(hand) {
  const seat = hand && hand.position
  if (!seat || seat === 'BB') return null
  const key = handKey(hand.heroCards)
  if (!key) return null
  for (const a of normalizeAllIns(hand.streetActions, handBlinds(hand)).preflop || []) {
    if (a.actor === seat) return a.type === 'raise' ? { seat, key } : null
    if (a.type !== 'fold') return null
  }
  return null
}

export function rangeStats(text) {
  const keys = parseRange(text)
  const combos = countCombos(keys)
  return { keys: new Set(keys), combos, pct: (combos / TOTAL_COMBOS) * 100 }
}

// rangesBySeat: { SEAT: Set of cell keys }. -> [{ seat, opens, inRange, out: [{ hand, key }] }] for seats with a range.
export function checkOpens(hands, rangesBySeat) {
  const rows = {}
  for (const hand of hands) {
    const spot = openSpot(hand)
    const keys = spot && rangesBySeat[spot.seat]
    if (!keys) continue
    const row = rows[spot.seat] || (rows[spot.seat] = { seat: spot.seat, opens: 0, inRange: 0, out: [] })
    row.opens++
    if (keys.has(spot.key)) row.inRange++
    else row.out.push({ hand, key: spot.key })
  }
  return Object.values(rows)
}
