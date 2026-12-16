import { DEFAULT_SCHEME } from '../lib/gpa'
import type { Grade } from '../lib/types'
import Letter from './Letter'

export type SchemeRow = { letter: string; min: string; points: string; off: boolean }

export const toRows = (scheme: Grade[], total = 100): SchemeRow[] =>
  scheme.map((g) => ({ letter: g.letter, min: String(roundTo((g.min / 100) * total)), points: String(g.points), off: Boolean(g.off) }))

const roundTo = (n: number) => Math.round(n * 1e4) / 1e4

/** Keeps each cutoff at the same share of the course when the total changes. */
export const rescaleRows = (rows: SchemeRow[], from: number, to: number): SchemeRow[] =>
  from > 0 && to > 0 ? rows.map((r) => (r.min.trim() && Number.isFinite(Number(r.min)) ? { ...r, min: String(roundTo((Number(r.min) / from) * to)) } : r)) : rows

/** Returns the scheme, or a message that says what to fix. The lowest grade is always on and starts at 0. */
export function parseRows(rows: SchemeRow[], total: number): { scheme: Grade[]; error: string } {
  const last = rows.length - 1
  const scheme: Grade[] = rows.map((r, i) => ({
    letter: r.letter,
    min: i === last ? 0 : r.min.trim() ? Number(r.min) : NaN,
    points: r.points.trim() ? Number(r.points) : NaN,
    ...(i !== last && r.off ? { off: true } : {}),
  }))
  const on = scheme.filter((g) => !g.off)
  const bad = on.find((g) => !(g.min >= 0 && g.min <= total) || !(g.points >= 0 && g.points <= 10))
  if (bad) return { scheme, error: `Check ${bad.letter}: the cutoff must be between 0 and ${total}, and GPA points between 0 and 10.` }
  const out = on.findIndex((g, i) => i > 0 && g.min >= on[i - 1].min)
  if (out > 0) return { scheme, error: `Cutoffs must go down from ${on[out - 1].letter} to ${on[out].letter}. Turn a grade off or lower its cutoff.` }
  return { scheme, error: '' }
}

/** Adds the standard letters a scheme lacks as removed rows, so any of them can be added back. */
export function withAllLetters(rows: SchemeRow[], total: number): SchemeRow[] {
  const rank = (letter: string) => DEFAULT_SCHEME.findIndex((g) => g.letter === letter)
  const out = [...rows]
  toRows(DEFAULT_SCHEME, total).forEach((row, i) => {
    if (out.some((r) => r.letter === row.letter)) return
    // Never after the last row: that one is the floor grade.
    const at = out.findIndex((r) => rank(r.letter) > i)
    out.splice(at < 0 ? Math.max(0, out.length - 1) : at, 0, { ...row, off: true })
  })
  return out
}

/** Turns a grade back on, moving its cutoff between its neighbours if the old one no longer fits. */
function restore(rows: SchemeRow[], index: number, total: number): SchemeRow[] {
  const last = rows.length - 1
  const above = rows.slice(0, index).filter((r) => !r.off).pop()
  const below = rows.find((r, i) => i > index && (i === last || !r.off))
  const high = above ? Number(above.min) : total
  const low = below && below !== rows[last] ? Number(below.min) : 0
  const min = Number(rows[index].min)
  const fits = rows[index].min.trim() !== '' && min > low && (above ? min < high : min <= high)
  return rows.map((r, i) => (i === index ? { ...r, off: false, min: fits ? r.min : String(roundTo((high + low) / 2)) } : r))
}

/** The cutoff for each grade. Any grade but the lowest can be removed and added back. */
export default function SchemeEditor({ rows, unit, total, error, onChange, onReset }: {
  rows: SchemeRow[]
  unit: '%' | 'pts'
  total: number
  error: string
  onChange: (rows: SchemeRow[]) => void
  onReset: () => void
}) {
  const set = (i: number, patch: Partial<SchemeRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const last = rows.length - 1
  return (
    <fieldset className="cutoffs">
      <legend className="sr-only">Grade cutoffs</legend>
      <p>Cutoffs are the number of course {unit === '%' ? 'percent' : `points (out of ${total})`} required to achieve each letter grade.</p>
      <ul>
        {rows.map((r, i) => (
          <li key={r.letter} className={r.off && i !== last ? 'off' : undefined}>
            {i === last ? (
              <>
                <span className="cutoff-letter"><Letter grade={r.letter} /></span>
                <span>cutoff:</span>
                <input value="0" disabled aria-label={`Cutoff for ${r.letter}`} />
              </>
            ) : r.off ? (
              <>
                <span className="cutoff-letter"><Letter grade={r.letter} /></span>
                <span>removed</span>
                <button type="button" className="btn quiet" aria-label={`Add ${r.letter} back`} onClick={() => onChange(restore(rows, i, total))}>Add back</button>
              </>
            ) : (
              <>
                <select className="cutoff-letter" value="keep" aria-label={`${r.letter} options`} onChange={(e) => { if (e.target.value === 'remove') set(i, { off: true }) }}>
                  <option value="keep">{r.letter}</option>
                  <option value="remove">Remove {r.letter}</option>
                </select>
                <span>cutoff:</span>
                <input inputMode="decimal" value={r.min} aria-label={`Cutoff for ${r.letter}`} onChange={(e) => set(i, { min: e.target.value })} />
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="field-error" role="alert">{error}</p>
      <button type="button" className="btn quiet" onClick={onReset}>Reset to default cutoffs</button>
    </fieldset>
  )
}
