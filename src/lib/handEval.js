// Fast 5-7 card evaluator. evaluate(cards) takes integer-encoded cards
// (see cards.js) and returns a score where higher is better. Scores are
// comparable across all hands: category * 15^5 + tiebreak ranks in base 15.

const P15 = 15 * 15 * 15 * 15 * 15 // 759375

export const CATEGORY_NAMES = [
  'High card', 'One pair', 'Two pair', 'Three of a kind',
  'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush',
]

export function categoryOf(score) {
  return Math.floor(score / P15)
}

export function categoryName(score) {
  return CATEGORY_NAMES[categoryOf(score)]
}

function pack(cat, ranks) {
  let tie = 0
  for (let i = 0; i < 5; i++) tie = tie * 15 + (ranks[i] || 0)
  return cat * P15 + tie
}

// Highest straight top rank in a rank bitmask, or -1. rankIndex 0=2..12=A.
function straightHigh(mask) {
  for (let hi = 12; hi >= 4; hi--) {
    if (((mask >> (hi - 4)) & 0x1f) === 0x1f) return hi
  }
  if ((mask & 0x100f) === 0x100f) return 3 // wheel: A-5, the 5 (rankIndex 3) on top
  return -1
}

// Best 5-card score from a rank bitmask known to contain no better made
// hand structure - used for flush/straight-flush within one suit.
function evalMask(mask) {
  const sh = straightHigh(mask)
  if (sh >= 0) return { straight: sh }
  const ranks = []
  for (let r = 12; r >= 0; r--) if (mask & (1 << r)) ranks.push(r)
  return { ranks: ranks.slice(0, 5) }
}

// Evaluate 5-7 integer cards. Returns a single comparable score.
export function evaluate(cards) {
  const count = new Array(13).fill(0)
  const suitCount = [0, 0, 0, 0]
  const suitMasks = [0, 0, 0, 0]
  let mask = 0
  for (const c of cards) {
    const r = (c / 4) | 0
    const s = c % 4
    count[r]++
    suitCount[s]++
    suitMasks[s] |= 1 << r
    mask |= 1 << r
  }

  let best = -1

  // Flush / straight flush
  for (let s = 0; s < 4; s++) {
    if (suitCount[s] >= 5) {
      const sm = suitMasks[s]
      const sh = straightHigh(sm)
      if (sh >= 0) {
        const score = pack(8, [sh])
        if (score > best) best = score
      } else {
        const { ranks } = evalMask(sm)
        const score = pack(5, ranks)
        if (score > best) best = score
      }
    }
  }

  // Straight (not flush)
  const sh = straightHigh(mask)
  if (sh >= 0) {
    const score = pack(4, [sh])
    if (score > best) best = score
  }

  // Group ranks by count
  const byCount = [[], [], [], [], []]
  for (let r = 12; r >= 0; r--) if (count[r]) byCount[count[r]].push(r)

  const highs = []
  for (let r = 12; r >= 0; r--) if (count[r]) highs.push(r)

  if (byCount[4].length) {
    const quad = byCount[4][0]
    const kicker = highs.find((r) => r !== quad)
    const score = pack(7, [quad, kicker])
    if (score > best) best = score
  }

  if (byCount[3].length) {
    const trip = byCount[3][0]
    // full house: trip + best pair (a second trip counts as a pair)
    const pairRank = byCount[3].length > 1 ? byCount[3][1] : byCount[2].length ? byCount[2][0] : -1
    if (pairRank >= 0) {
      const score = pack(6, [trip, pairRank])
      if (score > best) best = score
    }
    // plain trips + two kickers
    const kickers = highs.filter((r) => r !== trip).slice(0, 2)
    const score = pack(3, [trip, ...kickers])
    if (score > best) best = score
  }

  if (byCount[2].length >= 2) {
    const p1 = byCount[2][0]
    const p2 = byCount[2][1]
    const kicker = highs.find((r) => r !== p1 && r !== p2)
    const score = pack(2, [p1, p2, kicker])
    if (score > best) best = score
  } else if (byCount[2].length === 1) {
    const p = byCount[2][0]
    const kickers = highs.filter((r) => r !== p).slice(0, 3)
    const score = pack(1, [p, ...kickers])
    if (score > best) best = score
  }

  const score = pack(0, highs.slice(0, 5))
  if (score > best) best = score

  return best
}
