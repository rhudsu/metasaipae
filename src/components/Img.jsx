import { useEffect, useState } from 'react'
import { displayUrl, isLocal } from '../lib/blobs'

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

export default function Img({ src, className = '', onFail, ...rest }) {
  const [local, setLocal] = useState({ for: null, url: null })
  const [status, setStatus] = useState({ for: src, v: 'loading' })
  const url = isLocal(src) ? (local.for === src ? local.url : null) : src
  const state = status.for === src ? status.v : 'loading'

  useEffect(() => {
    if (!isLocal(src)) return
    let alive = true, made = null
    displayUrl(src).then((u) => {
      if (!alive) return
      if (u?.startsWith('blob:')) made = u
      if (u) setLocal({ for: src, url: u })
      else setStatus({ for: src, v: 'error' })
    })
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [src])

  useEffect(() => {
    if (state === 'error') onFail?.()
  }, [state])

  return (
    <img
      {...rest}
      src={state === 'error' || !url ? BLANK : url}
      className={`${className} img-${state}`.trim()}
      onLoad={() => url && state === 'loading' && setStatus({ for: src, v: 'ok' })}
      onError={() => url && setStatus({ for: src, v: 'error' })}
    />
  )
}
