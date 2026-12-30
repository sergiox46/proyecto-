import { SPORTS } from '../lib/domain'

export function SportsPicker({ value, onChange }: { value: string[]; onChange: (sports: string[]) => void }) {
  return (
    <div role="group" aria-label="Deportes" className="flex flex-wrap gap-2">
      {Object.entries(SPORTS).map(([key, name]) => {
        const active = value.includes(key)
        return (
          <button key={key} type="button" aria-pressed={active} onClick={() => onChange(active ? value.filter((item) => item !== key) : [...value, key])}
            className={`min-h-11 rounded-xl border px-4 font-medium ${active ? 'border-go bg-go/15 text-ok' : 'border-line bg-raised'}`}>
            {name}
          </button>
        )
      })}
    </div>
  )
}
