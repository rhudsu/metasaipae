// Serviço que roda no celular (dentro do app Zepp) e leva a configuração da
// página de configurações até o relógio.
//   - Relógio pede ao abrir:  request GET_CONFIG  -> responde a configuração
//   - Configuração mudou:     call CONFIG          -> empurra para o relógio
import { BaseSideService, settingsLib } from '@zeppos/zml/base-side'
import { CONFIG_KEY, normalizeConfig } from '../utils/catalog'

function currentConfig() {
  return normalizeConfig(settingsLib.getItem(CONFIG_KEY))
}

AppSideService(
  BaseSideService({
    onInit() {},
    onRequest(req, res) {
      if (req.method === 'GET_CONFIG') {
        res(null, { result: currentConfig() })
      } else {
        res('método desconhecido')
      }
    },
    onSettingsChange({ key }) {
      if (key !== CONFIG_KEY) return
      this.call({ method: 'CONFIG', result: currentConfig() })
    },
    onRun() {},
    onDestroy() {},
  })
)
