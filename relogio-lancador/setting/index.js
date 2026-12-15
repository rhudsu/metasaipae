// Página de configurações do Lançador, exibida no app Zepp do celular:
// Perfil > (relógio) > Apps > Lançador > Configurações.
//
// Para cada app: liga/desliga (aparece ou não no relógio) e ↑ ↓ (posição).
// Desligar manda o app para o fim da lista; ligar o traz para depois do último
// visível. A configuração fica em settingsStorage; o serviço do celular
// (app-side) envia ao relógio quando ela muda ou quando o Lançador abre.
import { CATALOG, CATEGORIES, CONFIG_KEY, byKey, defaultConfig, normalizeConfig, setItemVisible } from '../utils/catalog'

const COLORS = {
  text: '#1F1F1F',
  sub: '#6B6B6B',
  line: '#E6E6E6',
  hiddenText: '#9A9A9A',
  btn: '#EFEFEF',
  btnText: '#1F1F1F',
  primary: '#27500A',
}

AppSettingsPage({
  state: { props: null, cfg: null },

  load(props) {
    this.state.props = props
    this.state.cfg = normalizeConfig(props.settingsStorage.getItem(CONFIG_KEY))
  },

  save(cfg) {
    this.state.cfg = cfg
    // Gravar dispara a nova renderização desta página e o envio ao relógio.
    this.state.props.settingsStorage.setItem(CONFIG_KEY, JSON.stringify(cfg))
  },

  moveApp(index, step) {
    const order = [...this.state.cfg.order]
    const target = index + step
    if (target < 0 || target >= order.length) return
    const tmp = order[index]
    order[index] = order[target]
    order[target] = tmp
    this.save({ ...this.state.cfg, order })
  },

  setVisible(key, visible) {
    this.save({ ...this.state.cfg, ...setItemVisible(this.state.cfg, key, visible) })
  },

  smallButton(label, onClick, disabled) {
    return Button({
      label,
      style: {
        fontSize: '18px',
        lineHeight: '34px',
        minWidth: '44px',
        height: '36px',
        marginLeft: '6px',
        borderRadius: '18px',
        background: COLORS.btn,
        color: disabled ? '#C8C8C8' : COLORS.btnText,
      },
      onClick: disabled ? () => {} : onClick,
    })
  },

  row(key, index, total, hiddenSet) {
    const app = byKey(key)
    const cat = CATEGORIES[app.cat] || CATEGORIES.sistema
    const isHidden = !!hiddenSet[key]
    return View(
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '10px 0',
          borderBottom: `1px solid ${COLORS.line}`,
        },
      },
      [
        // Faixa com a cor da categoria.
        View({ style: { width: '6px', height: '36px', borderRadius: '3px', background: cat.web, marginRight: '10px' } }, []),
        View({ style: { flex: 1, display: 'flex', flexDirection: 'column' } }, [
          Text({ bold: true, style: { fontSize: '16px', color: isHidden ? COLORS.hiddenText : COLORS.text } }, `${index + 1}. ${app.name}`),
          Text({ style: { fontSize: '12px', color: COLORS.sub } }, isHidden ? `${cat.label} · escondido` : cat.label),
        ]),
        Toggle({
          label: '',
          value: !isHidden,
          onChange: (val) => this.setVisible(key, val),
        }),
        this.smallButton('↑', () => this.moveApp(index, -1), index === 0),
        this.smallButton('↓', () => this.moveApp(index, 1), index === total - 1),
      ]
    )
  },

  build(props) {
    this.load(props)
    const { order, hidden } = this.state.cfg
    const hiddenSet = {}
    hidden.forEach((k) => { hiddenSet[k] = true })
    const visibleCount = order.length - hidden.length

    return View({ style: { padding: '14px 18px', background: '#FFFFFF' } }, [
      Text({ bold: true, style: { fontSize: '20px', color: COLORS.text, marginBottom: '4px' } }, 'Apps do Lançador'),
      Text(
        { style: { fontSize: '13px', color: COLORS.sub, marginBottom: '6px' } },
        'Ligue ou desligue para mostrar ou esconder no relógio; o que for desligado vai para o fim da lista. Use ↑ e ↓ para mudar a ordem. "Sair" fica sempre no fim.'
      ),
      Text(
        { style: { fontSize: '13px', color: COLORS.sub, marginBottom: '10px' } },
        `${visibleCount} de ${order.length} visíveis. O relógio atualiza quando o Lançador abrir com o celular conectado.`
      ),
      View({}, order.map((key, i) => this.row(key, i, order.length, hiddenSet))),
      View({ style: { display: 'flex', flexDirection: 'row', marginTop: '16px' } }, [
        Button({
          label: 'Mostrar todos',
          style: { fontSize: '14px', borderRadius: '20px', background: COLORS.btn, color: COLORS.btnText, marginRight: '10px' },
          onClick: () => this.save({ ...this.state.cfg, hidden: [] }),
        }),
        Button({
          label: 'Restaurar padrão',
          style: { fontSize: '14px', borderRadius: '20px', background: COLORS.primary, color: '#FFFFFF' },
          onClick: () => this.save(defaultConfig()),
        }),
      ]),
      Text(
        { style: { fontSize: '12px', color: COLORS.sub, marginTop: '14px' } },
        `Total no catálogo: ${CATALOG.length} apps. "Último treino" inicia direto o último treino que você fez. Apps que o relógio não suporta são escondidos automaticamente.`
      ),
    ])
  },
})
