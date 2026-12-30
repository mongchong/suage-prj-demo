import { useState, type FormEvent } from 'react'
import { useProfile } from '../auth/context'
import { Empty, ErrorBox, Flash, Loading } from '../components/States'
import { StorePicker } from '../components/StorePicker'
import { useStoreChoice } from '../components/useStoreChoice'
import { fetchBusinessDate, fetchPeople } from '../lib/data'
import { salesSaveMessage } from '../lib/errors'
import { formatBusinessDate, formatDateTime, formatNumber, formatWon, parseMoney, salesTotal } from '../lib/format'
import { run, supabase } from '../lib/supabase'
import type { SalesReport, SalesReportLog, SalesValues } from '../lib/types'
import { useAsync } from '../lib/useAsync'

interface SalesData {
  date: string
  report: SalesReport | null
  logs: SalesReportLog[]
  people: Map<string, string>
}

async function loadSales(storeId: string, withLogs: boolean): Promise<SalesData> {
  const date = await fetchBusinessDate()
  const [report, people] = await Promise.all([
    run<SalesReport | null>(
      supabase.from('sales_reports').select('*').eq('store_id', storeId).eq('business_date', date).maybeSingle(),
    ),
    fetchPeople([storeId]),
  ])
  const logs =
    report && withLogs
      ? await run<SalesReportLog[]>(
          supabase.from('sales_report_logs').select('*').eq('report_id', report.id).order('changed_at', { ascending: false }),
        )
      : []
  return { date, report, logs, people }
}

const FIELDS = [
  { key: 'card', label: '카드' },
  { key: 'cash', label: '현금' },
  { key: 'delivery', label: '배달앱' },
] as const

type Amounts = { card: number; cash: number; delivery: number }

export function SalesPage() {
  const profile = useProfile()
  const choice = useStoreChoice()
  const storeId = choice.storeId
  const seesLogs = profile.role !== 'staff'
  const data = useAsync(() => (storeId ? loadSales(storeId, seesLogs) : Promise.resolve(null)), [storeId, seesLogs])
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)

  if (choice.stores.error) return <ErrorBox error={choice.stores.error} onRetry={choice.stores.reload} />
  if (choice.stores.data && !storeId) return <Empty>매장이 없습니다.</Empty>

  const d = data.data
  return (
    <section>
      <h1>매출 마감 보고</h1>
      <StorePicker choice={choice} />
      {d && (
        <p className="sub">
          {choice.storeName} · {formatBusinessDate(d.date)} 영업일
        </p>
      )}
      <Flash message={saved} />
      {data.error ? (
        <ErrorBox error={data.error} onRetry={data.reload} />
      ) : !d ? (
        <Loading />
      ) : d.report && !editing ? (
        <>
          <ReportView report={d.report} people={d.people} />
          <button type="button" className="btn btn-block" onClick={() => { setSaved(null); setEditing(true) }}>
            고치기
          </button>
          {seesLogs && <ReportLogs logs={d.logs} people={d.people} />}
        </>
      ) : (
        <SalesForm
          key={`${storeId}-${d.report?.id ?? 'new'}`}
          storeId={storeId!}
          report={d.report}
          onCancel={d.report ? () => setEditing(false) : undefined}
          onSaved={(msg) => {
            setSaved(msg)
            setEditing(false)
            data.reload()
          }}
        />
      )}
    </section>
  )
}

function ReportView({ report, people }: { report: SalesReport; people: Map<string, string> }) {
  return (
    <div className="card">
      <div className="card-head">
        <strong>보고 내용</strong>
        <span className="badge badge-done">이미 보고됨</span>
      </div>
      <dl className="amounts">
        {FIELDS.map((f) => (
          <div key={f.key}>
            <dt>{f.label}</dt>
            <dd>{formatWon(report[f.key])}</dd>
          </div>
        ))}
        <div className="amount-total">
          <dt>합계</dt>
          <dd>{formatWon(report.total)}</dd>
        </div>
      </dl>
      {report.note && <p className="note">특이사항: {report.note}</p>}
      <p className="sub">
        {people.get(report.reported_by) ?? '알 수 없음'} 보고 · {formatDateTime(report.created_at)}
        {report.updated_at !== report.created_at && ` · 마지막 수정 ${formatDateTime(report.updated_at)}`}
      </p>
    </div>
  )
}

function ReportLogs({ logs, people }: { logs: SalesReportLog[]; people: Map<string, string> }) {
  if (logs.length === 0) return null
  return (
    <div className="card">
      <strong>고친 기록</strong>
      <ul className="logs">
        {logs.map((log) => (
          <li key={log.id}>
            <p className="sub">
              {formatDateTime(log.changed_at)} · {people.get(log.changed_by) ?? '알 수 없음'}
            </p>
            <ul>
              {diff(log.before, log.after).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}

function diff(before: SalesValues, after: SalesValues): string[] {
  const out: string[] = []
  for (const f of [...FIELDS, { key: 'total', label: '합계' } as const]) {
    if (before[f.key] !== after[f.key]) out.push(`${f.label}: ${formatNumber(before[f.key])} → ${formatNumber(after[f.key])}`)
  }
  if ((before.note ?? '') !== (after.note ?? '')) out.push(`특이사항: "${before.note ?? ''}" → "${after.note ?? ''}"`)
  return out
}

function SalesForm({
  storeId,
  report,
  onCancel,
  onSaved,
}: {
  storeId: string
  report: SalesReport | null
  onCancel?: () => void
  onSaved: (message: string) => void
}) {
  const [amounts, setAmounts] = useState<Amounts>({
    card: report?.card ?? 0,
    cash: report?.cash ?? 0,
    delivery: report?.delivery ?? 0,
  })
  const [text, setText] = useState<Record<keyof Amounts, string>>({
    card: report ? formatNumber(report.card) : '',
    cash: report ? formatNumber(report.cash) : '',
    delivery: report ? formatNumber(report.delivery) : '',
  })
  const [note, setNote] = useState(report?.note ?? '')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function setField(key: keyof Amounts, input: string) {
    const value = parseMoney(input)
    setAmounts((a) => ({ ...a, [key]: value }))
    setText((t) => ({ ...t, [key]: input.trim() === '' ? '' : formatNumber(value) }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!confirmed || busy) return
    setBusy(true)
    setError(null)
    const values = { ...amounts, note: note.trim() || null }
    const { error } = report
      ? await supabase.from('sales_reports').update(values).eq('id', report.id).select('id').single()
      : await supabase.from('sales_reports').insert({ store_id: storeId, ...values }).select('id').single()
    setBusy(false)
    if (error) {
      setError(salesSaveMessage(error))
      return
    }
    onSaved(report ? '고친 내용을 저장했습니다' : '마감 보고를 보냈습니다')
  }

  return (
    <form className="stack" onSubmit={submit}>
      {FIELDS.map((f) => (
        <label key={f.key} className="field">
          <span>{f.label}</span>
          <span className="money-input">
            <input
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={text[f.key]}
              onChange={(e) => setField(f.key, e.target.value)}
            />
            <span aria-hidden="true">원</span>
          </span>
        </label>
      ))}
      <p className="total-line">
        합계 <strong>{formatWon(salesTotal(amounts))}</strong>
      </p>
      <label className="field">
        <span>특이사항 (선택)</span>
        <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="check-inline check-confirm">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        포스 금액과 같은지 확인했어요
      </label>
      <Flash message={error} tone="error" />
      <button type="submit" className="btn btn-primary btn-block" disabled={!confirmed || busy}>
        {busy ? '보내는 중…' : report ? '고친 내용 저장' : '마감 보고 보내기'}
      </button>
      {onCancel && (
        <button type="button" className="btn btn-block" onClick={onCancel} disabled={busy}>
          그만 고치기
        </button>
      )}
    </form>
  )
}
