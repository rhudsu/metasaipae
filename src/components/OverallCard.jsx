import { useState } from 'react'
import { overallMap } from '../lib/analysis'
import { overallPeriod } from '../lib/periods'
import PeriodPicker from './PeriodPicker'
import PeriodView from './PeriodView'

export default function OverallCard({ title, goals, checkins }) {
  const [period, setPeriod] = useState('month')
  const since = goals.length ? new Date(Math.min(...goals.map((g) => new Date(g.created_at)))) : undefined
  const data = overallPeriod(overallMap(goals, checkins), period, since)
  return (
    <section className="card">
      <h3>{title}</h3>
      <PeriodPicker value={period} onChange={setPeriod} />
      <PeriodView period={period} data={data} color="#22c55e" overall />
    </section>
  )
}
