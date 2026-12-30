import { run, supabase } from './supabase'
import type { Store } from './types'

export async function fetchBusinessDate(): Promise<string> {
  return run<string>(supabase.rpc('current_business_date'))
}

export async function fetchStores(): Promise<Store[]> {
  return run<Store[]>(supabase.from('stores').select('id, name, is_active').eq('is_active', true).order('name'))
}

/** 매장 사람들의 id → 이름. staff도 같은 매장 사람 이름은 볼 수 있다. */
export async function fetchPeople(storeIds: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(storeIds)]
  const lists = await Promise.all(
    unique.map((id) =>
      run<{ id: string; display_name: string }[]>(supabase.rpc('store_people', { p_store_id: id })),
    ),
  )
  const map = new Map<string, string>()
  for (const list of lists) for (const p of list) map.set(p.id, p.display_name)
  return map
}
