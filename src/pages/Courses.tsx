import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CourseDrawer from '../components/CourseDrawer'
import CourseGauge from '../components/CourseGauge'
import ImportSyllabus from '../components/ImportSyllabus'
import { download, Modal, toCsv } from '../components/ui'
import { decodeShare } from '../lib/course-edit'
import { courseStats, semesterProgress } from '../lib/gpa'
import { newId, useStore } from '../lib/store'
import { Gauge } from './GpaPage'

const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

export default function Courses() {
  const { data, update } = useStore()
  const { scale, currentSemester, priorGpa, priorCredits } = data.settings
  const [params, setParams] = useSearchParams()
  const [importing, setImporting] = useState(false)
  const shared = params.get('share')
  const offered = shared ? decodeShare(shared, data.settings.currentSemester, newId) : null
  const close = () => setParams({}, { replace: true })

  const courses = data.courses.filter((c) => c.semester === currentSemester)
  const progress = semesterProgress(data.courses, scale, currentSemester, { gpa: priorGpa, credits: priorCredits })
  const max = Math.max(1, ...scale.map((g) => g.points))
  const add = () => setParams({ new: '' })

  const exportCsv = () =>
    download('uni-organizer-grades.csv', toCsv([
      ['Course', 'Name', 'Semester', 'Credits', 'Current %', 'Current grade', 'Best grade', 'Worst grade'],
      ...data.courses.map((c) => {
        const s = courseStats(c, scale)
        return [c.code, c.name, c.semester, c.credits, s.current?.percent ?? '', s.current?.letter ?? '', s.best?.letter ?? '', s.worst?.letter ?? '']
      }),
    ]), 'text/csv')

  return (
    <>
      <h1 className="sr-only">Grades, {currentSemester}</h1>
      {courses.length ? (
        <div className="home-cards">
          <Link className="home-gpa" to="/gpa" aria-label="Open GPA progress">
            <Gauge label="GPA" max={max} {...progress.term} />
          </Link>
          <ul>
            {courses.map((c) => (
              <li key={c.id}>
                <Link to={`/courses/${encodeURIComponent(c.id)}`}><CourseGauge course={c} title={c.code} /></Link>
              </li>
            ))}
          </ul>
          <button className="add-card" onClick={add}>
            <span>Add</span>
            <i aria-hidden="true">+</i>
            <span className="sr-only">course</span>
          </button>
        </div>
      ) : (
        <div className="welcome">
          <h2>Welcome to {currentSemester}!</h2>
          <p className="muted">Add your first course, or let a syllabus fill it in.</p>
        </div>
      )}
      <div className="home-tabs" role="group" aria-label="Course actions">
        {/* With courses on screen, the Add card above already does this. */}
        {!courses.length && <button className="main" onClick={add}><Icon d="M12 5v14M5 12h14" />Add course</button>}
        <button onClick={() => setImporting(true)}><Icon d="M12 16V4M7 9l5-5 5 5M5 20h14" />Import syllabus</button>
        {data.courses.length > 0 && <button onClick={exportCsv}><Icon d="M12 4v12M7 11l5 5 5-5M5 20h14" />Export grades</button>}
      </div>
      {importing && <ImportSyllabus onClose={() => setImporting(false)} />}

      {shared !== null && (
        <Modal title={offered ? `Add ${offered.code}?` : 'This link did not work'} onClose={close}>
          {offered ? (
            <>
              <p className="muted">Someone shared this course setup with you. It is added to {offered.semester} with no grades.</p>
              <ul>{offered.assessments.map((a) => <li key={a.id}>{a.name || 'Unnamed'}: {a.weight}{offered.basis === 'points' ? ' points' : '%'}</li>)}</ul>
            </>
          ) : <p className="muted">The link is incomplete or damaged. Ask for it again.</p>}
          <div className="actions end">
            <button className="btn" onClick={close}>Close link</button>
            {offered && <button className="btn primary" onClick={() => { update((d) => ({ ...d, courses: [...d.courses, offered] })); close() }}>Add course</button>}
          </div>
        </Modal>
      )}
      {params.has('new') && <CourseDrawer semester={currentSemester} onClose={() => setParams({}, { replace: true })} />}
    </>
  )
}
