// Turns a logged hand into a list of steps to walk through: the deal, each street's board, every action, and the
// result. Each step carries the full table state after it happened (pot, chips in front of each player, stacks,
// who folded or is all-in, who acts next), worked out by the same betting engine the phone app used.
import { analyzeHand, parseStakes, compoundLabel } from './pokerEngine.js'

export const STREETS = ['preflop', 'flop', 'turn', 'river']
export const SEAT_ORDER = ['SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN']

const money = (n) => `$${Math.round(n * 100) / 100}`

// The table set-up for a hand, in the shape the engine wants.
export function replayContext(hand) {
  const players = [...new Set([hand.position, ...(hand.villainPositions || [])].filter(Boolean))]
  const { sb, bb, straddle: stakesStraddle } = parseStakes((hand.session && hand.session.stakes) || '')
  let straddle = 0, straddleActor = null
  if (hand.straddle && Number(hand.straddle.amount) > 0 && hand.straddle.seat) {
    straddle = Number(hand.straddle.amount); straddleActor = hand.straddle.seat
  } else if (hand.straddle === undefined && stakesStraddle > 0 && players.includes('UTG')) {
    straddle = stakesStraddle; straddleActor = 'UTG'     // hands saved before straddles were chosen per hand
  }
  return { players, sb, bb, straddle, straddleActor, stacks: hand.effStacks || {}, headsUpTable: hand.playersDealt === 2 }
}

// Players ordered clockwise starting with hero, for drawing them round a table.
export function seatsFor(hand, ctx = replayContext(hand)) {
  const base = Math.max(SEAT_ORDER.indexOf(hand.position), 0)
  return [...ctx.players].sort((a, b) =>
    ((SEAT_ORDER.indexOf(a) - base + 8) % 8) - ((SEAT_ORDER.indexOf(b) - base + 8) % 8))
}

function describeAction(actions, index, delta) {
  const a = actions[index]
  const sized = a.size != null && a.size !== '' ? Number(a.size) : null
  switch (a.type) {
    case 'fold': return 'folds'
    case 'check': return 'checks'
    case 'call': return delta > 0 ? `calls ${money(delta)}${a.allIn ? ' (all-in)' : ''}` : 'calls'
    case 'bet': return `bets ${money(sized ?? delta)}`
    case 'raise': {
      const label = compoundLabel(actions, index)
      const verb = label === 'chk-raise' ? 'check-raises to' : label === 'raise' ? 'raises to' : `${label}s to`
      return `${verb} ${money(sized ?? delta)}`
    }
    case 'allin': return `moves all-in for ${money(sized ?? delta)}`
    default: return a.type
  }
}

const RESULT_TEXT = {
  won: 'You won the hand', lost: 'You lost the hand', chopped: 'The pot was chopped', folded: 'You folded',
  'bluff-success': 'Your bluff worked', 'bluff-fail': 'Your bluff was called',
}

export function buildReplay(hand) {
  const ctx = replayContext(hand)
  const sa = Object.fromEntries(STREETS.map(s => [s, (hand.streetActions && hand.streetActions[s]) || []]))
  const board = (street) => (hand.boardCards && hand.boardCards[street]) || []

  // 1. the sequence of things that happen
  const events = [{ kind: 'deal', street: 'preflop' }]
  STREETS.forEach(street => {
    const reached = street === 'preflop' || sa[street].length > 0 || board(street).length > 0
    if (!reached) return
    if (street !== 'preflop') events.push({ kind: 'board', street })
    sa[street].forEach((action, index) => events.push({ kind: 'action', street, index, action }))
  })
  events.push({ kind: 'result', street: [...STREETS].reverse().find(s => s === 'preflop' || sa[s].length > 0 || board(s).length > 0) })

  // 2. what the actions are, up to and including each event
  const upTo = (event) => {
    const out = { preflop: [], flop: [], turn: [], river: [] }
    const at = STREETS.indexOf(event.street)
    STREETS.forEach((s, i) => {
      if (i < at || event.kind === 'result') out[s] = sa[s]
      else if (i === at && event.kind === 'action') out[s] = sa[s].slice(0, event.index + 1)
    })
    return out
  }
  const analyses = events.map(e => analyzeHand(upTo(e), ctx))

  const heroKeyStars = new Set((hand.keySpots || []).map(k => `${k.street}:${k.index}`))
  const steps = events.map((event, i) => {
    const a = analyses[i]
    const prev = i > 0 ? analyses[i - 1] : null
    const street = event.street
    const final = event.kind === 'result'
    const st = a.streets[street]
    const visible = {}
    STREETS.slice(1).forEach(s => { visible[s] = STREETS.indexOf(s) <= STREETS.indexOf(street) && (event.kind !== 'deal') ? board(s) : [] })

    let text = '', actor = null, delta = 0
    if (event.kind === 'deal') {
      text = ctx.straddleActor && ctx.players.includes(ctx.straddleActor) ? 'Blinds and straddle posted' : 'Blinds posted'
    } else if (event.kind === 'board') {
      text = { flop: 'Flop', turn: 'Turn', river: 'River' }[street]
    } else if (event.kind === 'action') {
      actor = event.action.actor
      delta = (a.commit[actor] || 0) - (prev ? prev.commit[actor] || 0 : 0)
      text = describeAction(sa[street], event.index, delta)
    } else {
      text = RESULT_TEXT[hand.result] || 'Hand over'
    }

    return {
      id: i, kind: event.kind, street, index: event.index, actor, text, delta,
      starred: event.kind === 'action' && heroKeyStars.has(`${street}:${event.index}`),
      pot: (final ? a.pot : a.potLive).total,
      refund: final ? a.pot.refund : 0,
      sidePots: final ? a.pot.sides : [],
      commit: { ...a.commit },
      streetBets: event.kind === 'board' || final ? Object.fromEntries(ctx.players.map(p => [p, 0])) : { ...st.streetCommit },
      stacks: Object.fromEntries(ctx.players.map(p => [p, Number.isFinite(a.caps[p]) ? Math.max(a.caps[p] - a.commit[p], 0) : null])),
      folded: [...a.folded],
      allIn: [...a.allIn],
      toAct: final ? null : (st.currentActor || null),
      board: visible,
      handOver: a.handOver,
    }
  })

  return { ctx, seats: seatsFor(hand, ctx), steps, keyStepIds: steps.filter(s => s.starred).map(s => s.id) }
}
