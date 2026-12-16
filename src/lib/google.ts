import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { addDays, fromKey, toKey } from './date'
import { useStore } from './store'
import type { Task } from './types'

const SCOPE = 'https://www.googleapis.com/auth/calendar.events'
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
        }
      }
    }
  }
}

// The access token lives only in memory: it is gone on reload and expires after about an hour.
let token: Token | null = null
const listeners = new Set<() => void>()
function setToken(next: Token | null) {
  token = next
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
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
    oauth
      .initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        callback: (r) => {
          if (r.access_token) setToken({ value: r.access_token, expires: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 })
          else setError('Calendar access was not granted. Connect again and allow calendar access.')
        },
        error_callback: () => setError('The Google sign-in window closed early. Allow pop-ups, then connect again.'),
      })
      .requestAccessToken()
  }, [clientId])

  const disconnect = useCallback(() => {
    if (token) window.google?.accounts.oauth2.revoke(token.value)
    setToken(null)
  }, [])

  return { configured: Boolean(clientId), connected: Boolean(current), token: current?.value ?? '', connect, disconnect, error }
}

async function request(url: string, init: RequestInit = {}) {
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
    setToken(null)
    throw new Error(EXPIRED)
  }
  if (!res.ok) {
    const refused = new Error('Google Calendar refused the request. Check that the Calendar API is enabled for your client ID, then try again.')
    throw Object.assign(refused, { status: res.status })
  }
  return res.json()
}

export type CalendarEvent = { id: string; title: string; days: string[]; time: string; link: string }

export type ApiEvent = {
  id: string
  summary?: string
  htmlLink?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
}

export function toEvent(e: ApiEvent): CalendarEvent | null {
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
  }
}

/** Events between two local days, inclusive. */
export function useCalendarEvents(from: string, to: string) {
  const google = useGoogle()
  const [state, setState] = useState<{ events: CalendarEvent[]; loading: boolean; error: string }>({ events: [], loading: false, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // An expired session keeps its message; there is nothing to fetch without a token.
    if (!google.token) {
      setState((s) => ({ events: [], loading: false, error: s.error }))
      return
    }
    let cancelled = false
    setState({ events: [], loading: true, error: '' })
    ;(async () => {
      const events: CalendarEvent[] = []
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
        const body = (await request(`${API}?${params}`)) as { items?: ApiEvent[]; nextPageToken?: string }
        for (const item of body.items ?? []) {
          const event = toEvent(item)
          if (event) events.push(event)
        }
        page = body.nextPageToken ?? ''
      } while (page && !cancelled)
      if (!cancelled) setState({ events, loading: false, error: '' })
    })().catch((e: Error) => {
      // A 401 clears the token and re-runs this effect, so do not skip on cancel for that case.
      if (!cancelled || e.message === EXPIRED) setState({ events: [], loading: false, error: e.message })
    })
    return () => {
      cancelled = true
    }
  }, [google.token, from, to, attempt])

  return { ...state, reload: () => setAttempt((n) => n + 1), google }
}

/** Everything an event takes from its task. */
export const eventKey = (task: Task) => JSON.stringify([task.title, task.due, task.notes])

/** Tasks whose event is missing or out of date. Finished tasks do not get a new one. */
export const unsynced = (tasks: Task[]) =>
  tasks.filter((t) => t.due && (t.eventId ? t.eventKey !== eventKey(t) : !t.done))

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
  const id = task.eventId ?? `uo${task.id.toLowerCase().replace(/[^a-v0-9]/g, '')}`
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
