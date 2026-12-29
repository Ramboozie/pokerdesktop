// Monte Carlo / exact equity calculator.
// Inputs are integer combos [c1,c2] (see cards.js) plus a board of ints.

import { evaluate } from './handEval.js'
import { fullDeck } from './cards.js'

// Deterministic RNG so tests are stable.
export function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function overlaps(c1, c2) {
  return c1[0] === c2[0] || c1[0] === c2[1] || c1[1] === c2[0] || c1[1] === c2[1]
}

// One trial: random hero combo, random non-overlapping villain combo,
// random completion of the board. Returns +1 hero win, 0 tie, -1 loss.
function trial(heroCombos, villainCombos, board, rng) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const h = heroCombos[(rng() * heroCombos.length) | 0]
    const v = villainCombos[(rng() * villainCombos.length) | 0]
    if (overlaps(h, v)) continue
    const blocked = new Set([...h, ...v, ...board])
    const need = 5 - board.length
    const runout = []
    if (need > 0) {
      const deck = []
      for (const c of fullDeck()) if (!blocked.has(c)) deck.push(c)
      for (let i = 0; i < need; i++) {
        const j = i + ((rng() * (deck.length - i)) | 0)
        ;[deck[i], deck[j]] = [deck[j], deck[i]]
        runout.push(deck[i])
      }
    }
    const fullBoard = [...board, ...runout]
    const hs = evaluate([...h, ...fullBoard])
    const vs = evaluate([...v, ...fullBoard])
    return hs > vs ? 1 : hs < vs ? -1 : 0
  }
  return null // pathological blockage; skip
}

// computeEquity({heroCombos, villainCombos, board, iterations, seed})
// -> { equity, win, tie, loss, iterations } equity in 0..1 counting ties as half.
export function computeEquity({ heroCombos, villainCombos, board = [], iterations = 25000, seed = 42 }) {
  const rng = mulberry32(seed)
  let win = 0
  let tie = 0
  let loss = 0
  let n = 0
  for (let i = 0; i < iterations; i++) {
    const r = trial(heroCombos, villainCombos, board, rng)
    if (r === null) continue
    n++
    if (r > 0) win++
    else if (r < 0) loss++
    else tie++
  }
  return {
    equity: n ? (win + tie / 2) / n : 0,
    win: n ? win / n : 0,
    tie: n ? tie / n : 0,
    loss: n ? loss / n : 0,
    iterations: n,
  }
}

// Exact enumeration for a fixed hero hand vs a range on a turn/river board
// (small enough to enumerate fully). Falls back to null when too big.
export function exactEquity(heroCombo, villainCombos, board = []) {
  const need = 5 - board.length
  if (need > 2) return null
  const blocked = new Set([...heroCombo, ...board])
  const remaining = []
  for (const c of fullDeck()) if (!blocked.has(c)) remaining.push(c)

  const runouts = []
  if (need === 0) runouts.push([])
  else if (need === 1) for (const a of remaining) runouts.push([a])
  else {
    for (let i = 0; i < remaining.length; i++)
      for (let j = i + 1; j < remaining.length; j++)
        runouts.push([remaining[i], remaining[j]])
  }

  let win = 0, tie = 0, loss = 0, n = 0
  for (const v of villainCombos) {
    if (overlaps(heroCombo, v)) continue
    if (board.some((b) => v.includes(b))) continue
    for (const runout of runouts) {
      if (runout.some((c) => v.includes(c))) continue
      const fullBoard = [...board, ...runout]
      const hs = evaluate([...heroCombo, ...fullBoard])
      const vs = evaluate([...v, ...fullBoard])
      n++
      if (hs > vs) win++
      else if (hs < vs) loss++
      else tie++
    }
  }
  if (!n) return null
  return { equity: (win + tie / 2) / n, win: win / n, tie: tie / n, loss: loss / n, iterations: n, exact: true }
}

// ---- Multiway ----

// One multiway trial: sample a non-overlapping combo per player, random
// runout, evaluate everyone. Returns the set of winner indexes (1+ on a tie)
// or null when combos collide too often to sample.
function trialMulti(playerCombos, board, rng) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const picked = []
    const usedCards = new Set(board)
    let ok = true
    for (const combos of playerCombos) {
      let found = null
      for (let tries = 0; tries < 60; tries++) {
        const c = combos[(rng() * combos.length) | 0]
        if (!usedCards.has(c[0]) && !usedCards.has(c[1])) { found = c; break }
      }
      if (!found) { ok = false; break }
      picked.push(found)
      usedCards.add(found[0])
      usedCards.add(found[1])
    }
    if (!ok) continue

    const need = 5 - board.length
    const deck = []
    for (const c of fullDeck()) if (!usedCards.has(c)) deck.push(c)
    const runout = []
    for (let i = 0; i < need; i++) {
      const j = i + ((rng() * (deck.length - i)) | 0)
      ;[deck[i], deck[j]] = [deck[j], deck[i]]
      runout.push(deck[i])
    }
    const fullBoard = [...board, ...runout]
    const scores = picked.map((c) => evaluate([...c, ...fullBoard]))
    const best = Math.max(...scores)
    const winners = []
    scores.forEach((s, i) => { if (s === best) winners.push(i) })
    return winners
  }
  return null
}

// computeEquityMulti({players: [{combos}], board, iterations, seed})
// -> { players: [{equity, win, tie, loss}], iterations }
// equity counts ties split evenly among the tied players.
export function computeEquityMulti({ players, board = [], iterations = 25000, seed = 42 }) {
  const rng = mulberry32(seed)
  const n = players.length
  const stats = players.map(() => ({ win: 0, tie: 0, loss: 0, tieShare: 0 }))
  let counted = 0
  const comboLists = players.map((p) => p.combos)
  for (let i = 0; i < iterations; i++) {
    const winners = trialMulti(comboLists, board, rng)
    if (!winners) continue
    counted++
    if (winners.length === 1) {
      stats[winners[0]].win++
    } else {
      for (const w of winners) {
        stats[w].tie++
        stats[w].tieShare += 1 / winners.length
      }
    }
  }
  for (const s of stats) {
    s.loss = counted - s.win - s.tie
    s.equity = counted ? (s.win + s.tieShare) / counted : 0
    s.win /= counted || 1
    s.tie /= counted || 1
    s.loss /= counted || 1
    delete s.tieShare
  }
  return { players: stats, iterations: counted }
}
