import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Ban, Camera, Check, ImagePlus, Copy, Crown, MoreHorizontal, Pencil, Share2, X, Plus, Shield, ShieldOff, Trophy, UserMinus, UserPlus } from 'lucide-react'
import { useAuth } from '../auth'
import { acceptGroupGoal, uploadCanvas, banMember, getBans, getCheckinsForGoals, getGoalsOfUsers, getGroup, getGroupGoals, leaveGroup, removeMember, setMemberRole, unbanMember, updateGroup } from '../lib/api'
import { checkinMap } from '../lib/analysis'
import { typeOf } from '../lib/goalTypes'
import { goalPeriod, rangeStats, ratioMapOf } from '../lib/periods'
import { challengeLabel, challengeOf } from '../lib/rules'
import { shortDate, today } from '../lib/dates'
import { useConfirm } from '../components/Confirm'
import { DEMO } from '../lib/supabase'
import Avatar from '../components/Avatar'
import PeriodPicker from '../components/PeriodPicker'
import BottomSheet from '../components/BottomSheet'
import BackButton from '../components/BackButton'
import Skeleton from '../components/Skeleton'
import ImageCropper from '../components/ImageCropper'

function scoreOf(goal, checkins, period) {
  const map = checkinMap(checkins.filter((c) => c.goal_id === goal.id))
  return goalPeriod(goal, map, period).cur
}

function challengeScore(goal, checkins, ch) {
  const map = checkinMap(checkins.filter((c) => c.goal_id === goal.id))
  const end = ch.end < today() ? ch.end : today()
  const weekly = typeOf(goal).period === 'week' ? Number(goal.target) : null
  return rangeStats(ratioMapOf(goal, map), { start: ch.start, end }, weekly, map)
}

function Ranking({ rows, label }) {
  return (
    <ol className="ranking">
      {rows.map((r, i) => (
        <li key={r.profile.id}>
          <Link to={r.href || `/perfil/${r.profile.id}`} className="owner">
            <span className="pos">{i + 1}</span>
            <Avatar profile={r.profile} size={34} />
            <div>
              <b>{r.profile.name}</b>
              <div className="muted small">{label(r)}</div>
            </div>
          </Link>
          <div className={`rank-score${i === 0 && r.score ? ' first' : ''}`}>
            {i === 0 && r.score ? <Trophy size={16} aria-label="Primeiro lugar" /> : null}
            {r.score == null ? '–' : `${Math.round(r.score * 100)}%`}
          </div>
        </li>
      ))}
    </ol>
  )
}

export default function GroupDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const [data, setData] = useState(null)
  const [period, setPeriod] = useState('week')
  const [copied, setCopied] = useState(false)
  const [coverBusy, setCoverBusy] = useState(false)
  const [coverFile, setCoverFile] = useState(null)
  const [renaming, setRenaming] = useState(false)
  const [managing, setManaging] = useState(null)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const group = await getGroup(id)
    const goals = await getGoalsOfUsers(group.members.map((m) => m.id))
    const { groupGoals, goals: participations } = await getGroupGoals(id)
    const ids = [...new Set([...goals, ...participations].map((g) => g.id))]
    const checkins = await getCheckinsForGoals(ids, 120)
    const me = group.members.find((m) => m.id === user.id)
    const admin = group.owner_id === user.id || me?.role === 'admin'
    const bans = admin ? await getBans(id).catch(() => []) : []
    setData({ group, goals, groupGoals, participations, checkins, admin, bans })
  }

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [id])

  if (!data) return <Skeleton error={error} />
  const { group, goals, groupGoals, participations, checkins, admin, bans } = data
  const challenges = groupGoals.filter((g) => g.ends_on)
  const regular = groupGoals.filter((g) => !g.ends_on)

  const ranking = group.members
    .map((m) => {
      const pool = group.ranking_all_goals === false ? participations : goals
      const mine = pool.filter((g) => g.user_id === m.id)
      const score = mine.length ? mine.reduce((s, g) => s + scoreOf(g, checkins, period).pct, 0) / mine.length : null
      return { profile: m, goals: mine.length, score }
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))

  const inviteLink = DEMO
    ? `${window.location.href.split('#')[0]}#/convite/${group.invite_code}`
    : `${window.location.origin}/convite/${group.invite_code}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: group.name, text: `Entra no meu grupo de metas "${group.name}"!`, url: inviteLink })
        return
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  async function join(gg) {
    try {
      await acceptGroupGoal(gg, user.id)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function act(fn, confirmText) {
    if (confirmText && !(await confirm(confirmText))) return
    try {
      await fn()
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function leave() {
    let message = 'Suas metas do grupo continuam com você. Para voltar, precisa de um novo convite.'
    if (group.owner_id === user.id) {
      const heir = group.members
        .filter((m) => m.id !== user.id)
        .sort((a, b) => (b.role === 'admin') - (a.role === 'admin'))[0]
      message = heir ? `Você criou este grupo. Ao sair, ${heir.name} vira o dono.` : 'Você é o único membro. Ao sair, o grupo é apagado.'
    }
    if (!(await confirm({ title: 'Sair do grupo?', message, confirmLabel: 'Sair', danger: true }))) return
    try {
      await leaveGroup(group.id)
      navigate('/grupos', { replace: true })
    } catch (e) {
      setError(e.message)
    }
  }

  function changeCover(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) setCoverFile(f)
  }

  async function saveCover(canvas) {
    setCoverBusy(true)
    await act(async () => updateGroup(group.id, { cover_url: await uploadCanvas(user.id, canvas, 'capa') }))
    setCoverBusy(false)
    setCoverFile(null)
  }

  const coverInput = admin && <input type="file" accept="image/*" className="sr-only" disabled={coverBusy} onChange={changeCover} aria-label="Trocar foto de capa do grupo" />

  return (
    <>
      <ImageCropper file={coverFile} aspect={16 / 9} title="Capa do grupo" onCancel={() => setCoverFile(null)} onDone={saveCover} />
      <header className="page-head">
        <BackButton to="/grupos" />
        <div className="grow">
          {renaming ? (
            <form
              className="rename-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (newName.trim()) act(() => updateGroup(group.id, { name: newName.trim() })).then(() => setRenaming(false))
              }}
            >
              <input autoFocus aria-label="Nome do grupo" maxLength={40} value={newName} onChange={(e) => setNewName(e.target.value)} />
              <button className="icon-btn" aria-label="Salvar nome">
                <Check size={20} />
              </button>
              <button type="button" className="icon-btn" aria-label="Cancelar" onClick={() => setRenaming(false)}>
                <X size={20} />
              </button>
            </form>
          ) : (
            <h1 className="group-title">
              {group.name}
              {admin && (
                <button className="icon-btn" aria-label="Renomear grupo" onClick={() => { setNewName(group.name); setRenaming(true) }}>
                  <Pencil size={16} />
                </button>
              )}
            </h1>
          )}
          <div className="muted small">{group.members.length} membros</div>
        </div>
        {!renaming && (
          <button className="btn primary icon-only" aria-label="Convidar amigos" onClick={share}>
            {copied ? <Check size={22} aria-hidden="true" /> : <UserPlus size={22} aria-hidden="true" />}
          </button>
        )}
      </header>
      {group.cover_url ? (
        <div className={`group-cover${coverBusy ? ' busy' : ''}`}>
          <img src={group.cover_url} alt={`Capa do grupo ${group.name}`} />
          {admin && (
            <label className="cover-edit" title="Trocar capa">
              <Camera size={18} aria-hidden="true" />
              {coverInput}
            </label>
          )}
        </div>
      ) : (
        admin && (
          <label className={`cover-add${coverBusy ? ' busy' : ''}`}>
            <ImagePlus size={18} aria-hidden="true" /> {coverBusy ? 'Enviando…' : 'Pôr foto de capa'}
            {coverInput}
          </label>
        )
      )}
      {error && <div className="error">{error}</div>}

      <div className="section-row">
        <h3 className="section-title">Desafios</h3>
        <Link className="btn" to={`/grupo/${group.id}/nova-meta?desafio=1`}>
          <Trophy size={18} aria-hidden="true" /> Desafiar
        </Link>
      </div>
      {challenges.length === 0 && (
        <div className="card empty muted">Nenhum desafio ainda. Lance um de 7 dias e veja quem aguenta até o fim.</div>
      )}
      {challenges
        .map((gg) => ({ gg, ch: challengeOf(gg) }))
        .sort((a, b) => ['active', 'upcoming', 'ended'].indexOf(a.ch.status) - ['active', 'upcoming', 'ended'].indexOf(b.ch.status))
        .map(({ gg, ch }) => {
          const parts = participations.filter((g) => g.group_goal_id === gg.id)
          const mine = parts.find((g) => g.user_id === user.id)
          const rows = parts
            .map((g) => {
              const st = ch.status === 'upcoming' ? null : challengeScore(g, checkins, ch)
              return { profile: g.profiles, score: st ? st.pct : null, done: st?.done || 0, expected: st?.expected || 0, href: `/meta/${g.id}` }
            })
            .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.done - a.done)
          const winner = ch.status === 'ended' && rows[0]?.done > 0 ? rows[0] : null
          const startKey = gg.starts_on
          const photos = checkins
            .filter((c) => c.photo_url && parts.some((p) => p.id === c.goal_id) && c.day >= startKey && c.day <= gg.ends_on)
            .sort((a, b) => b.day.localeCompare(a.day))
            .slice(0, 8)
          const creator = group.members.find((m) => m.id === gg.created_by)
          return (
            <section key={gg.id} className={`card group-goal challenge-card ${ch.status}`} style={{ borderTopColor: gg.color }}>
              <div className="group-goal-head">
                <div>
                  <div className="goal-name">
                    <Trophy size={18} aria-hidden="true" /> {gg.title}
                  </div>
                  <div className="meta-badges">
                    <span className={`badge challenge ${ch.status}`}>{challengeLabel(ch)}</span>
                    {gg.require_photo && (
                      <span className="badge with-icon">
                        <Camera size={13} aria-hidden="true" /> com foto
                      </span>
                    )}
                  </div>
                  <div className="muted small">
                    {typeOf(gg).describe(gg)} · {shortDate(gg.starts_on)} a {shortDate(gg.ends_on)} · por {creator?.name || 'alguém'}
                  </div>
                </div>
                {mine ? (
                  <Link className="btn" to={`/meta/${mine.id}`}>
                    Minha meta
                  </Link>
                ) : ch.status !== 'ended' ? (
                  <button className="btn primary" onClick={() => join(gg)}>
                    Entrar
                  </button>
                ) : null}
              </div>
              <div className="ch-time" aria-label={`Dia ${ch.elapsed} de ${ch.total}`}>
                <div className="bar">
                  <div style={{ width: `${(ch.elapsed / ch.total) * 100}%`, background: gg.color }} />
                </div>
                <span className="muted small">
                  dia {ch.elapsed}/{ch.total}
                </span>
              </div>
              {winner && (
                <div className="winner">
                  <Crown size={20} aria-hidden="true" />
                  <Avatar profile={winner.profile} size={30} />
                  <div>
                    <b>{winner.profile.name} venceu!</b>
                    <div className="muted small">
                      {winner.done} de {winner.expected} dias cumpridos
                    </div>
                  </div>
                </div>
              )}
              {photos.length > 0 && (
                <div className="photo-wall" aria-label="Fotos do desafio">
                  {photos.map((c) => {
                    const who = parts.find((p) => p.id === c.goal_id)?.profiles
                    return (
                      <figure key={`${c.goal_id}-${c.day}`}>
                        <img src={c.photo_url} alt={`Foto de ${who?.name} em ${shortDate(c.day)}`} loading="lazy" />
                        <figcaption>{who?.name?.split(' ')[0]} · {shortDate(c.day)}</figcaption>
                      </figure>
                    )
                  })}
                </div>
              )}
              {rows.length > 0 && <Ranking rows={rows} label={(r) => (r.score == null ? 'ainda não começou' : `${r.done} de ${r.expected} ${r.expected === 1 ? 'dia' : 'dias'}`)} />}
            </section>
          )
        })}

      <div className="section-row">
        <h3 className="section-title">Metas do grupo</h3>
        <Link className="btn" to={`/grupo/${group.id}/nova-meta`}>
          <Plus size={18} aria-hidden="true" /> Nova
        </Link>
      </div>
      {regular.length === 0 && (
        <div className="card empty muted">Nenhuma meta do grupo ainda. Crie uma e todos podem aceitar.</div>
      )}
      {regular.map((gg) => {
        const parts = participations.filter((g) => g.group_goal_id === gg.id)
        const mine = parts.find((g) => g.user_id === user.id)
        const rows = parts
          .map((g) => {
            const st = scoreOf(g, checkins, period)
            return { profile: g.profiles, score: st.pct, done: st.done, expected: st.expected, href: `/meta/${g.id}` }
          })
          .sort((a, b) => b.score - a.score)
        const creator = group.members.find((m) => m.id === gg.created_by)
        return (
          <section key={gg.id} className="card group-goal" style={{ borderTopColor: gg.color }}>
            <div className="group-goal-head">
              <div>
                <div className="goal-name">{gg.title}</div>
                <div className="muted small">
                  {typeOf(gg).describe(gg)} · proposta por {creator?.name || 'alguém'} · {parts.length}{' '}
                  {parts.length === 1 ? 'participante' : 'participantes'}
                </div>
              </div>
              {mine ? (
                <Link className="btn" to={`/meta/${mine.id}`}>
                  Minha meta
                </Link>
              ) : (
                <button className="btn primary" onClick={() => join(gg)}>
                  Participar
                </button>
              )}
            </div>
            {rows.length > 0 && <Ranking rows={rows} label={(r) => `${r.done} de ${r.expected} ${r.expected === 1 ? "dia" : "dias"}`} />}
          </section>
        )
      })}

      <div className="section-row">
        <h3 className="section-title">Ranking geral</h3>
      </div>
      <section className="card">
        <PeriodPicker value={period} onChange={setPeriod} options={['week', 'month', 'quarter']} />
        <Ranking rows={ranking} label={(r) => `${r.goals} ${r.goals === 1 ? 'meta' : 'metas'}`} />
      </section>

      <h3 className="section-title">Membros</h3>
      <section className="card">
        <ul className="members">
          {group.members.map((m) => {
            const owner = m.id === group.owner_id
            const isAdm = owner || m.role === 'admin'
            const canManage = admin && !owner && m.id !== user.id
            return (
              <li key={m.id}>
                <Link to={`/perfil/${m.id}`} className="owner">
                  <Avatar profile={m} size={34} />
                  <div>
                    <b>{m.name}</b>
                    <div className="muted small">{owner ? 'criador' : isAdm ? 'administrador' : 'membro'}</div>
                  </div>
                </Link>
                {isAdm && <Shield size={16} className="adm-icon" aria-label="Administrador" />}
                {canManage && (
                  <button className="icon-btn" aria-label={`Gerenciar ${m.name}`} onClick={() => setManaging(m)}>
                    <MoreHorizontal size={20} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      {admin && (
        <>
          <h3 className="section-title">Regras do grupo</h3>
          <section className="card">
            <div className="rule">
              <div className="label" id="rule-days">Dias que valem nas metas do grupo</div>
              <div className="chip-grid three" role="group" aria-labelledby="rule-days">
                {[
                  { key: 'any', label: 'Qualquer dia', fields: { allow_backfill: true, allow_yesterday: true } },
                  { key: 'yesterday', label: 'Hoje e ontem', fields: { allow_backfill: false, allow_yesterday: true } },
                  { key: 'today', label: 'Só hoje', fields: { allow_backfill: false, allow_yesterday: false } },
                ].map((o) => {
                  const cur = group.allow_backfill !== false ? 'any' : group.allow_yesterday !== false ? 'yesterday' : 'today'
                  return (
                    <button key={o.key} type="button" className={cur === o.key ? 'on' : ''} aria-pressed={cur === o.key} onClick={() => cur !== o.key && act(() => updateGroup(group.id, o.fields))}>
                      {o.label}
                    </button>
                  )
                })}
              </div>
            </div>
            <label className="switch">
              <span>
                Ranking com metas pessoais
                <small className="muted">
                  {group.ranking_all_goals !== false ? 'Conta as metas visíveis de cada um, não só as do grupo.' : 'Conta só as metas e desafios do grupo.'}
                </small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={group.ranking_all_goals !== false}
                onChange={(e) => act(() => updateGroup(group.id, { ranking_all_goals: e.target.checked }))}
              />
            </label>
          </section>
          {bans.length > 0 && (
            <>
              <h3 className="section-title">Banidos</h3>
              <section className="card">
                <ul className="members">
                  {bans.map((b) => (
                    <li key={b.user_id}>
                      <div className="owner">
                        <Avatar profile={{ name: b.name, avatar_url: b.avatar_url }} size={34} />
                        <b>{b.name}</b>
                      </div>
                      <button className="btn" onClick={() => act(() => unbanMember(group.id, b.user_id), { title: `Desbanir ${b.name}?`, message: 'A pessoa volta a poder entrar pelo convite.', confirmLabel: 'Desbanir' })}>
                        Desbanir
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </>
      )}

      <section className="card invite-box">
        <h3>Chame a galera</h3>
        <p className="muted small">Quem abrir o link cai direto na tela de entrar no grupo.</p>
        <div className="invite-link">
          <span>{inviteLink.replace(/^https?:\/\//, '')}</span>
          <button className="btn" onClick={copy}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>
        <div className="row">
          <button className="btn primary" onClick={share}>
            <Share2 size={16} aria-hidden="true" /> Compartilhar
          </button>
          <span className="muted small invite-code">
            código <b>{group.invite_code}</b>
          </span>
        </div>
      </section>

      <button className="btn danger" onClick={leave}>
        Sair do grupo
      </button>
      <BottomSheet open={!!managing} onClose={() => setManaging(null)} title={managing?.name || ''}>
        {managing && (
          <div className="sheet-actions">
            {managing.role === 'admin' ? (
              <button className="sheet-action" onClick={() => { setManaging(null); act(() => setMemberRole(group.id, managing.id, 'member')) }}>
                <ShieldOff size={20} aria-hidden="true" />
                <span>
                  Tirar de administrador
                  <small>Volta a ser membro comum</small>
                </span>
              </button>
            ) : (
              <button className="sheet-action" onClick={() => { setManaging(null); act(() => setMemberRole(group.id, managing.id, 'admin')) }}>
                <Shield size={20} aria-hidden="true" />
                <span>
                  Tornar administrador
                  <small>Pode gerenciar membros e regras</small>
                </span>
              </button>
            )}
            <button
              className="sheet-action"
              onClick={() => {
                const m = managing
                setManaging(null)
                act(() => removeMember(group.id, m.id), { title: `Expulsar ${m.name}?`, message: 'A pessoa sai do grupo, mas pode voltar pelo convite.', confirmLabel: 'Expulsar', danger: true })
              }}
            >
              <UserMinus size={20} aria-hidden="true" />
              <span>
                Expulsar
                <small>Pode voltar pelo convite</small>
              </span>
            </button>
            <button
              className="sheet-action danger"
              onClick={() => {
                const m = managing
                setManaging(null)
                act(() => banMember(group.id, m.id, user.id), { title: `Banir ${m.name}?`, message: 'A pessoa sai e não consegue entrar de novo, nem com o convite. Dá para desbanir depois.', confirmLabel: 'Banir', danger: true })
              }}
            >
              <Ban size={20} aria-hidden="true" />
              <span>
                Banir
                <small>Sai e não consegue voltar</small>
              </span>
            </button>
          </div>
        )}
      </BottomSheet>
    </>
  )
}
