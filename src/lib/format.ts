const numberFormat = new Intl.NumberFormat('ko-KR')

/** 1153000 → "1,153,000원" */
export function formatWon(value: number): string {
  return `${numberFormat.format(value)}원`
}

/** 1153000 → "1,153,000" */
export function formatNumber(value: number): string {
  return numberFormat.format(value)
}

/** 입력값에서 숫자만 골라 원 단위 정수로 바꾼다. 비어 있으면 0. */
export function parseMoney(input: string): number {
  const digits = input.replace(/[^0-9]/g, '').slice(0, 13)
  return digits ? Number.parseInt(digits, 10) : 0
}

export function salesTotal(v: { card: number; cash: number; delivery: number }): number {
  return v.card + v.cash + v.delivery
}

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const dateTimeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** 한국 시간 "21:03" */
export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso))
}

/** 한국 시간 "12월 31일 21:03" */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso))
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** "2026-12-31" → "2026년 12월 31일 (목)" */
export function formatBusinessDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${y}년 ${m}월 ${d}일 (${weekday})`
}

const seoulDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

/**
 * 영업일: 한국 시간 새벽 5시에 바뀐다. 새벽 1시는 전날 영업일이다.
 * (DB 설계의 current_business_date()와 같은 계산)
 */
export function businessDateAt(at: Date): string {
  return seoulDate.format(new Date(at.getTime() - 5 * 60 * 60 * 1000))
}
