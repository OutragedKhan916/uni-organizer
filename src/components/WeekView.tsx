import { useEffect, useRef } from 'react'
import { formatDay, todayKey, toKey } from '../lib/date'
import type { CalendarEvent } from '../lib/google'
import type { Task } from '../lib/types'
import { sideBySide, textOn, timeRange } from '../lib/week-layout'

export type Entry = { id: string; title: string; task?: Task; event?: CalendarEvent }

export const HOUR = 50
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`

/** Colour of a Google event; tasks and uncoloured events use the theme's classes. */
export const colored = (event?: CalendarEvent) =>
  event?.color ? { background: event.color, color: textOn(event.color), borderLeftColor: event.color } : undefined

/** Seven days against the clock, like Google Calendar's week. */
export default function WeekView({ days, entries, chip, onOpen, onCreate }: {
  days: Date[]
  entries: (key: string) => Entry[]
  chip: (entry: Entry) => React.ReactNode
  onOpen: (entry: Entry) => void
  onCreate: (key: string) => void
}) {
  const scroll = useRef<HTMLDivElement>(null)
  // Opens at the start of the university day.
  useEffect(() => { if (scroll.current) scroll.current.scrollTop = 8 * HOUR - 12 }, [])
  const zone = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts().find((p) => p.type === 'timeZoneName')?.value

  const timed = (day: Date) => {
    const midnight = day.getTime()
    const clamp = (ms: number) => Math.min(1440, Math.max(0, Math.round((ms - midnight) / 60000)))
    return sideBySide(entries(toKey(day)).filter((e) => e.event?.from != null).map((entry) => {
      const from = clamp(entry.event!.from!)
      return { entry, from, to: Math.max(from + 20, clamp(entry.event!.to!)) }
    }))
  }

  return (
    <div className="panel week" ref={scroll} tabIndex={0} role="region" aria-label="Week">
      <div className="week-grid">
        <div className="week-head">
          <span className="week-gutter">{zone}</span>
          {days.map((day) => {
            const key = toKey(day)
            return (
              <button key={key} className={key === todayKey() ? 'week-day today' : 'week-day'} onClick={() => onCreate(key)} aria-label={`Create task due ${formatDay(key)}`}>
                <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <strong>{day.getDate()}</strong>
              </button>
            )
          })}
          <span className="week-gutter">All day</span>
          {days.map((day) => (
            <div key={toKey(day)} className="week-allday">{entries(toKey(day)).filter((e) => e.event?.from == null).map(chip)}</div>
          ))}
        </div>
        <div className="week-hours" aria-hidden="true">
          {HOURS.map((h) => <span key={h} style={{ height: HOUR }}>{h ? hourName(h) : ''}</span>)}
        </div>
        {days.map((day) => (
          <div key={toKey(day)} className="week-column" style={{ height: 24 * HOUR }}>
            {timed(day).map(({ entry, from, to, left, width }) => (
              <button key={entry.id} className="week-event" onClick={() => onOpen(entry)}
                style={{ ...colored(entry.event), top: (from / 60) * HOUR, height: ((to - from) / 60) * HOUR - 2, left: `${left * 100}%`, width: `calc(${width * 100}% - 4px)` }}>
                <strong>{entry.title}</strong>
                <span>{timeRange(from, to)}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
