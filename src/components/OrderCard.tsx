import { useState } from 'react'
import { useProfile } from '../auth/context'
import { errorMessage } from '../lib/errors'
import { formatBusinessDate, formatDateTime } from '../lib/format'
import { api } from '../lib/data'
import { STATUS_LABEL, type OrderRequest, type OrderStatus } from '../lib/types'

export function OrderCard({
  order,
  people,
  onChanged,
}: {
  order: OrderRequest
  people: Map<string, string>
  onChanged: () => void
}) {
  const profile = useProfile()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isOwner = profile.role === 'owner'
  const isMine = order.requested_by === profile.id
  const open = order.status === 'requested'

  async function close(status: OrderStatus) {
    if (status === 'cancelled' && !window.confirm('이 발주 요청을 취소할까요?')) return
    setBusy(true)
    setError(null)
    try {
      await api.closeOrderRequest(order.id, status)
      onChanged()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const lines = order.order_request_lines ?? []
  return (
    <article className="card">
      <div className="card-head">
        <strong>{order.stores?.name ?? '매장'}</strong>
        <span className={`badge badge-${order.status}`}>{STATUS_LABEL[order.status]}</span>
      </div>
      <p className="sub">
        {formatBusinessDate(order.business_date)} 영업일 · {people.get(order.requested_by) ?? '알 수 없음'} ·{' '}
        {formatDateTime(order.created_at)}
      </p>
      <ul className="lines">
        {lines.map((l) => (
          <li key={l.item_name}>
            <span>{l.item_name}</span>
            <span>
              {l.quantity}
              {l.unit}
            </span>
          </li>
        ))}
      </ul>
      {order.note && <p className="note">전달할 말: {order.note}</p>}
      {!open && order.closed_at && (
        <p className="sub">
          {STATUS_LABEL[order.status]} · {order.closed_by ? (people.get(order.closed_by) ?? '') : ''}{' '}
          {formatDateTime(order.closed_at)}
        </p>
      )}
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {open && (isOwner || isMine) && (
        <div className="actions">
          {isOwner && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void close('done')}>
              발주 완료로 바꾸기
            </button>
          )}
          <button type="button" className="btn" disabled={busy} onClick={() => void close('cancelled')}>
            요청 취소
          </button>
        </div>
      )}
    </article>
  )
}
