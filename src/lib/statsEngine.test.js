import { describe, it, expect } from 'vitest'
import { classifyHand, aggregateStats, boardTexture, heroActionDistribution, normalizeAllIns, heroDecisions, handMatchesStat, LOW_SAMPLE_THRESHOLD } from './statsEngine.js'

const c = (rank, suit) => ({ rank, suit })
const FLOP = [c('A', 'h'), c('7', 'd'), c('2', 'c')]
const board = (extra = {}) => ({ flop: FLOP, turn: [], river: [], ...extra })

const hand = (position, streetActions, boardCards = board()) => ({ position, streetActions, boardCards })

describe('preflop stats', () => {
  it('flags VPIP and PFR for an open raise', () => {
    const r = classifyHand(hand('BTN', { preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }] }, {}))
    expect(r.vpip.made).toBe(1)
    expect(r.pfr.made).toBe(1)
  })

  it('does not count a BB check as VPIP', () => {
    const r = classifyHand(hand('BB', { preflop: [{ actor: 'SB', type: 'call' }, { actor: 'BB', type: 'check' }] }, {}))
    expect(r.vpip.made).toBe(0)
    expect(r.pfr.made).toBe(0)
    expect(r.vpip.opportunity).toBe(1)
  })

  it('counts a flat call as VPIP but not PFR', () => {
    const r = classifyHand(hand('BTN', { preflop: [{ actor: 'UTG', type: 'raise', size: 15 }, { actor: 'BTN', type: 'call' }] }, {}))
    expect(r.vpip.made).toBe(1)
    expect(r.pfr.made).toBe(0)
  })

  it('detects a 3-bet and its opportunity', () => {
    const r = classifyHand(hand('BTN', { preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'raise', size: 50 }] }, {}))
    expect(r.threeBet).toEqual({ made: 1, opportunity: 1 })
  })

  it('records a 3-bet opportunity not taken when hero flats', () => {
    const r = classifyHand(hand('BTN', { preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'call' }] }, {}))
    expect(r.threeBet).toEqual({ made: 0, opportunity: 1 })
  })

  it('detects fold to 3-bet', () => {
    const r = classifyHand(hand('CO', {
      preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'raise', size: 50 }, { actor: 'CO', type: 'fold' }],
    }, {}))
    expect(r.foldToThreeBet).toEqual({ made: 1, opportunity: 1 })
  })

  it('does not count calling a 3-bet as a fold', () => {
    const r = classifyHand(hand('CO', {
      preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'raise', size: 50 }, { actor: 'CO', type: 'call' }],
    }, {}))
    expect(r.foldToThreeBet).toEqual({ made: 0, opportunity: 1 })
  })
})

describe('flop stats', () => {
  const pre = [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }]

  it('detects a c-bet', () => {
    const r = classifyHand(hand('BTN', { preflop: pre, flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 8 }] }))
    expect(r.cbet).toEqual({ made: 1, opportunity: 1 })
  })

  it('records a c-bet opportunity not taken', () => {
    const r = classifyHand(hand('BTN', { preflop: pre, flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }] }))
    expect(r.cbet).toEqual({ made: 0, opportunity: 1 })
  })

  it('detects facing a c-bet and folding', () => {
    const r = classifyHand(hand('BB', { preflop: pre, flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 8 }, { actor: 'BB', type: 'fold' }] }))
    expect(r.facedCbet).toEqual({ made: 1, opportunity: 1 })
    expect(r.foldToCbet).toEqual({ made: 1, opportunity: 1 })
  })

  it('detects a donk bet (hero leads into the aggressor)', () => {
    const r = classifyHand(hand('BB', { preflop: pre, flop: [{ actor: 'BB', type: 'bet', size: 6 }, { actor: 'BTN', type: 'call' }] }))
    expect(r.donk_flop).toEqual({ made: 1, opportunity: 1 })
    expect(r.probe_flop.made).toBe(0)
  })

  it('records a donk opportunity not taken when hero checks', () => {
    const r = classifyHand(hand('BB', { preflop: pre, flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }] }))
    expect(r.donk_flop).toEqual({ made: 0, opportunity: 1 })
  })
})

describe('turn stats', () => {
  const pre = [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }]
  const withTurn = board({ turn: [c('K', 's')] })

  it('records a probe opportunity (not taken) when hero checks to a checking aggressor', () => {
    const r = classifyHand(hand('BB', {
      preflop: pre,
      flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 8 }, { actor: 'BB', type: 'call' }],
      turn: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }],
    }, withTurn))
    expect(r.probe_turn).toEqual({ made: 0, opportunity: 1 })
  })

  it('detects a probe when the aggressor acts first and checks, then hero bets (multiway order)', () => {
    const r = classifyHand(hand('BTN', {
      preflop: [{ actor: 'CO', type: 'raise', size: 6 }, { actor: 'BTN', type: 'call' }],
      flop: [{ actor: 'CO', type: 'bet', size: 8 }, { actor: 'BTN', type: 'call' }],
      turn: [{ actor: 'CO', type: 'check' }, { actor: 'BTN', type: 'bet', size: 15 }],
    }, withTurn))
    expect(r.probe_turn).toEqual({ made: 1, opportunity: 1 })
    expect(r.donk_turn.made).toBe(0)
  })

  it('detects a delayed c-bet (check flop, bet turn as preflop aggressor)', () => {
    const r = classifyHand(hand('BTN', {
      preflop: pre,
      flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }],
      turn: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 12 }],
    }, withTurn))
    expect(r.delayedCbet_turn).toEqual({ made: 1, opportunity: 1 })
  })

  it('records a delayed c-bet opportunity not taken', () => {
    const r = classifyHand(hand('BTN', {
      preflop: pre,
      flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }],
      turn: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }],
    }, withTurn))
    expect(r.delayedCbet_turn).toEqual({ made: 0, opportunity: 1 })
  })
})

describe('aggregation and sample-size flag', () => {
  const cbetHand = hand('BTN', {
    preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }],
    flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 8 }],
  })

  it('flags (but still reports) stats under the threshold', () => {
    const stats = aggregateStats(Array(LOW_SAMPLE_THRESHOLD - 1).fill(cbetHand))
    expect(stats.cbet.pct).toBe(100)
    expect(stats.cbet.opportunity).toBe(LOW_SAMPLE_THRESHOLD - 1)
    expect(stats.cbet.lowSample).toBe(true)
  })

  it('does not flag stats at or above the threshold', () => {
    const stats = aggregateStats(Array(LOW_SAMPLE_THRESHOLD).fill(cbetHand))
    expect(stats.cbet.lowSample).toBe(false)
  })

  it('computes percentages from made / opportunity', () => {
    const noCbet = hand('BTN', {
      preflop: [{ actor: 'BTN', type: 'raise', size: 6 }, { actor: 'BB', type: 'call' }],
      flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }],
    })
    const stats = aggregateStats([cbetHand, noCbet, noCbet, noCbet])
    expect(stats.cbet.pct).toBe(25)
  })
})

describe('helpers', () => {
  it('buckets board textures', () => {
    expect(boardTexture(FLOP)).toBe('dry')
    expect(boardTexture([c('K', 'h'), c('K', 'd'), c('2', 'c')])).toBe('paired')
    expect(boardTexture([c('9', 'h'), c('8', 'h'), c('7', 'h')])).toBe('wet')
    expect(boardTexture([c('9', 'h')])).toBe(null)
  })

  it('counts hero action distribution per street', () => {
    const hands = [
      hand('BTN', { flop: [{ actor: 'BTN', type: 'bet' }] }),
      hand('BTN', { flop: [{ actor: 'BTN', type: 'check' }] }),
      hand('BTN', { flop: [{ actor: 'BB', type: 'bet' }, { actor: 'BTN', type: 'fold' }] }),
    ]
    const d = heroActionDistribution(hands, 'flop')
    expect(d.counts).toMatchObject({ bet: 1, check: 1, fold: 1 })
    expect(d.total).toBe(3)
    expect(d.lowSample).toBe(true)
  })
})

describe('all-in actions', () => {
  const withBlinds = (h, stakes = '2/5') => ({ ...h, session: { stakes } })

  it('a preflop shove over an open is a 3-bet (counts for VPIP, PFR and 3-bet)', () => {
    const r = classifyHand(withBlinds(hand('BTN', { preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'allin', size: 120 }] }, {})))
    expect(r.vpip.made).toBe(1)
    expect(r.pfr.made).toBe(1)
    expect(r.threeBet).toEqual({ made: 1, opportunity: 1 })
  })

  it('a preflop shove as the first raise is an open (PFR) but not a 3-bet', () => {
    const r = classifyHand(withBlinds(hand('UTG', { preflop: [{ actor: 'UTG', type: 'allin', size: 200 }, { actor: 'BB', type: 'fold' }] }, {})))
    expect(r.vpip.made).toBe(1)
    expect(r.pfr.made).toBe(1)
    expect(r.threeBet.made).toBe(0)
  })

  it('a short all-in that does not beat the current bet is a call: VPIP yes, PFR no', () => {
    const r = classifyHand(withBlinds(hand('BB', { preflop: [{ actor: 'BTN', type: 'raise', size: 60 }, { actor: 'BB', type: 'allin', size: 40 }] }, {})))
    expect(r.vpip.made).toBe(1)
    expect(r.pfr.made).toBe(0)
  })

  it('a postflop shove into no bet is a bet, so it can be a c-bet', () => {
    const r = classifyHand(withBlinds(hand('BTN', {
      preflop: [{ actor: 'BTN', type: 'raise', size: 15 }, { actor: 'BB', type: 'call' }],
      flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'allin', size: 90 }],
    })))
    expect(r.cbet).toEqual({ made: 1, opportunity: 1 })
  })

  it('without a known big blind, any preflop all-in is treated as a raise', () => {
    const r = classifyHand(hand('BTN', { preflop: [{ actor: 'BTN', type: 'allin', size: 50 }] }, {}))
    expect(r.pfr.made).toBe(1)
  })

  it('action distribution counts a shove as what it was', () => {
    const h = withBlinds(hand('BTN', { preflop: [], flop: [{ actor: 'BB', type: 'bet', size: 20 }, { actor: 'BTN', type: 'allin', size: 100 }] }))
    expect(heroActionDistribution([h], 'flop').counts.raise).toBe(1)
  })

  it('normalizeAllIns leaves everything else untouched and does not mutate its input', () => {
    const input = { preflop: [{ actor: 'A', type: 'raise', size: 15 }, { actor: 'B', type: 'call' }], flop: [], turn: [], river: [] }
    const before = JSON.stringify(input)
    expect(normalizeAllIns(input, { bb: 5 }).preflop).toEqual(input.preflop)
    expect(JSON.stringify(input)).toBe(before)
  })

  it('a straddle raises the bet to beat', () => {
    const out = normalizeAllIns({ preflop: [{ actor: 'A', type: 'allin', size: 10 }] }, { bb: 5, straddle: 10 })
    expect(out.preflop[0].type).toBe('call')
  })
})

describe('heroDecisions', () => {
  const dec = (position, streetActions) => heroDecisions({ position, streetActions, session: { stakes: '2/5' } })

  it('tags each hero action as open or facing a bet', () => {
    const d = dec('BB', {
      preflop: [{ actor: 'BTN', type: 'raise', size: 15 }, { actor: 'BB', type: 'call' }],
      flop: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'bet', size: 20 }, { actor: 'BB', type: 'call' }],
      turn: [{ actor: 'BB', type: 'check' }, { actor: 'BTN', type: 'check' }],
      river: [{ actor: 'BB', type: 'bet', size: 40 }, { actor: 'BTN', type: 'raise', size: 120 }, { actor: 'BB', type: 'fold' }],
    })
    expect(d).toEqual([
      { street: 'preflop', context: 'facing', action: 'call' },
      { street: 'flop', context: 'open', action: 'check' },
      { street: 'flop', context: 'facing', action: 'call' },
      { street: 'turn', context: 'open', action: 'check' },
      { street: 'river', context: 'open', action: 'bet' },
      { street: 'river', context: 'facing', action: 'fold' },
    ])
  })

  it('a limp is not facing a raise; the big blind check is an open action', () => {
    const d = dec('BB', { preflop: [{ actor: 'UTG', type: 'call' }, { actor: 'BB', type: 'check' }] })
    expect(d).toEqual([{ street: 'preflop', context: 'open', action: 'check' }])
  })

  it('stays facing the bet when other players only call before hero acts', () => {
    const d = dec('BTN', { flop: [{ actor: 'SB', type: 'bet', size: 20 }, { actor: 'BB', type: 'call' }, { actor: 'BTN', type: 'fold' }] })
    expect(d).toEqual([{ street: 'flop', context: 'facing', action: 'fold' }])
  })

  it('a shove is classified by what it was', () => {
    const d = dec('BTN', { preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'allin', size: 200 }] })
    expect(d).toEqual([{ street: 'preflop', context: 'facing', action: 'raise' }])
  })

  it('no actions, no decisions', () => {
    expect(dec('BTN', {})).toEqual([])
  })
})

describe('handMatchesStat', () => {
  const threeBetHand = hand('BTN', { preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'raise', size: 50 }] }, {})
  const flatHand = hand('BTN', { preflop: [{ actor: 'CO', type: 'raise', size: 15 }, { actor: 'BTN', type: 'call' }] }, {})
  const noChance = hand('BTN', { preflop: [{ actor: 'BTN', type: 'raise', size: 15 }, { actor: 'BB', type: 'call' }] }, {})

  it('made means hero did it, chance means hero could have', () => {
    expect(handMatchesStat(threeBetHand, ['threeBet'], 'made')).toBe(true)
    expect(handMatchesStat(flatHand, ['threeBet'], 'made')).toBe(false)
    expect(handMatchesStat(flatHand, ['threeBet'], 'chance')).toBe(true)
    expect(handMatchesStat(noChance, ['threeBet'], 'chance')).toBe(false)
  })
  it('a row made of several keys matches any of them', () => {
    const h = hand('BTN', { preflop: [], flop: [{ actor: 'BB', type: 'bet', size: 10 }], turn: [], river: [] })
    expect(handMatchesStat(h, ['donk_flop', 'donk_turn'], 'chance')).toBe(false)
  })
})
