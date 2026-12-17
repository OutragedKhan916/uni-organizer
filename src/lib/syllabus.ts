import { DEFAULT_SCHEME } from './gpa'
import { parseOfficeHours } from './office-hours'
import type { Grade } from './types'

export type Section = { name: string; schedule: string; room: string }

/** What could be read from a syllabus. Anything not found is left empty for the person to fill in. */
export type Syllabus = {
  code: string
  name: string
  credits: string
  semester: string
  instructor: string
  email: string
  office: string
  officeHours: string
  sections: Section[]
  /** `count` is set when the item is made of several grades; `countFrom` says where the number came from. */
  assessments: { name: string; weight: number; count?: number; drop?: number; countFrom?: 'stated' | 'schedule' }[]
  scale: Grade[]
  dates: { title: string; date: string }[]
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEKDAY = '(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\\.?,?'
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'
const TIMES = /\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s*(?:-|–|—|to)\s*\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?/i

const clean = (text: string) => text.replace(/[●•▪]/g, ' ').replace(/\s*\|\s*/g, ' | ').replace(/^[\s|:]+|[\s|:]+$/g, '').trim()
const cells = (line: string) => clean(line).split('|').map((c) => c.trim()).filter(Boolean)
const first = (text: string, pattern: RegExp) => text.match(pattern)?.[1]?.trim() ?? ''

function courseTitle(lines: string[], fileName: string) {
  for (const line of lines) {
    const m = line.match(/\b([A-Z]{3,4})\s?(\d{3}[A-Z]?)\s*[:–—-]\s*([^|]+)/)
    if (m) return { code: `${m[1]} ${m[2]}`, name: m[3].trim() }
  }
  const m = `${lines.join('\n')}\n${fileName}`.match(/\b([A-Z]{3,4})[ -]?(\d{3}[A-Z]?)(?![\dA-Za-z])/)
  return { code: m ? `${m[1]} ${m[2]}` : '', name: '' }
}

function term(text: string, fileName: string) {
  const m = `${text}\n${fileName}`.match(/(?<![a-z])(spring|summer|fall|winter)[\s_-]*(20\d{2})(?!\d)/i)
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}`
  // File names such as "F26-CMP220L-Syllabus".
  const short = fileName.match(/(?:^|[^A-Za-z])(F|S|SU)(\d{2})(?!\d)/i)
  if (!short) return ''
  const season: Record<string, string> = { F: 'Fall', S: 'Spring', SU: 'Summer' }
  return `${season[short[1].toUpperCase()]} 20${short[2]}`
}

function instructorName(lines: string[]) {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/(?:faculty name|instructor(?: name)?\s*:|name and contact information of instructor\s*:?)(.*)$/i)
    if (!m) continue
    const name = cells(m[1])[0] ?? cells(lines[i + 1] ?? '')[0] ?? ''
    if (name && !/[@:]|information/i.test(name)) return name
  }
  return ''
}

function officeRoom(lines: string[]) {
  for (let i = 0; i < lines.length; i++) {
    const labelled = lines[i].match(/\boffice\s*(?:location|room)?\s*:\s*([^|]+)/i)
    if (labelled) return labelled[1].trim()
    // A table headed Office | Telephone | Email, with the values on the next row.
    if (/\boffice\b.*\btele?phone\b/i.test(lines[i])) return cells(lines[i + 1] ?? '')[0] ?? ''
  }
  return ''
}

/** Only times the calendar export can read are kept; "will be posted" and the like are left blank. */
function officeHoursText(lines: string[]) {
  const at = lines.findIndex((l) => /office hours?\s*:/i.test(l))
  if (at < 0) return ''
  const found: string[] = []
  const after = [lines[at].replace(/^.*office hours?\s*:/i, ''), ...lines.slice(at + 1, at + 5)]
  for (const line of after) {
    const text = clean(line.replace(/\|/g, ' ')).replace(/\s+/g, ' ')
    if (parseOfficeHours(text)) found.push(text)
    else if (text) break
  }
  return found.join('; ')
}

function classSections(lines: string[]): Section[] {
  const from = lines.findIndex((l) => /\bsections?\b|\bCRN\b|class (?:time|schedule|meeting)|lecture time/i.test(l))
  if (from < 0) return []
  const rest = lines.slice(from)
  const end = rest.findIndex((l, i) => i > 0 && /\binstructor\b|office hours/i.test(l))
  const block = end < 0 ? rest.slice(0, 20) : rest.slice(0, end)
  return block.flatMap((line, i) => {
    const time = line.match(TIMES)?.[0]
    if (!time) return []
    // A table row is often split over the lines just above and below its time.
    const near = [block[i - 1], line, block[i + 1]].filter((l) => l && (l === line || !TIMES.test(l))).join(' ')
    const days = [...new Set(near.match(/\b(?:sun|mon|tue|wed|thu)[a-z]*/gi)?.map((d) => d.slice(0, 3)) ?? [])].join(', ')
    const number = first(near, /\bsec(?:tion|\.)?\s*\(?\s*(\d{1,3})\b/i)
    const room = cells(line.slice(line.indexOf(time) + time.length))[0] ?? ''
    return [{ name: number ? `Section ${number}` : `${days} ${time}`.trim(), schedule: `${days} ${time}`.trim(), room }]
  })
}

const FULL_DATE = new RegExp(`\\b${MONTH}\\s+(\\d{1,2}),?\\s+(20\\d{2})\\b`, 'gi')
const dateKey = (year: string | number, month: string, day: string | number) =>
  `${year}-${String(MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`

/** Full dates beside a weights row, and on the date-only lines under it: one task for each. */
function tableDates(lines: string[], names: string[]) {
  return names.flatMap((name) => {
    const at = lines.findIndex((l) => clean(l).replace(/\s*\|\s*/g, ' ').startsWith(name) && /%/.test(l))
    if (at < 0) return []
    const dates = [...lines[at].matchAll(FULL_DATE)]
    for (let i = at + 1; i < lines.length && !clean(lines[i].replace(FULL_DATE, '')); i++) dates.push(...lines[i].matchAll(FULL_DATE))
    const title = name.replace(/\s*\([^)]*\)/g, '').trim()
    const one = title.replace(/zzes\b/i, 'z').replace(/s\b/i, '')
    return dates.map((m, i) => ({ title: dates.length > 1 ? `${one} ${i + 1}` : title, date: dateKey(m[3], m[1], m[2]) }))
  })
}

/** The rows of the weights table, from its "Weight" heading to its total or the next heading. */
function weights(lines: string[]) {
  const from = lines.findIndex((l) => /\bweight\b|grading (?:distribution|breakdown)|grade distribution/i.test(l))
  if (from < 0) return []
  const found: Syllabus['assessments'] = []
  for (let i = from + 1; i < lines.length && i < from + 30; i++) {
    const line = clean(lines[i])
    if (/^total\b|policy|graded work|explanation/i.test(line)) break
    const m = line.match(/^(.*?)[\s|:(–—-]+(\d{1,3}(?:\.\d+)?)\s*%/)
    if (!m) continue
    let name = m[1].replace(/\s*\|\s*/g, ' ').trim()
    // "Reading Quizzes/" wraps onto the next line.
    if (name.endsWith('/')) name = `${name} ${clean(lines[i + 1] ?? '')}`
    if (name && Number(m[2]) > 0 && Number(m[2]) <= 100) found.push({ name, weight: Number(m[2]) })
  }
  return found
}

function gradeScale(text: string): Grade[] {
  const rows = text.matchAll(/(\d{2}(?:\.\d+)?)\s*[–—-]\s*\d{2,3}(?:\.\d+)?\s*\|\s*([0-4](?:\.\d+)?)\s*\|\s*([ABCD][+−-]?)(?![A-Za-z])/g)
  const scale = [...rows].map((m) => ({ letter: m[3].replace('−', '-'), min: Number(m[1]), points: Number(m[2]) }))
  if (!scale.length) {
    // "A- | >=91 and < 95": the syllabus gives no grade points, so the usual ones are used.
    for (const [, letter, min] of text.matchAll(/^\s*([ABCD][+−-]?)\s*\|?\s*(?:>=|≥)\s*(\d{2}(?:\.\d+)?)/gm)) {
      const name = letter.replace('−', '-')
      const points = DEFAULT_SCHEME.find((g) => g.letter === name)?.points
      if (points !== undefined) scale.push({ letter: name, min: Number(min), points })
    }
  }
  // A partly read scale would grade wrongly, so take it only when most of it is there.
  return scale.length < 5 ? [] : [...scale.sort((a, b) => b.min - a.min), { letter: 'F', min: 0, points: 0 }]
}

/** Kinds of work that usually come as several grades. `listed` ones can be counted from unnumbered schedule entries. */
const KINDS = [
  { word: /quiz/i, one: 'quiz', many: 'quizzes', listed: true },
  { word: /assignment/i, one: 'assignment', many: 'assignments', listed: true },
  { word: /home ?work/i, one: 'home ?work', many: 'home ?works', listed: true },
  { word: /\blab/i, one: 'lab', many: 'labs', listed: false },
  { word: /project/i, one: 'project', many: 'projects', listed: false },
]

/** How many grades make up an item such as "Quizzes", and how many of the lowest are dropped. */
function gradeCount(name: string, lines: string[]): { count?: number; drop?: number; countFrom?: 'stated' | 'schedule' } {
  const kinds = KINDS.filter((k) => k.word.test(name))
  if (!kinds.length) return {}
  const heading = lines.findIndex((l) => /^(?:(?:course|tentative|weekly|class|lab) )?schedule\b/i.test(clean(l)))
  const schedule = heading < 0 ? [] : lines.slice(heading + 1)
  const text = lines.join('\n')
  const any = kinds.map((k) => `${k.many}|${k.one}`).join('|')

  const best = text.match(new RegExp(`best\\s+(\\d{1,2})\\s+(?:out\\s+)?of\\s+(?:the\\s+)?(\\d{1,2})\\s+(?:\\w+\\s+)?(?:${any})`, 'i'))
  if (best && Number(best[2]) > Number(best[1])) return { count: Number(best[2]), drop: Number(best[2]) - Number(best[1]), countFrom: 'stated' }
  const drop = new RegExp(`(?:lowest\\s+(?:\\w+\\s+)?(?:${any})[^.\\n]*dropped|drop[^.\\n]*lowest\\s+(?:\\w+\\s+)?(?:${any}))`, 'i').test(text) ? 1 : 0

  // "Quizzes (x 3)" in the weights table itself.
  const times = Number(name.match(/\(\s*[x×]\s*(\d{1,2})\s*\)|\b(\d{1,2})\s*[x×]\s*\)/i)?.slice(1).find(Boolean) ?? 0)
  if (times > 1) return { count: times, ...(drop ? { drop } : {}), countFrom: 'stated' }
  // A lab schedule lists one session per row.
  const labsAt = kinds.some((k) => k.one === 'lab') ? lines.findIndex((l) => /schedule of lab/i.test(l)) : -1
  if (labsAt >= 0) {
    const rest = lines.slice(labsAt + 1)
    const stop = rest.findIndex((l) => /^\d{1,2}\.\s|evaluation|policy/i.test(l))
    const rows = rest.slice(0, stop < 0 ? undefined : stop).filter((l) => /\bweek of\b/i.test(l)).length
    if (rows > 1 && rows <= 50) return { count: rows, ...(drop ? { drop } : {}), countFrom: 'schedule' }
  }

  let total = 0
  let countFrom: 'stated' | 'schedule' = 'stated'
  for (const kind of kinds) {
    // "10 quizzes" or "Quizzes (10 x 2%)", but not "Week 4 quizzes" or "Quizzes (15%)".
    const stated = text.match(new RegExp(`(?<!week )(?<!section )\\b(\\d{1,2})[ \\t]+(?:\\w+[ \\t]+)?(?:${kind.many})\\b`, 'i'))
      ?? text.match(new RegExp(`(?:${kind.many})\\s*\\(\\s*(\\d{1,2})(?!\\d|\\.|\\s*%)`, 'i'))
    if (stated) { total += Number(stated[1]); continue }
    const numbered = new Set(schedule.flatMap((l) => [...l.matchAll(new RegExp(`\\b(?:${kind.one})\\s*#?\\s*(\\d{1,2})\\b`, 'gi'))].map((m) => Number(m[1]))))
    const listed = kind.listed ? schedule.join('\n').match(new RegExp(`\\b(?:${kind.many}|${kind.one})\\b`, 'gi'))?.length ?? 0 : 0
    const seen = numbered.size || listed
    if (seen > 1) { total += seen; countFrom = 'schedule' }
  }
  return total > 1 && total <= 50 ? { count: total, ...(drop ? { drop } : {}), countFrom } : {}
}

/** Exams and midterms that name a day, such as "Topic Exam 1 / Thu. Sep. 17". */
function examDates(lines: string[], semester: string) {
  const year = semester.match(/20\d{2}/)?.[0]
  if (!year) return []
  const found = new Map<string, string>()
  const dated = new RegExp(`\\b${WEEKDAY}\\s*(?:${MONTH}\\s*(\\d{1,2})|(\\d{1,2})\\s*${MONTH})`, 'i')
  lines.forEach((line, i) => {
    const title = line.match(/\b((?:topic |mid-?term |final )?(?:exam|test)\s*#?\d+|mid-?term(?: exam)?(?:\s*\d+)?)\b/i)
    if (!title) return
    const near = [line.slice(line.indexOf(title[0]) + title[0].length), ...lines.slice(i + 1, i + 4)]
    const date = near.map((l) => l.match(dated)).find(Boolean)
    if (!date) return
    const month = MONTHS.indexOf((date[1] ?? date[4]).slice(0, 3).toLowerCase()) + 1
    const day = Number(date[2] ?? date[3])
    const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    if (day >= 1 && day <= 31 && !found.has(title[1])) found.set(title[1], key)
  })
  return [...found].map(([title, date]) => ({ title, date }))
}

export function parseSyllabus(lines: string[], fileName = ''): Syllabus {
  const text = lines.join('\n')
  const semester = term(text, fileName)
  const assessments = weights(lines)
  const listed = tableDates(lines, assessments.map((a) => a.name))
  return {
    ...courseTitle(lines, fileName),
    // AUS writes lecture-lab-credit hours, such as 3-0-3.
    credits: first(text, /(?:^|\|)\s*\d-\d-(\d)\s*(?:$|\|)/m) || first(text, /credit(?: hour)?s?\s*:\s*(\d)\b/i) || first(text, /\b(\d)\s+credit\s+hours?\b/i),
    semester,
    instructor: instructorName(lines),
    email: text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ?? '',
    office: officeRoom(lines),
    officeHours: officeHoursText(lines),
    sections: classSections(lines),
    assessments: assessments.map((a) => ({ ...a, ...gradeCount(a.name, lines) })),
    scale: gradeScale(text),
    dates: listed.length ? listed : examDates(lines, semester),
  }
}
