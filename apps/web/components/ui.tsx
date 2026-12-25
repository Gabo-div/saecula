'use client'

import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiChevronLeft, mdiChevronRight, mdiClose, mdiMagnify } from '@mdi/js'
import { Phoenix, type Pose } from './Phoenix'

export function Icon({ path, size = 22 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

export function IconButton({ icon, label, ...rest }: { icon: string; label: string } & ComponentProps<'button'>) {
  return (
    <button type="button" className="round" aria-label={label} title={label} {...rest}>
      <Icon path={icon} />
    </button>
  )
}

export function Spinner() {
  const { t } = useTranslation()
  return <p className="spinner" role="status" aria-label={t('web.loading')} />
}

export function Problem({ text, again }: { text?: string; again?: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="problem" role="alert">
      <p>{text ?? t('web.loadError')}</p>
      {again && (
        <button type="button" className="pill" onClick={again}>
          {t('web.retry')}
        </button>
      )}
    </div>
  )
}

export function Empty({ pose, children }: { pose: Pose; children: ReactNode }) {
  return (
    <div className="nothing">
      <Phoenix pose={pose} size={190} />
      <p>{children}</p>
    </div>
  )
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Stepper({
  label,
  previous,
  next,
  onStep,
}: {
  label: string
  previous: string
  next: string
  onStep: (by: 1 | -1) => void
}) {
  return (
    <div className="stepper">
      <IconButton icon={mdiChevronLeft} label={previous} onClick={() => onStep(-1)} />
      <strong aria-live="polite">{label}</strong>
      <IconButton icon={mdiChevronRight} label={next} onClick={() => onStep(1)} />
    </div>
  )
}

export function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (value: string) => void
  label: string
}) {
  return (
    <label className="search">
      <Icon path={mdiMagnify} size={21} />
      <input type="search" value={value} placeholder={label} aria-label={label} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

export function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<'input'>) {
  const hintId = useId()
  return (
    <label className="field">
      <span>{label}</span>
      <input {...input} aria-describedby={hint && hintId} />
      {hint && <small id={hintId}>{hint}</small>}
    </label>
  )
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-label={title}
      onClose={onClose}
      // Only the space around it is the dialog itself.
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <IconButton icon={mdiClose} label={t('web.close')} onClick={() => ref.current?.close()} />
        </header>
        {children}
      </div>
    </dialog>
  )
}
