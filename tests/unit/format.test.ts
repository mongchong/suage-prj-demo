import { describe, expect, it } from 'vitest'
import { formatBusinessDate, formatTime, formatWon, parseMoney, salesTotal } from '../../src/lib/format'

describe('금액', () => {
  it('842000 + 96000 + 215000 은 1,153,000원으로 표시된다', () => {
    expect(formatWon(salesTotal({ card: 842000, cash: 96000, delivery: 215000 }))).toBe('1,153,000원')
  })

  it('입력값에서 숫자만 읽고 음수를 만들지 않는다', () => {
    expect(parseMoney('842,000')).toBe(842000)
    expect(parseMoney('-500')).toBe(500)
    expect(parseMoney('')).toBe(0)
    expect(parseMoney('abc')).toBe(0)
  })
})

describe('날짜', () => {
  it('영업일을 한국어로 보여 준다', () => {
    expect(formatBusinessDate('2026-12-31')).toBe('2026년 12월 31일 (목)')
  })

  it('시각은 한국 시간으로 보여 준다', () => {
    expect(formatTime('2026-12-31T12:03:00Z')).toBe('21:03')
  })
})
