interface ErrorLike {
  code?: string
  message?: string
  name?: string
  status?: number
}

const HANGUL = /[가-힣]/

export function isExpiredError(err: unknown): boolean {
  const e = (err ?? {}) as ErrorLike
  const msg = e.message ?? ''
  return e.code === 'PGRST301' || e.code === 'PGRST303' || /JWT expired|refresh token/i.test(msg)
}

/** 오류를 화면에 보여 줄 한국어 문장으로 바꾼다. */
export function errorMessage(err: unknown): string {
  if (!err) return '알 수 없는 오류가 났습니다'
  const e = err as ErrorLike
  const msg = e.message ?? String(err)

  if (/Failed to fetch|NetworkError|Load failed|fetch failed/i.test(msg)) {
    return '네트워크 오류입니다. 연결을 확인하고 다시 시도해 주세요'
  }
  if (isExpiredError(err)) return '로그인이 만료되었습니다. 다시 로그인해 주세요'
  if (/Invalid login credentials/i.test(msg)) return '이메일 또는 비밀번호가 맞지 않습니다'
  if (/Email not confirmed/i.test(msg)) return '이메일 인증이 끝나지 않은 계정입니다'
  // DB 함수와 트리거가 보내는 한국어 메시지는 그대로 보여 준다
  if (HANGUL.test(msg)) return msg
  if (e.code === '23505') return '이미 같은 내용이 있습니다'
  if (e.code === '42501') return '권한이 없습니다'
  if (e.code === '23514') return '입력값을 확인해 주세요'
  return `오류가 났습니다 (${msg})`
}

/** 매출 보고 저장에서 같은 매장·영업일 중복이면 정해진 문구를 쓴다. */
export function salesSaveMessage(err: unknown): string {
  const e = (err ?? {}) as ErrorLike
  if (e.code === '23505') return '이미 보고된 날짜입니다'
  return errorMessage(err)
}
