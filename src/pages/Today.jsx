import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { quiet, usePersisted } from '../lib/usePersisted'
import { useOutbox } from '../lib/useOutbox'
import { useLive } from '../lib/live'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { getCheckins, getGoals, getProjects, setCheckin } from '../lib/api'
import { addDays, fromKey, shortDate, startOfWeek, toKey, today, WEEKDAYS } from '../lib/dates'
import { getTodayRight } from '../lib/theme'
import { levelInfo, levelReady } from '../lib/levels'
import { dayRatio, typeOf } from '../lib/goalTypes'
import OverallCard from '../components/OverallCard'
import PendingGroupGoals from '../components/PendingGroupGoals'
import GroupBadge from '../components/GroupBadge'
import CheckinControl from '../components/CheckinControl'
import GoalProgress from '../components/GoalProgress'
import Skeleton from '../components/Skeleton'
import Streak from '../components/Streak'
import { ArrowUpDown, Camera, CalendarDays, ChevronDown, ChevronsUp, ChevronUp, FolderKanban, Lock, MessageSquareText, Repeat, ShieldAlert, Trophy } from 'lucide-react'
import BottomSheet from '../components/BottomSheet'
import ProjectCard from '../components/ProjectCard'
import DayEntry, { entryMedia } from '../components/DayEntry'
import EntryThumb from '../components/EntryThumb'
import DatePickerSheet from '../components/DatePickerSheet'
import { overallMap } from '../lib/analysis'
import { canLogDay, challengeLabel, challengeOf } from '../lib/rules'
import { analyze } from '../lib/analysis'
import { isSlipMode } from '../lib/avoid'
import { undone } from '../lib/notice'
import Fab from '../components/Fab'
import MarkTodaySheet from '../components/MarkTodaySheet'
import { describeGoal, scheduledOn, sortGoals } from '../lib/schedule'

function weekCount(goal, map, day) {
  const ws = startOfWeek(day)
  let n = 0
  for (let i = 0; i < 7; i++) if (dayRatio(goal, map[toKey(addDays(ws, i))]) >= 1) n++
  return n
}

export default function Today() {
  const { user, profile } = useAuth()
  const [goals, setGoals] = usePersisted(`today-goals:${user.id}`, null)
  const [checkins, setCheckins] = usePersisted(`today-checkins:${user.id}`, [])
  const [error, setError] = useState('')
  const [dayKey, setDayKey] = useState(toKey(today()))
  const [editing, setEditing] = useState(null)
  const [openOff, setOpenOff] = useState([])
  const [picking, setPicking] = useState(false)
  const [creating, setCreating] = useState(false)
  const [projects, setProjects] = usePersisted(`today-projects:${user.id}`, [])
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const marking = params.get('marcar') === '1'
  const todayKey = toKey(today())
  const todayRight = getTodayRight()
  const strip = useRef(null)

  useLayoutEffect(() => {
    if (todayRight && strip.current) strip.current.scrollLeft = strip.current.scrollWidth
  }, [todayRight, !!goals])

  const load = () =>
    Promise.all([getGoals(user.id), getCheckins({ userId: user.id })]).then(([g, c]) => {
      setGoals(g)
      setCheckins(c)
    })

  useOutbox(() => load().catch(() => {}))
  useLive(user.id, () => load().catch(() => {}))

  useEffect(() => {
    load().catch(quiet(setError, !!goals))
    getProjects(user.id).then(setProjects).catch(() => {})
  }, [user.id])

  function mapFor(goalId) {
    const m = {}
    for (const c of checkins) if (c.goal_id === goalId) m[c.day] = Number(c.value)
    return m
  }

  function entryOf(goalId) {
    return checkins.find((c) => c.goal_id === goalId && c.day === dayKey)
  }

  async function write(goal, value, note, photo_url, day = dayKey, media) {
    const prev = checkins
    const old = checkins.find((c) => c.goal_id === goal.id && c.day === day)
    const rest = checkins.filter((c) => c !== old)
    const kept = media !== undefined ? media : old?.media || null
    const keep = value !== 0 || note || photo_url || kept?.length
    setCheckins(keep ? [...rest, { goal_id: goal.id, day, value, note, photo_url, media: kept }] : rest)
    try {
      await setCheckin(goal, day, value, note, photo_url, media)
    } catch (e) {
      setCheckins(prev)
      throw e
    }
  }

  async function change(goal, value) {
    const entry = entryOf(goal.id)
    if (goal.require_photo && value > 0 && !entry?.photo_url) return setEditing({ id: goal.id, pendingValue: value })
    try {
      await write(goal, value, entry?.note || null, entry?.photo_url || null)
    } catch (e) {
      undone(e)
    }
  }

  function addTime(goal, day, minutes) {
    if (day === dayKey) return change(goal, (Number(entryOf(goal.id)?.value) || 0) + minutes)
    const e = checkins.find((c) => c.goal_id === goal.id && c.day === day)
    write(goal, (Number(e?.value) || 0) + minutes, e?.note || null, e?.photo_url || null, day).catch(undone)
  }

  if (!goals) return <Skeleton error={error} />

  const d = today()
  const sel = fromKey(dayKey)
  const isToday = dayKey === todayKey
  const dayName = isToday ? 'hoje' : dayKey === toKey(addDays(d, -1)) ? 'ontem' : shortDate(dayKey)
  const first = (profile?.name || '').split(' ')[0]
  const offChallenges = goals.filter((g) => {
    const c = challengeOf(g.group_goals)
    return c && c.status !== 'active'
  })
  const all = sortGoals(goals)
    .filter((g) => !offChallenges.includes(g))
    .map((g) => {
      const map = mapFor(g.id)
      const r = analyze(g, map)
      const doneDay = dayRatio(g, map[dayKey]) >= 1
      const weekMet = typeOf(g).period === 'week' && weekCount(g, map, sel) >= g.target
      return { g, map, r, done: doneDay || weekMet, rule: canLogDay(g, dayKey), entry: entryOf(g.id), ch: challengeOf(g.group_goals), off: !scheduledOn(g, dayKey) }
    })
  const results = all.filter((x) => !x.off)
  const offDay = all.filter((x) => x.off)
  const days = Array.from({ length: 6 }, (_, i) => addDays(d, -i))
  const other = (
    <button type="button" className={`dp-day dp-other${days.every((x) => toKey(x) !== dayKey) ? ' on' : ''}`} onClick={() => setPicking(true)}>
      <CalendarDays size={18} aria-hidden="true" />
      <span>Outro</span>
    </button>
  )
  const doneCount = results.filter((x) => x.done).length
  const allDone = results.length > 0 && doneCount === results.length

  return (
    <>
      <header className="page-head">
        <div>
          <div className="muted small">
            {WEEKDAYS[d.getDay()]}, {d.getDate()}/{d.getMonth() + 1}
          </div>
          <h1>Olá{first ? `, ${first}` : ''}</h1>
        </div>
        {goals.length > 1 && (
          <Link className="icon-btn organize-btn" to="/organizar" aria-label="Organizar metas" title="Organizar metas">
            <ArrowUpDown size={20} aria-hidden="true" />
          </Link>
        )}
      </header>
      <MarkTodaySheet open={marking} onClose={() => setParams({}, { replace: true })} items={[...results, ...offDay].filter((x) => x.rule.ok)} dayKey={dayKey} onChange={change} onAddTo={addTime} />
      <Fab label="Criar meta ou projeto" onClick={() => setCreating(true)} />
      <BottomSheet open={creating} onClose={() => setCreating(false)} title="O que você quer criar?">
        <div className="create-options">
          <button type="button" className="create-option" onClick={() => navigate('/meta/nova')}>
            <Repeat size={22} aria-hidden="true" />
            <span>
              <b>Meta</b>
              <small>Hábito que se repete: todo dia, x por semana, água, evitar algo</small>
            </span>
          </button>
          <button type="button" className="create-option" onClick={() => navigate('/projeto/novo')}>
            <FolderKanban size={22} aria-hidden="true" />
            <span>
              <b>Projeto</b>
              <small>Objetivo grande, feito de metas que sobem de nível</small>
            </span>
          </button>
        </div>
      </BottomSheet>

      {error && <div className="error">{error}</div>}

      <div className="day-picker" role="group" aria-label="Escolher o dia do registro" ref={strip}>
        {todayRight && other}
        {(todayRight ? [...days].reverse() : days).map((x) => {
          const k = toKey(x)
          const label = k === todayKey ? 'Hoje' : k === toKey(addDays(d, -1)) ? 'Ontem' : WEEKDAYS[x.getDay()]
          return (
            <button key={k} type="button" className={`dp-day${dayKey === k ? ' on' : ''}`} aria-pressed={dayKey === k} onClick={() => { setDayKey(k); setEditing(null) }}>
              <span>{label}</span>
              <b>{x.getDate()}</b>
            </button>
          )
        })}
        {!todayRight && other}
      </div>
      <DatePickerSheet
        open={picking}
        onClose={() => setPicking(false)}
        value={dayKey}
        ratioMap={overallMap(goals, checkins)}
        onPick={(k) => {
          setDayKey(k)
          setEditing(null)
        }}
      />
      {!isToday && (
        <div className="backfill-note">
          <span>
            Registrando <b>{WEEKDAYS[sel.getDay()].toLowerCase()}, {shortDate(dayKey)}</b>
          </span>
          <button type="button" className="link-btn" onClick={() => setDayKey(todayKey)}>
            Ir para hoje
          </button>
        </div>
      )}

      {results.length > 0 && (
        <section className={`card today-summary${allDone ? ' all-done' : ''}`} aria-live="polite">
          <div className="ring" style={{ '--p': (doneCount / results.length) * 100 }} role="img" aria-label={`${doneCount} de ${results.length} metas cumpridas ${dayName}`}>
            <span>
              {doneCount}/{results.length}
            </span>
          </div>
          <div>
            <div className="summary-title">{allDone ? 'Dia completo!' : `Metas de ${dayName}`}</div>
            <div className="muted small">
              {allDone ? (isToday ? 'Você cumpriu tudo. Bora manter a sequência amanhã.' : 'Esse dia ficou fechado.') : `Faltam ${results.length - doneCount} para fechar o dia.`}
            </div>
          </div>
        </section>
      )}

      {goals.length === 0 && (
        <div className="card empty">
          <p>Você ainda não tem metas.</p>
          <Link className="btn primary" to="/meta/nova">
            Criar minha primeira meta
          </Link>
        </div>
      )}

      {[...results, ...offDay].map(({ g, map, r, done, rule, entry, ch, off }, i) => {
        const value = isSlipMode(g) ? map[dayKey] : map[dayKey] || 0
        const isEditing = editing?.id === g.id
        const control = rule.ok && <CheckinControl goal={g} value={value} day={dayKey} onChange={(v) => change(g, v)} onAddTo={(d, m) => addTime(g, d, m)} />
        return (
          <div key={g.id} className="goal-slot">
          {off && i === results.length && <h3 className="section-title off-day-title">Não é dia {isToday ? 'hoje' : 'neste dia'}</h3>}
          {off && !openOff.includes(g.id) && !isEditing ? (
            <button type="button" className="card goal-card off-day off-mini" style={{ borderLeftColor: g.color }} aria-expanded="false" onClick={() => setOpenOff((l) => [...l, g.id])}>
              <span className="goal-name">{g.title}</span>
              <ChevronDown size={18} aria-hidden="true" />
            </button>
          ) : (
          <section className={`card goal-card${done ? ' is-done' : ''}${off ? ' off-day' : ''}`} style={{ borderLeftColor: g.color }}>
            <div className="goal-head">
              <Link to={`/meta/${g.id}`} className="goal-title">
                <span className="goal-name">
                  {g.title} {g.is_hidden && <Lock size={14} aria-label="Meta oculta" />}
                  {g.require_photo && <Camera size={14} aria-label="Exige foto" />}
                </span>
                <span className="meta-badges">
                  <span className="muted small">{describeGoal(g)}</span>
                  <Streak value={r.streak.current} unit={typeOf(g).period === 'week' ? 'semanas' : 'dias'} />
                  {levelInfo(g) && (
                    <span className={`badge level${levelReady(g, map) ? ' ready' : ''}`} title={levelReady(g, map) ? 'Pronto para subir de nível' : undefined}>
                      Nível {levelInfo(g).index + 1}/{levelInfo(g).total}
                      {levelReady(g, map) && <ChevronsUp size={12} aria-label="pronto para subir" />}
                    </span>
                  )}
                </span>
              </Link>
              {typeOf(g).input === 'toggle' && control}
              {off && (
                <button type="button" className="icon-btn off-collapse" aria-label="Recolher meta" aria-expanded="true" onClick={() => setOpenOff((l) => l.filter((x) => x !== g.id))}>
                  <ChevronUp size={18} aria-hidden="true" />
                </button>
              )}
            </div>
            {(g.group_goals || ch) && (
              <div className="group-line">
                <GroupBadge goal={g} />
                {ch && <span className="badge challenge active">{challengeLabel(ch)}</span>}
              </div>
            )}
            <GoalProgress goal={g} map={map} day={dayKey} />
            {typeOf(g).input === 'amount' && control}
            {!rule.ok && <div className="locked-note"><Lock size={14} aria-hidden="true" /> {rule.reason}</div>}
            {entry?.invalid && (
              <div className="invalid-box">
                <ShieldAlert size={18} aria-hidden="true" />
                <div>
                  <b>Invalidado por {entry.invalid.by}</b>
                  <p>{entry.invalid.reason}</p>
                </div>
              </div>
            )}
            {!isEditing && (entry?.note || entryMedia(entry).length > 0) && (
              <button type="button" className="entry-preview" onClick={() => rule.ok && setEditing({ id: g.id })}>
                <EntryThumb entry={entry} />
                {entry.note && <span>{entry.note}</span>}
              </button>
            )}
            {rule.ok && !isEditing && !entry?.note && (
              <button type="button" className="link-btn add-note" onClick={() => setEditing({ id: g.id })}>
                <MessageSquareText size={15} aria-hidden="true" /> {value > 0 ? 'Anotar ou postar…' : 'Anotar'}
              </button>
            )}
            {isEditing && (
              <DayEntry
                key={`${g.id}-${dayKey}`}
                goal={g}
                day={dayKey}
                entry={entry}
                userId={user.id}
                pendingValue={editing.pendingValue}
                onCancel={() => setEditing(null)}
                onSave={(v, note, photo, media) => {
                  const saving = write(g, v, note, photo, dayKey, media)
                  saving.catch(undone)
                  setEditing(null)
                  return saving
                }}
              />
            )}
          </section>
          )}
          </div>
        )
      })}

      {projects.some((p) => !p.done_at) && (
        <>
          <h3 className="section-title">Projetos</h3>
          {projects.filter((p) => !p.done_at).map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </>
      )}

      <PendingGroupGoals
        userId={user.id}
        onAccepted={(goal, gg) =>
          setGoals((list) => [...list, { ...goal, group_goals: { id: gg.id, group_id: gg.group_id, starts_on: gg.starts_on, ends_on: gg.ends_on, groups: gg.groups } }])
        }
      />

      <OverallCard title="Sua frequência" goals={goals} checkins={checkins} />

      {offChallenges.length > 0 && (
        <>
          <h3 className="section-title">Outros desafios</h3>
          {offChallenges.map((g) => {
            const c = challengeOf(g.group_goals)
            return (
              <Link key={g.id} to={`/grupo/${g.group_goals.group_id}`} className="card challenge-row" style={{ borderLeftColor: g.color }}>
                <Trophy size={18} aria-hidden="true" />
                <div>
                  <b>{g.title}</b>
                  <div className="muted small">
                    {challengeLabel(c)} · {g.group_goals.groups?.name}
                  </div>
                </div>
              </Link>
            )
          })}
        </>
      )}
    </>
  )
}
