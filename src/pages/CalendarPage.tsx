import { useState } from 'react'
import { Link } from 'react-router-dom'
import TaskDrawer from '../components/TaskDrawer'
import { Drawer, Field, PageHeader, useSlashFocus } from '../components/ui'
import WeekView, { colored, type Entry } from '../components/WeekView'
import { addDays, formatDay, todayKey, toKey } from '../lib/date'
import { useCalendarEvents, type CalendarEvent } from '../lib/google'
import { IMPORT_PLACEHOLDER } from '../lib/import-schedule'
import { parseOfficeHours } from '../lib/office-hours'
import { useStore } from '../lib/store'
import type { Task } from '../lib/types'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const VISIBLE = 3

/** The current semester's first and last day, which classes repeat between. */
function TermDates() {
  const { data, update } = useStore()
  const name = data.settings.currentSemester
  const saved = data.settings.terms?.[name]
  const [start, setStart] = useState(saved?.start ?? '')
  const [end, setEnd] = useState(saved?.end ?? '')
  const backwards = Boolean(start && end && end < start)
  const change = (nextStart: string, nextEnd: string) => {
    setStart(nextStart)
    setEnd(nextEnd)
    if (nextStart && nextEnd && nextEnd >= nextStart) {
      update((d) => ({ ...d, settings: { ...d.settings, terms: { ...d.settings.terms, [name]: { start: nextStart, end: nextEnd } } } }))
    }
  }
  return (
    <>
      <div className="term-dates">
        <Field label={`${name}: first day of classes`} type="date" value={start} onChange={(v) => change(v, end)} />
        <Field label="Last day of classes" type="date" value={end} onChange={(v) => change(start, v)} error={backwards ? 'Choose a day after the first one.' : ''} submitted />
      </div>
      {!saved && data.courses.some((c) => c.semester === name && c.schedule.trim()) && (
        <p className="notice" role="status">Set both dates to put your classes on Google Calendar.</p>
      )}
    </>
  )
}

export default function CalendarPage() {
  const { data } = useStore()
  const [view, setView] = useState<'week' | 'month'>('week')
  const [anchor, setAnchor] = useState(() => new Date())
  const [query, setQuery] = useState('')
  const [show, setShow] = useState('all')
  const [showFilters, setShowFilters] = useState(false)
  const [drawer, setDrawer] = useState<{ task?: Task; due?: string } | null>(null)
  const [preview, setPreview] = useState<CalendarEvent | null>(null)
  const [dayList, setDayList] = useState('')
  const [importNote, setImportNote] = useState('')
  const search = useSlashFocus()
  const unread = data.courses
    .filter((c) => c.semester === data.settings.currentSemester && [c.schedule, c.officeHours].some((t) => t?.trim() && !parseOfficeHours(t)))
    .map((c) => c.code)

  const month = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const weekly = view === 'week'
  const start = weekly ? addDays(anchor, -anchor.getDay()) : addDays(month, -month.getDay())
  const weeks = weekly ? 1 : Math.ceil((month.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7)
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const { events, loading, error, reload, google } = useCalendarEvents(toKey(days[0]), toKey(days[days.length - 1]))

  const needle = query.trim().toLowerCase()
  const matches = (title: string) => !needle || title.toLowerCase().includes(needle)
  const tasks = show === 'events' ? [] : data.tasks.filter((t) => t.due && matches(t.title))
  // Events created from a task are already shown as that task.
  const linked = new Set(tasks.map((t) => t.eventId))
  const visibleEvents = show === 'tasks' ? [] : events.filter((e) => !linked.has(e.id) && matches(e.title))
  const entries = (key: string): Entry[] => [
    ...tasks.filter((t) => t.due === key).map((task) => ({ id: task.id, title: task.title, task })),
    ...visibleEvents.filter((e) => e.days.includes(key)).map((event, i) => ({ id: `${event.id}:${i}`, title: event.title, event })),
  ]
  const monthPrefix = toKey(month).slice(0, 7)
  const empty = !days.some((d) => (weekly || toKey(d).startsWith(monthPrefix)) && entries(toKey(d)).length)

  const step = (n: number) => setAnchor(weekly ? addDays(anchor, 7 * n) : new Date(month.getFullYear(), month.getMonth() + n, 1))
  const named = (d: Date) => d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const title = !weekly || days[0].getMonth() === days[days.length - 1].getMonth()
    ? named(weekly ? days[0] : month)
    : `${days[0].toLocaleDateString(undefined, { month: 'short' })} – ${days[6].toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`
  const open = (entry: Entry) => {
    setDayList('')
    if (entry.task) setDrawer({ task: entry.task })
    else setPreview(entry.event ?? null)
  }
  const reset = () => { setShow('all'); setQuery('') }
  const chip = (entry: Entry) => (
    <button
      key={entry.id}
      className={entry.task ? `entry task${entry.task.done ? ' done' : ''}` : 'entry event'}
      style={colored(entry.event)}
      onClick={() => open(entry)}
    >
      <span className="sr-only">{entry.task ? 'Task: ' : 'Google event: '}</span>{entry.title}
    </button>
  )

  return (
    <>
      <PageHeader title="Calendar" description="Task due dates and your Google Calendar events, by week or month.">
        <button className="btn primary" onClick={() => setDrawer({ due: todayKey() })}>Create task</button>
      </PageHeader>

      <div className="month-bar">
        <button className="btn" onClick={() => step(-1)} aria-label={`Show previous ${view}`}>‹</button>
        <h2 aria-live="polite">{title}</h2>
        <button className="btn" onClick={() => step(1)} aria-label={`Show next ${view}`}>›</button>
        <button className="btn" onClick={() => setAnchor(new Date())}>Show today</button>
        <div className="view-toggle" role="group" aria-label="Calendar view">
          {(['week', 'month'] as const).map((v) => (
            <button key={v} className="btn" aria-pressed={view === v} onClick={() => setView(v)}>{v === 'week' ? 'Week' : 'Month'}</button>
          ))}
        </div>
        {google.configured ? (
          // Reloads Google events; when Google's session has ended, this same press renews it.
          <button className="icon-btn refresh push tip tip-left" data-tip="Refresh calendar" aria-label="Refresh calendar" disabled={loading}
            onClick={google.connected ? reload : google.connect}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 11-2.4-5.7M20 4v5h-5" /></svg>
          </button>
        ) : <Link className="btn push" to="/settings">Set up Google Calendar</Link>}
      </div>
      <div className="actions">
        <button className="btn" onClick={() => setImportNote(IMPORT_PLACEHOLDER)}>Import schedule</button>
      </div>
      <TermDates key={data.settings.currentSemester} />
      {importNote && <p className="notice" role="status">{importNote}</p>}
      {unread.length > 0 && <p className="notice error" role="status">Some class times or office hours for {unread.join(', ')} could not be read. Write them like “TR 2:00-3:00 pm”.</p>}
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
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="calendar-key">
      <p className="legend small muted"><span className="key task" /> Task <span className="key event" /> Google event</p>
      <p className="small muted" role="status">
        {loading ? 'Loading Google events…' : !empty ? '' : query || show !== 'all' ? `Nothing matches this ${view}.` : `Nothing scheduled this ${view}. Select a date to create a task.`}
      </p>
      </div>

      {weekly ? (
        <WeekView days={days} entries={entries} chip={chip} onOpen={open} onCreate={(due) => setDrawer({ due })} />
      ) : (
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
      )}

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
      {drawer && <TaskDrawer key={drawer.task?.id ?? drawer.due} task={drawer.task} defaults={{ due: drawer.due ?? '' }} onClose={() => setDrawer(null)} />}
    </>
  )
}
