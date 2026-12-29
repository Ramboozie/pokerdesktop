import { describe, it, expect } from 'vitest'
import { classifyCombo, summarizeRange, straightDraws } from './handClass.js'
import { cardInt } from './cards.js'
import { parseRange, expandKeys } from './rangeParser.js'

const combo = (s) => s.split(' ').map(cardInt)
const board = (s) => s.split(' ').map(cardInt)

describe('classifyCombo made hands', () => {
  it('overpair', () => {
    expect(classifyCombo(combo('Ah Ac'), board('Kd 7s 2d')).made).toBe('overpair')
  })
  it('underpair', () => {
    expect(classifyCombo(combo('7h 7c'), board('Kd 9s 8d')).made).toBe('underpair')
  })
  it('top pair', () => {
    expect(classifyCombo(combo('Ah Kd'), board('Kh 7s 2d')).made).toBe('top pair')
  })
  it('middle pair', () => {
    expect(classifyCombo(combo('Ah 7d'), board('Kh 7s 2d')).made).toBe('middle pair')
  })
  it('bottom pair', () => {
    expect(classifyCombo(combo('Ah 2d'), board('Kh 7s 2d')).made).toBe('bottom pair')
  })
  it('two pair', () => {
    expect(classifyCombo(combo('Kh 7d'), board('Ks 7c 2d')).made).toBe('two pair')
  })
  it('pair on board', () => {
    // board has the pair, hole cards don't contribute to it
    expect(classifyCombo(combo('Ah Qd'), board('Ks Kc 2d')).made).toBe('pair on board')
  })
  it('trips', () => {
    expect(classifyCombo(combo('Kh 7d'), board('Ks Kc 2d')).made).toBe('three of a kind')
  })
  it('flush and straight and better use their category names', () => {
    expect(classifyCombo(combo('Ah 2h'), board('Kh 7h 2d 5h')).made).toBe('flush')
    expect(classifyCombo(combo('9h 8d'), board('7s 6c 2d 5h')).made).toBe('straight')
  })
  it('ace high and worse', () => {
    expect(classifyCombo(combo('Ah Qd'), board('Ks 7c 2d')).made).toBe('ace high')
    expect(classifyCombo(combo('Qh Jd'), board('Ks 7c 2d')).made).toBe('king high or worse')
  })
})

describe('classifyCombo draws', () => {
  it('flush draw needs a hole card in the suit', () => {
    // one hole spade + three board spades = flush draw
    expect(classifyCombo(combo('As Qd'), board('Ks 7s 2s')).flushDraw).toBe(true)
    // no hole spade: board-only is not a draw for this combo
    expect(classifyCombo(combo('Ah Qd'), board('Ks 7s 2s')).flushDraw).toBe(false)
    expect(classifyCombo(combo('Ah Qd'), board('Ks 7s 2s 3s')).flushDraw).toBe(false)
  })
  it('open-ended straight draw', () => {
    expect(classifyCombo(combo('9h 8d'), board('7s 6c 2d')).oesd).toBe(true)
    expect(classifyCombo(combo('9h 8d'), board('7s 6c 2d')).gutshot).toBe(false)
  })
  it('gutshot', () => {
    // 9,8 on 7,5,x: need a 6 - one gap in the middle
    expect(classifyCombo(combo('9h 8d'), board('7s 5c 2d')).gutshot).toBe(true)
  })
  it('wheel draws', () => {
    // A,2 on 3,4,x: open ended (need 5) - counts as oesd at the end
    const cls = classifyCombo(combo('Ah 2d'), board('3s 4c Kd'))
    expect(cls.oesd || cls.gutshot).toBe(true)
  })
  it('hole participation required', () => {
    // board alone has four to a straight, hole cards unrelated
    expect(classifyCombo(combo('Ah Ad'), board('7s 6c 5d 4h')).oesd).toBe(false)
  })
  it('combo draw', () => {
    // 9s8s on 7s 6s 2d: flush draw + oesd
    const cls = classifyCombo(combo('9s 8s'), board('7s 6s 2d'))
    expect(cls.flushDraw).toBe(true)
    expect(cls.oesd).toBe(true)
    expect(cls.comboDraw).toBe(true)
  })
  it('a made straight is not a draw', () => {
    const cls = classifyCombo(combo('9h 8d'), board('7s 6c 5d'))
    expect(cls.made).toBe('straight')
    expect(cls.oesd).toBe(false)
  })
})

describe('summarizeRange', () => {
  it('aggregates a range on a board', () => {
    const keys = parseRange('AA,TT+,AJs+,KQo')
    const combos = expandKeys(keys, board('Kd 7s 2d'))
    const sum = summarizeRange(combos, board('Kd 7s 2d'))
    expect(sum.combos).toBeGreaterThan(0)
    const total = Object.values(sum.madeGroups).reduce((a, b) => a + b, 0)
    expect(total).toBeGreaterThan(0.98)
    expect(total).toBeLessThan(1.02)
  })
  it('strong range on dry board: AA is an overpair', () => {
    const combos = expandKeys(parseRange('AA'), board('Kd 7s 2d'))
    const sum = summarizeRange(combos, board('Kd 7s 2d'))
    expect(sum.madeDetail['overpair']).toBe(1)
  })
})
