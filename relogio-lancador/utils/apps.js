// Parte do catálogo que só existe no relógio: o ID de cada app do sistema.
// A ordem e quais apps aparecem vêm da configuração (ver utils/catalog.js e a
// página de configurações no app Zepp do celular).
import {
  SYSTEM_APP_SPORT, SYSTEM_APP_HR, SYSTEM_APP_SPO2, SYSTEM_APP_PRESSURE,
  SYSTEM_APP_MEASUREMENT, SYSTEM_APP_STATUS, SYSTEM_APP_SLEEP, SYSTEM_APP_SPORT_HISTORY,
  SYSTEM_APP_ALARM, SYSTEM_APP_COUNTDOWN, SYSTEM_APP_STOPWATCH, SYSTEM_APP_WEATHER,
  SYSTEM_APP_MUSIC, SYSTEM_APP_PHONE, SYSTEM_APP_CALENDAR, SYSTEM_APP_TODO_LIST,
  SYSTEM_APP_FINE_PHONE, SYSTEM_APP_BREATH, SYSTEM_APP_SETTING,
} from '@zos/router'
import { byKey, normalizeConfig, EXIT_ITEM } from './catalog'

export { CATEGORIES } from './catalog'

const SYSTEM_IDS = {
  sport: SYSTEM_APP_SPORT,
  sport_history: SYSTEM_APP_SPORT_HISTORY,
  status: SYSTEM_APP_STATUS,
  hr: SYSTEM_APP_HR,
  spo2: SYSTEM_APP_SPO2,
  stress: SYSTEM_APP_PRESSURE,
  measure: SYSTEM_APP_MEASUREMENT,
  sleep: SYSTEM_APP_SLEEP,
  breath: SYSTEM_APP_BREATH,
  alarm: SYSTEM_APP_ALARM,
  timer: SYSTEM_APP_COUNTDOWN,
  stopwatch: SYSTEM_APP_STOPWATCH,
  calendar: SYSTEM_APP_CALENDAR,
  weather: SYSTEM_APP_WEATHER,
  music: SYSTEM_APP_MUSIC,
  phone: SYSTEM_APP_PHONE,
  todo: SYSTEM_APP_TODO_LIST,
  find_phone: SYSTEM_APP_FINE_PHONE,
  settings: SYSTEM_APP_SETTING,
}

// Telas internas abertas pelo nome (launchApp({ url, native: true }), sem appId).
// Testado no Bip 6 (dez/2026): "SportScreen" inicia direto o último treino usado.
const SCREEN_URLS = {
  sport_last: 'SportScreen',
}

// Mini-apps nossos instalados no relógio (não são do sistema). Abertos por appId, sem native.
// O appId precisa ser o mesmo do app.json do app (Metas: relogio-amazfit/app.json).
const MINI_APPS = {
  metas: { appId: 1141681, url: 'page/home/index.page' },
}

// Monta a lista exibida no relógio a partir da configuração:
// ordem escolhida, sem os escondidos, e "Sair" sempre no fim.
// isAvailable(app) permite esconder apps que o relógio não suporta.
export function buildItems(rawConfig, isAvailable) {
  const cfg = normalizeConfig(rawConfig)
  const hidden = {}
  cfg.hidden.forEach((k) => { hidden[k] = true })
  const list = []
  cfg.order.forEach((key) => {
    if (hidden[key]) return
    const app = { ...byKey(key), id: SYSTEM_IDS[key], screen: SCREEN_URLS[key], mini: MINI_APPS[key] }
    if (!isAvailable || isAvailable(app)) list.push(app)
  })
  list.push(EXIT_ITEM)
  return list
}
