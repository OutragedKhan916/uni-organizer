import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CourseDrawer from '../components/CourseDrawer'
import CourseGauge from '../components/CourseGauge'
import { download, EmptyState, Field, PageHeader, Pagination, toCsv, useSlashFocus } from '../components/ui'
import { courseStats, semesterRank } from '../lib/gpa'
import { useStore } from '../lib/store'
import GpaSection from './GpaPage'

const SIZE = 12
export default function Courses() {
  const { data } = useStore()
  const { scale } = data.settings
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [semester, setSemester] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [page, setPage] = useState(1)
  const search = useSlashFocus()
  // Opening or closing the new-course drawer must not forget the semester shown in the GPA section.
  const viewed = params.get('semester')
  const keep: Record<string, string> = viewed ? { semester: viewed } : {}
  const add = () => setParams({ ...keep, new: '' })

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
      <PageHeader title="Courses" description="Your GPA, courses and grades.">
        <button className="btn primary" onClick={add}>Add course</button>
      </PageHeader>

      <GpaSection />

      {data.courses.length > 0 && <>
      <h2>All courses</h2>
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
          <EmptyState title="No matching courses" body="Nothing matches this search and filter.">
            <button className="btn" onClick={reset}>Clear all filters</button>
          </EmptyState>
        </section>
      )}
      <Pagination page={current} pages={pages} onPage={setPage} />
      </>}

      {params.has('new') && <CourseDrawer semester={semester || viewed || undefined} onClose={() => setParams(keep, { replace: true })} />}
    </>
  )
}
