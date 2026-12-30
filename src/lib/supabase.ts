import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// 서버용 키가 실수로 들어오면 앱을 띄우지 않는다.
// (정규식을 이렇게 쓰는 것은 빌드 결과물 검사에서 이 문장 자체가 걸리지 않게 하려는 것)
if (key && (/^sb_s[e]cret_/.test(key) || /service[_]role/.test(key))) {
  throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY에 서버용 키가 들어 있습니다. sb_publishable_ 키를 넣으세요.')
}

export const configMissing = !url || !key

export const supabase = createClient(url ?? 'http://localhost.invalid', key ?? 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true },
})

/** Supabase 응답에서 오류가 있으면 던지고, 없으면 data를 돌려준다. */
export async function run<T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await query
  if (error) throw error
  return data as T
}
