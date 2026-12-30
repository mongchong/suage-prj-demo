import type { StoreChoice } from './useStoreChoice'

export function StorePicker({ choice }: { choice: StoreChoice }) {
  if (!choice.canChoose) return null
  return (
    <label className="field field-inline">
      <span>매장</span>
      <select value={choice.storeId ?? ''} onChange={(e) => choice.choose(e.target.value)}>
        {choice.stores.data?.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  )
}
