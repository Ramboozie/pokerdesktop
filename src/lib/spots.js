// Similar-spot matching: describe the spot a hand reached on a street (seat, pot type, players, board, whether
// hero faced a bet) and find the other logged hands that reached the same kind of spot.
import { normalizeAllIns, boardTexture, handBlinds, streetReached } from './statsEngine.js'

export const SPOT_STREETS = ['preflop', 'flop', 'turn', 'river']
const AGGRESSIVE = new Set(['bet', 'raise'])
export const ANY = 'any'

export const POT_TYPES = [['limped', 'Limped'], ['srp', 'Single-raised'], ['3bet', '3-bet'], ['4bet', '4-bet+']]
export const PLAYER_TYPES = [['headsup', 'Heads-up'], ['multiway', 'Multiway']]
export const ROLE_TYPES = [['aggressor', 'Preflop aggressor'], ['caller', 'Preflop caller']]
export const TEXTURES = [['dry', 'Dry'], ['dynamic', 'Dynamic'], ['wet', 'Wet'], ['paired', 'Paired']]
export const HIGH_CARDS = [['ace', 'Ace-high'], ['broadway', 'K / Q / J / T high'], ['low', '9-high or lower']]
export const FACING_TYPES = [['open', 'Not facing a bet'], ['facing', 'Facing a bet']]
const RANKS = '23456789TJQKA'

export const EMPTY_SPOT = { street: 'flop', position: ANY, players: ANY, potType: ANY, role: ANY, texture: ANY, highCard: ANY, facing: ANY }

const norm = (hand) => normalizeAllIns(hand.streetActions, handBlinds(hand))

// Who is still in the hand when the street begins (hero + villains, minus anyone who folded on earlier streets).
function activeAtStreet(hand, sa, street) {
  const active = new Set([hand.position, ...(hand.villainPositions || [])].filter(Boolean))
  for (const s of SPOT_STREETS.slice(0, SPOT_STREETS.indexOf(street))) (sa[s] || []).forEach(a => { if (a.type === 'fold') active.delete(a.actor) })
  return active
}

export function resultGroup(result) {
  if (result === 'won' || result === 'bluff-success') return 'won'
  if (result === 'lost' || result === 'bluff-fail') return 'lost'
  if (result === 'chopped') return 'chopped'
  return 'folded'
}

function highCardOf(flop) {
  if (!flop || flop.length < 3) return null
  const top = Math.max(...flop.map(c => RANKS.indexOf(c.rank)))
  return top === 12 ? 'ace' : top >= 8 ? 'broadway' : 'low'
}

// The spot hero was in at the start of `street`. Returns null when hero wasn't in the hand any more or the street
// wasn't reached. `action` / `context` are hero's FIRST decision on the street (null if hero never got to act).
export function spotSignature(hand, street) {
  if (!hand || !streetReached(hand, street)) return null
  const sa = norm(hand)
  const active = activeAtStreet(hand, sa, street)
  if (!active.has(hand.position)) return null

  const pre = sa.preflop || []
  const raises = pre.filter(a => a.type === 'raise')
  const potType = raises.length === 0 ? 'limped' : raises.length === 1 ? 'srp' : raises.length === 2 ? '3bet' : '4bet'
  const lastRaiser = raises.length ? raises[raises.length - 1].actor : null
  const heroPlayed = pre.some(a => a.actor === hand.position && (a.type === 'call' || a.type === 'raise'))
  const role = lastRaiser === hand.position ? 'aggressor' : heroPlayed && lastRaiser ? 'caller' : 'none'

  let facing = false, first = null
  for (const a of sa[street] || []) {
    if (a.actor === hand.position) { first = { context: facing ? 'facing' : 'open', action: a.type }; break }
    if (AGGRESSIVE.has(a.type)) facing = true
  }
  const flop = hand.boardCards?.flop
  return {
    street, position: hand.position,
    players: active.size >= 3 ? 'multiway' : 'headsup', playerCount: active.size,
    potType, role,
    texture: street === 'preflop' ? null : boardTexture(flop),
    highCard: street === 'preflop' ? null : highCardOf(flop),
    facing: first ? first.context : null,
    action: first ? first.action : null,
    result: resultGroup(hand.result),
  }
}

// Criteria prefilled from a hand's own spot: the things that define the situation, but not the seat or the
// preflop role, which would make the pool too small to learn from.
export function criteriaFromSignature(sig) {
  if (!sig) return { ...EMPTY_SPOT }
  return {
    ...EMPTY_SPOT, street: sig.street, players: sig.players, potType: sig.potType,
    texture: sig.texture || ANY, facing: sig.facing || ANY,
  }
}

export function matchesCriteria(sig, c) {
  if (!sig) return false
  for (const key of ['position', 'players', 'potType', 'role', 'texture', 'highCard', 'facing']) {
    if (c[key] && c[key] !== ANY && sig[key] !== c[key]) return false
  }
  return true
}

// -> [{ hand, sig }] newest first; excludeId keeps the hand being studied out of its own comparison pool.
export function findSimilar(hands, criteria, { excludeId } = {}) {
  const out = []
  for (const hand of hands) {
    if (hand.id === excludeId) continue
    const sig = spotSignature(hand, criteria.street)
    if (matchesCriteria(sig, criteria)) out.push({ hand, sig })
  }
  return out.sort((a, b) => new Date(b.hand.timestamp || 0) - new Date(a.hand.timestamp || 0))
}

export function summarizeSpots(matches) {
  const actions = { fold: 0, call: 0, check: 0, bet: 0, raise: 0 }
  const results = { won: 0, lost: 0, chopped: 0, folded: 0 }
  let acted = 0
  for (const { sig } of matches) {
    if (sig.action && actions[sig.action] != null) { actions[sig.action]++; acted++ }
    results[sig.result]++
  }
  return { n: matches.length, acted, actions, results, lowSample: matches.length > 0 && matches.length < 10 }
}

// How often you took `action` in the pool, 0..1 (null when nobody in the pool acted).
export function actionShare(summary, action) {
  return summary.acted ? (summary.actions[action] || 0) / summary.acted : null
}
