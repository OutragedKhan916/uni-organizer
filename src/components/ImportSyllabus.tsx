import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { nextColor } from '../lib/colors'
import { formatDay, todayKey } from '../lib/date'
import { newId, useStore } from '../lib/store'
import { parseSyllabus, type Syllabus } from '../lib/syllabus'
import { docxLines, pdfLines } from '../lib/syllabus-file'
import type { Course, Task } from '../lib/types'
import ColorPicker from './ColorPicker'
import { Field, focusFirstError, Modal } from './ui'

async function readLines(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (/\.docx$/i.test(file.name)) return docxLines(bytes)
  // Loaded only when a PDF is chosen, so it does not slow the rest of the app.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = `./pdf.worker.js?v=${pdfjs.version}`
  return pdfLines(pdfjs, bytes)
}

export default function ImportSyllabus({ onClose }: { onClose: () => void }) {
  const [found, setFound] = useState<Syllabus | null>(null)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setReading(true)
    setError('')
    try {
      const lines = await readLines(file)
      if (!lines.length) setError('No text was found, which usually means the file is a scan. Choose a PDF or Word file with selectable text.')
      else setFound(parseSyllabus(lines, file.name))
    } catch {
      setError('That file could not be read. Choose a .pdf or .docx syllabus.')
    }
    setReading(false)
  }

  return (
    <Modal title={found ? 'Check the details' : 'Import a syllabus'} onClose={onClose}>
      {found ? <Review found={found} onClose={onClose} /> : (
        <>
          <p className="muted">Choose a PDF or Word syllabus. It is read on this device and not uploaded. You check everything before it is saved.</p>
          <div className="field">
            <label htmlFor="syllabus-file">Syllabus file</label>
            <input id="syllabus-file" type="file" accept=".pdf,.docx" onChange={choose} disabled={reading} />
          </div>
          <p className="muted small" role="status">{reading ? 'Reading the syllabus…' : ''}</p>
          {error && <p className="field-error" role="alert">{error}</p>}
        </>
      )}
    </Modal>
  )
}

function Review({ found, onClose }: { found: Syllabus; onClose: () => void }) {
  const { data, update } = useStore()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    code: found.code, name: found.name, credits: found.credits, semester: found.semester || data.settings.currentSemester,
    instructor: found.instructor, email: found.email, office: found.office, officeHours: found.officeHours,
    section: found.sections.length === 1 ? '0' : '',
    schedule: found.sections.length === 1 ? found.sections[0].schedule : '', room: found.sections.length === 1 ? found.sections[0].room : '',
    color: nextColor(data.courses),
  })
  const [items, setItems] = useState(() => found.assessments.map((a) => ({
    id: newId(), name: a.name, weight: String(a.weight),
    multi: Boolean(a.count), count: String(a.count ?? ''), drop: String(a.drop ?? 0), countFrom: a.countFrom,
  })))
  // Past dates start unticked: they would only show up as overdue.
  const [dates, setDates] = useState(() => found.dates.map((d) => ({ ...d, add: d.date >= todayKey() })))
  const [submitted, setSubmitted] = useState(false)
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch })
  const change = (id: string, patch: Partial<(typeof items)[number]>) => setItems(items.map((a) => (a.id === id ? { ...a, ...patch } : a)))

  const code = form.code.trim().toUpperCase()
  const credits = Number(form.credits)
  const badWeight = (w: string) => !(w.trim() && Number(w) >= 0 && Number(w) <= 100)
  const badCount = (a: (typeof items)[number]) => a.multi && !(Number.isInteger(Number(a.count)) && Number(a.count) >= 2 && Number(a.count) <= 50)
  const badDrop = (a: (typeof items)[number]) => a.multi && !(Number.isInteger(Number(a.drop || 0)) && Number(a.drop || 0) >= 0 && Number(a.drop || 0) < Math.max(1, Number(a.count)))
  const errors = {
    code: /^[A-Z]{3,4} \d{3,4}[A-Z]?$/.test(code) ? '' : 'Enter the code like ABC 101.',
    credits: form.credits.trim() && credits >= 0 && credits <= 30 ? '' : 'Enter credit hours from 0 to 30.',
    semester: /^(Spring|Summer|Fall|Winter) 20\d{2}$/.test(form.semester.trim()) ? '' : 'Enter a semester like Fall 2026.',
  }
  const total = Math.round(items.reduce((s, a) => s + (Number(a.weight) || 0), 0) * 100) / 100
  const exists = data.courses.some((c) => c.code === code && c.semester === form.semester.trim())

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean) || items.some((a) => badWeight(a.weight) || badCount(a) || badDrop(a))) return focusFirstError(e.currentTarget)
    const course: Course = {
      id: newId(), code, name: form.name.trim(), credits, semester: form.semester.trim(),
      instructor: form.instructor.trim(), email: form.email.trim(), office: form.office.trim(), officeHours: form.officeHours.trim(),
      schedule: form.schedule.trim(), room: form.room.trim(), color: form.color, notes: '', finalLetter: '',
      basis: 'percent', totalPoints: 100, scheme: found.scale,
      assessments: items.map((a) => ({
        id: a.id, name: a.name.trim(), weight: Number(a.weight), score: null,
        ...(a.multi ? { items: Array<null>(Number(a.count)).fill(null), drop: Number(a.drop || 0) } : {}),
      })),
    }
    const tasks: Task[] = dates.filter((d) => d.add && d.date).map((d) => ({
      id: newId(), title: `${code}: ${d.title}`, kind: 'todo', courseId: course.id, due: d.date, notes: '', done: false,
    }))
    update((d) => ({ ...d, courses: [...d.courses, course], tasks: [...d.tasks, ...tasks] }))
    onClose()
    navigate(`/courses/${encodeURIComponent(course.id)}`)
  }

  const text = (key: 'code' | 'name' | 'credits' | 'semester' | 'instructor' | 'email' | 'office' | 'officeHours' | 'schedule' | 'room', label: string) => {
    const error = key === 'code' || key === 'credits' || key === 'semester' ? errors[key] : ''
    return (
      <div data-invalid={Boolean(error)}>
        <Field label={label} value={form[key]} onChange={(v) => set({ [key]: v })} error={error} submitted={submitted} />
      </div>
    )
  }

  return (
    <form className="syllabus-form" onSubmit={save} noValidate>
      <p className="muted small">Blank fields were not found in the file. Fill in what you need.</p>
      <div className="field-row">{text('code', 'Course code')}{text('credits', 'Credit hours')}</div>
      {text('name', 'Course title')}
      <div className="field-row">{text('semester', 'Semester')}{text('instructor', 'Instructor')}</div>
      <div className="field-row">{text('email', 'Email')}{text('office', 'Office')}</div>
      {text('officeHours', 'Office hours')}
      {found.sections.length > 0 && (
        <Field label="Your section" value={form.section}
          onChange={(section) => set({ section, schedule: found.sections[Number(section)]?.schedule ?? '', room: found.sections[Number(section)]?.room ?? '' })}
          options={[['', 'Choose later'], ...found.sections.map((s, i): [string, string] => [String(i), `${s.name} · ${s.schedule}`])]} />
      )}
      <div className="field-row">{text('schedule', 'Class times')}{text('room', 'Room')}</div>
      <ColorPicker value={form.color} onChange={(color) => set({ color })} />

      <h3>Graded work</h3>
      {items.map((a, i) => (
        <div className="syllabus-row" key={a.id}>
          <Field label={`Item ${i + 1}`} value={a.name} onChange={(name) => change(a.id, { name })} />
          <div data-invalid={badWeight(a.weight)}>
            <Field label="Weight %" type="number" value={a.weight} onChange={(weight) => change(a.id, { weight })}
              error={badWeight(a.weight) ? '0 to 100.' : ''} submitted={submitted} />
          </div>
          <button type="button" className="btn quiet" aria-label={`Remove item ${i + 1}`} onClick={() => setItems(items.filter((x) => x.id !== a.id))}>Remove</button>
          <div className="syllabus-multi">
            <label className="syllabus-date">
              <input type="checkbox" checked={a.multi} onChange={(e) => change(a.id, { multi: e.target.checked })} />
              <span>Several grades (quizzes, assignments)</span>
            </label>
            {a.multi && (
              <>
                <div className="field-row">
                  <div data-invalid={badCount(a)}>
                    <Field label="How many" type="number" value={a.count} onChange={(count) => change(a.id, { count, countFrom: undefined })}
                      error={badCount(a) ? '2 to 50.' : ''} submitted={submitted} />
                  </div>
                  <div data-invalid={badDrop(a)}>
                    <Field label="Drop lowest" type="number" value={a.drop} onChange={(drop) => change(a.id, { drop })}
                      error={badDrop(a) ? 'Fewer than the total.' : ''} submitted={submitted} />
                  </div>
                </div>
                {a.countFrom && <p className="muted small">{a.countFrom === 'schedule' ? `Counted ${a.count} in the schedule.` : 'The syllabus states this number.'} Check it.</p>}
              </>
            )}
          </div>
        </div>
      ))}
      <button type="button" className="btn" onClick={() => setItems([...items, { id: newId(), name: '', weight: '', multi: false, count: '', drop: '0', countFrom: undefined }])}>Add item</button>
      <p className="muted small" role="status">Total: {total}%{total === 100 ? '' : '. Check this against the syllabus.'}</p>
      <p className="muted small">{found.scale.length
        ? `Grade cutoffs from the syllabus: ${found.scale.filter((g) => g.min > 0).map((g) => `${g.letter} ${g.min}`).join(', ')}.`
        : 'No grade cutoffs were found, so this course uses your usual scale.'}</p>

      {dates.length > 0 && (
        <fieldset>
          <legend>Add these dates as tasks</legend>
          {dates.map((d, i) => (
            <label key={d.title} className="syllabus-date">
              <input type="checkbox" checked={d.add} onChange={(e) => setDates(dates.map((x, n) => (n === i ? { ...x, add: e.target.checked } : x)))} />
              <span>{d.title}, {formatDay(d.date)}{d.date < todayKey() ? ' (past)' : ''}</span>
            </label>
          ))}
        </fieldset>
      )}

      {exists && <p className="notice" role="status">{code} is already in {form.semester.trim()}. Saving adds a second copy.</p>}
      <div className="actions end">
        <button type="button" className="btn quiet" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary">Save course</button>
      </div>
    </form>
  )
}
