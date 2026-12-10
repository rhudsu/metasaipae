import BottomSheet from './BottomSheet'
import CheckinControl from './CheckinControl'
import { formatAmount, typeOf } from '../lib/goalTypes'
import { isSlipMode } from '../lib/avoid'
import { describeGoal } from '../lib/schedule'

export default function MarkTodaySheet({ open, onClose, items, dayKey, onChange, onAddTo }) {
  const on = items.filter((x) => !x.off)
  const done = on.filter((x) => x.done).length
  return (
    <BottomSheet open={open} onClose={onClose} title="Marcar hoje">
      <p className="muted small mark-sub">
        {done} de {on.length} feitas
      </p>
      <div className="mark-list">
        {items.map(({ g, map, done, off }) => {
          const value = isSlipMode(g) ? map[dayKey] : map[dayKey] || 0
          const amount = typeOf(g).input === 'amount'
          return (
            <div key={g.id} className={`mark-row${amount ? ' stacked' : ''}${off ? ' off-day' : ''}${done ? ' is-done' : ''}`}>
              <span className="mark-dot" style={{ background: g.color }} aria-hidden="true" />
              <span className="mark-name">
                <b>{g.title}</b>
                <small className="muted">{amount ? `${formatAmount(g, value)} de ${formatAmount(g, g.target)}` : off ? `${describeGoal(g)} · não é dia hoje` : describeGoal(g)}</small>
              </span>
              <div className="mark-control">
                <CheckinControl goal={g} value={value} day={dayKey} onChange={(v) => onChange(g, v)} onAddTo={(d, m) => onAddTo(g, d, m)} />
              </div>
            </div>
          )
        })}
      </div>
      <button type="button" className="btn big" onClick={onClose}>
        Pronto
      </button>
    </BottomSheet>
  )
}
