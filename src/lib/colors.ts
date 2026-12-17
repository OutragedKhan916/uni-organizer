/** Google Calendar's event colours, by the `colorId` an event carries. */
export const EVENT_COLORS: Record<string, { name: string; hex: string }> = {
  1: { name: 'Lavender', hex: '#7986cb' }, 2: { name: 'Sage', hex: '#33b679' }, 3: { name: 'Grape', hex: '#8e24aa' },
  4: { name: 'Flamingo', hex: '#e67c73' }, 5: { name: 'Banana', hex: '#f6bf26' }, 6: { name: 'Tangerine', hex: '#f4511e' },
  7: { name: 'Peacock', hex: '#039be5' }, 8: { name: 'Graphite', hex: '#616161' }, 9: { name: 'Blueberry', hex: '#3f51b5' },
  10: { name: 'Basil', hex: '#0b8043' }, 11: { name: 'Tomato', hex: '#d50000' },
}
/** The order colours are handed out in, so neighbouring subjects look different. */
const ORDER = ['9', '6', '10', '3', '7', '11', '5', '2', '4', '1', '8']

type Coloured = { code: string; color?: string }

/** A course's colour: the chosen one, else one that always comes out the same for its code. */
export const courseColor = (course: Coloured) =>
  course.color && EVENT_COLORS[course.color] ? course.color : ORDER[[...course.code].reduce((n, c) => n + c.charCodeAt(0), 0) % ORDER.length]

/** The colour offered for a new course: the one the fewest courses use. */
export function nextColor(courses: Coloured[]) {
  const used = (id: string) => courses.filter((c) => courseColor(c) === id).length
  return [...ORDER].sort((a, b) => used(a) - used(b))[0]
}
