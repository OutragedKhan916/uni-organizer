import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import CourseBar from './components/CourseBar'
import { SAVE_LABEL } from './components/AccountSection'
import { courseStats } from './lib/gpa'
import { useSync } from './lib/sync'
import { useStore } from './lib/store'
import CalendarPage from './pages/CalendarPage'
import CourseDetail from './pages/CourseDetail'
import Courses from './pages/Courses'
import GpaPage from './pages/GpaPage'
import SettingsPage from './pages/SettingsPage'
import Tasks from './pages/Tasks'
import Today from './pages/Today'

/** Path, label, and the 24×24 outline icon drawn beside it. */
const NAV = [
  ['/', 'Dashboard', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  ['/tasks', 'Tasks', 'M9 6h11M9 12h11M9 18h11M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2'],
  ['/courses', 'Courses', 'M4 5h7v15H4zM13 5h7v15h-7z'],
  ['/gpa', 'GPA', 'M4 20V11M10 20V4M16 20v-6M3 20h18'],
  ['/calendar', 'Calendar', 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5'],
  ['/settings', 'Settings', 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5h4v4h-4zM6 15h4v4H6z'],
]

export default function App() {
  const { data } = useStore()
  const sync = useSync()
  const semester = data.courses.filter((c) => c.semester === data.settings.currentSemester)
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('theme', next) } catch { /* storage unavailable */ }
  }

  useEffect(() => {
    setOpen(false)
    window.scrollTo(0, 0)
    const section = NAV.find(([to]) => to !== '/' && pathname.startsWith(to))?.[1] ?? 'Dashboard'
    document.title = `${section} · uni-organizer`
  }, [pathname])

  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>
        Skip to content
      </a>
      <header className="sidebar" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
        <Link to="/" className="brand">
          <img src="./icon.svg" alt="" width="24" height="24" />
          uni-organizer
        </Link>
        <button className="btn menu-toggle" aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}>
          {open ? 'Close menu' : 'Open menu'}
        </button>
        <nav id="nav" aria-label="Main" className={open ? 'open' : ''}>
          {NAV.map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/' || to === '/courses'} onClick={() => setOpen(false)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true">
                <path d={icon} />
              </svg>
              {label}
            </NavLink>
          ))}
          {semester.length > 0 && (
            <>
              <h2 className="nav-heading">{data.settings.currentSemester}</h2>
              {semester.map((c) => (
                <NavLink key={c.id} to={`/courses/${encodeURIComponent(c.id)}`} onClick={() => setOpen(false)}>
                  {c.code}
                  <span className="nav-grade">{courseStats(c, data.settings.scale).current?.letter ?? '—'}</span>
                </NavLink>
              ))}
            </>
          )}
        </nav>
        <Link to="/settings" className="sync-status" role="status">{SAVE_LABEL[sync.save]}</Link>
        <button className="btn theme-toggle" onClick={toggleTheme}>
          {theme === 'dark' ? 'Use light mode' : 'Use dark mode'}
        </button>
      </header>
      <main id="main" tabIndex={-1}>
        <div className="page">
          {sync.save === 'offline' && <p className="notice error" role="alert">You are offline, so your latest changes are not saved yet. Keep this tab open until they save.</p>}
          {sync.notice && <p className="notice" role="status">{sync.notice}</p>}
          <Routes>
            <Route path="/" element={<Today />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/courses/:id" element={<CourseDetail />} />
            <Route path="/gpa" element={<GpaPage />} />
            <Route path="/semesters" element={<Navigate to="/settings" replace />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<><h1>Page not found</h1><p><Link to="/">Go to Dashboard</Link></p></>} />
          </Routes>
        </div>
        <CourseBar />
      </main>
    </div>
  )
}
