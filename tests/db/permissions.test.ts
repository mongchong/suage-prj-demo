// 인수 조건 중 권한·기능 항목을 실제 Supabase에 대고 확인하는 테스트.
//
// 미리 할 일: supabase db reset (seed.sql) → npm run db:seed-demo
// 필요한 환경 변수:
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, DEMO_PASSWORD
// 환경 변수가 없으면 건너뛴다.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { summarizeStatus } from '../../src/lib/status'

const url = process.env.SUPABASE_URL
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY
const password = process.env.DEMO_PASSWORD
const enabled = !!(url && publishableKey && secretKey && password)

const TABLES = [
  'stores',
  'profiles',
  'checklist_items',
  'checklist_checks',
  'order_items',
  'order_requests',
  'order_request_lines',
  'sales_reports',
  'sales_report_logs',
] as const

const options = { auth: { persistSession: false, autoRefreshToken: false } }

function client(): SupabaseClient {
  return createClient(url!, publishableKey!, options)
}

async function signedIn(email: string, pw = password!): Promise<SupabaseClient> {
  const c = client()
  const { error } = await c.auth.signInWithPassword({ email, password: pw })
  if (error) throw new Error(`${email} 로그인 실패: ${error.message}`)
  return c
}

describe.skipIf(!enabled)('권한과 기능 (Supabase)', () => {
  let admin: SupabaseClient
  let owner: SupabaseClient
  let manager: SupabaseClient
  let staffA: SupabaseClient
  let staffA2: SupabaseClient
  let inactive: SupabaseClient
  let storeA: string
  let storeB: string
  let staffAId: string
  let managerId: string
  let today: string
  const tempUserIds: string[] = []
  const tempPassword = `tmp-${crypto.randomUUID()}`

  async function makeTempUser(email: string, profile: Record<string, unknown> | null) {
    const { data, error } = await admin.auth.admin.createUser({ email, password: tempPassword, email_confirm: true })
    if (error) throw error
    tempUserIds.push(data.user.id)
    if (profile) {
      const r = await admin.from('profiles').update(profile).eq('id', data.user.id)
      if (r.error) throw r.error
    }
    return signedIn(email, tempPassword)
  }

  beforeAll(async () => {
    admin = createClient(url!, secretKey!, options)
    const stores = (await admin.from('stores').select('id, name')).data!
    storeA = stores.find((s) => s.name === 'A매장')!.id
    storeB = stores.find((s) => s.name === 'B매장')!.id
    const users = (await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })).data.users
    staffAId = users.find((u) => u.email === 'staff-a@example.com')!.id
    managerId = users.find((u) => u.email === 'manager-a@example.com')!.id
    // 지난 실행에서 남은 임시 계정 정리
    for (const u of users.filter((u) => u.email?.startsWith('test-tmp-'))) await admin.auth.admin.deleteUser(u.id)

    owner = await signedIn('owner@example.com')
    manager = await signedIn('manager-a@example.com')
    staffA = await signedIn('staff-a@example.com')
    staffA2 = await makeTempUser('test-tmp-staff-a2@example.com', {
      display_name: '임시 직원 A2',
      role: 'staff',
      store_id: storeA,
      is_active: true,
    })
    inactive = await makeTempUser('test-tmp-inactive@example.com', null)
    today = (await admin.rpc('current_business_date')).data as string
  })

  afterAll(async () => {
    for (const id of tempUserIds) await admin?.auth.admin.deleteUser(id)
  })

  // ------------------------------------------------------------------ 기대값
  it('예시 데이터로 지점 현황 기대값이 나온다 (2,133,000원, 3곳 중 2곳, 대기 1건)', async () => {
    const [stores, reports, items, checks, pending] = await Promise.all([
      owner.from('stores').select('id, name').eq('is_active', true),
      owner.from('sales_reports').select('store_id, total').eq('business_date', today),
      owner.from('checklist_items').select('id, store_id').eq('is_active', true),
      owner.from('checklist_checks').select('item_id, store_id').eq('business_date', today),
      owner.from('order_requests').select('store_id').eq('status', 'requested'),
    ])
    const s = summarizeStatus({
      stores: stores.data!,
      reports: reports.data!,
      items: items.data!,
      checks: checks.data!,
      pending: pending.data!,
    })
    expect(s.totalSales).toBe(2133000)
    expect(s.reportedStores).toBe(2)
    expect(s.storeCount).toBe(3)
    expect(s.pendingOrders).toBe(1)
    expect(s.rows.find((r) => r.name === 'B매장')!.salesTotal).toBeNull()
  })

  // ------------------------------------------------------------------ 권한
  it('로그인하지 않으면 어떤 테이블도 읽을 수 없다', async () => {
    const anon = client()
    for (const table of TABLES) {
      const { data, error } = await anon.from(table).select('*').limit(1)
      expect(error !== null || data!.length === 0, `${table}`).toBe(true)
    }
    const rpc = await anon.rpc('current_business_date')
    expect(rpc.error).not.toBeNull()
  })

  it('A매장 직원은 B매장의 발주, 체크리스트, 매출을 API로 직접 요청해도 볼 수 없다', async () => {
    for (const table of ['checklist_items', 'checklist_checks', 'order_requests', 'sales_reports'] as const) {
      const { data, error } = await staffA.from(table).select('*').eq('store_id', storeB)
      expect(error).toBeNull()
      expect(data, table).toEqual([])
    }
    const stores = await staffA.from('stores').select('id')
    expect(stores.data!.map((s) => s.id)).toEqual([storeA])
    const people = await staffA.rpc('store_people', { p_store_id: storeB })
    expect(people.data).toEqual([])
    const items = (await staffA.from('order_items').select('id').limit(1)).data!
    const order = await staffA.rpc('create_order_request', {
      p_store_id: storeB,
      p_note: null,
      p_lines: [{ order_item_id: items[0].id, quantity: 1 }],
    })
    expect(order.error).not.toBeNull()
  })

  it('직원은 자기 role, store_id, is_active를 바꿀 수 없다', async () => {
    for (const change of [{ role: 'owner' }, { store_id: storeB }, { is_active: false }]) {
      const { data } = await staffA.from('profiles').update(change).eq('id', staffAId).select()
      expect(data ?? []).toEqual([])
    }
    const me = (await admin.from('profiles').select('role, store_id, is_active').eq('id', staffAId).single()).data
    expect(me).toEqual({ role: 'staff', store_id: storeA, is_active: true })
  })

  it('사장님도 자기 역할과 활성 상태는 바꿀 수 없다 (마지막 사장님 보호)', async () => {
    const ownerId = (await owner.auth.getUser()).data.user!.id
    const { error } = await owner.from('profiles').update({ is_active: false }).eq('id', ownerId)
    expect(error).not.toBeNull()
  })

  it('직원은 다른 직원이 쓴 매출 보고를 볼 수 없다', async () => {
    const mine = await staffA.from('sales_reports').select('id').eq('store_id', storeA)
    expect(mine.data!.length).toBe(1)
    const other = await staffA2.from('sales_reports').select('id').eq('store_id', storeA)
    expect(other.data).toEqual([])
    const logs = await staffA.from('sales_report_logs').select('id')
    expect(logs.data).toEqual([])
  })

  it('직원은 발주를 완료로 바꿀 수 없다', async () => {
    const pending = (await staffA.from('order_requests').select('id').eq('status', 'requested')).data!
    expect(pending.length).toBe(1)
    const { error } = await staffA.rpc('close_order_request', { p_id: pending[0].id, p_status: 'done' })
    expect(error).not.toBeNull()
    const after = (await admin.from('order_requests').select('status').eq('id', pending[0].id).single()).data
    expect(after!.status).toBe('requested')
  })

  it('다른 직원이 보낸 발주는 취소할 수 없다', async () => {
    const pending = (await staffA2.from('order_requests').select('id').eq('status', 'requested')).data!
    const { error } = await staffA2.rpc('close_order_request', { p_id: pending[0].id, p_status: 'cancelled' })
    expect(error).not.toBeNull()
  })

  it('비활성 계정은 자기 프로필 말고는 아무것도 볼 수 없다', async () => {
    for (const table of TABLES) {
      const { data, error } = await inactive.from(table).select('*')
      expect(error, table).toBeNull()
      if (table === 'profiles') expect(data!.length).toBe(1)
      else expect(data, table).toEqual([])
    }
    const me = (await inactive.from('profiles').select('role, is_active').single()).data
    expect(me).toEqual({ role: 'staff', is_active: false })
  })

  it('reported_by, requested_by, checked_by를 다른 사람으로 넣으면 거부된다', async () => {
    const sales = await staffA2.from('sales_reports').insert({ store_id: storeA, reported_by: staffAId, card: 1 })
    expect(sales.error?.code).toBe('42501')

    const item = (await staffA2.from('checklist_items').select('id').eq('store_id', storeA).limit(1)).data![0]
    const check = await staffA2.from('checklist_checks').insert({ item_id: item.id, store_id: storeA, checked_by: managerId })
    expect(check.error?.code).toBe('42501')

    const order = await staffA2
      .from('order_requests')
      .insert({ store_id: storeA, business_date: today, requested_by: staffAId })
    expect(order.error).not.toBeNull()
  })

  it('지난 영업일 체크는 넣을 수 없다', async () => {
    const item = (await staffA2.from('checklist_items').select('id').eq('store_id', storeA).limit(1)).data![0]
    const check = await staffA2
      .from('checklist_checks')
      .insert({ item_id: item.id, store_id: storeA, business_date: '2000-01-01' })
    expect(check.error).not.toBeNull()
  })

  // ------------------------------------------------------------------ 기능
  it('수량 0인 품목만 있으면 발주를 보낼 수 없다', async () => {
    const items = (await staffA.from('order_items').select('id').limit(2)).data!
    const { error } = await staffA.rpc('create_order_request', {
      p_store_id: storeA,
      p_note: null,
      p_lines: items.map((i) => ({ order_item_id: i.id, quantity: 0 })),
    })
    expect(error?.message).toContain('수량을 1개 이상')
    const empty = await staffA.rpc('create_order_request', { p_store_id: storeA, p_note: null, p_lines: [] })
    expect(empty.error).not.toBeNull()
  })

  it('발주 요청은 품목과 함께 저장되고, 요청자와 영업일은 서버가 정한다', async () => {
    const items = (await staffA.from('order_items').select('id, name, unit').order('sort_order').limit(2)).data!
    const { data: id, error } = await staffA.rpc('create_order_request', {
      p_store_id: storeA,
      p_note: '테스트',
      p_lines: [
        { order_item_id: items[0].id, quantity: 2 },
        { order_item_id: items[1].id, quantity: 0 },
      ],
    })
    expect(error).toBeNull()
    const saved = (
      await staffA.from('order_requests').select('requested_by, business_date, order_request_lines(item_name, unit, quantity)').eq('id', id).single()
    ).data!
    expect(saved.requested_by).toBe(staffAId)
    expect(saved.business_date).toBe(today)
    expect(saved.order_request_lines).toEqual([{ item_name: items[0].name, unit: items[0].unit, quantity: 2 }])

    // 요청한 본인은 취소할 수 있다
    const cancel = await staffA.rpc('close_order_request', { p_id: id, p_status: 'cancelled' })
    expect(cancel.error).toBeNull()
    const again = await owner.rpc('close_order_request', { p_id: id, p_status: 'done' })
    expect(again.error?.message).toContain('이미 처리된')
  })

  it('같은 매장과 영업일에 매출을 두 번 보고할 수 없다', async () => {
    const { error } = await staffA.from('sales_reports').insert({ store_id: storeA, card: 1000 })
    expect(error?.code).toBe('23505')
  })

  it('총매출은 DB가 계산하고 직접 넣을 수 없다', async () => {
    const report = (await staffA.from('sales_reports').select('card, cash, delivery, total').eq('store_id', storeA).single()).data!
    expect(report.total).toBe(report.card + report.cash + report.delivery)
    const { error } = await owner.from('sales_reports').update({ total: 1 }).eq('store_id', storeA)
    expect(error).not.toBeNull()
  })

  it('매출을 고치면 이전 값과 새 값이 기록된다', async () => {
    const report = (await staffA.from('sales_reports').select('id, card').eq('store_id', storeA).single()).data!
    const up = await staffA.from('sales_reports').update({ card: report.card + 1000 }).eq('id', report.id).select('total')
    expect(up.error).toBeNull()
    expect(up.data!.length).toBe(1)

    const logs = (
      await manager.from('sales_report_logs').select('changed_by, before, after').eq('report_id', report.id).order('changed_at', { ascending: false }).limit(1)
    ).data!
    expect(logs[0].changed_by).toBe(staffAId)
    expect(logs[0].before.card).toBe(report.card)
    expect(logs[0].after.card).toBe(report.card + 1000)

    // 매장과 보고자는 바꿀 수 없다
    const move = await staffA.from('sales_reports').update({ store_id: storeB }).eq('id', report.id)
    expect(move.error).not.toBeNull()

    // 원래 값으로 되돌린다
    const back = await staffA.from('sales_reports').update({ card: report.card }).eq('id', report.id)
    expect(back.error).toBeNull()
  })

  it('한국 시간 새벽 1시 보고는 전날 영업일로, 새벽 5시 보고는 당일 영업일로 저장된다', async () => {
    const at1 = await staffA.rpc('business_date_at', { p_ts: '2027-01-02T01:00:00+09:00' })
    const at459 = await staffA.rpc('business_date_at', { p_ts: '2027-01-02T04:59:59+09:00' })
    const at5 = await staffA.rpc('business_date_at', { p_ts: '2027-01-02T05:00:00+09:00' })
    expect(at1.data).toBe('2027-01-01')
    expect(at459.data).toBe('2027-01-01')
    expect(at5.data).toBe('2027-01-02')

    // 보고의 기본 영업일은 current_business_date()를 따른다
    const report = (await staffA.from('sales_reports').select('business_date').eq('store_id', storeA).single()).data!
    expect(report.business_date).toBe(today)
  })
})
