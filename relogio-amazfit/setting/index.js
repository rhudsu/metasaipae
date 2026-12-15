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
    const options = [
      Text(
        { paragraph: true, style: { ...P, marginTop: '24px' } },
        'O que aparece no relógio (metas, próxima meta, vibração, borda piscando ao sincronizar e tempo de segurar) se muda no app Metas com Amigos → Configurações → Relógio.'
      )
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
      ...options,
      ...screen,
      Text(
        { paragraph: true, style: { ...P, color: '#888', marginTop: '24px', fontSize: '12px' } },
        'O relógio conversa com o app Zepp por Bluetooth, e o app Zepp com o Metas pela internet. Deixe o app Zepp aberto em segundo plano para sincronizar.'
      )
    ])
  }
})
