import { describe, expect, it } from 'vitest'
import { errorMessage, salesSaveMessage } from '../../src/lib/errors'
import { homePath } from '../../src/lib/routes'

describe('오류 문구', () => {
  it('같은 매장·영업일 매출은 "이미 보고된 날짜입니다"', () => {
    expect(salesSaveMessage({ code: '23505', message: 'duplicate key value' })).toBe('이미 보고된 날짜입니다')
  })

  it('DB 함수의 한국어 메시지는 그대로 보여 준다', () => {
    expect(errorMessage({ code: 'P0001', message: '발주 완료는 사장님만 할 수 있습니다' })).toBe(
      '발주 완료는 사장님만 할 수 있습니다',
    )
  })

  it('네트워크 오류와 로그인 만료를 구분한다', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toContain('네트워크 오류')
    expect(errorMessage({ code: 'PGRST301', message: 'JWT expired' })).toContain('로그인이 만료')
    expect(errorMessage({ message: 'Invalid login credentials' })).toBe('이메일 또는 비밀번호가 맞지 않습니다')
  })
})

describe('첫 화면', () => {
  it('사장님·점장은 /status, 직원은 /checklist', () => {
    expect(homePath('owner')).toBe('/status')
    expect(homePath('manager')).toBe('/status')
    expect(homePath('staff')).toBe('/checklist')
  })
})
