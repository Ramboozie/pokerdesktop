// Flopzilla-format range parser. Understands:
//   AA, TT+, AA-TT            pairs
//   AKs, AJs+, AKs-A2s        suited
//   AKo, AJo+, AJo-ATo        offsuit
//   AK, AK+                   both suited and offsuit
// separated by commas or whitespace. serialize() writes back Flopzilla text.

import { RANK_CHARS, cellCombos } from './cards.js'

const RI = (ch) => RANK_CHARS.indexOf(ch)

// Cell identity within the 13x13 grid: rows/cols are rank indexes 0..12
// (0=2 ... 12=A). By convention a cell is addressed as [hi, lo] with the
// suited flag: pairs hi===lo; suited cells hi>lo means rank hi then rank lo.
export function cellKey(hi, lo, suited) {
  if (hi === lo) return RANK_CHARS[hi] + RANK_CHARS[lo]
  return RANK_CHARS[hi] + RANK_CHARS[lo] + (suited ? 's' : 'o')
}

export function allCellKeys() {
  const keys = []
  for (let hi = 12; hi >= 0; hi--) {
    for (let lo = 12; lo >= 0; lo--) {
      if (hi === lo) keys.push(cellKey(hi, lo))
      else if (hi > lo) keys.push(cellKey(hi, lo, true))
    }
  }
  for (let hi = 12; hi >= 0; hi--) {
    for (let lo = 12; lo >= 0; lo--) {
      if (hi < lo) keys.push(cellKey(lo, hi, false)) // normalized hi>lo offsuit
    }
  }
  return keys
}

// Parse one token like 'AJs+', 'TT', 'KQo', 'AA-TT', 'AK' into cell keys.
function parseToken(tok) {
  tok = tok.trim()
  if (!tok) return []
  const m = tok.match(/^([2-9TJQKA])([2-9TJQKA])([so]?)(\+)?(?:-([2-9TJQKA])([2-9TJQKA])([so]?))?$/)
  if (!m) throw new Error(`Bad range token: ${tok}`)
  const [, r1, r2, suitFlag, plus, r3, r4, suitFlag2] = m
  const a = RI(r1)
  const b = RI(r2)

  const keys = []
  const isPair = a === b

  const pushCell = (hi, lo, suited) => keys.push(cellKey(hi, lo, suited))

  if (suitFlag2 !== undefined && r3) {
    // explicit span like AKs-A2s or AA-TT or AJo-ATo
    const c = RI(r3)
    const d = RI(r4)
    if (a === b) {
      // pair span AA-TT: from lower pair up to higher pair
      const lo2 = Math.min(a, c)
      const hi2 = Math.max(a, c)
      for (let r = hi2; r >= lo2; r--) pushCell(r, r, null)
    } else {
      // same first rank required; span over the second rank
      if (a !== c) throw new Error(`Span must share first rank: ${tok}`)
      const suited = suitFlag === 's' || suitFlag2 === 's'
      const lo2 = Math.min(b, d)
      const hi2 = Math.max(b, d)
      const hi = Math.max(a, 0)
      for (let r = hi2; r >= lo2; r--) {
        if (r === a) continue // would be a pair
        const h = Math.max(a, r)
        const l = Math.min(a, r)
        pushCell(h, l, suited)
      }
    }
    return keys
  }

  if (isPair) {
    if (plus) {
      for (let r = 12; r >= a; r--) pushCell(r, r, null)
    } else {
      pushCell(a, a, null)
    }
    return keys
  }

  const hi = Math.max(a, b)
  const lo = Math.min(a, b)
  const kinds = suitFlag === 's' ? [true] : suitFlag === 'o' ? [false] : [true, false]
  for (const suited of kinds) {
    if (plus) {
      // AJs+ means AJs,AQs,AKs - second rank rises toward (not incl.) the first
      for (let r = hi - 1; r >= lo; r--) {
        if (r === hi) continue
        pushCell(hi, r, suited)
      }
    } else {
      pushCell(hi, lo, suited)
    }
  }
  return keys
}

// parseRange('TT+,AJs+,KQo') -> array of unique cell keys in canonical order.
export function parseRange(text) {
  if (!text || !text.trim()) return []
  const parts = text.split(/[\s,]+/).filter(Boolean)
  const set = new Set()
  for (const part of parts) {
    for (const key of parseToken(part)) set.add(key)
  }
  return sortKeys([...set])
}

// Canonical order: pairs desc, then suited desc, then offsuit desc - keeps
// serialized ranges stable and readable.
export function sortKeys(keys) {
  const rank = (k) => {
    const a = RI(k[0])
    const b = RI(k[1])
    const kind = k.length === 2 ? 0 : k[2] === 's' ? 1 : 2
    return { a, b, kind }
  }
  return keys.slice().sort((x, y) => {
    const X = rank(x)
    const Y = rank(y)
    if (X.kind !== Y.kind) return X.kind - Y.kind
    if (X.a !== Y.a) return Y.a - X.a
    return Y.b - X.b
  })
}

export function serializeRange(keys) {
  return sortKeys(keys).join(',')
}

// expandKeys(keys, deadInts) -> array of [c1,c2] integer combos with no dead card.
export function expandKeys(keys, dead = []) {
  const deadSet = new Set(dead)
  const out = []
  const seen = new Set()
  for (const key of keys) {
    const a = RI(key[0])
    const b = RI(key[1])
    let suited
    if (key.length === 2) suited = a === b ? null : null
    else suited = key[2] === 's'
    let combos
    if (a === b) combos = cellCombos(a, a, false)
    else combos = cellCombos(a, b, suited)
    for (const [c1, c2] of combos) {
      if (deadSet.has(c1) || deadSet.has(c2)) continue
      const id = c1 * 52 + c2
      if (seen.has(id)) continue
      seen.add(id)
      out.push([c1, c2])
    }
  }
  return out
}

// Total combos for a set of keys (no dead cards) - for the % display.
export function countCombos(keys, dead = []) {
  return expandKeys(keys, dead).length
}

export const TOTAL_COMBOS = 1326 // C(52,2)

// Weighted parse for future GTO+ use: plain parse treats every cell as weight 1.
export function cellWeight(key) {
  if (key.length === 2) return 6 // pairs have 6 combos
  return key[2] === 's' ? 4 : 12
}

// Compact a set of cell keys back into short plus/span notation where full
// runs exist: pairs -> 'TT+' or 'JJ-99'; suited/offsuit -> 'A5s+' or 'A5s-A2s'.
// Always produces valid input for parseRange, and parse(compact(x)) === x.
export function compactRange(keys) {
  const set = new Set(keys)
  const tokens = []

  // pairs
  const pairs = []
  for (let r = 12; r >= 0; r--) if (set.has(RANK_CHARS[r] + RANK_CHARS[r])) pairs.push(r)
  tokens.push(...runsOf(pairs).map((run) => {
    const hi = Math.max(...run)
    const lo = Math.min(...run)
    if (run.length === 1) return RANK_CHARS[hi] + RANK_CHARS[hi]
    if (hi === 12) return RANK_CHARS[lo] + RANK_CHARS[lo] + '+'
    return RANK_CHARS[hi] + RANK_CHARS[hi] + '-' + RANK_CHARS[lo] + RANK_CHARS[lo]
  }))

  // suited + offsuit, grouped by high rank
  for (const suffix of ['s', 'o']) {
    for (let hi = 12; hi >= 1; hi--) {
      const lows = []
      for (let lo = hi - 1; lo >= 0; lo--) {
        if (set.has(RANK_CHARS[hi] + RANK_CHARS[lo] + suffix)) lows.push(lo)
      }
      tokens.push(...runsOf(lows).map((run) => {
        const top = Math.max(...run)
        const bot = Math.min(...run)
        if (run.length === 1) return RANK_CHARS[hi] + RANK_CHARS[top] + suffix
        if (top === hi - 1) return RANK_CHARS[hi] + RANK_CHARS[bot] + suffix + '+'
        return RANK_CHARS[hi] + RANK_CHARS[top] + suffix + '-' + RANK_CHARS[hi] + RANK_CHARS[bot] + suffix
      }))
    }
  }
  return tokens.join(',')
}

// Maximal consecutive runs in a list of integers (descending order input).
function runsOf(nums) {
  const sorted = [...new Set(nums)].sort((a, b) => b - a)
  const runs = []
  let cur = []
  for (const n of sorted) {
    if (cur.length && cur[cur.length - 1] - n !== 1) {
      runs.push(cur)
      cur = []
    }
    cur.push(n)
  }
  if (cur.length) runs.push(cur)
  return runs
}
