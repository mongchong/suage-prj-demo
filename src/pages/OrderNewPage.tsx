import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Empty, ErrorBox, Flash, Loading } from '../components/States'
import { StorePicker } from '../components/StorePicker'
import { useStoreChoice } from '../components/useStoreChoice'
import { errorMessage } from '../lib/errors'
import { run, supabase } from '../lib/supabase'
import type { OrderItem } from '../lib/types'
import { useAsync } from '../lib/useAsync'

const MAX_QTY = 999

export function OrderNewPage() {
  const navigate = useNavigate()
  const choice = useStoreChoice()
  const items = useAsync(
    () => run<OrderItem[]>(supabase.from('order_items').select('*').eq('is_active', true).order('sort_order')),
    [],
  )
  const [query, setQuery] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const chosen = Object.entries(qty).filter(([, n]) => n > 0)
  const change = (id: string, delta: number) =>
    setQty((q) => ({ ...q, [id]: Math.min(MAX_QTY, Math.max(0, (q[id] ?? 0) + delta)) }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (sending || chosen.length === 0 || !choice.storeId) return
    setSending(true)
    setError(null)
    const { error } = await supabase.rpc('create_order_request', {
      p_store_id: choice.storeId,
      p_note: note,
      p_lines: chosen.map(([order_item_id, quantity]) => ({ order_item_id, quantity })),
    })
    if (error) {
      setError(errorMessage(error))
      setSending(false)
      return
    }
    navigate('/orders', { state: { flash: `${choice.storeName} 발주 요청을 보냈습니다` } })
  }

  const list = (items.data ?? []).filter((i) => i.name.includes(query.trim()))

  return (
    <form onSubmit={submit}>
      <h1>발주 요청</h1>
      <StorePicker choice={choice} />
      {!choice.canChoose && choice.storeName && <p className="sub">{choice.storeName}</p>}
      <label className="field">
        <span>품목 찾기</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="품목 이름" />
      </label>
      {items.error ? (
        <ErrorBox error={items.error} onRetry={items.reload} />
      ) : !items.data ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty>{query ? '찾는 품목이 없습니다.' : '발주 품목이 없습니다. 사장님이 관리 화면에서 추가할 수 있습니다.'}</Empty>
      ) : (
        <ul className="qty-list">
          {list.map((item) => {
            const n = qty[item.id] ?? 0
            return (
              <li key={item.id} className={n > 0 ? 'qty-row selected' : 'qty-row'}>
                <span className="qty-name">
                  {item.name}
                  <small>{item.unit}</small>
                </span>
                <span className="stepper">
                  <button type="button" aria-label={`${item.name} 하나 빼기`} disabled={n === 0} onClick={() => change(item.id, -1)}>
                    −
                  </button>
                  <output aria-label={`${item.name} 수량`}>{n}</output>
                  <button type="button" aria-label={`${item.name} 하나 더하기`} disabled={n >= MAX_QTY} onClick={() => change(item.id, 1)}>
                    +
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <label className="field">
        <span>전달할 말 (선택)</span>
        <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <Flash message={error} tone="error" />
      <div className="sticky-action">
        <button type="submit" className="btn btn-primary btn-block" disabled={chosen.length === 0 || sending || !choice.storeId}>
          {sending ? '보내는 중…' : `${chosen.length}개 품목 요청 보내기`}
        </button>
      </div>
    </form>
  )
}
