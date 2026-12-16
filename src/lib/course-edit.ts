import { parseData } from './store'
import type { Assessment, Course } from './types'

export type View = 'pct' | 'pts'

const tidy = (n: number) => Math.round(n * 100) / 100

/** Moves one row to where another one is. */
export function moveTo<T extends { id: string }>(list: T[], id: string, overId: string): T[] {
  const from = list.findIndex((x) => x.id === id)
  const to = list.findIndex((x) => x.id === overId)
  if (from < 0 || to < 0 || from === to) return list
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/**
 * A stored score as the table shows it. Courses weighted by percent store a percent,
 * points courses store points earned. An item worth nothing yet cannot be converted.
 */
export function showScore(score: number | null, weight: number, isPoints: boolean, view: View): number | null {
  if (score === null || weight <= 0 || isPoints === (view === 'pts')) return score
  return tidy(view === 'pts' ? (score * weight) / 100 : (score / weight) * 100)
}

/** The reverse of showScore: what to store for a value typed into the table. */
export function storeScore(shown: number | null, weight: number, isPoints: boolean, view: View): number | null {
  if (shown === null || weight <= 0 || isPoints === (view === 'pts')) return shown
  return isPoints ? (shown * weight) / 100 : (shown / weight) * 100
}

/** A course's setup without any scores, as text that fits in a link. */
export function encodeShare(course: Course): string {
  const setup = {
    code: course.code, name: course.name, credits: course.credits, basis: course.basis, totalPoints: course.totalPoints, scheme: course.scheme,
    assessments: course.assessments.map((a) => ({ name: a.name, weight: a.weight, grades: a.items?.length ?? 0, drop: a.drop ?? 0 })),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(setup))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

/** Reads a shared link. Returns null when it is damaged. The course gets fresh ids and no scores. */
export function decodeShare(text: string, semester: string, newId: () => string): Course | null {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
    const raw = JSON.parse(new TextDecoder().decode(bytes))
    if (typeof raw?.code !== 'string' || !raw.code || !Array.isArray(raw.assessments)) return null
    const assessments = raw.assessments.slice(0, 100).map((a: { name?: unknown; weight?: unknown; grades?: unknown; drop?: unknown }): Assessment => {
      const grades = Math.min(50, Math.max(0, Math.floor(Number(a.grades) || 0)))
      return {
        id: newId(), name: String(a.name ?? ''), weight: Number(a.weight) || 0, score: null,
        ...(grades ? { items: Array<null>(grades).fill(null), drop: Number(a.drop) || 0 } : {}),
      }
    })
    const course = {
      id: newId(), code: raw.code, name: raw.name, credits: raw.credits, basis: raw.basis, totalPoints: raw.totalPoints,
      scheme: Array.isArray(raw.scheme) ? raw.scheme.slice(0, 20) : [], semester, assessments,
    }
    // parseData drops anything with the wrong type.
    return parseData({ version: 1, courses: [course], tasks: [] }).courses[0]
  } catch {
    return null
  }
}
