// Tela de ajustes que aparece dentro do app Zepp no celular (Perfil → relógio → Apps → Metas).
function readStatus(storage) {
  try {
    return JSON.parse(storage.getItem('status') || '{}')
  } catch (e) {
    return {}
  }
}

function when(ms) {
  if (!ms) return 'nunca'
  const min = Math.floor((Date.now() - ms) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 1440) return `há ${Math.floor(min / 60)} h`
  return `há ${Math.floor(min / 1440)} d`
}

function readJson(storage, key, fallback) {
  try {
    const v = storage.getItem(key)
    return v ? JSON.parse(v) : fallback
  } catch (e) {
    return fallback
  }
}

const DEFAULTS = { showNext: true, vibrate: true, startPending: false, hideOffDay: false, holdMs: 900 }

const P = { fontSize: '14px', color: '#333', lineHeight: '22px', margin: '0 0 12px' }

AppSettingsPage({
  build({ settingsStorage }) {
    const s = readStatus(settingsStorage)
    const paired = !!s.paired

    const body = paired
      ? [
          Text({ paragraph: true, style: { ...P, fontSize: '16px', fontWeight: 'bold' } }, `Conectado${s.name ? ' como ' + s.name : ''}`),
          Text({ paragraph: true, style: P }, `Última sincronização: ${when(s.lastSync)}`),
          Button({
            label: 'Desconectar este relógio',
            style: { fontSize: '14px', borderRadius: '24px', background: '#D85E33', color: 'white' },
            onClick: () => settingsStorage.setItem('action', 'disconnect')
          })
        ]
      : [
          Text({ paragraph: true, style: { ...P, fontSize: '16px', fontWeight: 'bold' } }, 'Relógio ainda não conectado'),
          Text({ paragraph: true, style: P }, '1. No relógio, abra o app Metas e toque em Conectar.'),
          Text({ paragraph: true, style: P }, '2. No celular, abra o Metas com Amigos → Configurações → Relógio.'),
          Text({ paragraph: true, style: P }, '3. Digite o código de 6 números que aparece no relógio.')
        ]

    const full = settingsStorage.getItem('touchTop') === '0'
    const choice = (label, value, on) =>
      Button({
        label: (on ? '● ' : '○ ') + label,
        style: { fontSize: '14px', borderRadius: '24px', margin: '0 0 8px', background: on ? '#F97316' : '#EEEEEE', color: on ? 'white' : '#333' },
        onClick: () => settingsStorage.setItem('touchTop', value)
      })
    const title = (t) => Text({ paragraph: true, style: { ...P, fontSize: '16px', fontWeight: 'bold', marginTop: '24px' } }, t)
    const pill = (label, on, onClick) =>
      Button({
        label: (on ? '● ' : '○ ') + label,
        style: { fontSize: '14px', borderRadius: '24px', margin: '0 0 8px', background: on ? '#F97316' : '#EEEEEE', color: on ? 'white' : '#333' },
        onClick
      })

    const goals = readJson(settingsStorage, 'goals', [])
    const hidden = readJson(settingsStorage, 'hidden', [])
    const toggleGoal = (id) =>
      settingsStorage.setItem('hidden', JSON.stringify(hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id]))
    const goalList = paired
      ? [
          title('Metas no relógio'),
          Text({ paragraph: true, style: P }, goals.length ? 'Toque para mostrar ou esconder uma meta no relógio.' : 'Abra o Metas no relógio uma vez para a lista aparecer aqui.'),
          ...goals.map((g) => pill(g.title, !hidden.includes(g.id), () => toggleGoal(g.id)))
        ]
      : []

    const prefs = { ...DEFAULTS, ...readJson(settingsStorage, 'prefs', {}) }
    const setPref = (key, value) => settingsStorage.setItem('prefs', JSON.stringify({ ...prefs, [key]: value }))
    const flag = (label, key) => pill(label, !!prefs[key], () => setPref(key, !prefs[key]))
    const options = [
      title('No relógio'),
      flag('Mostrar a próxima meta', 'showNext'),
      flag('Vibrar ao tocar', 'vibrate'),
      flag('Abrir na primeira meta que falta', 'startPending'),
      flag('Esconder metas fora do dia', 'hideOffDay'),
      title('Segurar para pausar ou parar o cronômetro'),
      pill('Curto (0,6 s)', prefs.holdMs === 600, () => setPref('holdMs', 600)),
      pill('Normal (0,9 s)', prefs.holdMs === 900, () => setPref('holdMs', 900)),
      pill('Longo (1,5 s)', prefs.holdMs === 1500, () => setPref('holdMs', 1500))
    ]

    const screen = [
      Text({ paragraph: true, style: { ...P, fontSize: '16px', fontWeight: 'bold', marginTop: '24px' } }, 'Tela do relógio'),
      Text({ paragraph: true, style: P }, 'Os botões do app ficam sempre na parte de baixo da tela. Escolha onde o toque funciona no seu relógio:'),
      choice('Só a parte de baixo (padrão)', '279', !full),
      choice('A tela inteira', '0', full)
    ]

    return View({ style: { padding: '16px 20px' } }, [
      Text({ paragraph: true, style: { fontSize: '20px', fontWeight: 'bold', margin: '0 0 16px' } }, 'Metas com Amigos'),
      ...body,
      ...goalList,
      ...options,
      ...screen,
      Text(
        { paragraph: true, style: { ...P, color: '#888', marginTop: '24px', fontSize: '12px' } },
        'O relógio conversa com o app Zepp por Bluetooth, e o app Zepp com o Metas pela internet. Deixe o app Zepp aberto em segundo plano para sincronizar.'
      )
    ])
  }
})
