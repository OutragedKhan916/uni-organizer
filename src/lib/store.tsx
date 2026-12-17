import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { guessSemester } from './date'
import { DEFAULT_SCALE } from './gpa'
import type { Course, Data, Task } from './types'

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export const emptyData = (): Data => ({
  version: 1,
  courses: [],
  tasks: [],
  settings: {
    currentSemester: guessSemester(),
    priorGpa: 0,
    priorCredits: 0,
    scale: DEFAULT_SCALE,
    googleClientId: '',
  },
})

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

/** Turns stored or imported JSON into safe app data. Throws if it is not a uni-organizer backup. */
export function parseData(input: unknown): Data {
  const raw = obj(input)
  if (raw.version !== 1 || !Array.isArray(raw.courses) || !Array.isArray(raw.tasks)) {
    throw new Error('Not a uni-organizer backup')
  }
  const base = emptyData()
  const s = obj(raw.settings)
  const scale = Array.isArray(s.scale)
    ? s.scale.map(obj).map((g) => ({ letter: str(g.letter), min: num(g.min), points: num(g.points) })).filter((g) => g.letter)
    : []
  const calendar: NonNullable<Data['calendar']> = {}
  // Events sent before the app kept this list are known from their tasks.
  for (const t of raw.tasks.map(obj)) if (str(t.eventId)) calendar[str(t.eventId)] = { key: str(t.eventKey) }
  for (const [id, entry] of Object.entries(obj(raw.calendar))) {
    const e = obj(entry)
    calendar[id] = {
      key: str(e.key), ...(str(e.from) ? { from: str(e.from) } : {}),
      ...(e.cal === 'classes' || e.cal === 'office' ? { cal: e.cal } : {}),
    }
  }
  const made = obj(raw.calendars)
  const calendars = { ...(str(made.classes) ? { classes: str(made.classes) } : {}), ...(str(made.office) ? { office: str(made.office) } : {}) }
  const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)
  const terms = Object.fromEntries(Object.entries(obj(s.terms))
    .map(([name, t]) => [name, { start: str(obj(t).start), end: str(obj(t).end) }] as const)
    .filter(([, t]) => isDay(t.start) && isDay(t.end)))
  return {
    ...(Object.keys(calendar).length ? { calendar } : {}),
    ...(Object.keys(calendars).length ? { calendars } : {}),
    version: 1,
    courses: raw.courses.map(obj).map((c): Course => ({
      id: str(c.id) || newId(),
      code: str(c.code),
      name: str(c.name),
      credits: num(c.credits),
      semester: str(c.semester),
      instructor: str(c.instructor),
      room: str(c.room),
      schedule: str(c.schedule),
      notes: str(c.notes),
      finalLetter: str(c.finalLetter),
      basis: c.basis === 'points' ? 'points' : 'percent',
      totalPoints: num(c.totalPoints, 100),
      scheme: (Array.isArray(c.scheme) ? c.scheme : []).map(obj)
        .map((g) => ({ letter: str(g.letter), min: num(g.min), points: num(g.points), ...(g.off === true ? { off: true } : {}) }))
        .filter((g) => g.letter),
      assessments: (Array.isArray(c.assessments) ? c.assessments : []).map(obj).map((a) => ({
        id: str(a.id) || newId(),
        name: str(a.name),
        weight: num(a.weight),
        score: typeof a.score === 'number' && Number.isFinite(a.score) ? a.score : null,
        ...(Array.isArray(a.items) && a.items.length
          ? { items: a.items.map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : null)), drop: num(a.drop) }
          : {}),
      })),
      ...(num(c.bonus) ? { bonus: num(c.bonus) } : {}),
      ...(str(c.office) ? { office: str(c.office) } : {}),
      ...(str(c.officeHours) ? { officeHours: str(c.officeHours) } : {}),
      ...(str(c.email) ? { email: str(c.email) } : {}),
      ...(str(c.color) ? { color: str(c.color) } : {}),
    })),
    tasks: raw.tasks.map(obj).map((t): Task => ({
      id: str(t.id) || newId(),
      title: str(t.title),
      kind: t.kind === 'homework' ? 'homework' : 'todo',
      courseId: str(t.courseId),
      due: /^\d{4}-\d{2}-\d{2}$/.test(str(t.due)) ? str(t.due) : '',
      notes: str(t.notes),
      done: t.done === true,
      eventId: str(t.eventId) || undefined,
      eventKey: str(t.eventKey) || undefined,
    })),
    settings: {
      currentSemester: str(s.currentSemester, base.settings.currentSemester),
      priorGpa: num(s.priorGpa),
      priorCredits: num(s.priorCredits),
      transferCredits: num(s.transferCredits),
      scale: scale.length ? scale : base.settings.scale,
      googleClientId: str(s.googleClientId),
      ...(Object.keys(terms).length ? { terms } : {}),
      semesters: (Array.isArray(s.semesters) ? s.semesters : []).map((n) => str(n)).filter(Boolean),
    },
  }
}

type Store = { data: Data; update: (change: (data: Data) => Data) => void }
const StoreContext = createContext<Store | null>(null)

/** Holds the signed-in person's data in memory only. SyncProvider loads and saves it in their account. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(emptyData)
  const update = useCallback((change: (data: Data) => Data) => setData(change), [])
  return <StoreContext.Provider value={{ data, update }}>{children}</StoreContext.Provider>
}

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('StoreProvider missing')
  return store
}

export const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
