import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useAuth } from '../auth'
import { getGoals, updateProfile } from '../lib/api'
import { prefsOf, watchPrefsOf } from '../lib/prefs'
import { undone } from '../lib/notice'

const FLAGS = [
  { key: 'showNext', label: 'Mostrar a próxima meta', hint: 'A linha "Próxima: …" embaixo do cartão.' },
  { key: 'vibrate', label: 'Vibrar ao tocar' },
  { key: 'startPending', label: 'Abrir na primeira meta que falta', hint: 'Desligado, abre na última meta que você viu.' },
  { key: 'hideOffDay', label: 'Esconder metas fora do dia', hint: 'Metas de outros dias da semana somem em vez de ir para o fim.' },
  { key: 'feed', label: 'Posts dos amigos', hint: 'Um cartão depois da última meta para ver os posts e reagir.' },
]
const AURA = [
  { value: 'always', label: 'Sempre que sincroniza' },
  { value: 'error', label: 'Só no erro' },
  { value: 'never', label: 'Nunca' },
]
const HOLD = [
  { value: 600, label: 'Curto' },
  { value: 900, label: 'Normal' },
  { value: 1500, label: 'Longo' },
]

// Preferências de exibição do relógio, numa lista que a pessoa abre dentro do card Relógio. Valem na próxima sincronização.
export default function WatchPrefs({ userId }) {
  const { profile, patchProfile } = useAuth()
  const [watch, setWatch] = useState(watchPrefsOf(profile))
  const [goals, setGoals] = useState([])
  const blink = watch.aura !== 'never'

  useEffect(() => {
    setWatch(watchPrefsOf(profile))
  }, [profile])
  useEffect(() => {
    getGoals(userId)
      .then((list) => setGoals((list || []).slice().sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9))))
      .catch(() => {})
  }, [userId])

  async function save(change) {
    const prev = watch
    const next = { ...watch, ...change }
    setWatch(next)
    const prefs = { ...prefsOf(profile), watch: next }
    try {
      await updateProfile(userId, { prefs })
      patchProfile({ prefs })
    } catch (e) {
      setWatch(prev)
      undone(e)
    }
  }

  const toggleGoal = (id) => save({ hidden: watch.hidden.includes(id) ? watch.hidden.filter((x) => x !== id) : [...watch.hidden, id] })
  const choice = (list, key) => (
    <div className="segmented" role="radiogroup">
      {list.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={watch[key] === o.value} className={watch[key] === o.value ? 'on' : ''} onClick={() => save({ [key]: o.value })}>
          {o.label}
        </button>
      ))}
    </div>
  )

  return (
    // Fechada por padrão e só aparece com um relógio conectado (WatchCard), para não encher as Configurações.
    <details className="watch-prefs">
      <summary>
        <span>
          Preferências do relógio
          <small className="muted">O que aparece na tela e se a borda pisca</small>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <small className="muted">Muda na próxima vez que o relógio sincronizar (ao abrir o app Metas nele).</small>

        <h4>Piscar ao sincronizar</h4>
        <small className="muted">A borda da tela pisca em branco enquanto sincroniza, fica verde quando dá certo e vermelha no erro.</small>
        <label className="switch">
          <span>Piscar a borda da tela</span>
          <input type="checkbox" checked={blink} onChange={() => save({ aura: blink ? 'never' : 'always' })} />
        </label>
        {blink && choice(AURA.filter((o) => o.value !== 'never'), 'aura')}

        <h4>Tela do relógio</h4>
        {FLAGS.map((f) => (
          <label key={f.key} className="switch">
            <span>
              {f.label}
              {f.hint && <small className="muted">{f.hint}</small>}
            </span>
            <input type="checkbox" checked={!!watch[f.key]} onChange={() => save({ [f.key]: !watch[f.key] })} />
          </label>
        ))}
        <h4>Segurar para pausar ou parar o cronômetro</h4>
        <small className="muted">Segure até a pílula encher para pausar; continue segurando até encher de novo para parar e salvar.</small>
        {choice(HOLD, 'holdMs')}

        {goals.length > 0 && <h4>Metas no relógio</h4>}
        {goals.length > 0 && <small className="muted">Desligue as que não quer ver no relógio. Elas continuam aqui no app.</small>}
        {goals.map((g) => (
          <label key={g.id} className="switch">
            <span className="watch-goal">
              <i style={{ background: g.color || 'var(--primary)' }} aria-hidden="true" />
              {g.title}
            </span>
            <input type="checkbox" checked={!watch.hidden.includes(g.id)} onChange={() => toggleGoal(g.id)} />
          </label>
        ))}
    </details>
  )
}
