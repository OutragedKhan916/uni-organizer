import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatGpa, gpa, semesterRank } from '../lib/gpa'
import { useStore } from '../lib/store'
import { ConfirmDialog, Field } from '../components/ui'

const SEASONS = ['Spring', 'Summer', 'Fall', 'Winter']
const EMOJI: Record<string, string> = { Spring: '🌷', Summer: '☀️', Fall: '🍁', Winter: '❄️' }

export default function Semesters() {
  const { data, update } = useStore()
  const { settings, courses } = data
  const navigate = useNavigate()
  const [season, setSeason] = useState('Spring')
  const [year, setYear] = useState(String(new Date().getFullYear() + 1))
  const [submitted, setSubmitted] = useState(false)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [deleting, setDeleting] = useState('')

  const names = [...new Set([settings.currentSemester, ...(settings.semesters ?? []), ...courses.map((c) => c.semester)])]
    .sort((a, b) => semesterRank(b) - semesterRank(a))
  const yearError = /^20\d{2}$/.test(year) ? '' : 'Enter a 4 digit year, such as 2027.'

  // The dates are optional, but one without the other, or a backwards pair, is a mistake.
  const datesError = (start || end) && !(start && end && end >= start) ? 'Fill in both days, the last one after the first, or neither.' : ''

  const open = (name: string, term?: { start: string; end: string }) => {
    // Remember the semester being left, so it stays listed even with no courses.
    update((d) => ({
      ...d,
      settings: { ...d.settings, ...(term ? { terms: { ...d.settings.terms, [name]: term } } : {}), currentSemester: name, semesters: [...new Set([...(d.settings.semesters ?? []), d.settings.currentSemester, name])] },
    }))
    navigate('/courses')
  }
  const add = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (!yearError && !datesError) open(`${season} ${year}`, start ? { start, end } : undefined)
  }
  const remove = (name: string) => {
    update((d) => {
      const gone = new Set(d.courses.filter((c) => c.semester === name).map((c) => c.id))
      return {
        ...d,
        courses: d.courses.filter((c) => !gone.has(c.id)),
        tasks: d.tasks.map((t) => (gone.has(t.courseId) ? { ...t, courseId: '' } : t)),
        settings: { ...d.settings, semesters: (d.settings.semesters ?? []).filter((n) => n !== name) },
      }
    })
    setDeleting('')
  }

  return (
    <div className="semesters-page">
      <div className="gpa-title">
        <h1>Your Semesters</h1>
        <p className="muted">Click a semester to manage its grades!</p>
      </div>
      <ul className="semesters">
        {names.map((name) => {
          const inTerm = courses.filter((c) => c.semester === name)
          const result = gpa(inTerm, settings.scale, 'current').gpa
          const current = name === settings.currentSemester
          return (
            <li key={name} className="panel">
              <button className="open" onClick={() => open(name)}>
                <strong>{name} <span aria-hidden="true">{EMOJI[name.split(' ')[0]]}</span></strong>
                <span className="muted small">{current && 'Current · '}{inTerm.length} {inTerm.length === 1 ? 'course' : 'courses'} · GPA {formatGpa(result)}</span>
              </button>
              {!current && (
                <button className="trash tip tip-left" data-tip={`Delete ${name}`} onClick={() => setDeleting(name)} aria-label={`Delete ${name}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
                </button>
              )}
            </li>
          )
        })}
      </ul>

      <form className="add-semester" onSubmit={add} noValidate>
        <Field label="Season" value={season} onChange={setSeason} options={SEASONS.map((s): [string, string] => [s, s])} />
        <Field label="Year" type="number" value={year} onChange={setYear} error={yearError} submitted={submitted} />
        <Field label="First day of classes" type="date" optional value={start} onChange={setStart} />
        <Field label="Last day of classes" type="date" optional value={end} onChange={setEnd} error={datesError} submitted={submitted} />
        <button className="btn primary" type="submit">Add semester</button>
      </form>

      {deleting && (
        <ConfirmDialog
          title={`Delete semester “${deleting}”?`}
          body={`Its courses (${courses.filter((c) => c.semester === deleting).length}) and their grades are removed. Linked tasks stay, without a course. This cannot be undone.`}
          action="Delete semester"
          onClose={() => setDeleting('')}
          onConfirm={() => remove(deleting)}
        />
      )}
    </div>
  )
}
