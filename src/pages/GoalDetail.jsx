import { useEffect, useMemo, useState } from 'react'
import { describeGoal } from '../lib/schedule'
import { quiet, usePersisted } from '../lib/usePersisted'
import { useOutbox } from '../lib/useOutbox'
import { useLive } from '../lib/live'
import { Link, useParams } from 'react-router-dom'
import { Bar, BarChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../auth'
import { evolveGoal, getCheckins, getGoal, getGoalChanges, invalidateDay, isGroupAdmin, revalidateDay, setCheckin } from '../lib/api'
import BottomSheet from '../components/BottomSheet'
import { useConfirm } from '../components/Confirm'
import { analyze, checkinMap, dailySeries, weeklySeries } from '../lib/analysis'
import { shortDate, timeAgo } from '../lib/dates'
import { dayRatio, formatAmount, typeOf } from '../lib/goalTypes'
import PeriodPicker from '../components/PeriodPicker'
import PeriodView from '../components/PeriodView'
import Achievements from '../components/Achievements'
import GroupBadge from '../components/GroupBadge'
import { goalPeriod } from '../lib/periods'
import { daysBetween } from '../lib/dates'
import CheckinControl from '../components/CheckinControl'
import LevelCard from '../components/LevelCard'
import { levelInfo } from '../lib/levels'
import { readCache } from '../lib/cache'
import Analysis from '../components/Analysis'
import Avatar from '../components/Avatar'
import Skeleton from '../components/Skeleton'
import { ArrowRight, Ban, Camera, Compass, Lock, MessageSquareText, Rocket, ShieldAlert, Trophy, Undo2 } from 'lucide-react'
import DayEntry, { entryMedia } from '../components/DayEntry'
import EntryThumb from '../components/EntryThumb'
import PostMedia from '../components/PostMedia'
import PhotoViewer from '../components/PhotoViewer'
import BackButton from '../components/BackButton'
import { canLogDay, challengeLabel, challengeOf } from '../lib/rules'
import { fail, optimistic, undone } from '../lib/notice'

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const tooltipStyle = { background: '#1a2130', border: '1px solid #323c4f', color: '#f8fafc', borderRadius: 8 }

export default function GoalDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const [goal, setGoal] = usePersisted(`goal:${id}`, null)
  const [checkins, setCheckins] = usePersisted(`goal-checkins:${id}`, [])
  const [changes, setChanges] = usePersisted(`goal-changes:${id}`, [])
  const [selected, setSelected] = useState(null)
  const [manual, setManual] = useState('')
  const [saves, setSaves] = useState(0)
  const [period, setPeriod] = useState('month')
  const [pending, setPending] = useState(null)
  const [noting, setNoting] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [groupAdmin, setGroupAdmin] = useState(false)
  const [invalidating, setInvalidating] = useState(null)
  const [reason, setReason] = useState('')
  const confirm = useConfirm()
  const [error, setError] = useState('')

  const load = () =>
    Promise.all([getGoal(id), getCheckins({ goalId: id }), getGoalChanges(id)]).then(([g, c, ch]) => {
      setGoal(g)
      setCheckins(c)
      setChanges(ch)
    })

  useOutbox(() => load().catch(() => {}))
  useLive(user.id, () => load().catch(() => {}))

  useEffect(() => {
    load().catch(quiet(setError, !!goal))
  }, [id])

  useEffect(() => {
    const gid = goal?.group_goals?.group_id
    if (gid) isGroupAdmin(gid).then(setGroupAdmin).catch(() => setGroupAdmin(false))
  }, [goal?.group_goals?.group_id])

  async function reloadCheckins() {
    setCheckins(await getCheckins({ goalId: id }))
  }

  async function submitInvalid(e) {
    e.preventDefault()
    if (reason.trim().length < 3) return
    const day = invalidating
    const why = reason.trim()
    setInvalidating(null)
    setReason('')
    const next = checkins.map((c) => (c.day === day && !c.invalid ? { ...c, value: 0, original_value: c.value, invalid: { reason: why, by: 'você', at: new Date().toISOString() } } : c))
    if (await optimistic(setCheckins, checkins, next, () => invalidateDay(goal.id, day, why, user.id))) reloadCheckins().catch(() => {})
  }

  async function undoInvalid(day) {
    if (!(await confirm({ title: 'Desfazer invalidação?', message: 'O dia volta a contar normalmente.', confirmLabel: 'Desfazer' }))) return
    const next = checkins.map((c) => (c.day === day && c.invalid ? (({ invalid, original_value, ...rest }) => ({ ...rest, value: original_value ?? rest.value }))(c) : c))
    if (await optimistic(setCheckins, checkins, next, () => revalidateDay(goal.id, day))) reloadCheckins().catch(() => {})
  }

  const map = useMemo(() => checkinMap(checkins), [checkins])

  if (!goal) return <Skeleton error={error} />

  const type = typeOf(goal)
  const isOwner = goal.user_id === user.id
  const result = analyze(goal, map)
  const pdata = goalPeriod(goal, map, period)
  const chartWeeks = Math.max(4, Math.min(53, Math.ceil(pdata.range.days / 7)))
  const chartDays = Math.min(pdata.range.days, daysBetween(new Date(goal.created_at), new Date()) + 1, 60)
  const shortPeriod = period === 'week' || period === 'month'
  const unit = goal.unit || type.defaultUnit || ''

  const entryOf = (day) => checkins.find((c) => c.day === day)
  const diary = checkins.filter((c) => c.note || entryMedia(c).length).sort((a, b) => b.day.localeCompare(a.day))
  const ch = challengeOf(goal.group_goals)

  async function write(day, value, note, photo_url, media) {
    const prev = checkins
    const old = checkins.find((c) => c.day === day)
    const rest = checkins.filter((c) => c.day !== day)
    const kept = media !== undefined ? media : old?.media || null
    setCheckins(value !== 0 || note || photo_url || kept?.length ? [...rest, { goal_id: goal.id, day, value, note, photo_url, media: kept }] : rest)
    try {
      await setCheckin(goal, day, value, note, photo_url, media)
    } catch (e) {
      setCheckins(prev)
      throw e
    }
  }

  async function changeDay(day, value) {
    const e = entryOf(day)
    if (goal.require_photo && value > 0 && !e?.photo_url) return setPending(value)
    try {
      await write(day, value, e?.note || null, e?.photo_url || null)
    } catch (err) {
      undone(err)
    }
  }

  async function evolve(newTarget, reason) {
    const prevChanges = changes
    setManual('')
    setChanges([{ id: `tmp-${Date.now()}`, goal_id: goal.id, old_target: goal.target, new_target: newTarget, reason, created_at: new Date().toISOString() }, ...(changes || [])])
    const ok = await optimistic(setGoal, goal, { ...goal, target: newTarget }, () => evolveGoal(goal, newTarget, reason))
    if (ok) getGoalChanges(goal.id).then(setChanges).catch(() => {})
    else setChanges(prevChanges)
  }

  return (
    <>
      <header className="page-head">
        <BackButton />
        <div className="grow">
          {!isOwner && (
            <Link to={`/perfil/${goal.user_id}`} className="owner">
              <Avatar profile={goal.profiles} size={22} /> {goal.profiles?.name}
            </Link>
          )}
          <h1 style={{ color: goal.color }}>
            {goal.title} {goal.is_hidden && <Lock size={18} aria-label="Meta oculta" />}
          </h1>
          <div className="meta-badges">
            <span className="muted small">
              {describeGoal(goal)}
            </span>
            <GroupBadge goal={goal} />
            {goal.require_photo && (
              <span className="badge with-icon">
                <Camera size={13} aria-hidden="true" /> exige foto
              </span>
            )}
          </div>
        </div>
        {isOwner && (
          <Link className="btn" to={`/meta/${goal.id}/editar`}>
            Editar
          </Link>
        )}
      </header>

      {error && <div className="error">{error}</div>}

      {ch && (
        <Link to={`/grupo/${goal.group_goals.group_id}`} className={`card challenge-banner ${ch.status}`}>
          <Trophy size={22} aria-hidden="true" />
          <div>
            <b>Desafio de {ch.total} dias · {challengeLabel(ch)}</b>
            {goal.group_goals.description && <p className="challenge-desc">{goal.group_goals.description}</p>}
            <div className="bar">
              <div style={{ width: `${(ch.elapsed / ch.total) * 100}%`, background: goal.color }} />
            </div>
            <div className="muted small">Ver ranking do desafio</div>
          </div>
        </Link>
      )}

      <LevelCard
        goal={goal}
        map={map}
        isOwner={isOwner}
        project={goal.project_id && ((readCache(`today-projects:${user.id}`) || []).find((p) => p.id === goal.project_id) || { id: goal.project_id, title: 'ver projeto' })}
        onLevelUp={async (next) => {
          if (await confirm({ title: 'Subir de nível?', message: `A meta passa a ser: ${type.describe({ ...goal, target: next })}.`, confirmLabel: 'Subir' })) evolve(next, 'Subiu de nível')
        }}
      />

      <section className="card">
        <PeriodPicker value={period} onChange={(p) => { setPeriod(p); setSelected(null); setPending(null) }} />
        <PeriodView
          period={period}
          data={pdata}
          color={goal.color}
          unit={unit}
          showSum={type.input === 'amount'}
          selected={selected}
          onSelect={(k) => { setSelected(k === selected ? null : k); setPending(null) }}
        />
        {!selected && <div className="muted small">{isOwner ? 'Toque num dia para editar.' : 'Toque num dia para ver detalhes.'}</div>}
        {selected && (() => {
          const e = entryOf(selected)
          const rule = canLogDay(goal, selected)
          const invalidBox = e?.invalid ? (
            <div className="invalid-box">
              <ShieldAlert size={18} aria-hidden="true" />
              <div>
                <b>Dia invalidado por {e.invalid.by}</b>
                <p>{e.invalid.reason}</p>
              </div>
              {groupAdmin && (
                <button type="button" className="icon-btn" aria-label="Desfazer invalidação" onClick={() => undoInvalid(selected)}>
                  <Undo2 size={18} />
                </button>
              )}
            </div>
          ) : groupAdmin && !isOwner && Number(e?.value) > 0 ? (
            <button type="button" className="btn invalid-btn" onClick={() => { setReason(''); setInvalidating(selected) }}>
              <Ban size={16} aria-hidden="true" /> Invalidar este dia
            </button>
          ) : null
          if (!isOwner || !rule.ok)
            return (
              <div className="day-editor col">
                <span>
                  {shortDate(selected)}: {type.input === 'amount' ? formatAmount(goal, map[selected] || 0) : dayRatio(goal, map[selected]) >= 1 ? (type.words?.[0] || 'feito') : (type.words?.[1] || 'não feito')}
                </span>
                {entryMedia(e).length > 0 && <PostMedia media={entryMedia(e)} alt={`Foto de ${shortDate(selected)}`} onOpen={setViewing} />}
                <PhotoViewer src={viewing !== null ? entryMedia(e)[viewing]?.url : null} kind={viewing !== null ? entryMedia(e)[viewing]?.kind : 'image'} alt={`Foto de ${shortDate(selected)}`} onClose={() => setViewing(null)} />
                {e?.note && <p className="entry-note">{e.note}</p>}
                {isOwner && <div className="locked-note"><Lock size={14} aria-hidden="true" /> {rule.reason}</div>}
                {invalidBox}
              </div>
            )
          return (
            <>
              <div className="day-editor">
                <span>
                  {shortDate(selected)}: {type.input === 'amount' ? formatAmount(goal, map[selected] || 0) : dayRatio(goal, map[selected]) >= 1 ? (type.words?.[0] || 'feito') : (type.words?.[1] || 'não feito')}
                </span>
                {type.input === 'amount' && <CheckinControl goal={goal} value={map[selected] || 0} day={selected} onChange={(v) => changeDay(selected, v)} onAddTo={(d, m) => changeDay(d, (map[d] || 0) + m)} />}
              </div>
              {invalidBox}
              {(e?.note || entryMedia(e).length > 0) && (
                <button type="button" className="entry-preview" onClick={() => setNoting(true)}>
                  <EntryThumb entry={e} />
                  {e?.note && <span>{e.note}</span>}
                </button>
              )}
              <button type="button" className="link-btn add-note" onClick={() => setNoting(true)}>
                <MessageSquareText size={15} aria-hidden="true" /> Anotar ou postar…
              </button>
              {(noting || pending != null) && (
                <DayEntry
                  key={`${selected}-${pending}-${saves}`}
                  goal={goal}
                  day={selected}
                  entry={e}
                  userId={user.id}
                  pendingValue={pending}
                  onCancel={() => { setNoting(false); setPending(null) }}
                  onSave={(v, note, photo, media) => {
                    const saving = write(selected, v, note, photo, media)
                    saving.catch(undone)
                    setPending(null)
                    setNoting(false)
                    setSaves((n) => n + 1)
                    return saving
                  }}
                />
              )}
            </>
          )
        })()}
      </section>

      {diary.length > 0 && (
        <section className="card">
          <h3>Diário</h3>
          <ul className="diary">
            {diary.slice(0, 20).map((c) => (
              <li key={c.day} className={c.invalid ? 'invalid' : Number(c.value) > 0 ? 'did' : 'didnt'}>
                <button type="button" className="diary-day" onClick={() => setSelected(c.day)}>
                  <b>{shortDate(c.day)}</b>
                  <span className="muted small">{c.invalid ? 'invalidado' : Number(c.value) > 0 ? (type.words?.[0] || 'fez') : (type.words?.[1] || 'não fez')}</span>
                </button>
                <div>
                  <EntryThumb entry={c} className="diary-thumb" />
                  {c.note && <p>{c.note}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Analysis result={result} unitLabel={type.period === 'week' ? 'semanas' : 'dias'} />

      <Achievements goal={goal} map={map} result={result} changes={changes} />

      {isOwner && result.suggestion && !levelInfo(goal) && (
        <section className={`card suggestion ${result.suggestion.direction}`}>
          <h3 className="with-icon">
            {result.suggestion.direction === 'up' ? <Rocket size={18} aria-hidden="true" /> : <Compass size={18} aria-hidden="true" />}
            {result.suggestion.direction === 'up' ? 'Proposta de evolução' : 'Proposta de ajuste'}
          </h3>
          <p>{result.suggestion.reason}</p>
          <p>
            Nova meta: <b>{type.describe({ ...goal, target: result.suggestion.newTarget })}</b>
          </p>
          <button className="btn primary" onClick={() => evolve(result.suggestion.newTarget, result.suggestion.reason)}>
            Aceitar proposta
          </button>
        </section>
      )}

      {!(shortPeriod && type.input === 'amount') && (
      <section className="card">
        <h3>Frequência por semana (%)</h3>
        <p className="sr-only">Porcentagem da meta cumprida em cada uma das últimas semanas.</p>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={weeklySeries(goal, map, shortPeriod ? 8 : chartWeeks)}>
            <XAxis dataKey="label" stroke="#b4bfcc" fontSize={11} />
            <YAxis domain={[0, 100]} stroke="#b4bfcc" fontSize={11} width={30} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`, 'Cumprido']} />
            <Bar isAnimationActive={!reduceMotion} dataKey="pct" fill={goal.color} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>
      )}

      {type.input === 'amount' && shortPeriod && (
        <section className="card">
          <h3>Evolução diária ({unit})</h3>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={dailySeries(goal, map, chartDays)}>
              <XAxis dataKey="label" stroke="#b4bfcc" fontSize={11} interval={chartDays > 10 ? 6 : 0} />
              <YAxis stroke="#b4bfcc" fontSize={11} width={40} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} ${unit}`, 'Registrado']} />
              <ReferenceLine y={Number(goal.target)} stroke="#b4bfcc" strokeDasharray="4 4" />
              <Line isAnimationActive={!reduceMotion} type="monotone" dataKey="value" stroke={goal.color} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </section>
      )}

      <section className="card">
        <h3>Média por dia da semana</h3>
        <ResponsiveContainer width="100%" height={150}>
          <BarChart data={result.weekdayAvg.map((w) => ({ day: w.day, pct: Math.round(w.avg * 100) }))}>
            <XAxis dataKey="day" stroke="#b4bfcc" fontSize={11} />
            <YAxis domain={[0, 100]} stroke="#b4bfcc" fontSize={11} width={30} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`, 'Média']} />
            <Bar isAnimationActive={!reduceMotion} dataKey="pct" fill={goal.color} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>

      {isOwner && type.targetLabel && (
        <section className="card">
          <h3>Ajustar a meta</h3>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (Number(manual) > 0) evolve(Number(manual), 'Ajuste manual')
            }}
          >
            <input type="number" inputMode="numeric" min="1" aria-label={`Nova ${type.targetLabel.toLowerCase()}`} placeholder={`Hoje: ${goal.target}`} value={manual} onChange={(e) => setManual(e.target.value)} />
            <button className="btn">Salvar</button>
          </form>
        </section>
      )}

      {changes.length > 0 && (
        <section className="card">
          <h3>Evolução da meta</h3>
          <ul className="changes">
            {changes.map((c) => (
              <li key={c.id}>
                <b>
                  {c.old_target} <ArrowRight size={14} aria-label="para" /> {c.new_target}
                </b>{' '}
                <span className="muted small">há {timeAgo(c.created_at)}</span>
                {c.reason && <div className="muted small">{c.reason}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <BottomSheet open={!!invalidating} onClose={() => setInvalidating(null)} title="Invalidar dia">
        <form className="sheet-stack" onSubmit={submitInvalid}>
          <p className="muted sheet-text">
            {invalidating && shortDate(invalidating)} deixa de contar para {goal.profiles?.name?.split(' ')[0] || 'a pessoa'} no ranking e nas estatísticas. A pessoa vê a justificativa.
          </p>
          <label className="field">
            Justificativa
            <textarea rows={3} maxLength={300} required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: a foto é de outro dia" />
          </label>
          <button className="btn big danger-solid" disabled={reason.trim().length < 3}>
            Invalidar
          </button>
        </form>
      </BottomSheet>
    </>
  )
}
