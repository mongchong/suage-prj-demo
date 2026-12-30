import { useState, type FormEvent } from 'react'
import { useProfile } from '../auth/context'
import { Empty, ErrorBox, Flash, Loading } from '../components/States'
import { errorMessage } from '../lib/errors'
import { run, supabase } from '../lib/supabase'
import {
  KIND_LABEL,
  ROLE_LABEL,
  type ChecklistItem,
  type ChecklistKind,
  type OrderItem,
  type Profile,
  type Role,
  type Store,
} from '../lib/types'
import { useAsync } from '../lib/useAsync'

type Tab = 'items' | 'checklist' | 'people'
const TABS: { id: Tab; label: string }[] = [
  { id: 'items', label: '발주 품목' },
  { id: 'checklist', label: '체크리스트' },
  { id: 'people', label: '직원' },
]

export function AdminPage() {
  const [tab, setTab] = useState<Tab>('items')
  return (
    <section>
      <h1>관리</h1>
      <div className="segmented" role="group" aria-label="관리 항목">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} className={tab === t.id ? 'seg active' : 'seg'} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'items' && <OrderItemsAdmin />}
      {tab === 'checklist' && <ChecklistAdmin />}
      {tab === 'people' && <PeopleAdmin />}
    </section>
  )
}

function useAllStores() {
  return useAsync(() => run<Store[]>(supabase.from('stores').select('id, name, is_active').order('name')), [])
}

/** 저장 버튼 하나의 진행 상태와 결과 문구 */
function useSaver() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  async function save(action: () => PromiseLike<{ error: unknown }>, ok: string, after?: () => void) {
    setBusy(true)
    setMessage(null)
    const { error } = await action()
    setBusy(false)
    if (error) setMessage({ text: errorMessage(error), tone: 'error' })
    else {
      setMessage({ text: ok, tone: 'ok' })
      after?.()
    }
  }
  return { busy, message, save }
}

// ---------------------------------------------------------------------------
// 발주 품목
// ---------------------------------------------------------------------------
function OrderItemsAdmin() {
  const items = useAsync(() => run<OrderItem[]>(supabase.from('order_items').select('*').order('sort_order').order('name')), [])
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const saver = useSaver()

  function add(e: FormEvent) {
    e.preventDefault()
    const nextOrder = Math.max(0, ...(items.data ?? []).map((i) => i.sort_order)) + 1
    void saver.save(
      () => supabase.from('order_items').insert({ name: name.trim(), unit: unit.trim(), sort_order: nextOrder }),
      '품목을 추가했습니다',
      () => {
        setName('')
        setUnit('')
        items.reload()
      },
    )
  }

  return (
    <div className="stack">
      <form className="card stack" onSubmit={add}>
        <strong>품목 추가</strong>
        <div className="row-2">
          <label className="field">
            <span>이름</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>단위</span>
            <input required value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="kg, 박스" />
          </label>
        </div>
        <Flash message={saver.message?.text ?? null} tone={saver.message?.tone} />
        <button type="submit" className="btn btn-primary" disabled={saver.busy}>
          추가
        </button>
      </form>
      {items.error ? (
        <ErrorBox error={items.error} onRetry={items.reload} />
      ) : !items.data ? (
        <Loading />
      ) : items.data.length === 0 ? (
        <Empty>품목이 없습니다.</Empty>
      ) : (
        items.data.map((item) => <OrderItemRow key={item.id} item={item} onChanged={items.reload} />)
      )}
    </div>
  )
}

function OrderItemRow({ item, onChanged }: { item: OrderItem; onChanged: () => void }) {
  const [name, setName] = useState(item.name)
  const [unit, setUnit] = useState(item.unit)
  const [order, setOrder] = useState(String(item.sort_order))
  const saver = useSaver()
  const update = (values: Partial<OrderItem>, ok: string) =>
    void saver.save(() => supabase.from('order_items').update(values).eq('id', item.id), ok, onChanged)

  return (
    <div className={item.is_active ? 'card stack' : 'card stack hidden-item'}>
      <div className="card-head">
        <strong>{item.name}</strong>
        <span className="badge">{item.is_active ? '사용 중' : '숨김'}</span>
      </div>
      <div className="row-3">
        <label className="field">
          <span>이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>단위</span>
          <input value={unit} onChange={(e) => setUnit(e.target.value)} />
        </label>
        <label className="field">
          <span>순서</span>
          <input inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value.replace(/[^0-9]/g, ''))} />
        </label>
      </div>
      <Flash message={saver.message?.text ?? null} tone={saver.message?.tone} />
      <div className="actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={saver.busy}
          onClick={() => update({ name: name.trim(), unit: unit.trim(), sort_order: Number(order || 0) }, '저장했습니다')}
        >
          저장
        </button>
        <button
          type="button"
          className="btn"
          disabled={saver.busy}
          onClick={() => update({ is_active: !item.is_active }, item.is_active ? '숨겼습니다' : '다시 보이게 했습니다')}
        >
          {item.is_active ? '숨기기' : '다시 보이기'}
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 체크리스트 항목
// ---------------------------------------------------------------------------
function ChecklistAdmin() {
  const stores = useAllStores()
  const [storeId, setStoreId] = useState<string | null>(null)
  const [kind, setKind] = useState<ChecklistKind>('open')
  const [title, setTitle] = useState('')
  const saver = useSaver()
  const sid = storeId ?? stores.data?.[0]?.id ?? null

  const items = useAsync(
    () =>
      sid
        ? run<ChecklistItem[]>(
            supabase.from('checklist_items').select('*').eq('store_id', sid).eq('kind', kind).order('sort_order'),
          )
        : Promise.resolve([] as ChecklistItem[]),
    [sid, kind],
  )

  function add(e: FormEvent) {
    e.preventDefault()
    if (!sid) return
    const nextOrder = Math.max(0, ...(items.data ?? []).map((i) => i.sort_order)) + 1
    void saver.save(
      () => supabase.from('checklist_items').insert({ store_id: sid, kind, title: title.trim(), sort_order: nextOrder }),
      '항목을 추가했습니다',
      () => {
        setTitle('')
        items.reload()
      },
    )
  }

  if (stores.error) return <ErrorBox error={stores.error} onRetry={stores.reload} />
  if (!stores.data) return <Loading />
  if (stores.data.length === 0) return <Empty>매장이 없습니다.</Empty>

  return (
    <div className="stack">
      <label className="field field-inline">
        <span>매장</span>
        <select value={sid ?? ''} onChange={(e) => setStoreId(e.target.value)}>
          {stores.data.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="segmented" role="group" aria-label="체크리스트 종류">
        {(['open', 'close'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? 'seg active' : 'seg'} onClick={() => setKind(k)}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <form className="card stack" onSubmit={add}>
        <label className="field">
          <span>{KIND_LABEL[kind]} 항목 추가</span>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <Flash message={saver.message?.text ?? null} tone={saver.message?.tone} />
        <button type="submit" className="btn btn-primary" disabled={saver.busy}>
          추가
        </button>
      </form>
      {items.error ? (
        <ErrorBox error={items.error} onRetry={items.reload} />
      ) : !items.data ? (
        <Loading />
      ) : items.data.length === 0 ? (
        <Empty>항목이 없습니다.</Empty>
      ) : (
        items.data.map((item) => <ChecklistItemRow key={item.id} item={item} onChanged={items.reload} />)
      )}
    </div>
  )
}

function ChecklistItemRow({ item, onChanged }: { item: ChecklistItem; onChanged: () => void }) {
  const [title, setTitle] = useState(item.title)
  const [order, setOrder] = useState(String(item.sort_order))
  const saver = useSaver()
  const update = (values: Partial<ChecklistItem>, ok: string) =>
    void saver.save(() => supabase.from('checklist_items').update(values).eq('id', item.id), ok, onChanged)

  return (
    <div className={item.is_active ? 'card stack' : 'card stack hidden-item'}>
      <div className="row-title-order">
        <label className="field">
          <span>항목 {item.is_active ? '' : '(숨김)'}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>순서</span>
          <input inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value.replace(/[^0-9]/g, ''))} />
        </label>
      </div>
      <Flash message={saver.message?.text ?? null} tone={saver.message?.tone} />
      <div className="actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={saver.busy}
          onClick={() => update({ title: title.trim(), sort_order: Number(order || 0) }, '저장했습니다')}
        >
          저장
        </button>
        <button
          type="button"
          className="btn"
          disabled={saver.busy}
          onClick={() => update({ is_active: !item.is_active }, item.is_active ? '숨겼습니다' : '다시 보이게 했습니다')}
        >
          {item.is_active ? '숨기기' : '다시 보이기'}
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 직원
// ---------------------------------------------------------------------------
function PeopleAdmin() {
  const stores = useAllStores()
  const people = useAsync(
    () =>
      run<Profile[]>(
        supabase.from('profiles').select('id, display_name, role, store_id, is_active').order('is_active').order('display_name'),
      ),
    [],
  )
  if (stores.error) return <ErrorBox error={stores.error} onRetry={stores.reload} />
  if (people.error) return <ErrorBox error={people.error} onRetry={people.reload} />
  if (!stores.data || !people.data) return <Loading />
  return (
    <div className="stack">
      <p className="sub">
        새 계정은 Supabase 대시보드에서 만듭니다. 만든 계정은 여기에서 매장과 역할을 정하고 켜야 쓸 수 있습니다.
      </p>
      {people.data.length === 0 ? (
        <Empty>계정이 없습니다.</Empty>
      ) : (
        people.data.map((p) => <PersonRow key={p.id} person={p} stores={stores.data!} onChanged={people.reload} />)
      )}
    </div>
  )
}

function PersonRow({ person, stores, onChanged }: { person: Profile; stores: Store[]; onChanged: () => void }) {
  const me = useProfile()
  const self = me.id === person.id
  const [name, setName] = useState(person.display_name)
  const [role, setRole] = useState<Role>(person.role)
  const [storeId, setStoreId] = useState(person.store_id ?? '')
  const [active, setActive] = useState(person.is_active)
  const saver = useSaver()

  function save() {
    void saver.save(
      () =>
        supabase
          .from('profiles')
          .update(
            self
              ? { display_name: name.trim() }
              : { display_name: name.trim(), role, store_id: role === 'owner' ? null : storeId || null, is_active: active },
          )
          .eq('id', person.id),
      '저장했습니다',
      onChanged,
    )
  }

  const needsStore = active && role !== 'owner' && !storeId
  return (
    <div className={person.is_active ? 'card stack' : 'card stack hidden-item'}>
      <div className="card-head">
        <strong>{person.display_name}</strong>
        <span className={person.is_active ? 'badge badge-done' : 'badge badge-missing'}>
          {person.is_active ? '사용 중' : '승인 대기·꺼짐'}
        </span>
      </div>
      <label className="field">
        <span>이름</span>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="row-2">
        <label className="field">
          <span>역할</span>
          <select value={role} disabled={self} onChange={(e) => setRole(e.target.value as Role)}>
            {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>매장</span>
          <select value={role === 'owner' ? '' : storeId} disabled={self || role === 'owner'} onChange={(e) => setStoreId(e.target.value)}>
            <option value="">{role === 'owner' ? '모든 매장' : '고르세요'}</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="check-inline">
        <input type="checkbox" checked={active} disabled={self} onChange={(e) => setActive(e.target.checked)} />
        사용하게 하기
      </label>
      {self && <p className="sub">본인의 역할, 매장, 사용 여부는 바꿀 수 없습니다.</p>}
      {needsStore && <p className="notice">사장님이 아닌 계정은 매장을 골라야 켤 수 있습니다.</p>}
      <Flash message={saver.message?.text ?? null} tone={saver.message?.tone} />
      <button type="button" className="btn btn-primary" disabled={saver.busy || needsStore} onClick={save}>
        저장
      </button>
    </div>
  )
}
