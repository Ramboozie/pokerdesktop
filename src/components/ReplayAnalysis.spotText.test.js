import { describe, it, expect } from 'vitest'
import { spotText } from './ReplayAnalysis.jsx'
import { cardInt } from '../lib/cards.js'

describe('spotText', () => {
  it('includes board, positions, pot and stack', () => {
    const hand = {
      position: 'MP',
      villainPositions: ['UTG+1'],
      heroCards: [{ rank: '4', suit: 's' }, { rank: '9', suit: 'h' }],
      effStack: 280,
      session: { stakes: '1/2' },
    }
    const step = { pot: 7 }
    const board = ['4d', '2d', '6c'].map(cardInt)
    const text = spotText(hand, step, board)
    expect(text).toContain('Board: 4d 2d 6c')
    expect(text).toContain('Positions: MP vs UTG+1')
    expect(text).toContain('Pot: $7')
    expect(text).toContain('Effective stack: $280')
    expect(text).toContain('Stakes: 1/2')
    expect(text).toContain('Hero: 4s 9h')
  })
  it('preflop shows (preflop)', () => {
    const text = spotText({ position: 'BB', villainPositions: [], heroCards: [] }, { pot: 3 }, [])
    expect(text).toContain('Board: (preflop)')
  })
})
