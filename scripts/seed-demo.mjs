// 시연 계정과 "오늘 예시" 데이터를 넣는 스크립트. 모두 가상 데이터입니다.
//
// 필요한 환경 변수 (저장소에 적지 않습니다):
//   SUPABASE_URL         예: http://127.0.0.1:54321
//   SUPABASE_SECRET_KEY  sb_secret_ 로 시작하는 서버용 키. 이 스크립트에서만 씁니다.
//   DEMO_PASSWORD        시연 계정 4개에 같이 쓸 비밀번호
//
// 사용법:
//   node scripts/seed-demo.mjs            계정 만들기 + 오늘 예시 넣기
//   node scripts/seed-demo.mjs --accounts 계정만 만들기
//
// 여러 번 실행해도 같은 결과가 됩니다.

import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const secretKey = process.env.SUPABASE_SECRET_KEY
const password = process.env.DEMO_PASSWORD

if (!url || !secretKey || !password) {
  console.error('SUPABASE_URL, SUPABASE_SECRET_KEY, DEMO_PASSWORD 환경 변수가 필요합니다.')
  process.exit(1)
}

const accountsOnly = process.argv.includes('--accounts')
const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } })

const demoAccounts = [
  { email: 'owner@example.com', name: '사장님 예시', role: 'owner', store: null },
  { email: 'manager-a@example.com', name: '점장 예시', role: 'manager', store: 'A매장' },
  { email: 'staff-a@example.com', name: '직원 예시 A', role: 'staff', store: 'A매장' },
  { email: 'staff-b@example.com', name: '직원 예시 B', role: 'staff', store: 'B매장' },
]

function must(result, what) {
  if (result.error) {
    console.error(`${what} 실패:`, result.error.message)
    process.exit(1)
  }
  return result.data
}

const stores = must(await db.from('stores').select('id, name'), '매장 읽기')
const storeId = Object.fromEntries(stores.map((s) => [s.name, s.id]))
for (const name of ['A매장', 'B매장', 'C매장']) {
  if (!storeId[name]) {
    console.error(`${name}이 없습니다. 먼저 supabase/seed.sql을 넣으세요.`)
    process.exit(1)
  }
}

// 계정
const existing = must(await db.auth.admin.listUsers({ page: 1, perPage: 1000 }), '계정 목록 읽기').users
const userId = {}
for (const a of demoAccounts) {
  let user = existing.find((u) => u.email === a.email)
  if (!user) {
    user = must(
      await db.auth.admin.createUser({ email: a.email, password, email_confirm: true }),
      `${a.email} 만들기`,
    ).user
    console.log(`계정 만듦: ${a.email}`)
  } else {
    must(await db.auth.admin.updateUserById(user.id, { password }), `${a.email} 비밀번호 바꾸기`)
    console.log(`계정 있음: ${a.email}`)
  }
  userId[a.email] = user.id
  must(
    await db
      .from('profiles')
      .update({
        display_name: a.name,
        role: a.role,
        store_id: a.store ? storeId[a.store] : null,
        is_active: true,
      })
      .eq('id', user.id),
    `${a.email} 프로필 설정`,
  )
}

if (accountsOnly) {
  console.log('계정만 만들었습니다.')
  process.exit(0)
}

// 오늘 예시
const today = must(await db.rpc('current_business_date'), '영업일 읽기')
const owner = userId['owner@example.com']
const staffA = userId['staff-a@example.com']
const staffB = userId['staff-b@example.com']

const todayExample = [
  { store: 'A매장', checksDone: 10, by: staffA, sales: { card: 842000, cash: 96000, delivery: 215000 } },
  { store: 'B매장', checksDone: 8, by: staffB, sales: null },
  { store: 'C매장', checksDone: 10, by: owner, sales: { card: 700000, cash: 80000, delivery: 200000 } },
]

for (const ex of todayExample) {
  const sid = storeId[ex.store]

  const items = must(
    await db
      .from('checklist_items')
      .select('id, kind, sort_order')
      .eq('store_id', sid)
      .eq('is_active', true)
      .order('kind')
      .order('sort_order'),
    `${ex.store} 체크리스트 읽기`,
  )
  must(
    await db.from('checklist_checks').delete().eq('store_id', sid).eq('business_date', today),
    `${ex.store} 오늘 체크 지우기`,
  )
  const checks = items.slice(0, ex.checksDone).map((i) => ({
    item_id: i.id,
    store_id: sid,
    business_date: today,
    checked_by: ex.by,
  }))
  if (checks.length) must(await db.from('checklist_checks').insert(checks), `${ex.store} 체크 넣기`)

  if (ex.sales) {
    must(
      await db
        .from('sales_reports')
        .upsert(
          { store_id: sid, business_date: today, ...ex.sales, reported_by: ex.by, note: null },
          { onConflict: 'store_id,business_date' },
        ),
      `${ex.store} 매출 넣기`,
    )
  } else {
    const old = must(
      await db.from('sales_reports').select('id').eq('store_id', sid).eq('business_date', today),
      `${ex.store} 매출 확인`,
    )
    if (old.length) {
      const ids = old.map((r) => r.id)
      must(await db.from('sales_report_logs').delete().in('report_id', ids), `${ex.store} 고친 기록 지우기`)
      must(await db.from('sales_reports').delete().in('id', ids), `${ex.store} 매출 지우기`)
    }
  }
  console.log(`${ex.store}: 체크 ${checks.length}개, 매출 ${ex.sales ? '보고' : '미입력'}`)
}

// 발주: A매장에 대기 중인 요청 1건 (닭다리 2, 브로콜리 3, 쌀 20kg 1)
must(await db.from('order_requests').delete().eq('status', 'requested'), '대기 중인 발주 지우기')
const orderItems = must(await db.from('order_items').select('id, name, unit'), '발주 품목 읽기')
const itemByName = Object.fromEntries(orderItems.map((i) => [i.name, i]))
const request = must(
  await db
    .from('order_requests')
    .insert({ store_id: storeId['A매장'], business_date: today, requested_by: staffA, note: '예시 요청입니다' })
    .select('id')
    .single(),
  '발주 요청 넣기',
)
const lines = [
  ['닭다리', 2],
  ['브로콜리', 3],
  ['쌀 20kg', 1],
].map(([name, quantity]) => ({
  request_id: request.id,
  order_item_id: itemByName[name].id,
  item_name: itemByName[name].name,
  unit: itemByName[name].unit,
  quantity,
}))
must(await db.from('order_request_lines').insert(lines), '발주 품목 넣기')

console.log(`오늘 예시를 넣었습니다. 영업일: ${today}`)
console.log('기대값: 매출 합계 2,133,000원, 3곳 중 2곳 보고, 대기 발주 1건')
