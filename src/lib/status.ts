import type { Store } from './types'

export interface StoreStatus {
  storeId: string
  name: string
  /** 보고가 없으면 null ("미입력") */
  salesTotal: number | null
  checksDone: number
  checksTotal: number
  pendingOrders: number
}

export interface StatusSummary {
  rows: StoreStatus[]
  totalSales: number
  reportedStores: number
  storeCount: number
  pendingOrders: number
}

export interface StatusInput {
  stores: Pick<Store, 'id' | 'name'>[]
  reports: { store_id: string; total: number }[]
  items: { id: string; store_id: string }[]
  checks: { item_id: string; store_id: string }[]
  pending: { store_id: string }[]
}

export function summarizeStatus(input: StatusInput): StatusSummary {
  const activeItemIds = new Set(input.items.map((i) => i.id))
  const rows = input.stores.map((store) => {
    const report = input.reports.find((r) => r.store_id === store.id)
    return {
      storeId: store.id,
      name: store.name,
      salesTotal: report ? report.total : null,
      checksTotal: input.items.filter((i) => i.store_id === store.id).length,
      checksDone: input.checks.filter((c) => c.store_id === store.id && activeItemIds.has(c.item_id)).length,
      pendingOrders: input.pending.filter((o) => o.store_id === store.id).length,
    }
  })
  return {
    rows,
    totalSales: rows.reduce((sum, r) => sum + (r.salesTotal ?? 0), 0),
    reportedStores: rows.filter((r) => r.salesTotal !== null).length,
    storeCount: rows.length,
    pendingOrders: rows.reduce((sum, r) => sum + r.pendingOrders, 0),
  }
}
