import { describe, expect, it } from 'vitest'
import { businessDateAt } from '../../src/lib/format'

describe('영업일 (새벽 5시 기준, 한국 시간)', () => {
  it('한국 시간 새벽 1시 보고는 전날 영업일이다', () => {
    expect(businessDateAt(new Date('2027-01-02T01:00:00+09:00'))).toBe('2027-01-01')
    expect(businessDateAt(new Date('2027-01-02T04:59:59+09:00'))).toBe('2027-01-01')
  })

  it('한국 시간 새벽 5시 보고는 당일 영업일이다', () => {
    expect(businessDateAt(new Date('2027-01-02T05:00:00+09:00'))).toBe('2027-01-02')
    expect(businessDateAt(new Date('2027-01-02T23:59:00+09:00'))).toBe('2027-01-02')
  })
})
