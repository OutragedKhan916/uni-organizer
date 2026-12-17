import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { CALENDAR_NAMES, taskEventId, type CalendarKind } from './calendar-plan'
import { courseColor, EVENT_COLORS } from './colors'
import { googleServer, type ServerReply } from './google-server'
import { addDays, fromKey, toKey } from './date'
import { useStore } from './store'
import type { Slot } from './office-hours'
import type { Course, Task } from './types'

// Events on your calendars, your calendar list with its colours, and calendars the app itself makes.
const SCOPE = ['calendar.events', 'calendar.calendarlist.readonly', 'calendar.app.created']
  .map((s) => `https://www.googleapis.com/auth/${s}`).join(' ')
const CALENDARS = 'https://www.googleapis.com/calendar/v3/users/me/calendarList'
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const EXPIRED = 'Your Google session ended. Connect Google Calendar again.'

type Token = { value: string; expires: number }
type TokenResponse = { access_token?: string; expires_in?: number }
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string
            scope: string
            callback: (r: TokenResponse) => void
            error_callback?: () => void
          }) => { requestAccessToken: () => void }
          revoke: (token: string) => void
          initCodeClient: (config: {
            client_id: string
            scope: string
            ux_mode: 'popup'
            callback: (r: { code?: string }) => void
            error_callback?: () => void
          }) => { requestCode: () => void }
        }
      }
    }
  }
}

// The access token is kept on this device so a reload stays connected, until Google expires it
// (about an hour) or the person signs out. Renewing it needs a click.
const KEY = 'google-token-2'
function savedToken(): Token | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Token | null
    return saved && saved.expires > Date.now() ? saved : null
  } catch {
    return null
  }
}
let token: Token | null = savedToken()
const listeners = new Set<() => void>()
function setToken(next: Token | null) {
  token = next
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch { /* storage unavailable: connected until reload */ }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** Whether the server keeps this account connected. False until it answers, so the hourly sign-in is used meanwhile. */
let server = false
/** Bumped on sign-out, so an answer still on its way is ignored. */
let session = 0
const serverListeners = new Set<() => void>()
function setServer(next: boolean) {
  server = next
  serverListeners.forEach((l) => l())
}
const watchServer = (l: () => void) => {
  serverListeners.add(l)
  return () => void serverListeners.delete(l)
}

const accept = (r: ServerReply) =>
  setToken({ value: r.access_token!, expires: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 })

let renewing: Promise<void> | null = null
/** Set while the server is deleting the key: asking for a pass then could still be answered with one. */
let leaving: Promise<void> | null = null
/** Gets a fresh pass from the server, if it holds this account's key. */
function renew(): Promise<void> {
  if (leaving) return leaving
  const mine = session
  renewing ??= googleServer({ action: 'token' })
    .then((r) => {
      if (mine !== session) return
      setServer(true)
      if (r.access_token) accept(r)
      // Permission was withdrawn in Google, so the old pass is no good either.
      else if (r.revoked) setToken(null)
    })
    // Not deployed or unreachable: the app carries on with the hourly sign-in.
    .catch(() => { if (mine === session) setServer(false) })
    .finally(() => { renewing = null })
  return renewing
}

/** Signing out of the app also drops the calendar connection on this device. */
export const forgetGoogle = () => {
  session++
  setServer(false)
  setToken(null)
}

/** Keeps the pass fresh while the app is open. Used once, by the signed-in app. */
export function useGoogleSession() {
  const current = useSyncExternalStore(subscribe, () => token)
  useEffect(() => {
    if (!current) void renew()
    // Renew shortly before the pass runs out, and on coming back to a tab that slept through it.
    const timer = current && setTimeout(() => void renew(), Math.max(0, current.expires - Date.now() - 60_000))
    const wake = () => {
      if (document.visibilityState === 'visible' && (!token || token.expires <= Date.now())) void renew()
    }
    document.addEventListener('visibilitychange', wake)
    return () => {
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [current])
}

/** Counts the app's own changes to the calendar, so open views read the events again. */
let revision = 0
const watchers = new Set<() => void>()
export const touchCalendar = () => {
  revision++
  watchers.forEach((l) => l())
}
const watch = (l: () => void) => {
  watchers.add(l)
  return () => void watchers.delete(l)
}

let script: Promise<void> | null = null
function loadScript() {
  script ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement('script')
    el.src = 'https://accounts.google.com/gsi/client'
    el.onload = () => resolve()
    el.onerror = () => {
      script = null
      el.remove()
      reject(new Error('load'))
    }
    document.head.appendChild(el)
  })
  return script
}

export function useGoogle() {
  const { data } = useStore()
  const clientId = data.settings.googleClientId.trim() || GOOGLE_CLIENT_ID
  const current = useSyncExternalStore(subscribe, () => token)
  const [error, setError] = useState('')
  const stays = useSyncExternalStore(watchServer, () => server)

  // Load ahead of time so the sign-in popup opens directly from the click.
  useEffect(() => {
    if (clientId) loadScript().catch(() => setError('Google sign-in could not load. Check your connection or ad blocker, then reload.'))
  }, [clientId])

  const connect = useCallback(() => {
    setError('')
    const oauth = window.google?.accounts.oauth2
    if (!oauth) {
      setError('Google sign-in is still loading. Wait a moment, then connect again.')
      return
    }
    const closed = () => setError('The Google sign-in window closed early. Allow pop-ups, then connect again.')
    const refused = () => setError('Calendar access was not granted. Connect again and allow calendar access.')
    if (server) {
      // A one-time code, which the server swaps for a key that lasts.
      oauth
        .initCodeClient({
          client_id: clientId,
          scope: SCOPE,
          ux_mode: 'popup',
          callback: ({ code }) => {
            if (!code) return refused()
            const mine = session
            googleServer({ action: 'connect', code }).then(
              (r) => { if (mine === session) accept(r) },
              (e: Error) => setError(e.message),
            )
          },
          error_callback: closed,
        })
        .requestCode()
      return
    }
    oauth
      .initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        callback: (r) => {
          if (r.access_token) setToken({ value: r.access_token, expires: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 })
          else refused()
        },
        error_callback: closed,
      })
      .requestAccessToken()
  }, [clientId])

  const disconnect = useCallback(() => {
    if (token) window.google?.accounts.oauth2.revoke(token.value)
    if (server) {
      leaving = googleServer({ action: 'disconnect' })
        .then(() => {}, (e: Error) => setError(e.message))
        .finally(() => { leaving = null })
    }
    session++
    setToken(null)
  }, [])

  return { configured: Boolean(clientId), connected: Boolean(current), stays, token: current?.value ?? '', connect, disconnect, error }
}

async function request(url: string, init: RequestInit = {}, retried = false): Promise<any> {
  if (server && (!token || token.expires <= Date.now())) await renew()
  if (!token || token.expires <= Date.now()) {
    setToken(null)
    throw new Error(EXPIRED)
  }
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token.value}`, 'Content-Type': 'application/json' },
  }).catch(() => {
    throw new Error('Google Calendar is unreachable. Check your connection, then try again.')
  })
  if (res.status === 401) {
    if (server && !retried) {
      await renew()
      return request(url, init, true)
    }
    setToken(null)
    throw new Error(EXPIRED)
  }
  // Deleting answers with no body.
  if (res.status === 204) return null
  if (!res.ok) {
    const refused = new Error('Google Calendar refused the request. Check that the Calendar API is enabled for your client ID, then try again.')
    throw Object.assign(refused, { status: res.status })
  }
  return res.json()
}

export type CalendarEvent = {
  id: string; title: string; days: string[]; time: string; link: string
  /** The event's own colour, else its calendar's. */
  color: string
  /** Start and end in milliseconds; null for all-day events. */
  from: number | null
  to: number | null
}

export type ApiEvent = {
  id: string
  summary?: string
  htmlLink?: string
  colorId?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
}

export function toEvent(e: ApiEvent, calendarColor = ''): CalendarEvent | null {
  const allDay = e.start?.date
  const start = allDay ? fromKey(allDay) : e.start?.dateTime ? new Date(e.start.dateTime) : null
  if (!start) return null
  // All-day end dates are exclusive; timed events may end exactly at midnight.
  const end = allDay
    ? addDays(fromKey(e.end?.date ?? allDay), -1)
    : new Date(new Date(e.end?.dateTime ?? start).getTime() - 1)
  const days: string[] = []
  for (let d = start; days.length < 62; d = addDays(d, 1)) {
    days.push(toKey(d))
    if (toKey(d) >= toKey(end)) break
  }
  return {
    id: e.id,
    title: e.summary || '(No title)',
    days,
    time: allDay ? 'All day' : start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    link: e.htmlLink ?? '',
    color: EVENT_COLORS[e.colorId ?? '']?.hex ?? calendarColor,
    from: allDay ? null : start.getTime(),
    to: allDay ? null : new Date(e.end?.dateTime ?? start).getTime(),
  }
}

type Calendar = { id: string; backgroundColor?: string; selected?: boolean; primary?: boolean }

/** The calendars ticked in Google Calendar. Falls back to the main one if listing is not allowed. */
async function listCalendars(own: string[]): Promise<Calendar[]> {
  try {
    const body = (await request(CALENDARS)) as { items?: Calendar[] }
    const shown = (body.items ?? []).filter((c) => c.selected || c.primary || own.includes(c.id))
    if (shown.length) return shown
  } catch (e) {
    if ((e as Error).message === EXPIRED) throw e
  }
  return [{ id: 'primary' }]
}

/** Events between two local days, inclusive. */
export function useCalendarEvents(from: string, to: string) {
  const google = useGoogle()
  const [state, setState] = useState<{ events: CalendarEvent[]; loading: boolean; error: string }>({ events: [], loading: false, error: '' })
  const [attempt, setAttempt] = useState(0)
  const changed = useSyncExternalStore(watch, () => revision)
  const { data } = useStore()
  // The app's own calendars are shown even before Google ticks them.
  const own = Object.values(data.calendars ?? {}).join(' ')

  useEffect(() => {
    // An expired session keeps its message; there is nothing to fetch without a token.
    if (!google.token) {
      setState((s) => ({ events: [], loading: false, error: s.error }))
      return
    }
    let cancelled = false
    // The events on screen stay while they are read again.
    setState((s) => ({ events: s.events, loading: true, error: '' }))
    ;(async () => {
      const events: CalendarEvent[] = []
      for (const calendar of await listCalendars(own.split(' '))) {
        let page = ''
        do {
          const params = new URLSearchParams({
            timeMin: fromKey(from).toISOString(),
            timeMax: addDays(fromKey(to), 1).toISOString(),
            singleEvents: 'true',
            orderBy: 'startTime',
            maxResults: '250',
            ...(page && { pageToken: page }),
          })
          const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar.id)}/events?${params}`
          const body = (await request(url)) as { items?: ApiEvent[]; nextPageToken?: string }
          for (const item of body.items ?? []) {
            const event = toEvent(item, calendar.backgroundColor)
            if (event) events.push(event)
          }
          page = body.nextPageToken ?? ''
        } while (page && !cancelled)
      }
      if (!cancelled) setState({ events, loading: false, error: '' })
    })().catch((e: Error) => {
      // A 401 clears the token and re-runs this effect, so do not skip on cancel for that case.
      if (!cancelled || e.message === EXPIRED) setState({ events: [], loading: false, error: e.message })
    })
    return () => {
      cancelled = true
    }
  }, [google.token, from, to, attempt, changed, own])

  return { ...state, reload: () => setAttempt((n) => n + 1), google }
}

/**
 * Creates or updates a task's all-day event, with a phone reminder at 9:00 the day before.
 * The event ID comes from the task, so two devices cannot make two events for one task.
 */
export async function saveEvent(task: Task): Promise<string> {
  const event = {
    status: 'confirmed',
    summary: task.title,
    description: task.notes,
    start: { date: task.due },
    end: { date: toKey(addDays(fromKey(task.due), 1)) },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 900 }] },
  }
  const patch = (id: string) => request(`${API}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(event) })
  const id = taskEventId(task)
  const status = (e: unknown) => (e as { status?: number }).status
  if (task.eventId) {
    try {
      await patch(id)
      return id
    } catch (e) {
      // The event is gone for good, so make a new one.
      if (status(e) !== 404 && status(e) !== 410) throw e
      return ((await request(API, { method: 'POST', body: JSON.stringify(event) })) as { id: string }).id
    }
  }
  try {
    await request(API, { method: 'POST', body: JSON.stringify({ ...event, id }) })
  } catch (e) {
    if (status(e) !== 409) throw e
    await patch(id)
  }
  return id
}

const WEEKS = 16
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const eventsOf = (calendarId: string) => `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`

/**
 * A weekly event for one class or office hours slot, from its first day on or after `from`.
 * It runs to `until`, or for 16 weeks. Null when no day falls in between.
 */
export function weeklyEvent(kind: CalendarKind, course: Course, slot: Slot, from: string, until: string | undefined, timeZone: string) {
  let first = fromKey(from)
  while (!slot.days.includes(first.getDay())) first = addDays(first, 1)
  if (until && toKey(first) > until) return null
  const at = (time: string) => ({ dateTime: `${toKey(first)}T${time}:00`, timeZone })
  const office = kind === 'office'
  const details = office
    ? [['Instructor', course.instructor], ['Email', course.email], ['Office', course.office], ['Office hours', course.officeHours]]
    : [['Course', course.name], ['Instructor', course.instructor], ['Room', course.room]]
  const end = until ? `UNTIL=${until.replaceAll('-', '')}T235959Z` : `COUNT=${WEEKS * slot.days.length}`
  return {
    status: 'confirmed',
    summary: office ? `Office hours: ${course.code}${course.instructor ? ` (${course.instructor})` : ''}` : course.code,
    location: (office ? course.office : course.room) ?? '',
    description: details.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n'),
    colorId: courseColor(course),
    start: at(slot.start),
    end: at(slot.end),
    recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${slot.days.map((d) => BYDAY[d]).join(',')};${end}`],
  }
}

/** The app's calendar of this kind: the one of that name it made before, else a new one. */
export async function findOrCreateCalendar(kind: CalendarKind): Promise<string> {
  const summary = CALENDAR_NAMES[kind]
  const description = 'Made by uni-organizer'
  const list = (await request(CALENDARS)) as { items?: { id: string; summary?: string; description?: string; accessRole?: string }[] }
  const found = list.items?.find((c) => c.summary === summary && c.description === description && c.accessRole === 'owner')
  if (found) return found.id
  const made = (await request('https://www.googleapis.com/calendar/v3/calendars', { method: 'POST', body: JSON.stringify({ summary, description }) })) as { id: string }
  return made.id
}

/** Adds or updates a weekly event on the app's calendar. */
export async function saveWeekly(calendarId: string, id: string, event: object): Promise<void> {
  try {
    await request(eventsOf(calendarId), { method: 'POST', body: JSON.stringify({ ...event, id }) })
  } catch (e) {
    if ((e as { status?: number }).status !== 409) throw e
    await request(`${eventsOf(calendarId)}/${id}`, { method: 'PATCH', body: JSON.stringify(event) })
  }
}

/** Removes an event the app made, from the main calendar unless another is given. One already gone counts as removed. */
export async function deleteEvent(id: string, calendarId = 'primary'): Promise<void> {
  try {
    await request(`${eventsOf(calendarId)}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  } catch (e) {
    const { status } = e as { status?: number }
    if (status !== 404 && status !== 410) throw e
  }
}

/** Prefilled Google Calendar page; works without any setup. */
export function templateLink(title: string, day: string, notes: string) {
  const compact = (key: string) => key.replaceAll('-', '')
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${compact(day)}/${compact(toKey(addDays(fromKey(day), 1)))}`,
    details: notes,
  })
  return `https://calendar.google.com/calendar/render?${params}`
}
