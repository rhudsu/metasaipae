import { useEffect, useState } from 'react'
import { Download, Share, SquarePlus, X } from 'lucide-react'
import { canPrompt, isIOS, isMobile, isStandalone, onInstallChange, promptInstall } from '../lib/install'

const KEY = 'instalar-dispensado'

export default function InstallApp({ variant = 'banner' }) {
  const [, tick] = useState(0)
  const [ios, setIos] = useState(false)
  const [dismissed, setDismissed] = useState(() => Number(localStorage.getItem(KEY) || 0) > Date.now())

  useEffect(() => onInstallChange(() => tick((n) => n + 1)), [])

  if (isStandalone()) return null
  const iosDevice = isIOS()
  const available = canPrompt() || iosDevice
  if (!available) return null
  if (variant === 'banner' && (dismissed || !isMobile())) return null

  function dismiss() {
    localStorage.setItem(KEY, String(Date.now() + 14 * 86400000))
    setDismissed(true)
  }

  async function install() {
    if (iosDevice) return setIos(!ios)
    await promptInstall()
  }

  return (
    <section className={`card install-${variant}`} aria-label="Instalar o app">
      <div className="install-row">
        <img src="/icon-192.png" alt="" width="44" height="44" />
        <div className="install-text">
          <b>Instale o Metas no celular</b>
          <span className="muted small">Abre em tela cheia, direto do ícone, como um app.</span>
        </div>
        {variant === 'banner' && (
          <button type="button" className="icon-btn" aria-label="Agora não" onClick={dismiss}>
            <X size={18} />
          </button>
        )}
      </div>
      <button type="button" className="btn primary big" onClick={install}>
        <Download size={18} aria-hidden="true" /> Instalar app
      </button>
      {ios && (
        <ol className="ios-steps">
          <li>
            Toque em <Share size={16} aria-label="Compartilhar" /> <b>Compartilhar</b> na barra do Safari
          </li>
          <li>
            Escolha <SquarePlus size={16} aria-hidden="true" /> <b>Adicionar à Tela de Início</b>
          </li>
          <li>
            Toque em <b>Adicionar</b>. O ícone aparece junto dos seus apps.
          </li>
        </ol>
      )}
    </section>
  )
}
