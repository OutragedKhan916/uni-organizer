import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatGpa, gpa, semesterRank } from '../lib/gpa'
import { useStore } from '../lib/store'
import { ConfirmDialog, Field } from './ui'

const SEASONS = ['Spring', 'Summer', 'Fall', 'Winter']

export default function SemestersSection() {
  const { data, update } = useStore()
  const { settings, courses } = data
  const navigate = useNavigate()
  const [season, setSeason] = useState('Spring')
  const [year, setYear] = useState(String(new Date().getFullYear() + 1))
  const [submitted, setSubmitted] = useState(false)
  const [deleting, setDeleting] = useState('')

  const names = [...new Set([settings.currentSemester, ...(settings.semesters ?? []), ...courses.map((c) => c.semester)])]
    .sort((a, b) => semesterRank(b) - semesterRank(a))
  const yearError = /^20\d{2}$/.test(year) ? '' : 'Enter a 4 digit year, such as 2027.'

  const open = (name: string) => {
    // Remember the semester being left, so it stays listed even with no courses.
    update((d) => ({
      ...d,
      settings: { ...d.settings, currentSemester: name, semesters: [...new Set([...(d.settings.semesters ?? []), d.settings.currentSemester, name])] },
    }))
    navigate('/courses')
  }
  const add = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (!yearError) open(`${season} ${year}`)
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
    <section id="semesters" className="panel section">
      <h2>Semesters</h2>
      <p className="muted">Open a semester to manage its grades.</p>
      <ul className="semesters">
        {names.map((name) => {
          const inTerm = courses.filter((c) => c.semester === name)
          const result = gpa(inTerm, settings.scale, 'current').gpa
          const current = name === settings.currentSemester
          return (
            <li key={name} className="panel">
              <button className="open" onClick={() => open(name)}>
                <strong>{name}{current && ' · Current'}</strong>
                <span className="muted small">{inTerm.length} {inTerm.length === 1 ? 'course' : 'courses'} · GPA {formatGpa(result)}</span>
              </button>
              {!current && <button className="btn danger-quiet" onClick={() => setDeleting(name)} aria-label={`Delete ${name}`}>Delete</button>}
            </li>
          )
        })}
      </ul>

      <form className="add-semester" onSubmit={add} noValidate>
        <Field label="Season" value={season} onChange={setSeason} options={SEASONS.map((s): [string, string] => [s, s])} />
        <Field label="Year" type="number" value={year} onChange={setYear} error={yearError} submitted={submitted} />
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
    </section>
  )
}
