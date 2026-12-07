import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { fromKey, today } from '../lib/dates'
import BottomSheet from './BottomSheet'
import MonthCalendar from './MonthCalendar'

export default function DatePickerSheet({ open, onClose, value, onPick, ratioMap = {} }) {
  const [month, setMonth] = useState(() => {
    const d = value ? fromKey(value) : today()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const now = today()
  const isCurrent = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth()
  const shift = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))

  return (
    <BottomSheet open={open} onClose={onClose} title="Escolher dia">
      <div className="date-sheet">
        <div className="date-nav">
          <button type="button" className="icon-btn" aria-label="Mês anterior" onClick={() => shift(-1)}>
            <ChevronLeft size={22} />
          </button>
          <button type="button" className="icon-btn" aria-label="Próximo mês" disabled={isCurrent} onClick={() => shift(1)}>
            <ChevronRight size={22} />
          </button>
        </div>
        <MonthCalendar
          ratioMap={ratioMap}
          month={month}
          color="#22c55e"
          selected={value}
          onSelect={(k) => {
            onPick(k)
            onClose()
          }}
        />
      </div>
    </BottomSheet>
  )
}
