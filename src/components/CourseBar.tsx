import { Link, useLocation } from 'react-router-dom'
import { useStore } from '../lib/store'

/** Bottom switcher between the GPA page and each course of a semester. */
export default function CourseBar() {
  const { data } = useStore()
  const { pathname, search } = useLocation()
  const openId = pathname.startsWith('/courses/') ? decodeURIComponent(pathname.slice('/courses/'.length)) : ''
  const open = data.courses.find((c) => c.id === openId)
  if (pathname !== '/gpa' && !open) return null

  const semester = open?.semester ?? (new URLSearchParams(search).get('semester') || data.settings.currentSemester)
  const courses = data.courses.filter((c) => c.semester === semester)
  const gpaLink = semester === data.settings.currentSemester ? '/gpa' : `/gpa?semester=${encodeURIComponent(semester)}`

  return (
    <nav className="course-bar" aria-label={`${semester} courses`}>
      <Link className="fixed" to="/">Home</Link>
      <Link className="fixed" to={gpaLink} aria-current={pathname === '/gpa' ? 'page' : undefined}>GPA</Link>
      {courses.map((c) => (
        <Link key={c.id} to={`/courses/${encodeURIComponent(c.id)}`} aria-current={c.id === openId ? 'page' : undefined}>{c.code}</Link>
      ))}
    </nav>
  )
}
