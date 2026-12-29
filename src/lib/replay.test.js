import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { buildReplay, replayContext, seatsFor } from './replay.js'

const c = (rank, suit) => ({ rank, suit })
const session = { stakes: '2/5' }
const hand = (over) => ({
  position: 'BB', villainPositions: ['BTN'], numPlayers: 2, playersDealt: 8, session,
  heroCards: [c('A', 'h'), c('K', 'd')], boardCards: {}, streetActions: {}, result: 'lost', ...over,
})

describe('against the data the phone app saved', () => {
  const data = JSON.parse(fs.readFileSync(new URL('../../public/sample-data/pokerapp-sample.json', import.meta.url), 'utf8'))
  const sessions = Object.fromEntries(data.sessions.map(s => [s.id, s]))

  it('replays every hand to the same pot and side pots that were saved when it was logged', () => {
    const mismatches = data.hands.filter(h0 => {
      const h = { ...h0, session: sessions[h0.sessionId] }
      const last = buildReplay(h).steps.at(-1)
      return Math.abs(last.pot - h.potSize) > 0.01 || JSON.stringify(last.sidePots) !== JSON.stringify(h.sidePots || [])
    })
    expect(mismatches.map(h => h.id)).toEqual([])
    expect(data.hands.length).toBeGreaterThan(300)
  })

  it('covers all-in, side-pot and straddle hands, and every one starts with a deal and ends with a result', () => {
    const sideHands = data.hands.filter(h => (h.sidePots || []).length > 0)
    const straddled = data.hands.filter(h => h.straddle)
    expect(sideHands.length).toBeGreaterThan(0)
    expect(straddled.length).toBeGreaterThan(0)
    data.hands.forEach(h0 => {
      const steps = buildReplay({ ...h0, session: sessions[h0.sessionId] }).steps
      expect(steps[0].kind).toBe('deal')
      expect(steps.at(-1).kind).toBe('result')
      steps.forEach((s, i) => expect(s.id).toBe(i))
    })
  })
})

describe('step by step', () => {
  const h = hand({
    heroCards: [c('A', 'h'), c('K', 'd')],
    boardCards: { flop: [c('K', 's'), c('6', 'c'), c('2', 'h')] },
    streetActions: {
      preflop: [{ actor: 'BTN', type: 'raise', size: 15 }, { actor: 'BB', type: 'call' }],
      flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 20 }, { actor: 'BB', type: 'raise', size: 70 }, { actor: 'BTN', type: 'fold' }],
    },
    keySpots: [{ street: 'flop', index: 2 }], result: 'won',
  })
  const { steps } = buildReplay(h)
  const texts = steps.map(s => `${s.actor || ''} ${s.text}`.trim())

  it('lists the deal, each action, the flop being dealt, and the result in order', () => {
    expect(texts).toEqual([
      'Blinds posted',
      'BTN raises to $15', 'BB calls $10',
      'Flop',
      'BB checks', 'BTN bets $20', 'BB check-raises to $70', 'BTN folds',
      'You won the hand',
    ])
  })

  it('works out the pot and chips in front of each player after every step', () => {
    // blinds are 2/5 and the small blind is not in the hand, so its 2 is dead money in the pot
    expect(steps[0]).toMatchObject({ pot: 7, streetBets: { BB: 5 } })
    expect(steps[1]).toMatchObject({ pot: 22, streetBets: { BTN: 15, BB: 5 } })
    expect(steps[2]).toMatchObject({ pot: 32, streetBets: { BTN: 15, BB: 15 } })
    expect(steps[3]).toMatchObject({ kind: 'board', pot: 32, streetBets: { BTN: 0, BB: 0 } })   // street bets are swept into the pot
    expect(steps[5]).toMatchObject({ pot: 52, streetBets: { BTN: 20, BB: 0 } })
    expect(steps[6]).toMatchObject({ pot: 122, streetBets: { BTN: 20, BB: 70 } })
  })

  it('tracks who has folded and who acts next', () => {
    expect(steps[1].toAct).toBe('BB')
    expect(steps[4].toAct).toBe('BTN')
    expect(steps[7].folded).toEqual(['BTN'])
    expect(steps[7].toAct).toBe(null)
    expect(steps.at(-1).toAct).toBe(null)
  })

  it('returns an uncalled bet in the final pot and says how much', () => {
    const last = steps.at(-1)
    expect(last.pot).toBe(72)           // 2 dead + 15 + 15 preflop, then 20 each on the flop; the 50 BB raised on top comes back
    expect(last.refund).toBe(50)
  })

  it('reveals board cards only from their street on', () => {
    expect(steps[0].board.flop).toEqual([])
    expect(steps[2].board.flop).toEqual([])
    expect(steps[3].board.flop).toHaveLength(3)
    expect(steps.at(-1).board.flop).toHaveLength(3)
  })

  it('flags the starred key spot', () => {
    const starred = steps.filter(s => s.starred)
    expect(starred).toHaveLength(1)
    expect(starred[0]).toMatchObject({ street: 'flop', actor: 'BB', text: 'check-raises to $70' })
  })
})

describe('other shapes of hand', () => {
  it('a preflop fold has no board steps', () => {
    const r = buildReplay(hand({ position: 'BTN', villainPositions: ['CO'], streetActions: { preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'fold' }] }, result: 'folded' }))
    expect(r.steps.map(s => s.kind)).toEqual(['deal', 'action', 'action', 'result'])
    expect(r.steps.at(-1).text).toBe('You folded')
  })

  it('an all-in run-out still shows each street being dealt', () => {
    const r = buildReplay(hand({
      boardCards: { flop: [c('K', 's'), c('6', 'c'), c('2', 'h')], turn: [c('9', 'd')], river: [c('3', 's')] },
      effStacks: { BTN: 100, BB: 100 },
      streetActions: { preflop: [{ actor: 'BTN', type: 'allin', size: 100 }, { actor: 'BB', type: 'call', size: null }] },
    }))
    expect(r.steps.map(s => s.kind === 'board' ? s.street : s.kind)).toEqual(['deal', 'action', 'action', 'flop', 'turn', 'river', 'result'])
    expect(r.steps[1].text).toBe('moves all-in for $100')
    expect(r.steps[1].allIn).toEqual(['BTN'])
    expect(r.steps.at(-1).pot).toBe(202)       // 100 each plus the dead small blind
  })

  it('shows stacks when they were entered, and null when not', () => {
    const withStacks = buildReplay(hand({ effStacks: { BTN: 300, BB: 300 }, streetActions: { preflop: [{ actor: 'BTN', type: 'raise', size: 15 }] } }))
    expect(withStacks.steps[1].stacks).toEqual({ BB: 295, BTN: 285 })
    expect(buildReplay(hand({ streetActions: {} })).steps[0].stacks).toEqual({ BB: null, BTN: null })
  })

  it('check-raise and 3-bet wording', () => {
    const r = buildReplay(hand({ streetActions: { flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 10 }, { actor: 'BB', type: 'raise', size: 35 }, { actor: 'BTN', type: 'raise', size: 90 }] } }))
    expect(r.steps.filter(s => s.kind === 'action').map(s => s.text)).toEqual(['checks', 'bets $10', 'check-raises to $35', '3-bets to $90'])
  })

  it('a hand with nothing logged still replays as deal and result', () => {
    expect(buildReplay(hand({})).steps.map(s => s.kind)).toEqual(['deal', 'result'])
  })

  it('a dead straddle from a seat not in the hand is in the pot from the start', () => {
    const r = buildReplay(hand({ straddle: { seat: 'UTG', amount: 10 }, streetActions: { preflop: [{ actor: 'BTN', type: 'raise', size: 30 }, { actor: 'BB', type: 'call' }] } }))
    expect(r.steps[0].pot).toBe(17)         // 2 + 5 + 10
  })
})

describe('table set-up helpers', () => {
  it('replayContext reads blinds from the stakes and the heads-up flag from the table size', () => {
    expect(replayContext(hand({ playersDealt: 2 }))).toMatchObject({ sb: 2, bb: 5, headsUpTable: true, straddle: 0, players: ['BB', 'BTN'] })
    expect(replayContext(hand({})).headsUpTable).toBe(false)
  })
  it('hands saved before per-hand straddles use the straddle in the session stakes', () => {
    const old = hand({ session: { stakes: '2/5/10' }, villainPositions: ['UTG'], straddle: undefined })
    expect(replayContext(old)).toMatchObject({ straddle: 10, straddleActor: 'UTG' })
    expect(replayContext({ ...old, straddle: null }).straddle).toBe(0)
  })
  it('seats run clockwise starting from hero', () => {
    const h = hand({ position: 'CO', villainPositions: ['SB', 'BTN', 'UTG'] })
    expect(seatsFor(h)).toEqual(['CO', 'BTN', 'SB', 'UTG'])
  })
})
