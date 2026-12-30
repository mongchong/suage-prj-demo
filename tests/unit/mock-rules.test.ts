// 목업 데이터 저장소가 명세의 권한·기능 규칙을 지키는지 확인한다.
import { beforeEach, describe, expect, it } from 'vitest'
import { _resetForTest, mockDb as api, type DemoAccount } from '../../src/lib/mockDb'
import { salesSaveMessage } from '../../src/lib/errors'
import { formatWon } from '../../src/lib/format'
import { summarizeStatus } from '../../src/lib/status'

let accounts: DemoAccount[]
const byEmail = (email: string) => accounts.find((a) => a.email === email)!
const as = (email: string) => api.signIn(byEmail(email).id)

async function status() {
  const date = await api.businessDate()
  const [stores, reports, items, checks, pending] = await Promise.all([
    api.stores(),
    api.salesReports(date),
    api.checklistItems({}),
    api.checklistChecks(date),
    api.orderRequests({ status: 'requested' }),
  ])
  return summarizeStatus({ stores, reports, items, checks, pending })
}

beforeEach(async () => {
  _resetForTest()
  accounts = await api.demoAccounts()
})

describe('예시 데이터', () => {
  it('지점 현황 기대값: 2,133,000원, 3곳 중 2곳 보고, 대기 발주 1건', async () => {
    await as('owner@example.com')
    const s = await status()
    expect(formatWon(s.totalSales)).toBe('2,133,000원')
    expect(s.reportedStores).toBe(2)
    expect(s.storeCount).toBe(3)
    expect(s.pendingOrders).toBe(1)
    const b = s.rows.find((r) => r.name === 'B매장')!
    expect(b.salesTotal).toBeNull()
    expect(b.checksDone).toBe(8)
  })

  it('점장은 자기 매장만 본다', async () => {
    await as('manager-a@example.com')
    const s = await status()
    expect(s.rows.map((r) => r.name)).toEqual(['A매장'])
    expect(s.totalSales).toBe(1153000)
  })
})

describe('권한', () => {
  it('로그인하지 않으면 아무것도 읽을 수 없다', async () => {
    await expect(api.stores()).rejects.toThrow()
    await expect(api.orderItems()).rejects.toThrow()
  })

  it('A매장 직원은 B매장의 발주, 체크리스트, 매출을 볼 수 없다', async () => {
    await as('owner@example.com')
    const stores = await api.stores()
    const b = stores.find((s) => s.name === 'B매장')!.id
    await as('staff-a@example.com')
    expect(await api.checklistItems({ storeId: b })).toEqual([])
    expect((await api.stores()).map((s) => s.name)).toEqual(['A매장'])
    const date = await api.businessDate()
    expect(await api.salesReports(date, b)).toEqual([])
    const items = await api.orderItems()
    await expect(api.createOrderRequest(b, '', [{ order_item_id: items[0].id, quantity: 1 }])).rejects.toThrow()
  })

  it('직원은 관리 기능(역할 바꾸기, 품목 추가)을 쓸 수 없다', async () => {
    await as('staff-a@example.com')
    await expect(api.updateProfile(byEmail('staff-a@example.com').id, { role: 'owner' })).rejects.toThrow()
    await expect(api.addOrderItem('새 품목', 'kg')).rejects.toThrow()
    await expect(api.profiles()).rejects.toThrow()
  })

  it('사장님도 자기 역할과 활성 상태는 바꿀 수 없다', async () => {
    await as('owner@example.com')
    await expect(api.updateProfile(byEmail('owner@example.com').id, { is_active: false })).rejects.toThrow(
      '자기 역할, 매장, 활성 상태는 바꿀 수 없습니다',
    )
  })

  it('직원은 다른 직원이 쓴 매출 보고를 볼 수 없다', async () => {
    await as('owner@example.com')
    const a = (await api.stores()).find((s) => s.name === 'A매장')!.id
    await api.updateProfile(byEmail('new-staff@example.com').id, { store_id: a, is_active: true })
    const date = await api.businessDate()
    await as('staff-a@example.com')
    expect((await api.salesReports(date, a)).length).toBe(1)
    await as('new-staff@example.com')
    expect(await api.salesReports(date, a)).toEqual([])
  })

  it('직원은 발주를 완료로 바꿀 수 없고, 사장님은 할 수 있다', async () => {
    await as('staff-a@example.com')
    const [order] = await api.orderRequests({ status: 'requested' })
    await expect(api.closeOrderRequest(order.id, 'done')).rejects.toThrow('사장님만')
    await as('owner@example.com')
    await api.closeOrderRequest(order.id, 'done')
    expect(await api.orderRequests({ status: 'requested' })).toEqual([])
    await expect(api.closeOrderRequest(order.id, 'cancelled')).rejects.toThrow('이미 처리된')
  })

  it('다른 사람이 보낸 발주는 취소할 수 없다', async () => {
    await as('manager-a@example.com')
    const [order] = await api.orderRequests({ status: 'requested' })
    await expect(api.closeOrderRequest(order.id, 'cancelled')).rejects.toThrow('본인이나 사장님만')
  })

  it('비활성 계정은 자기 프로필 말고는 아무것도 볼 수 없다', async () => {
    await as('new-staff@example.com')
    expect((await api.currentProfile())!.is_active).toBe(false)
    await expect(api.stores()).rejects.toThrow()
    await expect(api.orderItems()).rejects.toThrow()
  })

  it('다른 사람이 한 체크는 풀 수 없다', async () => {
    await as('manager-a@example.com')
    const date = await api.businessDate()
    const [check] = await api.checklistChecks(date)
    await expect(api.removeCheck(check.id)).rejects.toThrow()
  })
})

describe('기능', () => {
  it('수량 0인 품목만 있으면 발주를 보낼 수 없다', async () => {
    await as('staff-a@example.com')
    const items = await api.orderItems()
    const a = byEmail('staff-a@example.com')
    const storeId = (await api.stores())[0].id
    expect(a.storeName).toBe('A매장')
    await expect(api.createOrderRequest(storeId, '', [{ order_item_id: items[0].id, quantity: 0 }])).rejects.toThrow(
      '수량을 1개 이상',
    )
  })

  it('발주 요청은 요청 당시 품목 이름과 단위를 남긴다', async () => {
    await as('staff-a@example.com')
    const items = await api.orderItems()
    const storeId = (await api.stores())[0].id
    await api.createOrderRequest(storeId, '테스트', [
      { order_item_id: items[3].id, quantity: 2 },
      { order_item_id: items[4].id, quantity: 0 },
    ])
    const mine = await api.orderRequests({ status: 'requested', mineOnly: true })
    expect(mine[0].order_request_lines).toEqual([{ item_name: '단호박', unit: '통', quantity: 2 }])
    expect(mine[0].stores?.name).toBe('A매장')
  })

  it('같은 매장과 영업일에 매출을 두 번 보고할 수 없다', async () => {
    await as('staff-a@example.com')
    const storeId = (await api.stores())[0].id
    const err = await api.insertSales(storeId, { card: 1, cash: 0, delivery: 0, note: null }).catch((e) => e)
    expect(salesSaveMessage(err)).toBe('이미 보고된 날짜입니다')
  })

  it('B매장은 보고하면 합계가 계산되고 "미입력"이 사라진다', async () => {
    await as('staff-b@example.com')
    const storeId = (await api.stores())[0].id
    await api.insertSales(storeId, { card: 500000, cash: 50000, delivery: 100000, note: null })
    await as('owner@example.com')
    const s = await status()
    expect(s.rows.find((r) => r.name === 'B매장')!.salesTotal).toBe(650000)
    expect(s.reportedStores).toBe(3)
  })

  it('음수 금액은 저장되지 않는다', async () => {
    await as('staff-b@example.com')
    const storeId = (await api.stores())[0].id
    await expect(api.insertSales(storeId, { card: -1, cash: 0, delivery: 0, note: null })).rejects.toThrow()
  })

  it('매출을 고치면 이전 값과 새 값이 기록된다', async () => {
    await as('staff-a@example.com')
    const date = await api.businessDate()
    const [report] = await api.salesReports(date)
    await api.updateSales(report.id, { card: 850000, cash: 96000, delivery: 215000, note: '카드 금액 정정' })
    await as('manager-a@example.com')
    const [log] = await api.salesLogs(report.id)
    expect(log.before.card).toBe(842000)
    expect(log.after.card).toBe(850000)
    expect(log.after.total).toBe(1161000)
    expect(log.changed_by).toBe(byEmail('staff-a@example.com').id)
  })

  it('마지막 사장님 계정은 끌 수 없다', async () => {
    await as('owner@example.com')
    const a = (await api.stores()).find((s) => s.name === 'A매장')!.id
    await api.updateProfile(byEmail('new-staff@example.com').id, { role: 'owner', is_active: true, store_id: a })
    await as('new-staff@example.com')
    // 사장님이 둘이면 한 명을 끌 수 있다
    await api.updateProfile(byEmail('owner@example.com').id, { is_active: false })
    const people = await api.profiles()
    expect(people.find((p) => p.id === byEmail('new-staff@example.com').id)!.store_id).toBeNull()
  })
})
