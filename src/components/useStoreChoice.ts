import { useState } from 'react'
import { useProfile } from '../auth/context'
import { fetchStores } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import type { Store } from '../lib/types'

const STORAGE_KEY = 'selected-store'

/**
 * 사장님은 매장을 고르고, 점장·직원은 자기 매장으로 고정된다.
 * 사장님이 고른 매장은 다음에 다시 열어도 유지한다.
 */
export function useStoreChoice() {
  const profile = useProfile()
  const stores = useAsync<Store[]>(fetchStores, [])
  const [chosen, setChosen] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY))
  const canChoose = profile.role === 'owner'
  const list = stores.data ?? []

  const wanted = canChoose ? chosen : profile.store_id
  const storeId = list.some((s) => s.id === wanted) ? wanted : canChoose ? (list[0]?.id ?? null) : null
  const storeName = list.find((s) => s.id === storeId)?.name ?? ''

  const choose = (id: string) => {
    setChosen(id)
    localStorage.setItem(STORAGE_KEY, id)
  }

  return { storeId, storeName, stores, choose, canChoose }
}

export type StoreChoice = ReturnType<typeof useStoreChoice>
