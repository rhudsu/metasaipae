import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import BackButton from '../components/BackButton'
import { useConfirm } from '../components/Confirm'
import { updateProfile } from '../lib/api'
import { fail, notify, undone } from '../lib/notice'
import { prefsOf } from '../lib/prefs'
import { enablePush, pushState, testPush } from '../lib/push'
import { ACCENTS, THEMES, getAccent, getCustomColors, getTheme, getTodayRight, resolvedTheme, setAccent, setCustomColors, setTheme, setTodayRight } from '../lib/theme'
import { ALICE_COLORS, CUSTOM_DEFAULT, CUSTOM_SLOTS } from '../lib/palette'
import { MAX_LIMIT, enforceLimit, formatBytes, freeSpace, getLimit, measure, minLimit, setLimit } from '../lib/storage'

const MB = 1024 * 1024

const PARTS = [
  { key: 'goals', label: 'Metas e registros', color: 'var(--success)' },
  { key: 'pending', label: 'Fotos esperando envio', color: '#eab308' },
  { key: 'other', label: 'Feed, grupos e perfis', color: '#3b82f6' },
  { key: 'images', label: 'Fotos salvas', color: 'var(--primary)' },
]

const PRIVACY = [
  { key: 'discoverable', label: 'Aparecer na busca de pessoas', hint: 'Desligado, só te acha quem tem o link de um grupo seu.' },
  { key: 'allow_comments', label: 'Permitir comentários nos meus posts', hint: 'Desligado, ninguém comenta e os comentários antigos continuam.' },
  { key: 'hide_new', label: 'Novas metas e projetos começam ocultos', hint: 'Ocultos não aparecem para amigos nem grupos.' },
]

const SHARING = [
  { key: 'share_checkins', label: '"Postar no feed" ligado ao registrar uma meta', hint: 'Você ainda pode mudar em cada registro.' },
  { key: 'share_photo', label: 'Incluir a foto do registro no post', hint: 'Desligado, o post vai só com o texto.' },
  { key: 'post_projects', label: 'Postar quando eu concluir um projeto' },
]

const PUSH_TEXT = {
  granted: 'Ativadas neste aparelho',
  on: 'Ativadas neste aparelho',
  off: 'Desativadas neste aparelho',
  blocked: 'Bloqueadas. Libere nas configurações do aparelho.',
  install: 'No iPhone, adicione o app à tela de início para ativar.',
  unsupported: 'Este navegador não mostra notificações.',
}

export default function Settings() {
  const { user, profile, patchProfile, signOut } = useAuth()
  const confirm = useConfirm()
  const [prefs, setPrefs] = useState(prefsOf(profile))
  const [info, setInfo] = useState(null)
  const [limit, setLim] = useState(getLimit())
  const [theme, setT] = useState(getTheme())
  const [todayRight, setTR] = useState(getTodayRight)
  const [colors, setColors] = useState(getCustomColors)
  const pickColor = (next) => {
    setColors(next)
    setCustomColors(next)
  }
  const [accent, setA] = useState(getAccent())
  const [push, setPush] = useState(pushState)

  const refresh = () => measure().then(setInfo)
  useEffect(() => {
    refresh()
  }, [])
  useEffect(() => setPrefs(prefsOf(profile)), [profile])

  async function toggle(key) {
    const prev = prefs
    const next = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    try {
      await updateProfile(user.id, { prefs: next })
      patchProfile({ prefs: next })
    } catch (e) {
      setPrefs(prev)
      undone(e)
    }
  }

  async function commitLimit() {
    setLimit(limit)
    const freed = await enforceLimit(limit)
    if (freed) notify(`Liberado ${formatBytes(freed)} para caber no limite.`, 'info')
    refresh()
  }

  async function turnOnPush() {
    try {
      await enablePush(user.id)
    } catch (e) {
      fail(e)
    }
    setPush(pushState())
  }

  async function sendTest() {
    try {
      await testPush()
      notify('Teste enviado. Deve chegar em alguns segundos.', 'info')
    } catch (e) {
      fail(e)
    }
  }

  async function clearNow() {
    if (!(await confirm({ title: 'Liberar espaço?', message: 'Apaga as fotos e os dados salvos de feed, grupos e perfis. Suas metas e o que espera envio ficam.', confirmLabel: 'Liberar' }))) return
    await freeSpace()
    notify('Espaço liberado.', 'info')
    refresh()
  }

  const min = info ? minLimit(info.parts) : MB
  const shown = Math.max(limit, min)
  const used = info?.counted || 0

  const row = (o) => (
    <label key={o.key} className="switch">
      <span>
        {o.label}
        {o.hint && <small className="muted">{o.hint}</small>}
      </span>
      <input type="checkbox" checked={!!prefs[o.key]} onChange={() => toggle(o.key)} />
    </label>
  )

  return (
    <>
      <header className="page-head">
        <BackButton />
        <h1 className="grow">Configurações</h1>
      </header>

      <section className="card settings-card">
        <h2 className="card-title">Aparência</h2>
        <div className="theme-grid" role="radiogroup" aria-label="Tema">
          {THEMES.map((t) => (
            <button key={t.key} type="button" role="radio" aria-checked={theme === t.key} className={`theme-opt${theme === t.key ? ' on' : ''}`} onClick={() => { setTheme(t.key); setT(t.key) }}>
              <span className="theme-swatch" style={{ background: t.bg }}>
                <i style={{ background: t.fg }} />
              </span>
              {t.label}
            </button>
          ))}
        </div>
        {theme === 'custom' && (
          <div className="custom-colors">
            {CUSTOM_SLOTS.map((c) => (
              <label key={c.key} className="custom-color">
                <input type="color" value={colors[c.key]} onChange={(e) => pickColor({ ...colors, [c.key]: e.target.value })} aria-label={c.label} />
                <span>
                  {c.label}
                  <small>{c.hint}</small>
                </span>
                <code>{colors[c.key]}</code>
              </label>
            ))}
            <div className="custom-presets">
              <button type="button" className="btn small" onClick={() => pickColor({ ...CUSTOM_DEFAULT })}>
                Cores sugeridas
              </button>
              <button type="button" className="btn small" onClick={() => pickColor({ ...ALICE_COLORS })}>
                Cores do Alice Blue
              </button>
            </div>
          </div>
        )}
        {!['alice', 'custom'].includes(resolvedTheme(theme)) && (
          <>
            <span className="muted small">Cor principal</span>
            <div className="accent-row" role="radiogroup" aria-label="Cor principal">
              {ACCENTS.map((a) => (
                <button key={a.key} type="button" role="radio" aria-checked={accent === a.key} aria-label={a.label} title={a.label} className={`accent-dot${accent === a.key ? ' on' : ''}`} style={{ background: a.color }} onClick={() => { setAccent(a.key); setA(a.key) }} />
              ))}
            </div>
          </>
        )}
        <label className="switch">
          <span>
            Hoje no lado direito
            <small className="muted">Na tela inicial, os dias ficam em ordem de calendário: Outro à esquerda e Hoje no fim, à direita.</small>
          </span>
          <input type="checkbox" checked={todayRight} onChange={(e) => { setTodayRight(e.target.checked); setTR(e.target.checked) }} />
        </label>
      </section>

      <section className="card settings-card">
        <h2 className="card-title">Espaço no aparelho</h2>
        {!info ? (
          <p className="muted">Calculando…</p>
        ) : (
          <>
            <p className="storage-total">
              <b>{formatBytes(used)}</b> <span className="muted">de {formatBytes(shown)} de limite</span>
            </p>
            <div className="storage-bar" role="img" aria-label={`${formatBytes(used)} usados de ${formatBytes(shown)}`}>
              {PARTS.map((p) => (
                <span key={p.key} style={{ width: `${Math.min(100, (info.parts[p.key] / shown) * 100)}%`, background: p.color }} />
              ))}
            </div>
            <ul className="storage-legend">
              {PARTS.map((p) => (
                <li key={p.key}>
                  <i style={{ background: p.color }} aria-hidden="true" />
                  {p.label}
                  <b>{formatBytes(info.parts[p.key])}</b>
                </li>
              ))}
              <li className="muted">
                <i aria-hidden="true" />
                Arquivos do app (fora do limite)
                <b>{formatBytes(info.parts.app)}</b>
              </li>
            </ul>
            <label className="storage-limit">
              <span>
                Limite de espaço: <b>{formatBytes(shown)}</b>
              </span>
              <input
                type="range"
                min={min}
                max={MAX_LIMIT}
                step={MB}
                value={shown}
                onChange={(e) => setLim(Number(e.target.value))}
                onPointerUp={commitLimit}
                onKeyUp={commitLimit}
                onBlur={commitLimit}
                aria-label="Limite de espaço"
              />
              <small className="muted">
                O mínimo é o espaço das suas metas ({formatBytes(min)}), que nunca são apagadas. Ao passar do limite, as fotos mais antigas saem primeiro.
              </small>
            </label>
            <button type="button" className="btn" onClick={clearNow}>
              Liberar espaço agora
            </button>
          </>
        )}
      </section>

      <section className="card settings-card">
        <h2 className="card-title">Notificações</h2>
        <div className="push-row">
          <span>
            {PUSH_TEXT[push]}
            <small className="muted">Os lembretes você liga em cada meta, em Editar meta.</small>
          </span>
          {['granted', 'on'].includes(push) ? (
            <button type="button" className="btn" onClick={sendTest}>
              Testar
            </button>
          ) : (
            push === 'off' && (
              <button type="button" className="btn primary" onClick={turnOnPush}>
                Ativar
              </button>
            )
          )}
        </div>
      </section>

      <section className="card settings-card">
        <h2 className="card-title">Privacidade</h2>
        {PRIVACY.map(row)}
      </section>

      <section className="card settings-card">
        <h2 className="card-title">Compartilhamento</h2>
        {SHARING.map(row)}
      </section>

      <button className="btn big" onClick={async () => (await confirm({ title: 'Sair da conta?', message: 'Para voltar, é só entrar com seu e-mail e senha.', confirmLabel: 'Sair' })) && signOut()}>
        Sair da conta
      </button>
    </>
  )
}
