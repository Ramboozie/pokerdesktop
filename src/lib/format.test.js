import { describe, it, expect } from 'vitest'
import { money, moneyPerHr, decimal, percent, hoursText } from './format.js'

describe('format', () => {
  it('money rounds, groups thousands and can show a plus sign', () => {
    expect(money(1234.6)).toBe('$1,235')
    expect(money(-50)).toBe('-$50')
    expect(money(240, { sign: true })).toBe('+$240')
    expect(money(0, { sign: true })).toBe('$0')
  })
  it('missing or non-finite values show a dash', () => {
    for (const f of [money, moneyPerHr, decimal, percent, hoursText]) {
      expect(f(null)).toBe('—')
      expect(f(undefined)).toBe('—')
      expect(f(NaN)).toBe('—')
    }
  })
  it('rates and shares', () => {
    expect(moneyPerHr(20.4)).toBe('$20/hr')
    expect(decimal(3.14159)).toBe('3.1')
    expect(percent(66.67)).toBe('67%')
    expect(percent(66.67, 1)).toBe('66.7%')
    expect(hoursText(12)).toBe('12.0 h')
  })
})

import { formatMetric, safeUrl } from './format.js'

describe('formatMetric', () => {
  it('shows each metric in its own unit', () => {
    expect(formatMetric('net', 4000)).toBe('$4,000')
    expect(formatMetric('dollarPerHr', 103.4)).toBe('$103/hr')
    expect(formatMetric('bbPerHr', 21.04)).toBe('21.0 BB/hr')
    expect(formatMetric('hours', 36)).toBe('36.0 h')
    expect(formatMetric('studyHours', 2.5)).toBe('2.5 h')
    expect(formatMetric('winningSessionPct', 66.7)).toBe('67%')
    expect(formatMetric('sessions', 6)).toBe('6')
    expect(formatMetric('hands', 1234.4)).toBe('1,234')
  })
  it('missing values are a dash', () => {
    expect(formatMetric('net', null)).toBe('—')
  })
})

describe('safeUrl', () => {
  it('keeps http(s) links and adds https to bare domains', () => {
    expect(safeUrl('https://crushlivepoker.com/courses')).toBe('https://crushlivepoker.com/courses')
    expect(safeUrl('crushlivepoker.com/courses')).toBe('https://crushlivepoker.com/courses')
    expect(safeUrl('  http://example.com ')).toBe('http://example.com/')
  })
  it('drops anything that is not web', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('')
    expect(safeUrl('file:///C:/secret.txt')).toBe('')
    expect(safeUrl('data:text/html,<script>1</script>')).toBe('')
    expect(safeUrl('')).toBe('')
    expect(safeUrl(undefined)).toBe('')
  })
})
