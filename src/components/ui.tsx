import { useEffect, useId, useRef, useState, type FocusEvent, type ReactNode } from 'react'

/** Native modal dialog: traps focus, and we restore it to the trigger on close. */
function Dialog({ className, labelledBy, onClose, children }: { className: string; labelledBy: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    const trigger = document.activeElement as HTMLElement | null
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      dialog.close()
      if (trigger?.isConnected && trigger !== document.body) trigger.focus()
      else document.getElementById('main')?.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
    >
      {children}
    </dialog>
  )
}

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const id = useId()
  return (
    <Dialog className="drawer" labelledBy={id} onClose={onClose}>
      <div className="drawer-head">
        <h2 id={id}>{title}</h2>
        <button type="button" className="btn quiet" onClick={onClose}>Close</button>
      </div>
      {children}
    </Dialog>
  )
}

/** Centered popup for short, multi-step tasks. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const id = useId()
  return (
    <Dialog className="modal" labelledBy={id} onClose={onClose}>
      <div className="drawer-head">
        <h2 id={id}>{title}</h2>
        <button type="button" className="btn quiet" onClick={onClose}>Close</button>
      </div>
      {children}
    </Dialog>
  )
}

export function ConfirmDialog({ title, body, action, onConfirm, onClose }: { title: string; body: string; action: string; onConfirm: () => void; onClose: () => void }) {
  const id = useId()
  return (
    <Dialog className="confirm" labelledBy={id} onClose={onClose}>
      <h2 id={id}>{title}</h2>
      <p>{body}</p>
      <div className="actions end">
        <button type="button" className="btn" data-autofocus onClick={onClose}>Cancel</button>
        <button type="button" className="btn danger" onClick={onConfirm}>{action}</button>
      </div>
    </Dialog>
  )
}

type FieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  /** Current validation message, or '' when valid */
  error?: string
  /** Show the error even if the field was never blurred (after a submit) */
  submitted?: boolean
  type?: 'text' | 'number' | 'date' | 'search' | 'email' | 'password'
  options?: [value: string, label: string][]
  multiline?: boolean
  help?: string
  optional?: boolean
  placeholder?: string
  autoFocus?: boolean
  suggestions?: string[]
  autoComplete?: string
}

/** Labelled control. Validates on first blur, clears as soon as the field is focused again. */
export function Field({ label, value, onChange, error = '', submitted, type = 'text', options, multiline, help, optional, placeholder, autoFocus, suggestions, autoComplete }: FieldProps) {
  const id = useId()
  const [blurred, setBlurred] = useState(false)
  const [focused, setFocused] = useState(false)
  const show = Boolean(error) && !focused && Boolean(blurred || submitted)
  const shared = {
    id,
    value,
    'data-autofocus': autoFocus || undefined,
    'aria-invalid': show || undefined,
    'aria-describedby': show || help ? `${id}-note` : undefined,
    onFocus: (e: FocusEvent<HTMLElement>) => {
      // After a failed submit we jump to the field and keep its message on screen.
      if (e.currentTarget.dataset.reveal) delete e.currentTarget.dataset.reveal
      else setFocused(true)
    },
    onBlur: () => { setFocused(false); setBlurred(true) },
  }
  const change = (next: string) => { setFocused(true); onChange(next) }
  return (
    <div className="field">
      <label htmlFor={id}>{label}{optional && <span className="muted"> (optional)</span>}</label>
      {options ? (
        <select {...shared} onChange={(e) => change(e.target.value)}>
          {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      ) : multiline ? (
        <textarea {...shared} placeholder={placeholder} rows={3} onChange={(e) => change(e.target.value)} />
      ) : (
        <input
          {...shared}
          placeholder={placeholder}
          type={type === 'number' ? 'text' : type}
          inputMode={type === 'number' ? 'decimal' : undefined}
          autoComplete={autoComplete}
          list={suggestions ? `${id}-list` : undefined}
          onChange={(e) => change(e.target.value)}
        />
      )}
      {suggestions && <datalist id={`${id}-list`}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
      {(show || help) && <p id={`${id}-note`} className={show ? 'field-error' : 'help'}>{show ? error : help}</p>}
    </div>
  )
}

const drafts = new Map<string, object>()

/** Form state that survives closing the panel. Kept in memory only, so a reload starts fresh. */
export function useDraft<T extends object>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => ({ ...initial, ...(drafts.get(key) as Partial<T> | undefined) }))
  const set = (patch: Partial<T>) => {
    const next = { ...value, ...patch }
    setValue(next)
    drafts.set(key, next)
  }
  const clear = () => { drafts.delete(key) }
  return [value, set, clear] as const
}

/** Moves to the first invalid field after a submit. Wrap fields in [data-invalid]. */
export const focusFirstError = (form: HTMLFormElement) =>
  requestAnimationFrame(() => {
    const invalid = form.querySelector<HTMLElement>('[data-invalid="true"] :is(input, select, textarea)')
    if (!invalid) return
    invalid.blur()
    invalid.dataset.reveal = 'true'
    invalid.scrollIntoView({ block: 'center' })
    invalid.focus({ preventScroll: true })
  })

export function PageHeader({ title, description, children }: { title: string; description: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      {children && <div className="actions">{children}</div>}
    </div>
  )
}

export function EmptyState({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p className="muted">{body}</p>
      <div className="actions">{children}</div>
    </div>
  )
}

export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  return (
    <nav className="pagination" aria-label="Pagination">
      <button className="btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>Show previous</button>
      <span className="muted small">Page {page} of {pages}</span>
      <button className="btn" disabled={page >= pages} onClick={() => onPage(page + 1)}>Show next</button>
    </nav>
  )
}

/** "/" focuses the first input inside the returned ref. */
export function useSlashFocus() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.key !== '/' || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || document.querySelector('dialog[open]')) return
      e.preventDefault()
      ref.current?.querySelector('input')?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return ref
}

/** True once `busy` has lasted long enough to be worth showing, so quick work never flashes a loader. */
export function useDelayed(busy: boolean, ms = 100) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setLate(true), ms)
    return () => { clearTimeout(timer); setLate(false) }
  }, [busy, ms])
  return busy && late
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const toCsv = (rows: (string | number)[][]) =>
  rows
    .map((row) =>
      row
        .map((cell) => {
          // Prefix formula-like text so spreadsheets do not execute it.
          const text = String(cell).replace(/^[=+\-@]/, "'$&")
          return `"${text.replaceAll('"', '""')}"`
        })
        .join(','),
    )
    .join('\r\n')
