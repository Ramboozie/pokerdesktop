import { describe, it, expect } from 'vitest'
import { sessionPnLFromHands } from './pokerBridge.js'

describe('sessionPnLFromHands', () => {
  it('adds wins and subtracts losses, bluff results and folds (the blind you lost)', () => {
    const hands = [
      { sessionId: 's', result: 'won', amount: 50 },
      { sessionId: 's', result: 'lost', amount: 20 },
      { sessionId: 's', result: 'folded', amount: 5 },
      { sessionId: 's', result: 'bluff-success', amount: 10 },
      { sessionId: 's', result: 'bluff-fail', amount: 8 },
      { sessionId: 's', result: 'chopped', amount: 99 },
      { sessionId: 'other', result: 'won', amount: 1000 },
      { sessionId: 's', result: 'folded' },
    ]
    expect(sessionPnLFromHands('s', hands)).toBe(50 - 20 - 5 + 10 - 8)
  })
})
