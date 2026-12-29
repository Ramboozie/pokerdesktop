// Card encoding shared by the evaluator, range parser and equity calc.
// Internal encoding: int = rankIndex * 4 + suitIndex
//   rankIndex 0..12  (0=2 ... 12=A)
//   suitIndex 0..3   (s,h,d,c)

export const RANK_CHARS = '23456789TJQKA'
export const SUIT_CHARS = 'shdc'

export function rankIndex(ch) {
  const i = RANK_CHARS.indexOf(String(ch).toUpperCase())
  if (i < 0) throw new Error(`Bad rank: ${ch}`)
  return i
}

export function suitIndex(ch) {
  const i = SUIT_CHARS.indexOf(String(ch).toLowerCase())
  if (i < 0) throw new Error(`Bad suit: ${ch}`)
  return i
}

// 'As' -> int ; also accepts {rank, suit} objects from hand data.
export function cardInt(card) {
  if (typeof card === 'number') return card
  if (card && typeof card === 'object') return rankIndex(card.rank) * 4 + suitIndex(card.suit)
  return rankIndex(card[0]) * 4 + suitIndex(card[1])
}

export function intToStr(c) {
  return RANK_CHARS[(c / 4) | 0] + SUIT_CHARS[c % 4]
}

export function intToObj(c) {
  return { rank: RANK_CHARS[(c / 4) | 0], suit: SUIT_CHARS[c % 4] }
}

export function fullDeck() {
  const d = []
  for (let r = 0; r < 13; r++) for (let s = 0; s < 4; s++) d.push(r * 4 + s)
  return d
}

// All 6 suit permutations of a cell, as integer pairs, ordered pairs only
// (c1,c2) with c1 !== c2. Returns array of [a,b].
export function cellCombos(rankA, rankB, suited) {
  const out = []
  if (rankA === rankB) {
    for (let s1 = 0; s1 < 4; s1++)
      for (let s2 = s1 + 1; s2 < 4; s2++)
        out.push([rankA * 4 + s1, rankA * 4 + s2])
  } else if (suited) {
    for (let s = 0; s < 4; s++) out.push([rankA * 4 + s, rankB * 4 + s])
  } else {
    for (let s1 = 0; s1 < 4; s1++)
      for (let s2 = 0; s2 < 4; s2++)
        if (s1 !== s2) out.push([rankA * 4 + s1, rankB * 4 + s2])
  }
  return out
}
