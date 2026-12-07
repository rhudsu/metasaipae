import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import BottomSheet from './BottomSheet'

const Ctx = createContext(() => Promise.resolve(false))

export function ConfirmProvider({ children }) {
  const [req, setReq] = useState(null)
  const resolver = useRef()
  const location = useLocation()

  useEffect(() => {
    if (resolver.current) close(false)
  }, [location.pathname])

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        resolver.current = resolve
        setReq(typeof opts === 'string' ? { title: opts } : opts)
      }),
    []
  )

  function close(ok) {
    resolver.current?.(ok)
    resolver.current = null
    setReq(null)
  }

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <BottomSheet open={!!req} onClose={() => close(false)} title={req?.title || ''}>
        <div className="sheet-stack">
          {req?.message && <p className="muted sheet-text">{req.message}</p>}
          <button type="button" className={`btn big ${req?.danger ? 'danger-solid' : 'primary'}`} onClick={() => close(true)}>
            {req?.confirmLabel || 'Confirmar'}
          </button>
          <button type="button" className="btn big ghost" onClick={() => close(false)}>
            Cancelar
          </button>
        </div>
      </BottomSheet>
    </Ctx.Provider>
  )
}

export const useConfirm = () => useContext(Ctx)
