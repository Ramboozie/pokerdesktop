import { describe, it, expect } from 'vitest'
import { parseRange, serializeRange, expandKeys, countCombos, compactRange, TOTAL_COMBOS } from './rangeParser.js'
import { cardInt } from './cards.js'

describe('parseRange', () => {
  it('parses single cells', () => {
    expect(parseRange('AA')).toEqual(['AA'])
    expect(parseRange('AKs')).toEqual(['AKs'])
    expect(parseRange('KQo')).toEqual(['KQo'])
  })

  it('parses pair plus notation', () => {
    expect(parseRange('TT+')).toEqual(['AA', 'KK', 'QQ', 'JJ', 'TT'])
    expect(parseRange('AA+')).toEqual(['AA'])
  })

  it('parses suited plus notation', () => {
    expect(parseRange('AJs+')).toEqual(['AKs', 'AQs', 'AJs'])
    expect(parseRange('ATs+')).toEqual(['AKs', 'AQs', 'AJs', 'ATs'])
  })

  it('parses offsuit plus notation', () => {
    expect(parseRange('AJo+')).toEqual(['AKo', 'AQo', 'AJo'])
  })

  it('parses no-flag cells as both suited and offsuit', () => {
    expect(parseRange('AK')).toEqual(['AKs', 'AKo'])
  })

  it('parses spans', () => {
    expect(parseRange('AA-TT')).toEqual(['AA', 'KK', 'QQ', 'JJ', 'TT'])
    expect(parseRange('AKs-A2s')).toContain('A5s')
    expect(parseRange('AKs-A2s')).toHaveLength(12)
  })

  it('handles mixed comma and whitespace lists', () => {
    expect(parseRange('TT+, AJs+ KQo')).toEqual(['AA', 'KK', 'QQ', 'JJ', 'TT', 'AKs', 'AQs', 'AJs', 'KQo'])
  })

  it('dedupes overlapping entries', () => {
    expect(parseRange('AA,AA,AA+')).toEqual(['AA'])
  })

  it('throws on garbage', () => {
    expect(() => parseRange('banana')).toThrow()
    expect(() => parseRange('1s')).toThrow()
  })

  it('round-trips through serialize', () => {
    const text = 'TT+,AJs+,KQo'
    expect(parseRange(serializeRange(parseRange(text)))).toEqual(parseRange(text))
  })
})

describe('expandKeys', () => {
  it('expands pairs to 6 combos, suited to 4, offsuit to 12', () => {
    expect(countCombos(parseRange('AA'))).toBe(6)
    expect(countCombos(parseRange('AKs'))).toBe(4)
    expect(countCombos(parseRange('AKo'))).toBe(12)
    expect(countCombos(parseRange('AK'))).toBe(16)
  })

  it('removes combos containing dead cards', () => {
    const dead = [cardInt('As')]
    expect(countCombos(parseRange('AA'), dead)).toBe(3) // AA without As: 3 pairs left
    expect(countCombos(parseRange('AKs'), dead)).toBe(3)
  })

  it('full range is all combos', () => {
    const all = parseRange('22+ A2s+ K2s+ Q2s+ J2s+ T2s+ 92s+ 82s+ 72s+ 62s+ 52s+ 42s+ 32s+ A2o+ K2o+ Q2o+ J2o+ T2o+ 92o+ 82o+ 72o+ 62o+ 52o+ 42o+ 32o+')
    expect(countCombos(all)).toBe(TOTAL_COMBOS)
  })
})


describe('compactRange', () => {
  const roundTrip = (text) => {
    const keys = parseRange(text)
    const compacted = compactRange(keys)
    expect(new Set(parseRange(compacted))).toEqual(new Set(keys))
    return compacted
  }

  it('compacts pair runs with plus notation', () => {
    expect(compactRange(parseRange('AA,KK,QQ,JJ,TT'))).toBe('TT+')
  })

  it('compacts middle pair runs as spans', () => {
    expect(compactRange(parseRange('JJ,TT,99'))).toBe('JJ-99')
  })

  it('compacts suited plus runs', () => {
    expect(compactRange(parseRange('AKs,AQs,AJs'))).toBe('AJs+')
  })

  it('compacts suited spans not reaching the top', () => {
    expect(compactRange(parseRange('A5s,A4s,A3s'))).toBe('A5s-A3s')
  })

  it('keeps single cells as-is', () => {
    expect(compactRange(parseRange('T9s'))).toBe('T9s')
  })

  it('round-trips the default villain range', () => {
    roundTrip('22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,AJo+,KQo')
  })

  it('round-trips a mixed mess', () => {
    roundTrip('AA,KK,55,AKs,A2s,KQs,K5s,AQo,KQo,72o')
  })
})
