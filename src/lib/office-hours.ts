export type Slot = { days: number[]; start: string; end: string }

const DAY = '(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)s?'
const DAY_INDEX: Record<string, number> = { su: 0, mo: 1, tu: 2, we: 3, th: 4, fr: 5, sa: 6 }
/** University day letters, such as TR (Tuesday and Thursday) or MWF. Capitals only, so words are not mistaken for days. */
const LETTERS = /\b[UMTWRF]+\b/g
const LETTER_INDEX: Record<string, number> = { U: 0, M: 1, T: 2, W: 3, R: 4, F: 5 }
const TIME = '(\\d{1,2})(?::(\\d{2}))?\\s*([ap]\\.?m\\.?)?'
const RANGE = new RegExp(`${TIME}\\s*(?:-|–|—|to)\\s*${TIME}`, 'i')

const dayOf = (name: string) => DAY_INDEX[name.slice(0, 2).toLowerCase()]

/** Minutes after midnight. Without am or pm, 1 to 7 o'clock means the afternoon. */
function minutes(hour: number, minute: number, suffix: string): number | null {
  if (minute > 59 || hour > 23 || (suffix && (hour < 1 || hour > 12))) return null
  const h = suffix ? (hour % 12) + (suffix === 'p' ? 12 : 0) : hour >= 1 && hour <= 7 ? hour + 12 : hour
  return h * 60 + minute
}
const clock = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

function slot(text: string): Slot | null {
  const time = text.match(RANGE)
  if (!time) return null
  const [, h1, m1 = '0', s1 = '', h2, m2 = '0', s2 = ''] = time
  const endSuffix = s2.charAt(0).toLowerCase()
  let end = minutes(Number(h2), Number(m2), endSuffix)
  // "11:00 am - 12:15 am" is a slip for noon: nobody holds office hours at midnight.
  if (Number(h2) === 12 && endSuffix === 'a') end = 12 * 60 + Number(m2)
  // "2-3 pm" shares the suffix; "11-1 pm" starts in the morning.
  let start = minutes(Number(h1), Number(m1), s1.charAt(0).toLowerCase() || endSuffix)
  if (!s1 && endSuffix && start !== null && end !== null && start >= end) {
    const morning = minutes(Number(h1), Number(m1), 'a')
    // Nobody holds office hours before 7 am, so that is a range typed backwards.
    start = morning !== null && morning >= 7 * 60 ? morning : null
  }
  if (start === null || end === null || start >= end) return null

  const days = new Set<number>()
  let rest = text.replace(RANGE, ' ')
  rest = rest.replace(new RegExp(`\\b${DAY}\\s*(?:-|–|—|to)\\s*${DAY}\\b`, 'gi'), (_, from: string, to: string) => {
    for (let d = dayOf(from); ; d = (d + 1) % 7) {
      days.add(d)
      if (d === dayOf(to)) break
    }
    return ' '
  })
  for (const match of rest.matchAll(new RegExp(`\\b${DAY}\\b`, 'gi'))) days.add(dayOf(match[1]))
  for (const [letters] of rest.matchAll(LETTERS)) for (const letter of letters) days.add(LETTER_INDEX[letter])
  return days.size ? { days: [...days].sort((a, b) => a - b), start: clock(start), end: clock(end) } : null
}

/** Reads "Sun, Tue 2:00-3:00 pm; Wed 10-11 am". Null when any part cannot be read. */
export function parseOfficeHours(text: string): Slot[] | null {
  const parts = text.split(/[;\n]+/).map((p) => p.trim()).filter(Boolean)
  const slots = parts.map(slot)
  return parts.length && slots.every((s): s is Slot => s !== null) ? slots : null
}
