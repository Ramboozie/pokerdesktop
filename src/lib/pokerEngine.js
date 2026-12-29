// Betting engine copied from pokerapp (src/utils/pokerUtils.js) so the planner works out pots, side pots and
// stacks exactly as the phone app did when the hand was logged. Keep the two in step: if the rules change in
// pokerapp, copy the new version here (replay.test.js checks pots against the ones saved with each hand).

export const PREFLOP_ORDER  = ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']
export const POSTFLOP_ORDER = ['SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN']
// Heads-up the dealer (stored as SB) acts LAST after the flop, so the BB goes first.
export const HEADS_UP_POSTFLOP_ORDER = ['BB', 'SB']

// Parse a stakes string like "2/5", "2/5/10", or ".25/.50".
// Returns { sb, bb, straddle } where straddle is 0 if not present.
export function parseStakes(stakesStr = '') {
  const parts = stakesStr.split('/').map(s => Number(s) || 0)
  return {
    sb:       parts[0] || 0,
    bb:       parts[1] || 0,
    straddle: parts[2] || 0,
  }
}

// Default straddle position: UTG (the seat directly after BB).
// Returns the straddle actor only if both straddle > 0 AND that actor is in the player set.
export function getStraddleActor(allPlayers, straddle, position = 'UTG') {
  if (!straddle || !allPlayers?.includes(position)) return null
  return position
}

// Preflop action order, accounting for a straddle (which acts last like BB).
export function getPreflopOrder(straddleActor) {
  if (!straddleActor) return PREFLOP_ORDER
  const idx = PREFLOP_ORDER.indexOf(straddleActor)
  if (idx === -1) return PREFLOP_ORDER
  return [
    ...PREFLOP_ORDER.slice(idx + 1),
    ...PREFLOP_ORDER.slice(0, idx),
    straddleActor,
  ]
}

// The actor with the largest blind/straddle posted — they get the "option" preflop
// (check/raise instead of call/raise) when no one has raised.
// If a straddle was posted by someone who is NOT in the hand, nobody has a free option: the BB
// has to call up to the straddle like everyone else.
export function getLastBlindActor(allPlayers, straddleActor) {
  if (straddleActor) return allPlayers.includes(straddleActor) ? straddleActor : null
  if (allPlayers.includes('BB')) return 'BB'
  return null
}

// How much each blind actor already has in the pot.
export function getBlindCommitted(actor, { sb = 0, bb = 0, straddle = 0, straddleActor = null } = {}) {
  if (actor === 'SB') return sb
  if (actor === 'BB') return bb
  if (actor === straddleActor) return straddle
  return 0
}

const STREETS = ['preflop', 'flop', 'turn', 'river']
const AGGRESSIVE = new Set(['bet', 'raise', 'allin'])

// Turn order / available action types for one street.
//   alreadyFolded: players who folded on earlier streets.
//   opts.allIn:    players who are all-in (before or during this street). They stay
//                  in the hand but never act again; if fewer than two players can
//                  still act there is nobody to bet against and the street is complete.
// An `allin` action counts as aggression (it is a bet/raise); an all-in that does not
// exceed the current bet is stored as a `call` instead, so type-based logic holds.
export function getStreetState(actions, allPlayers, isPreflop, alreadyFolded = new Set(), opts = {}) {
  const { straddleActor = null, allIn = new Set(), headsUpTable = false } = opts
  const fullOrder = isPreflop ? getPreflopOrder(straddleActor) : (headsUpTable ? HEADS_UP_POSTFLOP_ORDER : POSTFLOP_ORDER)
  const order = fullOrder.filter(p => allPlayers.includes(p))

  const foldedThisStreet = new Set(actions.filter(a => a.type === 'fold').map(a => a.actor))
  const foldedPlayers = new Set([...alreadyFolded, ...foldedThisStreet])
  const livePlayers = order.filter(p => !foldedPlayers.has(p))

  if (livePlayers.length <= 1) {
    return { currentActor: null, availableActions: [], isComplete: true, foldedPlayers }
  }
  const activePlayers = livePlayers.filter(p => !allIn.has(p))

  let lastAggressorIdx = -1
  for (let i = actions.length - 1; i >= 0; i--) {
    if (AGGRESSIVE.has(actions[i].type)) {
      lastAggressorIdx = i; break
    }
  }

  if (lastAggressorIdx === -1) {
    if (activePlayers.length < 2) return { currentActor: null, availableActions: [], isComplete: true, foldedPlayers }
    const acted = new Set(actions.filter(a => a.type === 'check' || a.type === 'call').map(a => a.actor))
    const nextPlayer = activePlayers.find(p => !acted.has(p))
    if (!nextPlayer) return { currentActor: null, availableActions: [], isComplete: true, foldedPlayers }
    const lastBlindActor = getLastBlindActor(allPlayers, straddleActor)
    // Preflop a player can fold unless they hold the free "option" (last blind/straddle, no raise).
    const availableActions = isPreflop
      ? (nextPlayer === lastBlindActor ? ['check', 'raise'] : ['fold', 'call', 'raise'])
      : ['check', 'bet']
    return { currentActor: nextPlayer, availableActions, isComplete: false, foldedPlayers }
  }

  const lastAggressor = actions[lastAggressorIdx].actor
  const actedAfterRaise = new Set(actions.slice(lastAggressorIdx + 1).map(a => a.actor))
  const aggressorIdxInOrder = order.indexOf(lastAggressor)
  const rotatedOrder = [
    ...order.slice(aggressorIdxInOrder + 1),
    ...order.slice(0, aggressorIdxInOrder),
  ].filter(p => activePlayers.includes(p))

  const nextPlayer = rotatedOrder.find(p => !actedAfterRaise.has(p))
  if (!nextPlayer) return { currentActor: null, availableActions: [], isComplete: true, foldedPlayers }
  return { currentActor: nextPlayer, availableActions: ['fold', 'call', 'raise'], isComplete: false, foldedPlayers }
}

// Banner text for a street where nobody can bet any more (all-in run-out). It always names
// the street being viewed, e.g. "...Enter the river card." on the river.
const STREET_NAMES = { flop: 'flop', turn: 'turn', river: 'river' }
export function runoutMessage(street, boardReady) {
  if (street === 'preflop') return 'All-in — no more betting.'
  if (!boardReady) {
    const cards = street === 'flop' ? 'cards' : 'card'
    return `All-in — no more betting. Enter the ${STREET_NAMES[street]} ${cards}.`
  }
  return street === 'river'
    ? 'Board complete — no more betting. Pick the result below.'
    : 'No more betting. Continue to the next street.'
}

// ── Chips, stack caps and pots ────────────────────────────────────────────────
//
// Conventions:
//   • Every bet/raise/all-in `size` is a street total ("raise TO"): the chips that actor
//     has in on THAT street after the action. A call needs no size (it matches the bet).
//   • Stacks (`ctx.stacks`, from the "Effective Stack(s)" entry) are hard limits.
//       Heads-up: the entered stack is the effective stack, so BOTH players are capped
//       at the smallest entered stack — no more money can go in than that.
//       Multiway: each entered player is capped at their own stack; players without an
//       entry are treated as covering everyone.
//   • A player whose total committed chips reach their cap is all-in: they stay in the
//     hand, stop acting, and if fewer than two players can still act the remaining
//     streets are a pure board run-out (no betting).
//   • Chips nobody can match (uncalled excess) are returned, not counted in the pot.

export function computeCaps(players, stacks = {}) {
  const known = players.filter(p => Number(stacks[p]) > 0)
  const caps = {}
  if (players.length === 2 && known.length > 0) {
    const effective = Math.min(...known.map(p => Number(stacks[p])))
    players.forEach(p => { caps[p] = effective })
  } else {
    players.forEach(p => { caps[p] = Number(stacks[p]) > 0 ? Number(stacks[p]) : Infinity })
  }
  return caps
}

// Splits committed chips into main/side pots. `commit` = total chips per player,
// `dead` = blinds posted by seats not in the hand (always in the main pot).
function settlePots(commit, dead, folded, allIn, { refundUncalled = true } = {}) {
  const adj = { ...commit }
  let refund = 0
  if (refundUncalled) {
    const ranked = Object.entries(adj).sort((a, b) => b[1] - a[1])
    if (ranked.length >= 2 && ranked[0][1] > ranked[1][1]) {
      refund = ranked[0][1] - ranked[1][1]
      adj[ranked[0][0]] -= refund
    }
  }
  const levels = [...new Set(
    Object.keys(adj).filter(p => allIn.has(p) && !folded.has(p)).map(p => adj[p])
  )].filter(l => l > 0).sort((a, b) => a - b)

  const pots = []
  let prev = 0
  levels.forEach(level => {
    const slice = Object.values(adj).reduce((s, c) => s + Math.max(0, Math.min(c, level) - prev), 0)
    if (slice > 0) pots.push(slice)
    prev = level
  })
  const rest = Object.values(adj).reduce((s, c) => s + Math.max(0, c - prev), 0)
  if (rest > 0) pots.push(rest)
  if (!pots.length) pots.push(0)
  pots[0] += dead
  return { main: pots[0], sides: pots.slice(1), total: pots.reduce((s, v) => s + v, 0), refund }
}

// Replays every logged action and returns the full state of the hand.
//   ctx: { players, sb, bb, straddle, straddleActor, stacks, headsUpTable }
// Returns { caps, commit, folded, allIn, live, handOver, streets, pot, potLive }:
//   streets[street] = getStreetState() result, refined with chip info:
//       toCall / callAmount (capped by stack) / maxTo (largest legal street total) /
//       canAllIn / streetBet / streetCommit / bettingPossible / runout
//   pot     = settled pot (uncalled excess returned) — use for saving and for completed streets
//   potLive = pot including any bet still waiting for a response — use while action is pending
export function analyzeHand(streetActions = {}, ctx = {}) {
  const { players = [], sb = 0, bb = 0, straddle = 0, straddleActor = null, stacks = {}, headsUpTable = false } = ctx
  const caps = computeCaps(players, stacks)
  const commit = Object.fromEntries(players.map(p => [p, 0]))
  const folded = new Set()
  const allIn = new Set()
  let dead = 0

  const blindSeats = [['SB', sb], ['BB', bb]]
  if (straddleActor && straddle) blindSeats.push([straddleActor, straddle])

  const streets = {}
  STREETS.forEach(street => {
    const actions = streetActions[street] || []
    const isPre = street === 'preflop'
    const startFolded = new Set(folded)
    const startAllIn = new Set(allIn)
    const liveAtStart = players.filter(p => !folded.has(p))
    const actorsAtStart = liveAtStart.filter(p => !allIn.has(p))
    const bettingPossible = liveAtStart.length >= 2 && actorsAtStart.length >= 2
    const runout = liveAtStart.length >= 2 && actorsAtStart.length < 2

    const sc = Object.fromEntries(players.map(p => [p, 0]))   // chips in on this street
    let bet = 0                                               // highest street total so far
    if (isPre) {
      blindSeats.forEach(([seat, amt]) => {
        if (players.includes(seat)) { sc[seat] += amt; commit[seat] += amt } else dead += amt
      })
      bet = (straddleActor && straddle) ? straddle : bb
    }

    actions.forEach(a => {
      const p = a.actor
      if (!(p in commit)) return
      const rem = caps[p] - commit[p]
      if (a.type === 'fold') { folded.add(p); return }
      if (a.type === 'check') return
      if (a.type === 'call') {
        // A call normally matches the bet. A call with a recorded size (all-in for less) only puts in
        // that street total, which is what lets an un-stacked short all-in call work.
        let pay = Math.min(Math.max(0, bet - sc[p]), rem)
        if (a.size != null && a.size !== '') pay = Math.min(pay, Math.max(0, Number(a.size) - sc[p]))
        sc[p] += pay; commit[p] += pay
        if (a.allIn || (Number.isFinite(caps[p]) && commit[p] >= caps[p])) allIn.add(p)
        return
      }
      // bet / raise / allin — `size` is the street total
      let to = (a.size != null && a.size !== '') ? Number(a.size) : (a.type === 'allin' ? sc[p] + rem : bet)
      if (!Number.isFinite(to)) to = sc[p]
      to = Math.min(Math.max(to, sc[p]), sc[p] + rem)
      const pay = to - sc[p]
      sc[p] += pay; commit[p] += pay
      if (to > bet) bet = to
      if (a.type === 'allin' || a.allIn || (Number.isFinite(caps[p]) && commit[p] >= caps[p])) allIn.add(p)
    })

    let status = bettingPossible
      ? getStreetState(actions, players, isPre, startFolded, { straddleActor, headsUpTable, allIn: new Set(allIn) })
      : { currentActor: null, availableActions: [], isComplete: true, foldedPlayers: new Set(folded) }

    let detail = { toCall: 0, callAmount: 0, maxTo: Infinity, canAllIn: false }
    if (status.currentActor) {
      const actor = status.currentActor
      const rem = caps[actor] - commit[actor]
      const toCall = Math.max(0, bet - sc[actor])
      const othersBehind = players.some(p => p !== actor && !folded.has(p) && !allIn.has(p))
      // A bet/raise only makes sense if someone behind can respond and the actor has chips beyond the call.
      const canRaise = othersBehind && rem > toCall
      status = {
        ...status,
        availableActions: canRaise ? status.availableActions : status.availableActions.filter(t => t !== 'raise' && t !== 'bet'),
      }
      // With a known stack, All In is only offered when it would be a real bet/raise (a call that
      // uses the last chips is already an all-in call). With no stack entered it is always available
      // so a short all-in call can still be recorded by typing the amount.
      detail = { toCall, callAmount: Math.min(toCall, rem), maxTo: sc[actor] + rem, canAllIn: Number.isFinite(caps[actor]) ? canRaise : true }
    }

    streets[street] = { ...status, ...detail, streetBet: bet, streetCommit: sc, bettingPossible, runout, startFolded, startAllIn }
  })

  const live = players.filter(p => !folded.has(p))
  return {
    caps, commit, folded, allIn, dead, live,
    handOver: live.length <= 1,
    streets,
    pot: settlePots(commit, dead, folded, allIn),
    potLive: settlePots(commit, dead, folded, allIn, { refundUncalled: false }),
  }
}

// Turns a UI choice into the action to record, given the current street status from
// analyzeHand().streets[street]. Entered stacks are hard limits: a size past the actor's
// stack is clamped and recorded as an all-in; a call for more than they have left is
// recorded as an all-in call for what they can cover (size = their street total).
//
// An all-in always needs an amount (its street total): with a known stack it defaults to
// the whole stack, but with no stack entered the amount must be typed. Returns null when
// an all-in has no valid amount (nothing to add beyond what the player already has in).
export function buildAction(st, type, actor, size) {
  const already = st.streetCommit?.[actor] || 0
  if (type === 'allin') {
    const typed = Number(size)
    const amount = typed > 0 ? typed : (Number.isFinite(st.maxTo) ? st.maxTo : 0)
    if (!(amount > already)) return null
    size = amount
  }
  if (type === 'call') {
    const short = st.callAmount < st.toCall
    const exhausts = Number.isFinite(st.maxTo) && already + st.callAmount >= st.maxTo
    return (short || exhausts)
      ? { actor, type: 'call', size: already + st.callAmount, allIn: true }
      : { actor, type: 'call', size: null }
  }
  if (type === 'bet' || type === 'raise' || type === 'allin') {
    const to = Math.min(Number(size) || 0, st.maxTo)
    const reachesCap = Number.isFinite(st.maxTo) && to >= st.maxTo
    if (type === 'allin' && to <= st.streetBet) return { actor, type: 'call', size: to, allIn: true }
    return { actor, type: (type === 'allin' || reachesCap) ? 'allin' : type, size: to }
  }
  return { actor, type, size: null }
}

// Pot size from raw actions alone (players inferred from who acted). Seats that never act
// still count as dead blinds. Prefer analyzeHand() when stacks/players are known.
export function computePot(streetActions, sb = 0, bb = 0, straddle = 0, straddleActor = null) {
  const players = [...new Set(STREETS.flatMap(s => (streetActions[s] || []).map(a => a.actor)))]
  return analyzeHand(streetActions, { players, sb, bb, straddle, straddleActor }).potLive.total
}

export function getNextActions(actions) {
  if (!actions.length) return ['check', 'bet']
  const last = actions[actions.length - 1]
  if (last.type === 'check') {
    const prev = actions[actions.length - 2]
    if (prev && prev.type === 'check') return []
    return ['check', 'bet']
  }
  if (last.type === 'bet' || last.type === 'raise') return ['fold', 'call', 'raise']
  return []
}

export function compoundLabel(actions, idx) {
  const a = actions[idx]
  if (a.type === 'raise') {
    const raiseCount = actions.slice(0, idx + 1).filter(x => x.type === 'raise').length
    if (raiseCount === 1) {
      const prevWasCheck = actions.slice(0, idx).some(x => x.actor === a.actor && x.type === 'check')
      return prevWasCheck ? 'chk-raise' : 'raise'
    }
    return `${raiseCount + 1}-bet`
  }
  return a.type
}

// Computes the chip amount associated with an action, including implied amounts
// for `call` (matches last bet/raise/allin) and `check` by the last blind on preflop.
export function impliedSize(actions, idx, { isPreflop, bb, straddle = 0, straddleActor = null } = {}) {
  const a = actions[idx]
  if (!a) return null
  if (a.size) return a.size
  // Initial preflop cost-to-call is straddle if posted, else bb.
  const preflopOpenSize = (straddleActor && straddle) ? straddle : bb
  if (a.type === 'call') {
    for (let i = idx - 1; i >= 0; i--) {
      const p = actions[i]
      if ((p.type === 'bet' || p.type === 'raise' || p.type === 'allin') && p.size) return p.size
    }
    return isPreflop && preflopOpenSize ? preflopOpenSize : null
  }
  if (a.type === 'check' && isPreflop) {
    if (a.actor === straddleActor && straddle) return straddle
    if (a.actor === 'BB' && bb && !straddleActor) return bb
  }
  return null
}

export function formatStreetSeq(actions, heroPos, opts = {}) {
  if (!actions || !actions.length) return ''
  return actions.map((a, i) => {
    const sz    = impliedSize(actions, i, opts)
    const size  = sz ? ` ${sz}` : ''
    const actor = heroPos && a.actor === heroPos ? `${a.actor}(Hero)` : a.actor
    return `${actor}:${compoundLabel(actions, i)}${size}`
  }).join(' ')
}
