// 목업용 데이터 저장소. 서버 없이 브라우저 localStorage에만 저장한다.
// 권한 규칙은 supabase/migrations의 RLS·함수와 같게 흉내 낸다.
// 모두 가상 데이터다.

import { businessDateAt } from './format'
import type {
  ChecklistCheck,
  ChecklistItem,
  ChecklistKind,
  OrderItem,
  OrderLine,
  OrderRequest,
  OrderStatus,
  Profile,
  Role,
  SalesReport,
  SalesReportLog,
  SalesValues,
  Store,
} from './types'

const DB_KEY = 'mock-db-v1'
const SESSION_KEY = 'mock-session-v1'
const LATENCY_MS = import.meta.env.MODE === 'test' ? 0 : 150

interface StoredProfile extends Omit<Profile, 'stores'> {
  email: string
}
interface StoredOrder extends Omit<OrderRequest, 'stores' | 'order_request_lines'> {}
interface StoredLine extends OrderLine {
  id: string
  request_id: string
  order_item_id: string
}

interface Db {
  stores: Store[]
  profiles: StoredProfile[]
  checklistItems: ChecklistItem[]
  checklistChecks: ChecklistCheck[]
  orderItems: OrderItem[]
  orderRequests: StoredOrder[]
  orderLines: StoredLine[]
  salesReports: SalesReport[]
  salesLogs: SalesReportLog[]
}

export interface DemoAccount {
  id: string
  email: string
  display_name: string
  role: Role
  storeName: string | null
  is_active: boolean
}

// ---------------------------------------------------------------------------
// 오류: errors.ts가 code와 한국어 message를 그대로 읽는다
// ---------------------------------------------------------------------------
class MockError extends Error {
  code: string
  constructor(message: string, code = 'P0001') {
    super(message)
    this.code = code
  }
}
const deny = (message = '권한이 없습니다') => new MockError(message, '42501')

// ---------------------------------------------------------------------------
// 예시 데이터
// ---------------------------------------------------------------------------
const id = () => crypto.randomUUID()
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString()

const OPEN_ITEMS = ['가스와 전기 확인', '냉장고 온도 확인', '재료 상태 확인', '테이블과 바닥 정리', '포스 켜기']
const CLOSE_ITEMS = ['가스 잠금', '남은 재료 정리', '설거지와 주방 청소', '포스 마감', '문단속']
const ORDER_ITEMS: [string, string][] = [
  ['닭다리', '박스'],
  ['브로콜리', 'kg'],
  ['쌀 20kg', '포'],
  ['단호박', '통'],
  ['가지', 'kg'],
  ['연근', 'kg'],
]

export function seedDb(now = new Date()): Db {
  const today = businessDateAt(now)
  const stores: Store[] = ['A매장', 'B매장', 'C매장'].map((name) => ({ id: id(), name, is_active: true }))
  const [a, b, c] = stores
  const profile = (email: string, display_name: string, role: Role, store: Store | null, is_active = true) => ({
    id: id(),
    email,
    display_name,
    role,
    store_id: store?.id ?? null,
    is_active,
  })
  const owner = profile('owner@example.com', '사장님 예시', 'owner', null)
  const manager = profile('manager-a@example.com', '점장 예시', 'manager', a)
  const staffA = profile('staff-a@example.com', '직원 예시 A', 'staff', a)
  const staffB = profile('staff-b@example.com', '직원 예시 B', 'staff', b)
  const newbie = profile('new-staff@example.com', '신규 직원 예시', 'staff', null, false)

  const checklistItems: ChecklistItem[] = stores.flatMap((s) => [
    ...OPEN_ITEMS.map((title, i) => ({ id: id(), store_id: s.id, kind: 'open' as const, title, sort_order: i + 1, is_active: true })),
    ...CLOSE_ITEMS.map((title, i) => ({ id: id(), store_id: s.id, kind: 'close' as const, title, sort_order: i + 1, is_active: true })),
  ])
  const checksFor = (store: Store, count: number, by: string): ChecklistCheck[] =>
    checklistItems
      .filter((i) => i.store_id === store.id)
      .slice(0, count)
      .map((i, n) => ({
        id: id(),
        item_id: i.id,
        store_id: store.id,
        business_date: today,
        checked_by: by,
        checked_at: minutesAgo(600 - n * 40),
      }))

  const orderItems: OrderItem[] = ORDER_ITEMS.map(([name, unit], i) => ({ id: id(), name, unit, sort_order: i + 1, is_active: true }))
  const item = (name: string) => orderItems.find((i) => i.name === name)!
  const request: StoredOrder = {
    id: id(),
    store_id: a.id,
    business_date: today,
    status: 'requested',
    note: '예시 요청입니다',
    requested_by: staffA.id,
    created_at: minutesAgo(30),
    closed_by: null,
    closed_at: null,
  }
  const lines: StoredLine[] = (
    [
      ['닭다리', 2],
      ['브로콜리', 3],
      ['쌀 20kg', 1],
    ] as const
  ).map(([name, quantity]) => ({
    id: id(),
    request_id: request.id,
    order_item_id: item(name).id,
    item_name: name,
    unit: item(name).unit,
    quantity,
  }))

  const report = (store: Store, by: string, card: number, cash: number, delivery: number): SalesReport => {
    const at = minutesAgo(20)
    return {
      id: id(),
      store_id: store.id,
      business_date: today,
      card,
      cash,
      delivery,
      total: card + cash + delivery,
      note: null,
      reported_by: by,
      created_at: at,
      updated_at: at,
    }
  }

  return {
    stores,
    profiles: [owner, manager, staffA, staffB, newbie],
    checklistItems,
    checklistChecks: [...checksFor(a, 10, staffA.id), ...checksFor(b, 8, staffB.id), ...checksFor(c, 10, owner.id)],
    orderItems,
    orderRequests: [request],
    orderLines: lines,
    salesReports: [report(a, staffA.id, 842000, 96000, 215000), report(c, owner.id, 700000, 80000, 200000)],
    salesLogs: [],
  }
}

// ---------------------------------------------------------------------------
// 저장과 세션
// ---------------------------------------------------------------------------
let memoryDb: Db | null = null

function load(): Db {
  if (memoryDb) return memoryDb
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) memoryDb = JSON.parse(raw) as Db
  } catch {
    memoryDb = null
  }
  if (!memoryDb) {
    memoryDb = seedDb()
    save()
  }
  return memoryDb
}

function save() {
  if (memoryDb) localStorage.setItem(DB_KEY, JSON.stringify(memoryDb))
}

const clone = <T,>(v: T): T => structuredClone(v)
const wait = () => new Promise((r) => setTimeout(r, LATENCY_MS))

/** 읽기·쓰기를 비동기로 감싸서 실제 서버처럼 "불러오는 중"이 보이게 한다. */
async function op<T>(fn: (db: Db) => T): Promise<T> {
  await wait()
  const db = load()
  const result = fn(db)
  save()
  return clone(result)
}

function sessionUserId(): string | null {
  return localStorage.getItem(SESSION_KEY)
}

/** 로그인한 활성 계정 (RLS의 my_role, my_store_id에 해당) */
function me(db: Db): StoredProfile {
  const uid = sessionUserId()
  const p = db.profiles.find((x) => x.id === uid)
  if (!p) throw new MockError('로그인이 만료되었습니다. 다시 로그인해 주세요', 'PGRST301')
  if (!p.is_active) throw deny()
  return p
}

function canSeeStore(p: StoredProfile, storeId: string | null): boolean {
  return p.role === 'owner' || (!!storeId && p.store_id === storeId)
}

function requireOwner(p: StoredProfile) {
  if (p.role !== 'owner') throw deny()
}

function today(): string {
  return businessDateAt(new Date())
}

function withStore<T extends { store_id: string }>(db: Db, row: T) {
  const store = db.stores.find((s) => s.id === row.store_id)
  return { ...row, stores: store ? { name: store.name } : null }
}

// ---------------------------------------------------------------------------
// 공개 API
// ---------------------------------------------------------------------------
export const mockDb = {
  // ---------- 계정 ----------
  async demoAccounts(): Promise<DemoAccount[]> {
    return op((db) =>
      db.profiles.map((p) => ({
        id: p.id,
        email: p.email,
        display_name: p.display_name,
        role: p.role,
        storeName: db.stores.find((s) => s.id === p.store_id)?.name ?? null,
        is_active: p.is_active,
      })),
    )
  },

  async signIn(userId: string): Promise<void> {
    await op((db) => {
      if (!db.profiles.some((p) => p.id === userId)) throw new MockError('없는 계정입니다')
      localStorage.setItem(SESSION_KEY, userId)
    })
  },

  signOut() {
    localStorage.removeItem(SESSION_KEY)
  },

  hasSession(): boolean {
    return !!sessionUserId()
  },

  /** 본인 프로필은 비활성이어도 볼 수 있다 */
  async currentProfile(): Promise<Profile | null> {
    return op((db) => {
      const p = db.profiles.find((x) => x.id === sessionUserId())
      if (!p) return null
      const store = db.stores.find((s) => s.id === p.store_id)
      return { ...p, stores: store ? { name: store.name } : null }
    })
  },

  /** 예시 데이터를 처음 상태로 되돌린다 */
  reset() {
    memoryDb = seedDb()
    save()
    localStorage.removeItem(SESSION_KEY)
  },

  // ---------- 공통 ----------
  async businessDate(): Promise<string> {
    return op(() => today())
  },

  /** 볼 수 있는 사용 중 매장 */
  async stores(): Promise<Store[]> {
    return op((db) => {
      const p = me(db)
      return db.stores.filter((s) => s.is_active && canSeeStore(p, s.id)).sort((x, y) => x.name.localeCompare(y.name))
    })
  },

  /** 같은 매장 사람(과 사장님)의 id → 이름 */
  async people(storeIds: string[]): Promise<Map<string, string>> {
    const list = await op((db) => {
      const p = me(db)
      const visible = new Set(storeIds.filter((s) => canSeeStore(p, s)))
      return db.profiles
        .filter((x) => x.role === 'owner' || (x.store_id && visible.has(x.store_id)))
        .map((x) => [x.id, x.display_name] as const)
    })
    return new Map(list)
  },

  // ---------- 체크리스트 ----------
  async checklistItems(opts: { storeId?: string; kind?: ChecklistKind; includeHidden?: boolean }): Promise<ChecklistItem[]> {
    return op((db) => {
      const p = me(db)
      return db.checklistItems
        .filter(
          (i) =>
            canSeeStore(p, i.store_id) &&
            (!opts.storeId || i.store_id === opts.storeId) &&
            (!opts.kind || i.kind === opts.kind) &&
            (opts.includeHidden || i.is_active),
        )
        .sort((x, y) => x.sort_order - y.sort_order)
    })
  },

  async checklistChecks(date: string, storeId?: string): Promise<ChecklistCheck[]> {
    return op((db) => {
      const p = me(db)
      return db.checklistChecks.filter(
        (c) => c.business_date === date && canSeeStore(p, c.store_id) && (!storeId || c.store_id === storeId),
      )
    })
  },

  async addCheck(itemId: string): Promise<void> {
    await op((db) => {
      const p = me(db)
      const item = db.checklistItems.find((i) => i.id === itemId && i.is_active)
      if (!item || !canSeeStore(p, item.store_id)) throw deny()
      const date = today()
      if (db.checklistChecks.some((c) => c.item_id === itemId && c.business_date === date)) {
        throw new MockError('이미 체크된 항목입니다', '23505')
      }
      db.checklistChecks.push({
        id: id(),
        item_id: itemId,
        store_id: item.store_id,
        business_date: date,
        checked_by: p.id,
        checked_at: new Date().toISOString(),
      })
    })
  },

  async removeCheck(checkId: string): Promise<void> {
    await op((db) => {
      const p = me(db)
      const c = db.checklistChecks.find((x) => x.id === checkId)
      if (!c || c.checked_by !== p.id || c.business_date !== today()) throw deny('본인이 오늘 한 체크만 풀 수 있습니다')
      db.checklistChecks = db.checklistChecks.filter((x) => x.id !== checkId)
    })
  },

  async addChecklistItem(storeId: string, kind: ChecklistKind, title: string): Promise<void> {
    await op((db) => {
      requireOwner(me(db))
      if (!title.trim()) throw new MockError('항목 이름을 적어 주세요')
      const max = Math.max(0, ...db.checklistItems.filter((i) => i.store_id === storeId && i.kind === kind).map((i) => i.sort_order))
      db.checklistItems.push({ id: id(), store_id: storeId, kind, title: title.trim(), sort_order: max + 1, is_active: true })
    })
  },

  async updateChecklistItem(itemId: string, values: Partial<Pick<ChecklistItem, 'title' | 'sort_order' | 'is_active'>>) {
    await op((db) => {
      requireOwner(me(db))
      const item = db.checklistItems.find((i) => i.id === itemId)
      if (!item) throw new MockError('항목을 찾을 수 없습니다')
      if (values.title !== undefined && !values.title.trim()) throw new MockError('항목 이름을 적어 주세요')
      Object.assign(item, values)
    })
  },

  // ---------- 발주 ----------
  async orderItems(includeHidden = false): Promise<OrderItem[]> {
    return op((db) => {
      me(db)
      return db.orderItems
        .filter((i) => includeHidden || i.is_active)
        .sort((x, y) => x.sort_order - y.sort_order || x.name.localeCompare(y.name))
    })
  },

  async addOrderItem(name: string, unit: string): Promise<void> {
    await op((db) => {
      requireOwner(me(db))
      if (!name.trim() || !unit.trim()) throw new MockError('이름과 단위를 적어 주세요')
      if (db.orderItems.some((i) => i.name === name.trim())) throw new MockError('같은 이름의 품목이 있습니다', '23505')
      const max = Math.max(0, ...db.orderItems.map((i) => i.sort_order))
      db.orderItems.push({ id: id(), name: name.trim(), unit: unit.trim(), sort_order: max + 1, is_active: true })
    })
  },

  async updateOrderItem(itemId: string, values: Partial<Pick<OrderItem, 'name' | 'unit' | 'sort_order' | 'is_active'>>) {
    await op((db) => {
      requireOwner(me(db))
      const item = db.orderItems.find((i) => i.id === itemId)
      if (!item) throw new MockError('품목을 찾을 수 없습니다')
      if (values.name !== undefined) {
        if (!values.name.trim()) throw new MockError('이름을 적어 주세요')
        if (db.orderItems.some((i) => i.id !== itemId && i.name === values.name)) {
          throw new MockError('같은 이름의 품목이 있습니다', '23505')
        }
      }
      Object.assign(item, values)
    })
  },

  /** create_order_request: 수량 0인 줄은 빼고, 남은 품목이 없으면 거부. 요청자와 영업일은 여기서 정한다 */
  async createOrderRequest(storeId: string, note: string, lines: { order_item_id: string; quantity: number }[]) {
    return op((db) => {
      const p = me(db)
      if (!canSeeStore(p, storeId)) throw deny('이 매장에 발주를 요청할 권한이 없습니다')
      const text = note.trim()
      if (text.length > 500) throw new MockError('전달할 말은 500자까지 쓸 수 있습니다')
      const kept = lines.filter((l) => l.quantity !== 0)
      if (kept.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 999)) {
        throw new MockError('수량은 1부터 999까지입니다')
      }
      if (kept.length === 0) throw new MockError('수량을 1개 이상 고른 품목이 없습니다')
      if (new Set(kept.map((l) => l.order_item_id)).size !== kept.length) throw new MockError('같은 품목이 두 번 들어 있습니다')
      const items = kept.map((l) => {
        const item = db.orderItems.find((i) => i.id === l.order_item_id && i.is_active)
        if (!item) throw new MockError('사용할 수 없는 품목이 있습니다')
        return { item, quantity: l.quantity }
      })
      const request: StoredOrder = {
        id: id(),
        store_id: storeId,
        business_date: today(),
        status: 'requested',
        note: text || null,
        requested_by: p.id,
        created_at: new Date().toISOString(),
        closed_by: null,
        closed_at: null,
      }
      db.orderRequests.push(request)
      for (const { item, quantity } of items) {
        db.orderLines.push({
          id: id(),
          request_id: request.id,
          order_item_id: item.id,
          item_name: item.name,
          unit: item.unit,
          quantity,
        })
      }
      return request.id
    })
  },

  async orderRequests(opts: { status: OrderStatus; mineOnly?: boolean; ascending?: boolean }): Promise<OrderRequest[]> {
    return op((db) => {
      const p = me(db)
      return db.orderRequests
        .filter((o) => o.status === opts.status && canSeeStore(p, o.store_id) && (!opts.mineOnly || o.requested_by === p.id))
        .sort((x, y) => (opts.ascending ? 1 : -1) * x.created_at.localeCompare(y.created_at))
        .slice(0, 50)
        .map((o) => ({
          ...withStore(db, o),
          order_request_lines: db.orderLines
            .filter((l) => l.request_id === o.id)
            .map(({ item_name, unit, quantity }) => ({ item_name, unit, quantity })),
        }))
    })
  },

  /** close_order_request: 완료는 사장님만, 취소는 요청한 본인이나 사장님만 */
  async closeOrderRequest(requestId: string, status: OrderStatus): Promise<void> {
    await op((db) => {
      const p = me(db)
      const o = db.orderRequests.find((x) => x.id === requestId)
      if (!o || !canSeeStore(p, o.store_id)) throw new MockError('발주 요청을 찾을 수 없습니다')
      if (o.status !== 'requested') throw new MockError('이미 처리된 요청입니다')
      if (status === 'done' && p.role !== 'owner') throw deny('발주 완료는 사장님만 할 수 있습니다')
      if (status === 'cancelled' && p.role !== 'owner' && o.requested_by !== p.id) {
        throw deny('요청한 본인이나 사장님만 취소할 수 있습니다')
      }
      if (status === 'requested') throw new MockError('바꿀 수 없는 상태입니다')
      o.status = status
      o.closed_by = p.id
      o.closed_at = new Date().toISOString()
    })
  },

  // ---------- 매출 ----------
  /** owner 전체, manager 자기 매장, staff는 본인이 쓴 현재 영업일 보고만 */
  async salesReports(date: string, storeId?: string): Promise<SalesReport[]> {
    return op((db) => {
      const p = me(db)
      const current = today()
      return db.salesReports.filter(
        (r) =>
          r.business_date === date &&
          (!storeId || r.store_id === storeId) &&
          (p.role === 'owner' ||
            (p.role === 'manager' && r.store_id === p.store_id) ||
            (p.role === 'staff' && r.store_id === p.store_id && r.reported_by === p.id && r.business_date === current)),
      )
    })
  },

  async salesLogs(reportId: string): Promise<SalesReportLog[]> {
    return op((db) => {
      const p = me(db)
      const r = db.salesReports.find((x) => x.id === reportId)
      if (!r || !(p.role === 'owner' || (p.role === 'manager' && r.store_id === p.store_id))) return []
      return db.salesLogs.filter((l) => l.report_id === reportId).sort((x, y) => y.changed_at.localeCompare(x.changed_at))
    })
  },

  async insertSales(storeId: string, values: Omit<SalesValues, 'total'>): Promise<void> {
    await op((db) => {
      const p = me(db)
      if (!canSeeStore(p, storeId)) throw deny()
      checkMoney(values)
      const date = today()
      if (db.salesReports.some((r) => r.store_id === storeId && r.business_date === date)) {
        throw new MockError('duplicate key value', '23505')
      }
      const at = new Date().toISOString()
      db.salesReports.push({
        id: id(),
        store_id: storeId,
        business_date: date,
        ...values,
        total: values.card + values.cash + values.delivery,
        reported_by: p.id,
        created_at: at,
        updated_at: at,
      })
    })
  },

  /** 고칠 때마다 이전 값과 새 값을 기록한다 */
  async updateSales(reportId: string, values: Omit<SalesValues, 'total'>): Promise<void> {
    await op((db) => {
      const p = me(db)
      const r = db.salesReports.find((x) => x.id === reportId)
      const allowed =
        r &&
        (p.role === 'owner' ||
          (p.role === 'manager' && r.store_id === p.store_id) ||
          (p.role === 'staff' && r.store_id === p.store_id && r.reported_by === p.id && r.business_date === today()))
      if (!r || !allowed) throw deny('고칠 수 있는 보고가 아닙니다')
      checkMoney(values)
      const before: SalesValues = { card: r.card, cash: r.cash, delivery: r.delivery, total: r.total, note: r.note }
      const after: SalesValues = { ...values, total: values.card + values.cash + values.delivery }
      if (JSON.stringify(before) === JSON.stringify(after)) return
      Object.assign(r, after, { updated_at: new Date().toISOString() })
      db.salesLogs.push({ id: id(), report_id: r.id, changed_by: p.id, changed_at: r.updated_at, before, after })
    })
  },

  // ---------- 직원 ----------
  async profiles(): Promise<Profile[]> {
    return op((db) => {
      requireOwner(me(db))
      return db.profiles
        .map(({ email: _email, ...rest }) => rest)
        .sort((x, y) => Number(x.is_active) - Number(y.is_active) || x.display_name.localeCompare(y.display_name))
    })
  },

  async updateProfile(profileId: string, values: Partial<Pick<Profile, 'display_name' | 'role' | 'store_id' | 'is_active'>>) {
    await op((db) => {
      const p = me(db)
      requireOwner(p)
      const target = db.profiles.find((x) => x.id === profileId)
      if (!target) throw new MockError('계정을 찾을 수 없습니다')
      const next = { ...target, ...values }
      if (next.role === 'owner') next.store_id = null
      if (
        p.id === target.id &&
        (next.role !== target.role || next.store_id !== target.store_id || next.is_active !== target.is_active)
      ) {
        throw new MockError('자기 역할, 매장, 활성 상태는 바꿀 수 없습니다')
      }
      if (
        target.role === 'owner' &&
        target.is_active &&
        (next.role !== 'owner' || !next.is_active) &&
        !db.profiles.some((x) => x.id !== target.id && x.role === 'owner' && x.is_active)
      ) {
        throw new MockError('마지막 사장님 계정은 끄거나 역할을 바꿀 수 없습니다')
      }
      if (next.is_active && next.role !== 'owner' && !next.store_id) throw new MockError('매장을 골라야 켤 수 있습니다', '23514')
      if (!next.display_name.trim()) throw new MockError('이름을 적어 주세요')
      Object.assign(target, next, { display_name: next.display_name.trim() })
    })
  },

  async allStores(): Promise<Store[]> {
    return op((db) => {
      requireOwner(me(db))
      return [...db.stores].sort((x, y) => x.name.localeCompare(y.name))
    })
  },
}

function checkMoney(v: { card: number; cash: number; delivery: number; note: string | null }) {
  for (const n of [v.card, v.cash, v.delivery]) {
    if (!Number.isInteger(n) || n < 0) throw new MockError('금액은 0 이상의 원 단위 정수로 적어 주세요', '23514')
  }
  if (v.note && v.note.length > 500) throw new MockError('특이사항은 500자까지 쓸 수 있습니다')
}

/** 테스트용: 메모리와 저장소를 비운다 */
export function _resetForTest() {
  memoryDb = null
  localStorage.clear()
}
