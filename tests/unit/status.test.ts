import { describe, expect, it } from 'vitest'
import { summarizeStatus } from '../../src/lib/status'

const stores = [
  { id: 'a', name: 'A매장' },
  { id: 'b', name: 'B매장' },
  { id: 'c', name: 'C매장' },
]
const items = stores.flatMap((s) => Array.from({ length: 10 }, (_, i) => ({ id: `${s.id}${i}`, store_id: s.id })))
const checks = [
  ...Array.from({ length: 10 }, (_, i) => ({ item_id: `a${i}`, store_id: 'a' })),
  ...Array.from({ length: 8 }, (_, i) => ({ item_id: `b${i}`, store_id: 'b' })),
  ...Array.from({ length: 10 }, (_, i) => ({ item_id: `c${i}`, store_id: 'c' })),
]

describe('지점 현황', () => {
  it('예시 데이터로 expectedStatus와 같은 숫자가 나온다', () => {
    const s = summarizeStatus({
      stores,
      items,
      checks,
      reports: [
        { store_id: 'a', total: 1153000 },
        { store_id: 'c', total: 980000 },
      ],
      pending: [{ store_id: 'a' }],
    })
    expect(s.totalSales).toBe(2133000)
    expect(s.reportedStores).toBe(2)
    expect(s.storeCount).toBe(3)
    expect(s.pendingOrders).toBe(1)
  })

  it('보고하지 않은 매장은 0원이 아니라 미입력(null)이다', () => {
    const s = summarizeStatus({ stores, items, checks, reports: [], pending: [] })
    expect(s.rows.find((r) => r.name === 'B매장')?.salesTotal).toBeNull()
    expect(s.rows.find((r) => r.name === 'B매장')?.checksDone).toBe(8)
  })

  it('숨긴 항목의 체크는 진행 수에 넣지 않는다', () => {
    const s = summarizeStatus({
      stores: [stores[0]],
      items: [{ id: 'a0', store_id: 'a' }],
      checks: [
        { item_id: 'a0', store_id: 'a' },
        { item_id: 'hidden', store_id: 'a' },
      ],
      reports: [],
      pending: [],
    })
    expect(s.rows[0].checksDone).toBe(1)
    expect(s.rows[0].checksTotal).toBe(1)
  })
})
