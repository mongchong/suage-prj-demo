export type Role = 'owner' | 'manager' | 'staff'
export type ChecklistKind = 'open' | 'close'
export type OrderStatus = 'requested' | 'done' | 'cancelled'

export interface Store {
  id: string
  name: string
  is_active: boolean
}

export interface Profile {
  id: string
  display_name: string
  role: Role
  store_id: string | null
  is_active: boolean
  stores?: { name: string } | null
}

export interface ChecklistItem {
  id: string
  store_id: string
  kind: ChecklistKind
  title: string
  sort_order: number
  is_active: boolean
}

export interface ChecklistCheck {
  id: string
  item_id: string
  store_id: string
  business_date: string
  checked_by: string
  checked_at: string
}

export interface OrderItem {
  id: string
  name: string
  unit: string
  sort_order: number
  is_active: boolean
}

export interface OrderLine {
  item_name: string
  unit: string
  quantity: number
}

export interface OrderRequest {
  id: string
  store_id: string
  business_date: string
  status: OrderStatus
  note: string | null
  requested_by: string
  created_at: string
  closed_by: string | null
  closed_at: string | null
  stores?: { name: string } | null
  order_request_lines?: OrderLine[]
}

export interface SalesReport {
  id: string
  store_id: string
  business_date: string
  card: number
  cash: number
  delivery: number
  total: number
  note: string | null
  reported_by: string
  created_at: string
  updated_at: string
}

export interface SalesValues {
  card: number
  cash: number
  delivery: number
  total: number
  note: string | null
}

export interface SalesReportLog {
  id: string
  report_id: string
  changed_by: string
  changed_at: string
  before: SalesValues
  after: SalesValues
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: '사장님',
  manager: '점장·매니저',
  staff: '직원·알바',
}

export const KIND_LABEL: Record<ChecklistKind, string> = {
  open: '오픈',
  close: '마감',
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  requested: '대기 중',
  done: '발주 완료',
  cancelled: '취소됨',
}
