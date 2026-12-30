import type { Role } from './types'

/** 첫 화면: 사장님·점장은 지점 현황, 직원은 체크리스트 */
export function homePath(role: Role): string {
  return role === 'staff' ? '/checklist' : '/status'
}
