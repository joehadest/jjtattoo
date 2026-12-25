import { useLayoutEffect, useRef } from 'react'
import type { KeyboardEventHandler, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Cross } from './Marks'

type Props = {
  children: ReactNode
  close: () => void
  className: string
  labelledBy: string
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>
}

export function Dialog({ children, close, className, labelledBy, onKeyDown }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return createPortal(
    <dialog ref={ref} className={'modal '+className} data-lenis-prevent onKeyDown={onKeyDown}
      aria-labelledby={labelledBy} onCancel={event => { event.preventDefault(); close() }}
      onClick={event => { if (event.target === event.currentTarget) close() }}>
      <div className="modal-inner">
        <button className="modal-close" type="button" onClick={close} aria-label="Fechar"><Cross open/></button>
        {children}
      </div>
    </dialog>, document.body,
  )
}
