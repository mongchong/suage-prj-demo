import { useCallback, useEffect, useState } from 'react'

export interface AsyncState<T> {
  loading: boolean
  error: unknown
  data: T | undefined
  reload: () => void
}

/** 비동기 읽기를 불러오는 중 / 오류 / 결과 상태로 다룬다. 다시 불러와도 이전 결과는 유지한다. */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<{ loading: boolean; error: unknown; data: T | undefined }>({
    loading: true,
    error: null,
    data: undefined,
  })

  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    load().then(
      (data) => alive && setState({ loading: false, error: null, data }),
      (error) => alive && setState((s) => ({ loading: false, error, data: s.data })),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, reload }
}
