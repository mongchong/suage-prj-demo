import { useState } from 'react'
import { ORDER_SELECT, OrderCard } from '../components/OrderCard'
import { Empty, ErrorBox, Loading } from '../components/States'
import { fetchBusinessDate, fetchPeople, fetchStores } from '../lib/data'
import { formatBusinessDate, formatWon } from '../lib/format'
import { summarizeStatus } from '../lib/status'
import { run, supabase } from '../lib/supabase'
import type { OrderRequest } from '../lib/types'
import { useAsync } from '../lib/useAsync'

async function loadStatus(date: string) {
  const [stores, reports, items, checks, pending] = await Promise.all([
    fetchStores(),
    run<{ store_id: string; total: number }[]>(supabase.from('sales_reports').select('store_id, total').eq('business_date', date)),
    run<{ id: string; store_id: string }[]>(supabase.from('checklist_items').select('id, store_id').eq('is_active', true)),
    run<{ item_id: string; store_id: string }[]>(
      supabase.from('checklist_checks').select('item_id, store_id').eq('business_date', date),
    ),
    run<OrderRequest[]>(
      supabase.from('order_requests').select(ORDER_SELECT).eq('status', 'requested').order('created_at'),
    ),
  ])
  const people = await fetchPeople(pending.map((o) => o.store_id))
  return { summary: summarizeStatus({ stores, reports, items, checks, pending }), pending, people }
}

export function StatusPage() {
  const today = useAsync(fetchBusinessDate, [])
  const [picked, setDate] = useState<string | null>(null)
  const date = picked ?? today.data ?? null

  const data = useAsync(() => (date ? loadStatus(date) : Promise.resolve(null)), [date])

  if (today.error) return <ErrorBox error={today.error} onRetry={today.reload} />
  if (!date) return <Loading />

  const s = data.data?.summary
  return (
    <section>
      <h1>지점 현황</h1>
      <div className="date-row">
        <label className="field field-inline">
          <span>날짜</span>
          <input type="date" value={date} max={today.data} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        {date !== today.data && (
          <button type="button" className="btn" onClick={() => setDate(today.data!)}>
            현재 영업일
          </button>
        )}
      </div>
      <p className="sub">
        {formatBusinessDate(date)} 영업일{date === today.data ? ' (현재)' : ''}
      </p>

      {data.error ? (
        <ErrorBox error={data.error} onRetry={data.reload} />
      ) : !s ? (
        <Loading />
      ) : (
        <>
          <div className="summary">
            <div>
              <span className="summary-label">매출 합계</span>
              <strong className="summary-value">{formatWon(s.totalSales)}</strong>
            </div>
            <div>
              <span className="summary-label">마감 보고</span>
              <strong className="summary-value">
                {s.storeCount}곳 중 {s.reportedStores}곳 보고
              </strong>
            </div>
            <div>
              <span className="summary-label">대기 발주</span>
              <strong className="summary-value">{s.pendingOrders}건</strong>
            </div>
          </div>

          <h2>매장별</h2>
          {s.rows.length === 0 ? (
            <Empty>볼 수 있는 매장이 없습니다.</Empty>
          ) : (
            <ul className="store-list">
              {s.rows.map((r) => (
                <li key={r.storeId} className="card">
                  <div className="card-head">
                    <strong>{r.name}</strong>
                    <span className={r.salesTotal === null ? 'badge badge-missing' : 'badge badge-done'}>
                      {r.salesTotal === null ? '미입력' : '보고함'}
                    </span>
                  </div>
                  <dl className="store-stats">
                    <div>
                      <dt>매출</dt>
                      <dd>{r.salesTotal === null ? '미입력' : formatWon(r.salesTotal)}</dd>
                    </div>
                    <div>
                      <dt>체크리스트</dt>
                      <dd>
                        {r.checksDone}/{r.checksTotal}
                      </dd>
                    </div>
                    <div>
                      <dt>대기 발주</dt>
                      <dd>{r.pendingOrders}건</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          )}

          <h2>확인할 발주</h2>
          {data.data!.pending.length === 0 ? (
            <Empty>대기 중인 발주가 없습니다.</Empty>
          ) : (
            <div className="stack">
              {data.data!.pending.map((o) => (
                <OrderCard key={o.id} order={o} people={data.data!.people} onChanged={data.reload} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
