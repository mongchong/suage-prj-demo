import { useState } from 'react'
import { useProfile } from '../auth/context'
import { Empty, ErrorBox, Flash, Loading } from '../components/States'
import { StorePicker } from '../components/StorePicker'
import { useStoreChoice } from '../components/useStoreChoice'
import { fetchBusinessDate, fetchPeople } from '../lib/data'
import { errorMessage } from '../lib/errors'
import { formatBusinessDate, formatTime } from '../lib/format'
import { run, supabase } from '../lib/supabase'
import { KIND_LABEL, type ChecklistCheck, type ChecklistItem, type ChecklistKind } from '../lib/types'
import { useAsync } from '../lib/useAsync'

interface ChecklistData {
  date: string
  items: ChecklistItem[]
  checks: ChecklistCheck[]
  people: Map<string, string>
}

async function loadChecklist(storeId: string): Promise<ChecklistData> {
  const date = await fetchBusinessDate()
  const [items, checks, people] = await Promise.all([
    run<ChecklistItem[]>(
      supabase.from('checklist_items').select('*').eq('store_id', storeId).eq('is_active', true).order('sort_order'),
    ),
    run<ChecklistCheck[]>(supabase.from('checklist_checks').select('*').eq('store_id', storeId).eq('business_date', date)),
    fetchPeople([storeId]),
  ])
  return { date, items, checks, people }
}

export function ChecklistPage() {
  const profile = useProfile()
  const choice = useStoreChoice()
  const [kind, setKind] = useState<ChecklistKind>('open')
  const [busyItem, setBusyItem] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const storeId = choice.storeId
  const data = useAsync(() => (storeId ? loadChecklist(storeId) : Promise.resolve(null)), [storeId])

  async function toggle(item: ChecklistItem, check: ChecklistCheck | undefined) {
    if (!storeId) return
    setBusyItem(item.id)
    setError(null)
    const { error } = check
      ? await supabase.from('checklist_checks').delete().eq('id', check.id)
      : await supabase.from('checklist_checks').insert({ item_id: item.id, store_id: storeId })
    setBusyItem(null)
    if (error) setError(errorMessage(error))
    data.reload()
  }

  if (choice.stores.error) return <ErrorBox error={choice.stores.error} onRetry={choice.stores.reload} />
  if (choice.stores.data && !storeId) return <Empty>매장이 없습니다.</Empty>

  const d = data.data
  const items = d?.items ?? []
  const count = (k: ChecklistKind) => {
    const list = items.filter((i) => i.kind === k)
    const done = list.filter((i) => d?.checks.some((c) => c.item_id === i.id)).length
    return `${done}/${list.length}`
  }
  const visible = items.filter((i) => i.kind === kind)

  return (
    <section>
      <h1>오픈·마감 체크리스트</h1>
      <StorePicker choice={choice} />
      {d && (
        <p className="sub">
          {choice.storeName} · {formatBusinessDate(d.date)} 영업일
        </p>
      )}
      <div className="segmented" role="group" aria-label="체크리스트 종류">
        {(['open', 'close'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? 'seg active' : 'seg'} onClick={() => setKind(k)}>
            {KIND_LABEL[k]} {d ? count(k) : ''}
          </button>
        ))}
      </div>
      <Flash message={error} tone="error" />
      {data.error ? (
        <ErrorBox error={data.error} onRetry={data.reload} />
      ) : !d ? (
        <Loading />
      ) : visible.length === 0 ? (
        <Empty>{KIND_LABEL[kind]} 항목이 없습니다.</Empty>
      ) : (
        <ul className="checklist">
          {visible.map((item) => {
            const check = d.checks.find((c) => c.item_id === item.id)
            const mine = check?.checked_by === profile.id
            const locked = !!check && !mine
            return (
              <li key={item.id}>
                <label className={`check-row${check ? ' checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={!!check}
                    disabled={locked || busyItem === item.id}
                    onChange={() => void toggle(item, check)}
                  />
                  <span className="check-title">{item.title}</span>
                  <span className="check-meta">
                    {check
                      ? `완료 · ${d.people.get(check.checked_by) ?? '알 수 없음'} ${formatTime(check.checked_at)}`
                      : '안 함'}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
      <p className="sub">다른 사람이 한 체크는 그 사람만 풀 수 있습니다.</p>
    </section>
  )
}
