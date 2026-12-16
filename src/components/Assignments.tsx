import { useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { moveTo, showScore, storeScore, type View } from '../lib/course-edit'
import { categoryAverage, courseStats } from '../lib/gpa'
import { newId, upsert, useStore } from '../lib/store'
import type { Assessment, Course } from '../lib/types'
import CourseGauge from './CourseGauge'
import Letter from './Letter'
import { ConfirmDialog, Field, focusFirstError, Modal, useDraft } from './ui'

/** The parts of a course the table edits. */
type Grades = Pick<Course, 'assessments' | 'bonus'>

const ICONS = {
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  pencil: 'M4 20l1-4L16 5l3 3L8 19l-4 1M14 7l3 3',
  flask: 'M9 3h6M10 3v6l-5 10h14l-5-10V3M8 15h8',
}
const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'grip' ? 3 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
)

/** Edited in place: Enter or leaving the field saves, Escape restores. `onSave` returns an error message, or ''. */
function Cell({ value, label, onSave, numeric, placeholder, autoFocus, size }: {
  value: string; label: string; onSave: (text: string) => string; numeric?: boolean; placeholder?: string; autoFocus?: boolean; size?: number
}) {
  const [text, setText] = useState(value)
  const [error, setError] = useState('')
  const commit = () => { if (text.trim() !== value) setError(onSave(text.trim())) }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit()
    if (e.key === 'Escape') { setText(value); setError('') }
  }
  return (
    <>
      <input
        className={numeric ? 'cell num' : 'cell'} value={text} inputMode={numeric ? 'decimal' : undefined} placeholder={placeholder ?? '—'}
        aria-label={label} aria-invalid={Boolean(error) || undefined} autoFocus={autoFocus} size={size}
        onChange={(e) => { setText(e.target.value); setError('') }} onFocus={() => setError('')} onBlur={commit} onKeyDown={onKey}
      />
      {error && <span className="field-error" role="alert">{error}</span>}
    </>
  )
}

/** A number from 0 to `max`, null for blank, undefined for anything else. */
const parseUpTo = (text: string, max: number): number | null | undefined => {
  if (!text) return null
  const n = Number(text)
  return n >= 0 && n <= max ? n : undefined
}

/** "(2/5)" beside a category's name: how many of its grades are in. Opens the category. */
function DoneCount({ item, onClick }: { item: Assessment; onClick: () => void }) {
  const total = item.items!.length
  const done = item.items!.filter((n) => n !== null).length
  return (
    <button className="done-count" onClick={onClick}
      aria-label={`${item.name || 'Category'}: ${done} of ${total} graded${item.drop ? `, lowest ${item.drop} dropped` : ''}. Edit grades`}>
      ({done}/{total})
    </button>
  )
}

export default function Assignments({ course }: { course: Course }) {
  const { data, update } = useStore()
  // A copy to play with. It lives only here, so leaving the page throws it away.
  const [trial, setTrial] = useState<Grades | null>(null)
  const [view, setView] = useState<View>(course.basis === 'points' ? 'pts' : 'pct')
  const [category, setCategory] = useState<{ item?: Assessment } | null>(null)
  const [deleting, setDeleting] = useState<Assessment | null>(null)
  const [fresh, setFresh] = useState('')
  const [moved, setMoved] = useState('')
  const [editingBonus, setEditingBonus] = useState(false)
  const bonusButton = useRef<HTMLButtonElement>(null)

  const shown: Course = trial ? { ...course, ...trial } : course
  const stats = courseStats(shown, data.settings.scale)
  const pts = course.basis === 'points'
  const maxWeight = pts ? course.totalPoints : 100
  const list = shown.assessments
  // What an item can take without the list passing the course total.
  const roomFor = (id?: string) => Math.max(0, Math.round((maxWeight - list.reduce((sum, x) => sum + (x.id === id ? 0 : x.weight), 0)) * 1e4) / 1e4)
  // Only grades still in play are listed: secured ones leave from the bottom, unreachable ones from the top.
  const inPlay = stats.needed.filter((n) => n.percent > 0 && n.percent <= 100)
  const secured = stats.needed.find((n) => n.percent <= 0)

  const change = (next: (now: Grades) => Partial<Grades>) => {
    if (trial) setTrial((now) => now && { ...now, ...next(now) })
    else update((d) => ({ ...d, courses: d.courses.map((c) => (c.id === course.id ? { ...c, ...next(c) } : c)) }))
  }
  const setList = (next: (items: Assessment[]) => Assessment[]) => change((now) => ({ assessments: next(now.assessments) }))
  const patch = (a: Assessment, fields: Partial<Assessment>) => setList((items) => items.map((x) => (x.id === a.id ? { ...x, ...fields } : x)))

  const addRow = () => {
    const id = newId()
    setFresh(id)
    setList((items) => [...items, { id, name: '', weight: 0, score: null }])
  }

  // Window listeners rather than pointer capture, which is lost when React moves the row.
  const drag = (id: string) => (e: ReactPointerEvent) => {
    e.preventDefault()
    const onMove = (move: PointerEvent) => {
      const over = document.elementFromPoint(move.clientX, move.clientY)?.closest<HTMLElement>('tr[data-row]')?.dataset.row
      if (over && over !== id) setList((items) => moveTo(items, id, over))
    }
    const stop = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }
  const nudge = (a: Assessment) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const over = list[list.indexOf(a) + (e.key === 'ArrowUp' ? -1 : 1)]
    if (!over) return
    setList((items) => moveTo(items, a.id, over.id))
    setMoved(`${a.name || 'Item'} moved to position ${list.indexOf(over) + 1}`)
    const handle = e.currentTarget
    requestAnimationFrame(() => handle.focus())
  }

  const closeBonus = (refocus: boolean) => {
    setEditingBonus(false)
    if (refocus) requestAnimationFrame(() => bonusButton.current?.focus())
  }

  const gradeCell = (a: Assessment) => {
    const name = a.name || 'this item'
    if (a.items) {
      const average = categoryAverage(a.items, a.drop)
      const value = average
      return (
        <button className="category-average num" onClick={() => setCategory({ item: a })}
          aria-label={`${value === null ? 'No grades yet' : `Average ${value} percent`} for ${name}. Edit grades`}>
          {value !== null && <><span>Av:</span><strong>{Math.round(value * 10) / 10}</strong></>}
          <span>%</span>
        </button>
      )
    }
    const value = showScore(a.score, a.weight, pts, view)
    const max = view === 'pct' ? 200 : a.weight > 0 ? a.weight * 2 : 100000
    return (
      <span className="grade-value">
      <Cell key={`${value}:${view}:${Boolean(trial)}`} numeric placeholder="" size={Math.max(1, value === null ? 1 : String(value).length)} value={value === null ? '' : String(value)}
        label={`Grade for ${name}, ${view === 'pts' ? 'points' : 'percent'}`}
        onSave={(text) => {
          const n = parseUpTo(text, max)
          if (n === undefined) return `Use 0–${max}`
          patch(a, { score: storeScore(n, a.weight, pts, view) })
          return ''
        }} />
      <span>{view === 'pts' ? `/ ${a.weight}` : '%'}</span>
      </span>
    )
  }

  return (
    <>
      {trial && (
        <div className="notice trial" role="status">
          <span>You’re experimenting. Your changes won’t be saved.</span>
          <button className="btn" onClick={() => setTrial(null)}>Stop experimenting</button>
        </div>
      )}
      {stats.totalWeight > 100 && (
        <p className="notice error" role="alert">Weights add up to {stats.totalWeight}%, so projections are off. Edit the {pts ? 'points' : 'weights'} until they fit.</p>
      )}
      <div className="course-layout">
        <section className="panel assignments">
          <div className="card-head toolbar-head">
            <button className="head-btn tip" aria-pressed={Boolean(trial)} data-tip="Experiment with grades" aria-label="Experiment with grades"
              onClick={() => setTrial(trial ? null : { assessments: course.assessments, bonus: course.bonus })}>
              <Icon name="flask" />
            </button>
            <h2>Assignments</h2>
            {list.length ? (
              <div className="switch" role="group" aria-label="Show grades as">
                {([['pct', '%'], ['pts', 'PTS']] as const).map(([key, text]) => (
                  <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>{text}</button>
                ))}
              </div>
            ) : <span className="head-space" />}
          </div>
          {list.length ? <>
            <table className="grades-list">
              <caption className="sr-only">Graded items. Drag a handle, or focus it and use the arrow keys, to reorder.</caption>
              <thead><tr><th scope="col">Name</th><th scope="col">{view === 'pts' ? 'Points' : 'Weight'}</th><th scope="col">Grade</th></tr></thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id} data-row={a.id}>
                    <td className="name">
                      <button className="icon-btn handle tip" data-tip={`Reorder ${a.name || 'item'} (↑ ↓)`} aria-label={`Reorder ${a.name || 'item'}`} onPointerDown={drag(a.id)} onKeyDown={nudge(a)}>
                        <Icon name="grip" />
                      </button>
                      <div className={a.items ? 'name-line' : undefined}>
                        <Cell key={`${a.name}:${Boolean(trial)}`} value={a.name} label="Item name" placeholder="Assignment name" autoFocus={a.id === fresh}
                          size={a.items ? Math.max(3, a.name.length) : undefined}
                          onSave={(text) => { if (!text) return 'Enter a name'; patch(a, { name: text }); return '' }} />
                        {a.items && <DoneCount item={a} onClick={() => setCategory({ item: a })} />}
                      </div>
                    </td>
                    <td>
                      <Cell key={`${a.weight}:${Boolean(trial)}`} numeric value={String(a.weight)} label={`${pts ? 'Points possible' : 'Weight'} for ${a.name || 'item'}`}
                        onSave={(text) => {
                          const n = parseUpTo(text, maxWeight)
                          if (n === null || n === undefined) return `Use 0–${maxWeight}`
                          // A list that is already over can still be brought down step by step.
                          if (n > a.weight && n > roomFor(a.id)) return `Max ${roomFor(a.id)}`
                          patch(a, { weight: n })
                          return ''
                        }} />
                    </td>
                    <td className="grade">
                      {gradeCell(a)}
                      <button className="icon-btn delete tip tip-left" data-tip={`Delete ${a.name || 'item'}`} aria-label={`Delete ${a.name || 'item'}`}
                        onClick={() => (a.name || a.score !== null || a.items ? setDeleting(a) : setList((items) => items.filter((x) => x.id !== a.id)))}>
                        <Icon name="trash" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="bonus-row">
              <span>Bonus</span>
              <span className="bonus-plus">+</span>
              {editingBonus ? (
                <span className="bonus-edit"
                  onBlur={(e) => { if (parseUpTo((e.target as HTMLInputElement).value.trim(), maxWeight) !== undefined) closeBonus(false) }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') closeBonus(true)
                    if (e.key === 'Enter' && parseUpTo((e.target as HTMLInputElement).value.trim(), maxWeight) !== undefined) closeBonus(true)
                  }}>
                  <Cell numeric autoFocus placeholder="0" value={shown.bonus ? String(shown.bonus) : ''} label={`Bonus ${pts ? 'points' : 'percent'} for ${course.code}`}
                    onSave={(text) => {
                      const n = parseUpTo(text, maxWeight)
                      if (n === undefined) return `Use 0–${maxWeight}`
                      change(() => ({ bonus: n ?? 0 }))
                      return ''
                    }} />
                </span>
              ) : <span className="bonus-value">{shown.bonus ?? 0}</span>}
              <span className="bonus-unit">{pts ? 'points' : '%'}</span>
              <button ref={bonusButton} className="icon-btn tip" data-tip="Edit bonus" aria-label={`Edit bonus, now ${shown.bonus ?? 0} ${pts ? 'points' : 'percent'}`} onClick={() => setEditingBonus(true)}>
                <Icon name="pencil" />
              </button>
            </div>
          </> : <p className="no-grades">You don’t have any grades! Add some</p>}
          <p className="sr-only" role="status">{moved}</p>
          <div className="add-row">
            <button onClick={addRow}><span aria-hidden="true">+</span> New Assignment</button>
            <button onClick={() => setCategory({})}><span aria-hidden="true">≡</span> New Category</button>
          </div>
          {list.length > 0 && <p className="muted small graded-note">{stats.gradedWeight}% of the course graded · {stats.totalWeight}% listed</p>}
        </section>

        <CourseGauge course={shown} title="Progress" />

        <section className="panel needed">
          <h2 className="card-head">What do I need?</h2>
          {inPlay.length ? (
            <>
              <p className="muted small">{stats.gradedWeight ? 'Remaining grades must average:' : 'Enter grades to view'}</p>
              <ul>
                {inPlay.map((n) => (
                  <li key={n.letter}>
                    <span><span className="value">{Math.ceil(n.percent * 10) / 10}</span><span className="muted">%</span></span>
                    <span className="muted">for {/^[AF]/.test(n.letter) ? 'an' : 'a'}</span>
                    <span className="value"><Letter grade={n.letter} /></span>
                  </li>
                ))}
              </ul>
            </>
          ) : secured || (!stats.needed.length && stats.current) ? (
            <>
              <p className="muted small">{stats.needed.length ? 'This grade is secured.' : 'All grades are in!'}</p>
              <ul>
                <li>
                  <span className="muted">You {stats.needed.length ? 'have at least' : 'earned'} {/^[AF]/.test(secured?.letter ?? stats.current!.letter) ? 'an' : 'a'}</span>
                  <span className="value"><Letter grade={secured?.letter ?? stats.current!.letter} /></span>
                </li>
              </ul>
            </>
          ) : (
            <p className="muted small">{stats.needed.length ? 'No passing grade is in reach.' : 'Enter grades to view'}</p>
          )}
        </section>
      </div>

      {category && (
        <CategoryModal draftKey={`category:${course.id}:${trial ? 'trial:' : ''}${category.item ? JSON.stringify(category.item) : 'new'}`} item={category.item} maxWeight={maxWeight} room={Math.max(roomFor(category.item?.id), category.item?.weight ?? 0)}
          onClose={() => setCategory(null)} onSave={(next) => { setList((items) => upsert(items, next)); setCategory(null) }} />
      )}
      {deleting && (
        <ConfirmDialog title={`Delete graded item “${deleting.name || 'Unnamed'}”?`} action="Delete item"
          body={trial ? 'It is removed from this experiment only.' : 'Its weight and grades are removed. This cannot be undone.'}
          onClose={() => setDeleting(null)}
          onConfirm={() => { setList((items) => items.filter((x) => x.id !== deleting.id)); setDeleting(null) }} />
      )}
    </>
  )
}

function CategoryModal({ draftKey, item, maxWeight, room, onSave, onClose }: {
  draftKey: string; item?: Assessment; maxWeight: number; room: number; onSave: (item: Assessment) => void; onClose: () => void
}) {
  // Closing keeps what was typed; Confirm or Cancel clears it.
  const [form, set, clear] = useDraft(draftKey, {
    name: item?.name ?? '', weight: item ? String(item.weight) : '', count: String(item?.items?.length ?? 3), drop: String(item?.drop ?? 0),
    mode: 'pct', grades: (item?.items ?? []).map((n) => (n === null ? '' : String(n))),
  })
  const { name, weight, count, drop, mode, grades } = form
  const [submitted, setSubmitted] = useState(false)
  // Boxes that were left and not focused again: their errors show before saving.
  const [left, setLeft] = useState<string[]>([])
  const [dropping, setDropping] = useState(Number(drop) > 0)

  const total = Number(count)
  const validCount = Number.isInteger(total) && total >= 1 && total <= 50
  const dropped = Number(drop)
  const validDrop = Number.isInteger(dropped) && dropped >= 0 && dropped < (validCount ? total : 50)
  const each = validCount && validDrop && Number(weight) > 0 ? Number(weight) / (total - dropped) : 0
  const pointsMode = mode === 'pts'
  const rows = Array.from({ length: validCount ? total : 0 }, (_, i) => grades[i] ?? '')
  const highest = pointsMode ? Math.round(each * 200) / 100 : 200
  const parsed = rows.map((g) => parseUpTo(g.trim(), highest))
  const errors = {
    name: name.trim() ? '' : 'Enter a name, such as Homework.',
    weight: weight.trim() && Number(weight) >= 0 && Number(weight) <= room ? '' : room < maxWeight ? `Only ${room} of ${maxWeight} is left. Lower another item to make room.` : `Enter total points from 0 to ${maxWeight}.`,
    count: validCount ? '' : 'Enter how many grades, from 1 to 50.',
    drop: validDrop ? '' : 'Drop fewer grades than the category has.',
    grades: parsed.includes(undefined) ? `Use grades from 0 to ${highest}, or leave them empty.` : '',
  }
  const shows = (key: keyof typeof errors) => Boolean(errors[key]) && (submitted || left.includes(key))
  const watch = (key: string) => ({
    onBlur: () => setLeft((now) => [...now, key]),
    onFocus: () => setLeft((now) => now.filter((x) => x !== key)),
  })
  const step = (key: 'count' | 'drop', by: number, min: number, max: number) =>
    set({ [key]: String(Math.min(max, Math.max(min, (Number(form[key]) || 0) + by))) })

  /** Switching mode converts what is already typed, so no grade changes meaning. */
  const switchMode = () => {
    const factor = pointsMode ? 100 / each : each / 100
    set({
      mode: pointsMode ? 'pct' : 'pts',
      grades: grades.map((g) => (g.trim() && Number.isFinite(Number(g)) ? String(Math.round(Number(g) * factor * 100) / 100) : g)),
    })
  }

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return focusFirstError(e.currentTarget)
    clear()
    const items = parsed.map((n) => (n === null || n === undefined ? null : pointsMode ? Math.round((n / each) * 1000000) / 10000 : n))
    onSave({ id: item?.id ?? newId(), name: name.trim(), weight: Number(weight), score: null, items, drop: dropped })
  }

  const stepper = (key: 'count' | 'drop', label: string, min: number, max: number) => (
    <div className="stepper" data-invalid={Boolean(errors[key])}>
      <button type="button" aria-label={`Decrease ${label}`} onClick={() => step(key, -1, min, max)}><Chevron d="M6 9l6 6 6-6" /></button>
      <input value={form[key]} inputMode="numeric" aria-label={label} aria-invalid={shows(key) || undefined}
        onChange={(e) => set({ [key]: e.target.value })} {...watch(key)} />
      <button type="button" aria-label={`Increase ${label}`} onClick={() => step(key, 1, min, max)}><Chevron d="M6 15l6-6 6 6" /></button>
    </div>
  )
  const label = name.trim() || 'Grade'

  return (
    <Modal title={item ? `Editing “${item.name}” Category` : 'New Category'} onClose={onClose}>
      <form className="category-form" onSubmit={submit} noValidate>
        {!item && (
          <div data-invalid={Boolean(errors.name)}>
            <Field label="Category name" autoFocus value={name} onChange={(v) => set({ name: v })} error={errors.name} submitted={submitted} />
          </div>
        )}
        <div className="category-settings">
          <div data-invalid={Boolean(errors.weight)}>
            <span>Total<br />Points</span>
            <input className="boxed" value={weight} inputMode="decimal" aria-label="Total points" aria-invalid={shows('weight') || undefined}
              onChange={(e) => set({ weight: e.target.value })} {...watch('weight')} />
          </div>
          <div>
            <span>Number<br />of Grades</span>
            {stepper('count', 'number of grades', 1, 50)}
          </div>
          <div>
            <span>Drop Lowest<br />Grades</span>
            {dropping ? stepper('drop', 'grades dropped', 0, Math.max(0, total - 1)) : (
              <button type="button" className="plain" onClick={() => { setDropping(true); if (total > 1) set({ drop: '1' }) }}>Enable</button>
            )}
          </div>
          <div>
            <span>Grade<br />Input Mode</span>
            <button type="button" className="plain" disabled={!each} onClick={switchMode}>{pointsMode ? 'Points' : 'Percentages'}</button>
          </div>
        </div>
        {(['weight', 'count', 'drop'] as const).filter(shows).map((key) => <p key={key} className="field-error" role="alert">{errors[key]}</p>)}
        <p className="each" role="status">{each ? `Each assignment is worth ${Number(each.toFixed(2))} points.` : ''}</p>
        <div className="grade-table" data-invalid={Boolean(errors.grades)}>
          <table>
            <thead><tr><th scope="col">Assignment</th><th scope="col">Grade</th></tr></thead>
            <tbody>
              {rows.map((grade, i) => (
                <tr key={i}>
                  <th scope="row">{label} {i + 1}</th>
                  <td>
                    <span className="grade-input">
                      <input value={grade} inputMode="decimal" aria-label={`${label} ${i + 1}, ${pointsMode ? 'points' : 'percent'}`}
                        aria-invalid={((submitted || left.includes(`g${i}`)) && parsed[i] === undefined) || undefined} {...watch(`g${i}`)}
                        onChange={(e) => set({ grades: rows.map((g, j) => (j === i ? e.target.value : g)) })} />
                      <i aria-hidden="true">{pointsMode ? `/ ${Number(each.toFixed(2))}` : '%'}</i>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {errors.grades && (submitted || left.some((k) => k[0] === 'g' && parsed[Number(k.slice(1))] === undefined)) && <p className="field-error" role="alert">{errors.grades}</p>}
        <div className="category-actions">
          <button type="button" className="cancel" onClick={() => { clear(); onClose() }}>Cancel</button>
          <button type="submit" className="confirm-btn">Confirm</button>
        </div>
      </form>
    </Modal>
  )
}

const Chevron = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)
