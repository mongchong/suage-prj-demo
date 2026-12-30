import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useProfile } from '../auth/context'
import { ORDER_SELECT, OrderCard } from '../components/OrderCard'
import { Empty, ErrorBox, Flash, Loading } from '../components/States'
import { fetchPeople } from '../lib/data'
import { run, supabase } from '../lib/supabase'
import { STATUS_LABEL, type OrderRequest, type OrderStatus } from '../lib/types'
import { useAsync } from '../lib/useAsync'

const TABS: OrderStatus[] = ['requested', 'done', 'cancelled']

export function OrdersPage() {
  const profile = useProfile()
  const location = useLocation()
  const flash = (location.state as { flash?: string } | null)?.flash ?? null
  const [status, setStatus] = useState<OrderStatus>('requested')
  const [mineOnly, setMineOnly] = useState(false)

  const data = useAsync(async () => {
    let q = supabase.from('order_requests').select(ORDER_SELECT).eq('status', status).order('created_at', { ascending: false }).limit(50)
    if (mineOnly) q = q.eq('requested_by', profile.id)
    const orders = await run<OrderRequest[]>(q)
    const people = await fetchPeople(orders.map((o) => o.store_id))
    return { orders, people }
  }, [status, mineOnly, profile.id])

  return (
    <section>
      <h1>발주 내역</h1>
      <Flash message={flash} />
      <div className="segmented" role="group" aria-label="상태">
        {TABS.map((t) => (
          <button key={t} type="button" aria-pressed={status === t} className={status === t ? 'seg active' : 'seg'} onClick={() => setStatus(t)}>
            {STATUS_LABEL[t]}
          </button>
        ))}
      </div>
      <label className="check-inline">
        <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />내가 보낸 요청만
      </label>
      {data.error ? (
        <ErrorBox error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <Loading />
      ) : data.data.orders.length === 0 ? (
        <Empty>
          {STATUS_LABEL[status]}인 요청이 없습니다. <Link to="/orders/new">발주 요청하기</Link>
        </Empty>
      ) : (
        <div className="stack">
          {data.data.orders.map((o) => (
            <OrderCard key={o.id} order={o} people={data.data!.people} onChanged={data.reload} />
          ))}
        </div>
      )}
      {data.loading && data.data && <Loading />}
    </section>
  )
}
