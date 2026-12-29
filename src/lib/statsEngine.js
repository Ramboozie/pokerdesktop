// Pure, framework-agnostic stat engine for the "Spots" dashboard.
// Operates directly on pokerapp's hand shape: { position, streetActions:
// { preflop, flop, turn, river }, boardCards: { flop, turn, river }, ... }
// where each streetActions[street] entry is { actor, type, size? } and
// type is one of 'fold' | 'call' | 'raise' | 'bet' | 'check' | 'allin'.
//
// Definitions used here (live-poker terms vary by room/coach — these are
// the conventions this engine follows; adjust here if you want different
// ones):
//   - VPIP: hero voluntarily put money in preflop (call or raise); excludes
//     a blind-only check (e.g. BB getting a walk).
//   - PFR: hero raised preflop at least once.
//   - Open / 2-bet: the FIRST raise of the preflop sequence.
//   - 3-bet: the SECOND raise of the preflop sequence (re-raising an open).
//   - C-bet: the final preflop aggressor making the first aggressive (bet)
//     action on the flop.
//   - Donk bet: a non-previous-street-aggressor betting BEFORE the previous
//     street's aggressor has acted on the current street (leading into the
//     raiser instead of checking to them).
//   - Probe bet: a non-previous-street-aggressor betting AFTER the previous
//     street's aggressor has already checked on the current street (taking
//     over the initiative once the aggressor gave it up).
//   - Delayed c-bet: the preflop aggressor checking the flop, then betting
//     the turn as the first aggressive action there.
//
// Every stat is tracked as { made, opportunity } so percentages and
// sample-size flags can be derived uniformly downstream. Per product
// decision: stats are never hidden for low sample size, only flagged
// (opportunity < LOW_SAMPLE_THRESHOLD) — donk/probe/delayed-c-bet naturally
// occur less often and that's fine, it mirrors real play.

export const LOW_SAMPLE_THRESHOLD = 10

const AGGRESSIVE = new Set(['bet', 'raise'])

function lastAggressor(actions = []) {
  for (let i = actions.length - 1; i >= 0; i--) {
    if (AGGRESSIVE.has(actions[i].type)) return actions[i].actor
  }
  return null
}

function raiseCountThrough(actions, idx) {
  return actions.slice(0, idx + 1).filter(a => a.type === 'raise').length
}

// A street counts as reached if its board cards were logged OR any actions
// were logged for it (board entry is optional in the logger).
export function streetReached(hand, street) {
  if ((hand.streetActions?.[street] || []).length > 0) return true
  if (street === 'flop') return (hand.boardCards?.flop || []).length >= 3
  if (street === 'turn') return (hand.boardCards?.turn || []).length >= 1
  if (street === 'river') return (hand.boardCards?.river || []).length >= 1
  return true
}

function setMade(out, key, made, opportunity = 1) {
  if (!out[key]) out[key] = { made: 0, opportunity: 0 }
  out[key].made += made
  out[key].opportunity += opportunity
}

function addOpportunity(out, key) {
  if (!out[key]) out[key] = { made: 0, opportunity: 0 }
  out[key].opportunity += 1
}

// The logger records an "All In" tap as type 'allin' with the total put in on that street. For stats it is
// what it did: more than the current bet = a raise (or a bet when nobody has bet yet), otherwise a call.
// Preflop the blind (or straddle) is the bet to beat. Returns a new streetActions object.
export function normalizeAllIns(streetActions = {}, { bb = 0, straddle = 0 } = {}) {
  const out = {}
  for (const street of ['preflop', 'flop', 'turn', 'river']) {
    let current = street === 'preflop' ? Math.max(bb, straddle) : 0
    out[street] = (streetActions[street] || []).map(a => {
      const size = Number(a.size) || 0
      let next = a
      if (a.type === 'allin') next = { ...a, allIn: true, type: size > current ? (current > 0 || street === 'preflop' ? 'raise' : 'bet') : 'call' }
      if ((next.type === 'bet' || next.type === 'raise') && size > current) current = size
      return next
    })
  }
  return out
}

export function handBlinds(hand) {
  const bb = Number(String((hand.session && hand.session.stakes) || '').split('/')[1]) || 0
  return { bb, straddle: Number(hand.straddle && hand.straddle.amount) || 0 }
}

// Classifies a single hand from hero's perspective (hand.position is hero's
// seat). Returns a flat map of statName -> { made, opportunity } for this
// one hand; aggregateStats() sums these across a filtered hand set.
export function classifyHand(hand) {
  const hero = hand.position
  const sa = normalizeAllIns(hand.streetActions, handBlinds(hand))
  const preflop = sa.preflop || []
  const flop = sa.flop || []
  const turn = sa.turn || []
  const river = sa.river || []
  const out = {}

  const heroPreflop = preflop.filter(a => a.actor === hero)
  const hadPreflopAction = heroPreflop.length > 0

  // VPIP / PFR
  setMade(out, 'vpip', heroPreflop.some(a => a.type === 'call' || a.type === 'raise') ? 1 : 0, hadPreflopAction ? 1 : 0)
  setMade(out, 'pfr', heroPreflop.some(a => a.type === 'raise') ? 1 : 0, hadPreflopAction ? 1 : 0)

  // Open (2-bet) vs 3-bet: raiseCountThrough tells us whether a given raise
  // was the 1st (open) or 2nd (3-bet) raise of the preflop sequence.
  const heroRaiseIdxs = preflop
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => a.actor === hero && a.type === 'raise')
  const heroOpened = heroRaiseIdxs.some(({ i }) => raiseCountThrough(preflop, i) === 1)
  const heroMadeThreeBet = heroRaiseIdxs.some(({ i }) => raiseCountThrough(preflop, i) === 2)

  // Did hero face exactly one prior raise before acting (an opportunity to 3-bet)?
  let facedSingleRaiseOpportunity = false
  if (hadPreflopAction) {
    const firstHeroIdx = preflop.findIndex(a => a.actor === hero)
    const priorRaises = preflop.slice(0, firstHeroIdx).filter(a => a.type === 'raise').length
    facedSingleRaiseOpportunity = priorRaises === 1
  }
  setMade(out, 'threeBet', heroMadeThreeBet ? 1 : 0, facedSingleRaiseOpportunity ? 1 : 0)

  // Fold to 3-bet: hero opened, someone else made the 2nd raise, hero's next action.
  if (heroOpened) {
    const secondRaiseIdx = preflop.findIndex((a, i) => a.type === 'raise' && raiseCountThrough(preflop, i) === 2)
    if (secondRaiseIdx !== -1) {
      const heroResponse = preflop.slice(secondRaiseIdx + 1).find(a => a.actor === hero)
      if (heroResponse) {
        setMade(out, 'foldToThreeBet', heroResponse.type === 'fold' ? 1 : 0, 1)
      }
    }
  }

  // C-bet / faced c-bet / fold to c-bet (single-final-raiser convention:
  // whoever made the LAST preflop raise is "the aggressor").
  const preflopAggressor = lastAggressor(preflop)
  const flopReached = streetReached(hand, 'flop')
  if (flopReached && preflopAggressor) {
    const firstFlopAggroIdx = flop.findIndex(a => AGGRESSIVE.has(a.type))
    if (preflopAggressor === hero) {
      const heroCbet = firstFlopAggroIdx !== -1 && flop[firstFlopAggroIdx].actor === hero && flop[firstFlopAggroIdx].type === 'bet'
      setMade(out, 'cbet', heroCbet ? 1 : 0, 1)
    } else {
      const facedCbet = firstFlopAggroIdx !== -1 && flop[firstFlopAggroIdx].actor === preflopAggressor && flop[firstFlopAggroIdx].type === 'bet'
      if (facedCbet) {
        setMade(out, 'facedCbet', 1, 1)
        const heroResponse = flop.slice(firstFlopAggroIdx + 1).find(a => a.actor === hero)
        if (heroResponse) setMade(out, 'foldToCbet', heroResponse.type === 'fold' ? 1 : 0, 1)
      }
    }
  }

  // Donk bet / probe bet, evaluated once per postflop street transition.
  const streetPairs = [
    { name: 'flop', prevAggressor: preflopAggressor, actions: flop, reached: flopReached },
    { name: 'turn', prevAggressor: lastAggressor(flop), actions: turn, reached: streetReached(hand, 'turn') },
    { name: 'river', prevAggressor: lastAggressor(turn), actions: river, reached: streetReached(hand, 'river') },
  ]
  streetPairs.forEach(({ name, prevAggressor, actions, reached }) => {
    if (!reached || !prevAggressor || prevAggressor === hero) return
    const heroActions = actions.map((a, i) => ({ a, i })).filter(({ a }) => a.actor === hero)
    if (heroActions.length === 0) return // hero not dealt into this street's action (already folded etc.)

    addOpportunity(out, `donk_${name}`)
    addOpportunity(out, `probe_${name}`)

    const heroFirst = heroActions[0]
    if (heroFirst.a.type !== 'bet') return // only a lead bet counts as donk or probe
    const actedBefore = actions.slice(0, heroFirst.i).some(a => a.actor === prevAggressor)
    const checkedBefore = actions.slice(0, heroFirst.i).some(a => a.actor === prevAggressor && a.type === 'check')
    if (!actedBefore) out[`donk_${name}`].made += 1
    else if (checkedBefore) out[`probe_${name}`].made += 1
  })

  // Delayed c-bet: hero was preflop aggressor, checked the flop, then bet
  // the turn as the first aggressive action there.
  if (flopReached && preflopAggressor === hero) {
    const heroFlopAction = flop.find(a => a.actor === hero)
    if (heroFlopAction?.type === 'check' && streetReached(hand, 'turn')) {
      const heroHasTurnAction = turn.some(a => a.actor === hero)
      if (heroHasTurnAction) {
        addOpportunity(out, 'delayedCbet_turn')
        const firstTurnAggroIdx = turn.findIndex(a => AGGRESSIVE.has(a.type))
        const heroDelayedCbet = firstTurnAggroIdx !== -1 && turn[firstTurnAggroIdx].actor === hero && turn[firstTurnAggroIdx].type === 'bet'
        if (heroDelayedCbet) out.delayedCbet_turn.made += 1
      }
    }
  }

  return out
}

const STREET_ORDER = ['preflop', 'flop', 'turn', 'river']

// Every decision hero made, tagged with whether hero was facing a bet or raise at that moment.
// "Facing" = someone else bet or raised since hero last acted on this street. All-ins are first turned
// into the bet / raise / call they really were. -> [{ street, context: 'open' | 'facing', action }]
export function heroDecisions(hand) {
  const hero = hand.position
  const sa = normalizeAllIns(hand.streetActions, handBlinds(hand))
  const out = []
  STREET_ORDER.forEach(street => {
    let facing = false
    ;(sa[street] || []).forEach(a => {
      if (a.actor === hero) { out.push({ street, context: facing ? 'facing' : 'open', action: a.type }); facing = false }
      else if (AGGRESSIVE.has(a.type)) facing = true
    })
  })
  return out
}

// Did this hand count towards a stat? kind 'made' = hero did it, 'chance' = hero had the chance to
// (made is always a subset of chances). statKeys are the engine keys that make up one dashboard row.
export function handMatchesStat(hand, statKeys, kind) {
  const r = classifyHand(hand)
  return statKeys.some(k => r[k] && (kind === 'made' ? r[k].made > 0 : r[k].opportunity > 0))
}

// Sums classifyHand() over a set of (already filtered) hands and derives
// pct + lowSample per stat. lowSample is a flag only — callers should still
// render the stat, just visibly marked as low-confidence.
export function aggregateStats(hands) {
  const totals = {}
  hands.forEach(hand => {
    const result = classifyHand(hand)
    Object.entries(result).forEach(([key, { made, opportunity }]) => {
      if (!totals[key]) totals[key] = { made: 0, opportunity: 0 }
      totals[key].made += made
      totals[key].opportunity += opportunity
    })
  })
  const stats = {}
  Object.entries(totals).forEach(([key, { made, opportunity }]) => {
    stats[key] = {
      made,
      opportunity,
      pct: opportunity > 0 ? (made / opportunity) * 100 : null,
      lowSample: opportunity > 0 && opportunity < LOW_SAMPLE_THRESHOLD,
    }
  })
  return stats
}

// Board texture bucketing — mirrors pokerapp's csvExport.js boardTexture().
export function boardTexture(flop) {
  if (!flop || flop.length < 3) return null
  const ranks = flop.map(c => c.rank)
  const suits = flop.map(c => c.suit)
  const rankOrder = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A']
  const rankNums = ranks.map(r => rankOrder.indexOf(r)).sort((a, b) => a - b)
  const isPaired = new Set(ranks).size < 3
  const isMonotone = new Set(suits).size === 1
  const suitedTwo = suits[0] === suits[1] || suits[1] === suits[2] || suits[0] === suits[2]
  const gaps = [rankNums[1] - rankNums[0], rankNums[2] - rankNums[1]]
  const connected = Math.max(...gaps) <= 2
  const manyAbove = (12 - rankNums[2]) >= 3
  if (isPaired) return 'paired'
  if (isMonotone || (connected && suitedTwo)) return 'wet'
  if (suitedTwo || connected || manyAbove) return 'dynamic'
  return 'dry'
}

// Bet size as % of the pot before the bet, bucketed. potSizeBefore must be
// supplied by the caller (not derivable from a single action in isolation).
export function betSizeBucket(betSize, potSizeBefore) {
  if (!betSize || !potSizeBefore) return null
  const pct = (betSize / potSizeBefore) * 100
  if (pct < 33) return '<33%'
  if (pct < 50) return '33-50%'
  if (pct < 75) return '50-75%'
  if (pct < 100) return '75-100%'
  return '100%+'
}

// Frequency of each action type hero took on a given street, across a
// filtered hand set — the building block for the "street-by-street action
// distribution" chart.
export function heroActionDistribution(hands, street) {
  const counts = { bet: 0, raise: 0, call: 0, check: 0, fold: 0 }
  let total = 0
  hands.forEach(hand => {
    const actions = (normalizeAllIns(hand.streetActions, handBlinds(hand))[street] || []).filter(a => a.actor === hand.position)
    actions.forEach(a => {
      if (counts[a.type] != null) { counts[a.type] += 1; total += 1 }
    })
  })
  return { counts, total, lowSample: total > 0 && total < LOW_SAMPLE_THRESHOLD }
}
