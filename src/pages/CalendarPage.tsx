import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import TaskDrawer from '../components/TaskDrawer'
import { Drawer, Field, PageHeader, useSlashFocus, useDelayed } from '../components/ui'
import { addDays, formatDay, todayKey, toKey } from '../lib/date'
import { useCalendarEvents, type CalendarEvent } from '../lib/google'
import { useStore } from '../lib/store'
import type { Task } from '../lib/types'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const VISIBLE = 3
const thisMonth = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)

type Entry = { id: string; title: string; task?: Task; event?: CalendarEvent }

export default function CalendarPage() {
  const { data } = useStore()
  const [month, setMonth] = useState(thisMonth)
  const [query, setQuery] = useState('')
  const [show, setShow] = useState('all')
  const [showFilters, setShowFilters] = useState(false)
  const [drawer, setDrawer] = useState<{ task?: Task; due?: string } | null>(null)
  const [preview, setPreview] = useState<CalendarEvent | null>(null)
  const [dayList, setDayList] = useState('')
  const search = useSlashFocus()
  const [params] = useSearchParams()
  const course = data.courses.find((c) => c.id === params.get('course'))

  const start = addDays(month, -month.getDay())
  const weeks = Math.ceil((month.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7)
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const { events, loading, error, reload, google } = useCalendarEvents(toKey(days[0]), toKey(days[days.length - 1]))
  const slow = useDelayed(loading)

  const needle = query.trim().toLowerCase()
  const matches = (title: string) => !needle || title.toLowerCase().includes(needle)
  const tasks = show === 'events' ? [] : data.tasks.filter((t) => t.due && (!course || t.courseId === course.id) && matches(t.title))
  // Events created from a task are already shown as that task.
  const linked = new Set(tasks.map((t) => t.eventId))
  // Google events carry no course, so a course tab keeps those whose title names its code.
  const squash = (text: string) => text.toLowerCase().replace(/\s+/g, '')
  const visibleEvents = show === 'tasks' ? [] : events.filter((e) =>
    !linked.has(e.id) && (!course || squash(e.title).includes(squash(course.code))) && matches(e.title))
  const entries = (key: string): Entry[] => [
    ...tasks.filter((t) => t.due === key).map((task) => ({ id: task.id, title: task.title, task })),
    ...visibleEvents.filter((e) => e.days.includes(key)).map((event) => ({ id: event.id, title: event.title, event })),
  ]
  const monthPrefix = toKey(month).slice(0, 7)
  const monthEmpty = !days.some((d) => toKey(d).startsWith(monthPrefix) && entries(toKey(d)).length)

  const step = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const reset = () => { setShow('all'); setQuery('') }
  const chip = (entry: Entry) => (
    <button
      key={entry.id}
      className={entry.task ? `entry task${entry.task.done ? ' done' : ''}` : 'entry event'}
      onClick={() => {
        setDayList('')
        if (entry.task) setDrawer({ task: entry.task })
        else setPreview(entry.event ?? null)
      }}
    >
      <span className="sr-only">{entry.task ? 'Task: ' : 'Google event: '}</span>{entry.title}
    </button>
  )

  return (
    <>
      <PageHeader title="Calendar" description="Task due dates and your Google Calendar events, by month.">
        <button className="btn primary" onClick={() => setDrawer({ due: todayKey() })}>Create task</button>
      </PageHeader>

      <div className="month-bar">
        <button className="btn" onClick={() => step(-1)} aria-label="Show previous month">‹</button>
        <h2 aria-live="polite">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button className="btn" onClick={() => step(1)} aria-label="Show next month">›</button>
        <button className="btn" onClick={() => setMonth(thisMonth())}>Show today</button>
        {!google.connected && (google.configured
          ? <button className="btn push" onClick={google.connect}>Connect Google Calendar</button>
          : <Link className="btn push" to="/settings">Set up Google Calendar</Link>)}
        {google.connected && <button className="btn push" onClick={reload}>Reload events</button>}
      </div>
      <div className="toolbar" ref={search}>
        <Field label="Search calendar" type="search" value={query} onChange={setQuery} placeholder="Press / to search" />
        <button className="btn" aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters(!showFilters)}>
          {showFilters ? 'Hide filters' : 'Show filters'}
        </button>
      </div>
      {showFilters && (
        <div className="panel filters" id="filters">
          <Field label="Show" value={show} onChange={setShow} options={[['all', 'Tasks and events'], ['tasks', 'Tasks only'], ['events', 'Google events only']]} />
        </div>
      )}
      {(show !== 'all' || query) && (
        <div className="chips"><button className="btn quiet" onClick={reset}>Clear all filters</button></div>
      )}
      {(error || google.error) && <p className="notice error" role="alert">{error || google.error}</p>}
      <div className="calendar-key">
      <p className="legend small muted"><span className="key task" /> Task <span className="key event" /> Google event{course && ` · showing ${course.code} tasks, and events with ${course.code} in the title`}</p>
      <p className="small muted" role="status">
        {loading ? (slow ? 'Loading Google events…' : '') : !monthEmpty ? '' : query || show !== 'all' ? 'Nothing matches this month.' : (
          <><strong>Nothing scheduled this month.</strong> Add a due date to plan your work. <button className="row-link" onClick={() => setDrawer({ due: toKey(month) })}>Create task</button></>
        )}
      </p>
      </div>

      <div className="panel calendar" aria-busy={loading}>
        {WEEKDAYS.map((d) => <div key={d} className="weekday">{d}</div>)}
        {days.map((day) => {
          const key = toKey(day)
          const list = entries(key)
          return (
            <div key={key} className={`day${key.startsWith(monthPrefix) ? '' : ' outside'}`}>
              <button className={`date${key === todayKey() ? ' today' : ''}`} onClick={() => setDrawer({ due: key })} aria-label={`Create task due ${formatDay(key)}`}>
                {day.getDate()}
              </button>
              {list.slice(0, VISIBLE).map(chip)}
              {list.length > VISIBLE && <button className="entry more" onClick={() => setDayList(key)}>Show {list.length - VISIBLE} more</button>}
              {list.length > 0 && <button className="day-count" onClick={() => setDayList(key)} aria-label={`Show ${list.length} items on ${formatDay(key)}`}>{list.length}</button>}
            </div>
          )
        })}
      </div>

      {dayList && (
        <Drawer title={formatDay(dayList)} onClose={() => setDayList('')}>
          <div className="day-list">{entries(dayList).map(chip)}</div>
          <button className="btn" onClick={() => { setDrawer({ due: dayList }); setDayList('') }}>Create task on this day</button>
        </Drawer>
      )}
      {preview && (
        <Drawer title={preview.title} onClose={() => setPreview(null)}>
          <p>{formatDay(preview.days[0])}{preview.days.length > 1 && ` to ${formatDay(preview.days[preview.days.length - 1])}`} · {preview.time}</p>
          {preview.link && <p><a href={preview.link} target="_blank" rel="noreferrer">Open in Google Calendar (new tab)</a></p>}
        </Drawer>
      )}
      {drawer && <TaskDrawer key={drawer.task?.id ?? drawer.due} task={drawer.task} defaults={{ due: drawer.due ?? '', courseId: course?.id ?? '' }} onClose={() => setDrawer(null)} />}
    </>
  )
}
