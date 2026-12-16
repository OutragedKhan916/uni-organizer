import { Link, useLocation } from 'react-router-dom'
import { useStore } from '../lib/store'

/**
 * Bottom switcher. On Tasks and Calendar its tabs filter the page by course; elsewhere
 * they move between the GPA page and each course of a semester.
 */
export default function CourseBar() {
  const { data } = useStore()
  const { pathname, search } = useLocation()
  const openId = pathname.startsWith('/courses/') ? decodeURIComponent(pathname.slice('/courses/'.length)) : ''
  const open = data.courses.find((c) => c.id === openId)
  const current = data.settings.currentSemester
  const semester = open?.semester ?? ((pathname === '/gpa' && new URLSearchParams(search).get('semester')) || current)
  const courses = data.courses.filter((c) => c.semester === semester)
  const filtering = pathname === '/tasks' || pathname === '/calendar'
  const picked = new URLSearchParams(search).get('course') ?? ''
  const gpaLink = semester === current ? '/gpa' : `/gpa?semester=${encodeURIComponent(semester)}`

  return (
    <nav className="course-bar" aria-label={filtering ? 'Filter by course' : `${semester} courses`}>
      <Link className="fixed home tip" to="/" data-tip="Go to main menu" aria-label="Go to main menu" aria-current={pathname === '/' ? 'page' : undefined}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /></svg>
      </Link>
      {filtering
        ? <Link className="fixed" to={pathname} replace aria-current={picked ? undefined : 'page'}>All</Link>
        : <Link className="fixed" to={gpaLink} aria-current={pathname === '/gpa' ? 'page' : undefined}>GPA</Link>}
      {courses.map((c) => filtering ? (
        <Link key={c.id} to={`${pathname}?course=${encodeURIComponent(c.id)}`} replace aria-current={c.id === picked ? 'true' : undefined}>{c.code}</Link>
      ) : (
        <Link key={c.id} to={`/courses/${encodeURIComponent(c.id)}`} aria-current={c.id === openId ? 'page' : undefined}>{c.code}</Link>
      ))}
    </nav>
  )
}
