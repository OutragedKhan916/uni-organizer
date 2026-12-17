export type Assessment = {
  id: string
  name: string
  weight: number
  score: number | null
  /** Set for a category (e.g. 10 quizzes): each grade as a percent, null until graded. `score` is then unused. */
  items?: (number | null)[]
  /** How many of the lowest grades in a category do not count. */
  drop?: number
}

export type Course = {
  id: string
  code: string
  name: string
  credits: number
  semester: string
  instructor: string
  room: string
  schedule: string
  notes: string
  office?: string
  officeHours?: string
  email?: string
  /** Google Calendar colour ID for this subject. */
  color?: string
  /** Official letter grade. When set it overrides the calculated grade. */
  finalLetter: string
  /** 'percent': items have a % weight and a % score. 'points': items have points possible and points earned. */
  basis: 'percent' | 'points'
  /** Total points in the course; only used when basis is 'points'. */
  totalPoints: number
  /** This course's own grading scheme, in the course's units. Empty means use the global scale. */
  scheme: Grade[]
  assessments: Assessment[]
  /** Extra credit added to the course grade, in percent or points to match `basis`. */
  bonus?: number
}

export type TaskKind = 'todo' | 'homework'

export type Task = {
  id: string
  title: string
  kind: TaskKind
  courseId: string
  /** YYYY-MM-DD, or '' for no due date */
  due: string
  notes: string
  done: boolean
  /** Set once the task has been added to Google Calendar */
  eventId?: string
  /** What the event last received, so later edits are sent too. */
  eventKey?: string
}

/** `min` is a percent, or points when the course is points-based. `off` removes the grade from the scheme. */
export type Grade = { letter: string; min: number; points: number; off?: boolean }

export type Settings = {
  currentSemester: string
  priorGpa: number
  priorCredits: number
  /** Credit hours transferred in: they count as hours earned but not toward GPA. */
  transferCredits?: number
  scale: Grade[]
  googleClientId: string
  /** Semesters added by hand, so one with no courses yet still shows up. */
  semesters?: string[]
  /** First and last day of classes (YYYY-MM-DD), by semester name. */
  terms?: Record<string, { start: string; end: string }>
}

export type Data = {
  version: 1; courses: Course[]; tasks: Task[]; settings: Settings
  /** The Google events the app has made, by event ID: what each last received, and when a series starts. */
  calendar?: Record<string, { key: string; from?: string; cal?: 'classes' | 'office' }>
  /** Google IDs of the calendars the app has made. */
  calendars?: { classes?: string; office?: string }
}
