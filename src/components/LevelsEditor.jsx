import { useState } from 'react'
import { GripVertical, Plus, X } from 'lucide-react'
import { useReorder } from '../lib/useReorder'

export default function LevelsEditor({ start, unit, past = [], value, onChange }) {
  const [text, setText] = useState('')
  const { dragKey, rowRef, handleProps } = useReorder(value, (n) => n, onChange)
  const startNum = Number(start) || 0
  const parsed = Number(String(text).replace(',', '.'))
  const taken = [...past, startNum, ...value].includes(parsed)
  const valid = parsed > 0 && !taken && value.length < 11
  const show = (n) => `${String(n).replace('.', ',')}${unit ? ` ${unit}` : ''}`

  function add() {
    if (!valid) return
    onChange([...value, parsed])
    setText('')
  }

  return (
    <div className="levels-editor">
      <div className="level-add">
        <label className="grow">
          Próximo nível{unit ? ` (${unit})` : ''}
          <input
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
            placeholder={String((value.at(-1) || startNum || 5) * 2)}
          />
        </label>
        <button type="button" className="btn" onClick={add} disabled={!valid}>
          <Plus size={16} aria-hidden="true" /> Adicionar nível
        </button>
      </div>
      {taken && text && <div className="muted small">Esse valor já está na lista.</div>}
      <ol className="level-list" aria-label="Níveis">
        {past.map((n, i) => (
          <li key={`p${n}`} className="level-row past">
            <span className="level-num">{i + 1}</span>
            <span className="grow">{show(n)}</span>
            <small className="muted">já passou</small>
          </li>
        ))}
        <li className="level-row on">
          <span className="level-num">{past.length + 1}</span>
          <span className="grow">{show(startNum)}</span>
          <small className="muted">{past.length ? 'agora' : 'começa aqui'}</small>
        </li>
        {value.map((n, i) => (
          <li key={n} ref={rowRef(n)} className={`level-row${dragKey === n ? ' lifted' : ''}`}>
            <button type="button" className="drag-handle" aria-label={`Mover nível ${show(n)}. Use as setas para cima e para baixo.`} {...handleProps(n)}>
              <GripVertical size={18} aria-hidden="true" />
            </button>
            <span className="level-num">{past.length + i + 2}</span>
            <span className="grow">{show(n)}</span>
            <button type="button" className="icon-btn" aria-label={`Tirar nível ${show(n)}`} onClick={() => onChange(value.filter((x) => x !== n))}>
              <X size={16} />
            </button>
          </li>
        ))}
      </ol>
      {value.length === 0 && <div className="muted small">Adicione os próximos níveis, na ordem em que quer subir. Dá para arrastar para mudar a ordem.</div>}
    </div>
  )
}
