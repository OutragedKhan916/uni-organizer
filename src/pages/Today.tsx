import { Link } from 'react-router-dom'
import { EmptyState, PageHeader, useDelayed } from '../components/ui'
import { addDays, dueLabel, formatDay, todayKey, toKey } from '../lib/date'
import { useCalendarEvents } from '../lib/google'
import { courseStats, formatGpa, formatPercent, gpa } from '../lib/gpa'
import { NAV } from '../lib/nav'
import { useStore } from '../lib/store'
import { byDue } from '../lib/tasks'

export default function Today() {
  const { data } = useStore()
  const { settings, courses, tasks } = data
  const today = todayKey()
  const week = toKey(addDays(new Date(), 7))
  const { events, loading, error, reload, google } = useCalendarEvents(today, week)
  const slow = useDelayed(loading)

  const semester = courses.filter((c) => c.semester === settings.currentSemester)
  const term = gpa(semester, settings.scale, 'current')
  const total = gpa(courses, settings.scale, 'current', { gpa: settings.priorGpa, credits: settings.priorCredits })
  const open = tasks.filter((t) => !t.done).sort(byDue)
  const overdue = open.filter((t) => t.due && t.due < today).length
  const dueSoon = open.filter((t) => t.due >= today && t.due <= week).length

  const tiles = [
    { label: 'Cumulative GPA', value: formatGpa(total.gpa), note: `${total.credits} graded credits${settings.transferCredits ? ` + ${settings.transferCredits} transfer` : ''}`, state: '' },
    { label: 'Credits this semester', value: String(semester.reduce((sum, c) => sum + c.credits, 0)), note: `${semester.length} courses`, state: '' },
    { label: 'Due in 7 days', value: String(dueSoon), note: 'Open tasks', state: '' },
    { label: 'Overdue', value: String(overdue), note: overdue ? '! Needs attention' : '✓ All caught up', state: overdue ? 'alert' : 'ok' },
  ]

  const days = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(new Date(), i)
    const key = toKey(date)
    return { key, date: date.getDate(), count: open.filter((t) => t.due === key).length }
  })
  const busiest = Math.max(...days.map((d) => d.count))

  const byCourse = [...courses.map((c) => ({ id: c.id, label: c.code })), { id: '', label: 'No course' }]
    .map((c) => ({ ...c, count: open.filter((t) => (courses.some((x) => x.id === t.courseId) ? t.courseId : '') === c.id).length }))
    .filter((c) => c.count)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  const ranked = semester
    .map((c) => ({ course: c, result: courseStats(c, settings.scale).current }))
    .sort((a, b) => (b.result?.percent ?? -1) - (a.result?.percent ?? -1))

  const maxGpa = Math.max(1, ...settings.scale.map((g) => g.points))

  const notes: Record<string, string> = {
    '/tasks': open.length ? `${open.length} open` : 'Nothing open',
    '/courses': `${semester.length} this semester`,
    '/gpa': total.gpa === null ? 'No grades yet' : `${formatGpa(total.gpa)} cumulative`,
    '/calendar': dueSoon ? `${dueSoon} due this week` : 'Nothing due this week',
    '/settings': settings.currentSemester,
  }

  return (
    <>
      <PageHeader title="Main menu" description={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} />
      <nav className="main-menu" aria-label="Sections of uni-organizer">
        {NAV.filter(([to]) => to !== '/').map(([to, label, icon]) => (
          <Link key={to} to={to} className="panel">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
            <strong>{label}</strong>
            <span className="muted small">{notes[to]}</span>
          </Link>
        ))}
      </nav>
      {!courses.length && !tasks.length && (
        <section className="panel">
          <EmptyState title="Set up your semester" body="Add your courses to track grades and GPA, then add the work that is due.">
            <Link className="btn primary" to="/courses?new">Add your first course</Link>
            <Link className="btn" to="/settings">Import a backup</Link>
          </EmptyState>
        </section>
      )}
      <div className="dash">
        <section className="panel dash-wide" aria-labelledby="due-chart">
          <h2 id="due-chart" className="dash-title">Due in the next 14 days</h2>
          {busiest === 0 ? (
            <EmptyState title="Nothing due soon" body="Give tasks a due date to see your busiest days."><Link className="btn" to="/tasks?new">Create task</Link></EmptyState>
          ) : <ol className="bars">
            {days.map((d) => (
              <li key={d.key} title={`${formatDay(d.key)}: ${d.count} due`}>
                <span className="bar-track">
                  {d.count > 0 && <span className="bar" style={{ height: `${(d.count / busiest) * 80}%` }}><b>{d.count}</b></span>}
                </span>
                <span aria-hidden="true">{d.date}</span>
                <span className="sr-only">{formatDay(d.key)}: {d.count} due</span>
              </li>
            ))}
          </ol>}
        </section>

        <section className="panel dash-narrow" aria-labelledby="by-course">
          <h2 id="by-course" className="dash-title">Open tasks by course</h2>
          {byCourse.length ? (
            <ul className="meters">
              {byCourse.map((c) => (
                <li key={c.id}>
                  <span>{c.label}</span><b>{c.count}</b>
                  <i style={{ width: `${(c.count / byCourse[0].count) * 100}%` }} />
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No open tasks" body="Create a task to see your workload by course."><Link className="btn" to="/tasks?new">Create task</Link></EmptyState>}
        </section>

        <dl className="dash-tiles">
          {tiles.map((t) => (
            <div key={t.label} className={`panel stat ${t.state}`}>
              <dt>{t.label}</dt>
              <dd className="value">{t.value}</dd>
              <dd className="muted small">{t.note}</dd>
            </div>
          ))}
        </dl>

        <section className="panel dash-third" aria-labelledby="term-gpa">
          <h2 id="term-gpa" className="dash-title">Semester GPA</h2>
          <div className="dial">
            <svg viewBox="0 0 120 66" aria-hidden="true">
              <path d="M10 60a50 50 0 0 1 100 0" />
              {term.gpa !== null && term.gpa > 0 && (
                <path className="fill" d="M10 60a50 50 0 0 1 100 0" pathLength="100" strokeDasharray={`${Math.min(100, (term.gpa / maxGpa) * 100)} 100`} />
              )}
            </svg>
            <p className="value">{formatGpa(term.gpa)}</p>
            <p className="muted small">out of {maxGpa.toFixed(1)} · {settings.currentSemester}</p>
          </div>
        </section>

        <section className="panel dash-third" aria-labelledby="ranking">
          <h2 id="ranking" className="dash-title">Course standings</h2>
          {ranked.length ? (
            <ol className="meters">
              {ranked.map(({ course, result }) => (
                <li key={course.id}>
                  <Link to={`/courses/${encodeURIComponent(course.id)}`}>{course.code}</Link>
                  <b>{result ? `${result.percent === null ? '' : `${formatPercent(result.percent)} · `}${result.letter}` : '—'}</b>
                  <i style={{ width: `${Math.min(100, result?.percent ?? 0)}%` }} />
                </li>
              ))}
            </ol>
          ) : <EmptyState title="No courses this semester" body="Add a course to compare your grades."><Link className="btn" to="/courses?new">Add course</Link></EmptyState>}
        </section>

        <section className="panel dash-half" aria-labelledby="next-tasks">
          <div className="panel-head"><h2 id="next-tasks">Next up</h2><Link to="/tasks">View all tasks</Link></div>
          {open.length ? (
            <ul className="rows">
              {open.slice(0, 6).map((t) => (
                <li key={t.id}>
                  <Link to={`/tasks?open=${encodeURIComponent(t.id)}`}>{t.title}</Link>
                  <span className={t.due && t.due < today ? 'overdue small' : 'muted small'}>
                    {[courses.find((c) => c.id === t.courseId)?.code, dueLabel(t.due, false)].filter(Boolean).join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={tasks.length ? 'Nothing left to do' : 'No tasks yet'} body="New tasks show up here, soonest first."><Link className="btn" to="/tasks?new">Create a task</Link></EmptyState>
          )}
        </section>
        <section className="panel dash-half" aria-labelledby="next-events" aria-busy={loading}>
          <div className="panel-head"><h2 id="next-events">Calendar, next 7 days</h2><Link to="/calendar">Open calendar</Link></div>
          {!google.connected ? (
            <EmptyState title="Calendar not connected" body="Connect Google Calendar to see classes and events beside your work.">
              {google.configured
                ? <button className="btn" onClick={google.connect}>Connect Google Calendar</button>
                : <Link className="btn" to="/settings">Set up Google Calendar</Link>}
            </EmptyState>
          ) : loading ? (
            !slow ? null : <div className="skeleton" role="status"><span className="sr-only">Loading events</span><i /><i /><i /></div>
          ) : error ? (
            <div className="empty"><p className="field-error" role="alert">{error}</p><button className="btn" onClick={reload}>Reload events</button></div>
          ) : events.length ? (
            <ul className="rows">
              {events.slice(0, 8).map((e) => (
                <li key={e.id}>
                  <a href={e.link} target="_blank" rel="noreferrer">{e.title}</a>
                  <span className="muted small">{formatDay(e.days[0] < today ? today : e.days[0])} · {e.time}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No events this week" body="Events from your primary Google calendar show up here."><Link className="btn" to="/calendar">Open calendar</Link></EmptyState>
          )}
          {!google.connected && error && <p className="field-error pad" role="alert">{error}</p>}
          {google.error && <p className="field-error pad" role="alert">{google.error}</p>}
        </section>
      </div>
    </>
  )
}
