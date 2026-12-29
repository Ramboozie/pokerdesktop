import { describe, it, expect } from 'vitest'
import { evaluate, categoryOf, categoryName } from './handEval.js'
import { cardInt } from './cards.js'

function ev(str) {
  // 'As Ks Qs Js Ts' -> score
  return evaluate(str.split(' ').map(cardInt))
}

describe('evaluate', () => {
  it('ranks categories in the right order', () => {
    const sf = ev('As Ks Qs Js Ts')        // royal = straight flush
    const quads = ev('Ah Ac Ad As Kd')
    const boat = ev('Ah Ac Ad Ks Kd')
    const flush = ev('As Ks 9s 5s 2s')
    const straight = ev('9h 8c 7d 6s 5d')
    const trips = ev('Ah Ac Ad Ks Qd')
    const twoPair = ev('Ah Ac Kd Ks Qd')
    const pair = ev('Ah Ac Kd Qs Jd')
    const high = ev('Ah Kc Qd Js 9d')
    expect(categoryOf(sf)).toBe(8)
    expect(categoryOf(quads)).toBe(7)
    expect(categoryOf(boat)).toBe(6)
    expect(categoryOf(flush)).toBe(5)
    expect(categoryOf(straight)).toBe(4)
    expect(categoryOf(trips)).toBe(3)
    expect(categoryOf(twoPair)).toBe(2)
    expect(categoryOf(pair)).toBe(1)
    expect(categoryOf(high)).toBe(0)
    expect(sf).toBeGreaterThan(quads)
    expect(quads).toBeGreaterThan(boat)
    expect(boat).toBeGreaterThan(flush)
    expect(flush).toBeGreaterThan(straight)
    expect(straight).toBeGreaterThan(trips)
    expect(trips).toBeGreaterThan(twoPair)
    expect(twoPair).toBeGreaterThan(pair)
    expect(pair).toBeGreaterThan(high)
  })

  it('detects the wheel straight', () => {
    const wheel = ev('Ah 2c 3d 4s 5h')
    expect(categoryOf(wheel)).toBe(4)
    const sixHigh = ev('2h 3c 4d 5s 6h')
    expect(sixHigh).toBeGreaterThan(wheel)
  })

  it('compares kickers correctly', () => {
    expect(ev('Ah Ac Kd Qs Jd')).toBeGreaterThan(ev('Ah Ac Kd Qs Td'))
    expect(ev('Ah Ac Ad Ks Kd')).toBeGreaterThan(ev('Ah Ac Ad Qs Qd')) // AAATT? no: AAA KK vs AAA QQ
    expect(ev('Kh Kc Kd Ks Ad')).toBeGreaterThan(ev('Kh Kc Kd Ks Qd'))
    // two pair: same pairs, kicker decides
    expect(ev('Ah Ac Kd Ks Qh')).toBeGreaterThan(ev('Ah Ac Kd Ks Jh'))
  })

  it('picks the best 5 of 7 cards', () => {
    // board gives a flush but the straight in hand is worse; best = flush
    const seven = ev('As Ks Qs Js 2s 3d 4d')
    expect(categoryOf(seven)).toBe(5)
    // two trips make a full house using the lower trip as a pair
    const twoTrips = ev('Ah Ac Ad Ks Kc Kh Qd')
    expect(categoryOf(twoTrips)).toBe(6)
    // two trips: the higher trip forms the trips part of the boat
    expect(ev('Kh Kc Kd As Ac Ah 2d')).toBe(ev('Ah Ac Ad Ks Kc 2h 2d')) // both AAAKK
    // aces full of kings beats aces full of queens
    expect(ev('Ah Ac Ad Ks Kc 2h 2d')).toBeGreaterThan(ev('Ah Ac Ad Qs Qc Kh 2d'))
    // full house from trips+pair beats trips
    expect(ev('Ah Ac Ad Ks Kc 2h 3d')).toBeGreaterThan(ev('Ah Ac Ad Ks Qc 2h 3d'))
  })

  it('straight flush beats quads even with royal board cards', () => {
    expect(ev('As Ks Qs Js Ts 9h 8d')).toBeGreaterThan(ev('Ah Ac Ad As Kd 2c 3c'))
  })

  it('names categories', () => {
    expect(categoryName(ev('Ah Ac Kd Qs Jd'))).toBe('One pair')
    expect(categoryName(ev('As Ks Qs Js Ts'))).toBe('Straight flush')
  })
})
