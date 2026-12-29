// Classify a two-card combo on a board: what made hand it is in poker terms
// (overpair / top pair / two pair / flush ...) and which draws it has
// (flush draw, open-ended, gutshot). Used for range breakdowns.

import { evaluate, categoryOf } from './handEval.js'

const RANK_BIT = (r) => 1 << r

// rank mask for a set of integer cards
function maskOf(cards) {
  let m = 0
  for (const c of cards) m |= RANK_BIT((c / 4) | 0)
  return m
}

// All 10 straights as arrays of 5 ranks, high card first (wheel last).
const STRAIGHTS = []
for (let hi = 12; hi >= 4; hi--) STRAIGHTS.push([hi, hi - 1, hi - 2, hi - 3, hi - 4])
STRAIGHTS.push([12, 3, 2, 1, 0]) // wheel

// Detect straight draws on a rank mask. holeRanks = Set of hole card ranks,
// used so board-only draws don't count. Returns { oesd, gutshot } booleans.
export function straightDraws(mask, holeRanks) {
  let oesd = false
  let gutshot = false
  // already holding a straight is not a draw
  for (const s of STRAIGHTS) {
    if (s.every((r) => mask & RANK_BIT(r))) return { oesd: false, gutshot: false, hasStraight: true }
  }
  for (const s of STRAIGHTS) {
    const present = s.filter((r) => mask & RANK_BIT(r))
    if (present.length !== 4) continue
    // at least one hole card must be part of the four
    if (!present.some((r) => holeRanks.has(r))) continue
    const missing = s.find((r) => !(mask & RANK_BIT(r)))
    const pos = s.indexOf(missing)
    // for the wheel pattern (A,5,4,3,2) treat missing ace as top end
    if (pos === 0 || pos === 4) {
      // open end: the four present are consecutive in the straight's order at an end
      // e.g. holding 5,6,7,8 missing 4 or 9. In our straight array, missing at either extreme.
      // Both-end-open only when the present four are consecutive in rank order;
      // inside the wheel special case the logic still holds by position.
      oesd = true
    } else {
      gutshot = true
    }
  }
  // refine: consecutive four with BOTH ends open is still just 'oesd'.
  // four-in-a-row missing the 5th at one end but blocked at the other end is
  // effectively a gutshot - ignored for simplicity; live low-ball approximation.
  return { oesd, gutshot, hasStraight: false }
}

export const MADE_ORDER = [
  'straight flush', 'four of a kind', 'full house', 'flush', 'straight',
  'three of a kind', 'two pair', 'overpair', 'top pair', 'middle pair', 'bottom pair',
  'underpair', 'pair on board', 'ace high', 'king high or worse',
]

// classifyCombo(comboInts, boardInts) - board must be 3-5 cards.
// -> { made, madeGroup, flushDraw, backdoorFd, oesd, gutshot, scoreCategory }
export function classifyCombo(combo, board) {
  const all = [...combo, ...board]
  const score = evaluate(all)
  const cat = categoryOf(score)

  const holeRanks = new Set(combo.map((c) => (c / 4) | 0))
  const boardRanksArr = board.map((c) => (c / 4) | 0)
  const boardRankSet = new Set(boardRanksArr)
  const topBoard = Math.max(...boardRankSet)
  const sortedBoardRanks = [...boardRankSet].sort((a, b) => b - a)
  const midBoard = sortedBoardRanks[Math.min(1, sortedBoardRanks.length - 1)]

  const isPocketPair = ((combo[0] / 4) | 0) === ((combo[1] / 4) | 0)
  const pocketRank = (combo[0] / 4) | 0

  // does the board itself contain a pair (or better) - 'pair on board' case
  const boardCounts = {}
  for (const r of boardRanksArr) boardCounts[r] = (boardCounts[r] || 0) + 1
  const boardHasPair = Object.values(boardCounts).some((n) => n >= 2)

  // which board ranks do hole cards pair
  const pairRanks = []
  for (const c of combo) {
    const r = (c / 4) | 0
    if (boardCounts[r]) pairRanks.push(r)
  }

  let made
  if (cat >= 3) {
    made = ['three of a kind', 'straight', 'flush', 'full house', 'four of a kind', 'straight flush'][cat - 3]
  } else if (cat === 2) {
    made = 'two pair'
  } else if (cat === 1) {
    if (isPocketPair && !boardCounts[pocketRank]) {
      // pocket pair not improved to a set
      made = pocketRank > topBoard ? 'overpair' : 'underpair'
    } else if (pairRanks.length) {
      const pr = Math.max(...pairRanks)
      if (pr === topBoard) made = 'top pair'
      else if (sortedBoardRanks.length > 1 && pr === sortedBoardRanks[sortedBoardRanks.length - 1]) made = 'bottom pair'
      else made = 'middle pair'
    } else {
      made = 'pair on board'
    }
  } else {
    // no pair at all
    const bestHole = Math.max(...holeRanks)
    made = bestHole === 12 ? 'ace high' : 'king high or worse'
  }

  // flush draws: count hole cards per suit vs board
  const suitCountAll = [0, 0, 0, 0]
  const suitCountHole = [0, 0, 0, 0]
  for (const c of board) suitCountAll[c % 4]++
  for (const c of combo) { suitCountAll[c % 4]++; suitCountHole[c % 4]++ }
  let flushDraw = false
  let backdoorFd = false
  for (let s = 0; s < 4; s++) {
    if (suitCountAll[s] === 4 && suitCountHole[s] >= 1) flushDraw = true
    if (suitCountAll[s] === 3 && suitCountHole[s] >= 2) backdoorFd = true
  }

  const draws = cat === 4 ? { oesd: false, gutshot: false } : straightDraws(maskOf(all), holeRanks)

  const strong = ['straight flush', 'four of a kind', 'full house', 'flush', 'straight', 'three of a kind', 'two pair']
  const madeGroup = strong.includes(made) ? 'two pair or better'
    : ['overpair', 'top pair'].includes(made) ? 'strong pair'
    : ['middle pair', 'bottom pair', 'underpair', 'pair on board'].includes(made) ? 'weak pair'
    : 'no made hand'

  return {
    made,
    madeGroup,
    flushDraw,
    backdoorFd,
    oesd: draws.oesd,
    gutshot: draws.gutshot,
    comboDraw: flushDraw && (draws.oesd || draws.gutshot),
    scoreCategory: cat,
  }
}

// summarizeRange(combos, board) -> aggregated breakdown for a range on a board.
export function summarizeRange(combos, board) {
  const madeGroups = { 'two pair or better': 0, 'strong pair': 0, 'weak pair': 0, 'no made hand': 0 }
  const madeDetail = {}
  const draws = { flushDraw: 0, oesd: 0, gutshot: 0, comboDraw: 0, anyDraw: 0 }
  let n = 0
  for (const combo of combos) {
    if (combo.some((c) => board.includes(c))) continue
    const cls = classifyCombo(combo, board)
    n++
    madeGroups[cls.madeGroup]++
    madeDetail[cls.made] = (madeDetail[cls.made] || 0) + 1
    if (cls.flushDraw) draws.flushDraw++
    if (cls.oesd) draws.oesd++
    if (cls.gutshot) draws.gutshot++
    if (cls.flushDraw && (cls.oesd || cls.gutshot)) draws.comboDraw++
    if (cls.flushDraw || cls.oesd || cls.gutshot) draws.anyDraw++
  }
  const pct = (x) => (n ? x / n : 0)
  return {
    combos: n,
    madeGroups: Object.fromEntries(Object.entries(madeGroups).map(([k, v]) => [k, pct(v)])),
    madeDetail: Object.fromEntries(Object.entries(madeDetail).map(([k, v]) => [k, pct(v)])),
    draws: Object.fromEntries(Object.entries(draws).map(([k, v]) => [k, pct(v)])),
  }
}
