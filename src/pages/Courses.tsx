import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CourseDrawer from '../components/CourseDrawer'
import CourseGauge from '../components/CourseGauge'
import { download, EmptyState, Field, Modal, PageHeader, Pagination, toCsv, useSlashFocus } from '../components/ui'
import { decodeShare } from '../lib/course-edit'
import { courseStats, semesterRank } from '../lib/gpa'
import { newId, useStore } from '../lib/store'

const SIZE = 12
export default function Courses() {
  const { data, update } = useStore()
  const { scale } = data.settings
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [semester, setSemester] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [page, setPage] = useState(1)
  const search = useSlashFocus()
  const shared = params.get('share')
  const offered = shared ? decodeShare(shared, data.settings.currentSemester, newId) : null
  const close = () => setParams({}, { replace: true })

  const semesters = [...new Set(data.courses.map((c) => c.semester))].sort((a, b) => semesterRank(b) - semesterRank(a))
  const needle = query.trim().toLowerCase()
  const shown = data.courses
    .filter((c) => (!semester || c.semester === semester) && (!needle || `${c.code} ${c.name} ${c.instructor}`.toLowerCase().includes(needle)))
    .sort((a, b) => semesterRank(b.semester) - semesterRank(a.semester) || a.code.localeCompare(b.code))
  const pages = Math.max(1, Math.ceil(shown.length / SIZE))
  const current = Math.min(page, pages)
  const reset = () => { setQuery(''); setSemester(''); setPage(1) }

  const exportCsv = () =>
    download('uni-organizer-grades.csv', toCsv([
      ['Course', 'Name', 'Semester', 'Credits', 'Current %', 'Current grade', 'Best grade', 'Worst grade'],
      ...shown.map((c) => {
        const s = courseStats(c, scale)
        return [c.code, c.name, c.semester, c.credits, s.current?.percent ?? '', s.current?.letter ?? '', s.best?.letter ?? '', s.worst?.letter ?? '']
      }),
    ]), 'text/csv')

  return (
    <>
      <PageHeader title="Courses" description="Your courses and their grades. Open GPA for semester and overall results.">
        <button className="btn primary" onClick={() => setParams({ new: '' })}>Add course</button>
      </PageHeader>

      <div className="toolbar" ref={search}>
        <Field label="Search courses" type="search" value={query} onChange={(v) => { setQuery(v); setPage(1) }} placeholder="Press / to search" />
        <button className="btn" aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters(!showFilters)}>
          {showFilters ? 'Hide filters' : 'Show filters'}
        </button>
        <button className="btn" onClick={exportCsv}>Export CSV</button>
      </div>
      {showFilters && (
        <div className="panel filters" id="filters">
          <Field label="Semester" value={semester} onChange={(v) => { setSemester(v); setPage(1) }}
            options={[['', 'All semesters'], ...semesters.map((s): [string, string] => [s, s])]} />
        </div>
      )}
      {semester && (
        <div className="chips">
          <button className="chip" onClick={() => setSemester('')} aria-label={`Remove filter Semester: ${semester}`}>Semester: {semester} ×</button>
          <button className="btn quiet" onClick={reset}>Clear all filters</button>
        </div>
      )}

      {shown.length ? (
        <ul className="course-grid">
          {shown.slice((current - 1) * SIZE, current * SIZE).map((c) => (
            <li key={c.id}>
              <Link to={`/courses/${encodeURIComponent(c.id)}`}>
                <CourseGauge course={c} title={c.code} />
                <span className="muted small">{[c.name, c.semester].filter(Boolean).join(' · ')}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <section className="panel">
        {data.courses.length ? (
          <EmptyState title="No matching courses" body="Nothing matches this search and filter.">
            <button className="btn" onClick={reset}>Clear all filters</button>
          </EmptyState>
        ) : (
          <EmptyState title="Your courses go here" body="Add a course to record scores and see your GPA update.">
            <button className="btn primary" onClick={() => setParams({ new: '' })}>Add your first course</button>
          </EmptyState>
        )}
        </section>
      )}
      <Pagination page={current} pages={pages} onPage={setPage} />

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
      {params.has('new') && <CourseDrawer semester={semester || undefined} onClose={() => setParams({}, { replace: true })} />}
    </>
  )
}
