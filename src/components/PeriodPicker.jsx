import { PERIODS } from '../lib/periods'

export default function PeriodPicker({ value, onChange, options = PERIODS.map((p) => p.key) }) {
  return (
    <div className="segmented" role="group" aria-label="Período">
      {PERIODS.filter((p) => options.includes(p.key)).map((p) => (
        <button key={p.key} type="button" aria-pressed={value === p.key} className={value === p.key ? 'on' : ''} onClick={() => onChange(p.key)}>
          {p.label}
        </button>
      ))}
    </div>
  )
}
