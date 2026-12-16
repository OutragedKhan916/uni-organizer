import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CourseDrawer from '../components/CourseDrawer'
import { Drawer, EmptyState, Field, focusFirstError, Modal, useDraft } from '../components/ui'
import { courseStats, formatGpa, semesterProgress, semesterRank, type Outcome } from '../lib/gpa'
import { useStore } from '../lib/store'
import type { Course } from '../lib/types'

/** Three decimals, dropping trailing zeros down to one: 3.7, 3.617 */
const precise = (value: number | null) => (value === null ? '—' : value.toFixed(3).replace(/0{1,2}$/, ''))

export default function GpaPage() {
  const { data } = useStore()
  const { scale, priorGpa, priorCredits, currentSemester, transferCredits = 0 } = data.settings
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [about, setAbout] = useState(false)
  const semester = params.get('semester') || currentSemester
  const semesters = [...new Set([currentSemester, semester, ...data.courses.map((c) => c.semester)])]
    .sort((a, b) => semesterRank(b) - semesterRank(a))
  const progress = semesterProgress(data.courses, scale, semester, { gpa: priorGpa, credits: priorCredits })
  const max = Math.max(1, ...scale.map((g) => g.points))
  const courses = [...progress.courses]

  return (
    <>
      <div className="gpa-title">
        <div className="title-row">
          <h1>GPA Progress</h1>
          <button className="icon-btn tip" data-tip="Show GPA help" aria-label="Show GPA help" onClick={() => setAbout(true)}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 8v.01" /></svg>
          </button>
        </div>
        {semesters.length > 1 && (
          <Field label="Semester" value={semester} options={semesters.map((s): [string, string] => [s, s])}
            onChange={(s) => setParams(s === currentSemester ? {} : { semester: s }, { replace: true })} />
        )}
      </div>

      <div className="progress">
        <section className="progress-column" aria-labelledby="term-title">
          <h2 id="term-title" className="band-head">{semester}</h2>
          {courses.length ? (
            <>
              <ul className="course-rows">
                {courses.map((c) => <li key={c.id}><CourseRow course={c} /></li>)}
              </ul>
              <div className="actions"><button className="btn" onClick={() => setAdding(true)}>Add course</button></div>
            </>
          ) : (
            <div className="panel">
              <EmptyState title={`No courses in ${semester}`} body="Add your courses and their credit hours to see your GPA move.">
                <button className="btn primary" onClick={() => setAdding(true)}>Add course</button>
              </EmptyState>
            </div>
          )}
        </section>

        <div className="gauges">
          <Gauge info label="Semester" max={max} {...progress.term} />
          <Gauge info label="Overall" max={max} {...progress.after} />
        </div>

        <section className="progress-column" aria-labelledby="overall-title">
          <h2 id="overall-title" className="band-head">Overall</h2>
          <div className="panel stat-card before">
            <h3>Before<br />{semester}</h3>
            <div><span className="value">{progress.before.credits + transferCredits}</span><span className="caption">Hours</span></div>
            <div><span className="value">{precise(progress.before.gpa)}</span><span className="caption">GPA</span></div>
            <button className="icon-btn edit-earlier tip tip-left" data-tip="Edit earlier results" aria-label="Edit earlier results" onClick={() => setEditing(true)}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1M14 7l3 3" /></svg>
            </button>
          </div>
          <div className="panel stat-card after">
            <h3>After<br />{semester}</h3>
            <div><span className="value">{progress.after.credits + transferCredits}</span><span className="caption">Hours</span></div>
            <div><span className="value">{precise(progress.after.current)}</span><span className="caption">Current</span></div>
            <div className="range">
              <span className="value"><span className="sr-only">Best </span>{precise(progress.after.best)}</span>
              <span className="range-mark" aria-hidden="true">⊤</span>
              <span className="caption">Range</span>
              <span className="range-mark" aria-hidden="true">⊥</span>
              <span className="value"><span className="sr-only">Worst </span>{precise(progress.after.worst)}</span>
            </div>
          </div>
        </section>
      </div>

      {adding && <CourseDrawer semester={semester} onClose={() => setAdding(false)} />}
      {about && (
        <Modal title="About GPA calculations" onClose={() => setAbout(false)}>
          <p className="muted">Current uses the scores you have so far. Best case assumes full marks on everything left, and worst case assumes zero. The line under a course shows how much of it is graded. A warning sign means its letter can still change.</p>
          <p className="muted">These are the points for each grade in courses without their own scheme.</p>
          <table className="points">
            <thead><tr><th scope="col">Grade</th><th scope="col">GPA points</th></tr></thead>
            <tbody>{scale.map((g) => <tr key={g.letter}><th scope="row">{g.letter}</th><td>{g.points.toFixed(1)}</td></tr>)}</tbody>
          </table>
        </Modal>
      )}
      {editing && <EarlierDrawer onClose={() => setEditing(false)} />}
    </>
  )
}

function Letter({ outcome, label }: { outcome: Outcome; label: string }) {
  const letter = outcome?.letter ?? '—'
  const [, base, sign] = letter.match(/^(.+?)([+-]?)$/) ?? [letter, letter, '']
  return (
    <span>
      <span className="big">{base}{sign && <sup>{sign === '-' ? '−' : sign}</sup>}</span>
      <span className="caption">{label}</span>
    </span>
  )
}

function CourseRow({ course }: { course: Course }) {
  const { data } = useStore()
  const stats = courseStats(course, data.settings.scale)
  const settled = stats.best?.letter === stats.worst?.letter
  const graded = course.finalLetter ? 100 : Math.min(100, stats.gradedWeight)
  return (
    <Link className="panel course-row" to={`/courses/${encodeURIComponent(course.id)}`}>
      <span className="code big">{course.code}</span>
      <span><span className="big">{course.credits}</span><span className="caption">Hours</span></span>
      <Letter outcome={stats.current} label="Current" />
      <Letter outcome={stats.best} label="Best case" />
      <Letter outcome={stats.worst} label="Worst case" />
      <span className="state">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          {settled ? <path d="M4 13l5 5L20 6" /> : <path d="M12 4l9 16H3zM12 10v4M12 17v.5" />}
        </svg>
        <span className="sr-only">{settled ? 'Letter grade is settled' : 'Letter grade can still change'}</span>
      </span>
      <span className="graded" style={{ width: `${graded}%` }}><span className="sr-only">{graded}% graded</span></span>
    </Link>
  )
}

/** `info` adds the best and worst button on the line; off where the whole gauge is a link. */
export function Gauge({ label, max, current, best, worst, info }: { label: string; max: number; current: number | null; best: number | null; worst: number | null; info?: boolean }) {
  const at = (value: number) => `${(Math.min(max, Math.max(0, value)) / max) * 100}%`
  const ticks = Array.from({ length: Math.floor(max * 2) }, (_, i) => (i + 1) / 2)
  return (
    <figure className="gauge">
      <div className="gauge-frame">
        <h2>{label}</h2>
        <div className="gauge-body">
          <div className="gauge-plot" aria-hidden="true">
            {best !== null && worst !== null && (
              <div className="gauge-band" style={{ bottom: at(worst), height: `calc(${at(best)} - ${at(worst)})` }} />
            )}
            {ticks.map((t) => <div key={t} className="gauge-tick" style={{ bottom: `calc(${at(t)} - 20px)`, height: 20 }}>{t.toFixed(1)}</div>)}
            {current !== null && <div className="gauge-mark" style={{ bottom: at(current) }}><span>{formatGpa(current)}</span></div>}
          </div>
          {info && (
            <div className="gauge-info-layer">
              <button type="button" className="gauge-info tip tip-left" style={{ bottom: `calc(${at(current ?? 0)} - 10px)` }}
                data-tip={`Best ${formatGpa(best)}\nWorst ${formatGpa(worst)}`} aria-label={`${label} GPA range: best ${formatGpa(best)}, worst ${formatGpa(worst)}`}>
                i
              </button>
            </div>
          )}
        </div>
      </div>
      <figcaption className="sr-only">
        {label} GPA: current {formatGpa(current)}. Best {formatGpa(best)}, worst {formatGpa(worst)}.
      </figcaption>
    </figure>
  )
}

/** GPA and credits earned in courses that are not tracked in the app. */
function EarlierDrawer({ onClose }: { onClose: () => void }) {
  const { data, update } = useStore()
  const { priorGpa, priorCredits, scale } = data.settings
  const [form, set, clear] = useDraft(`earlier:${priorGpa}:${priorCredits}`, { gpa: String(priorGpa), credits: String(priorCredits) })
  const [submitted, setSubmitted] = useState(false)
  const g = Number(form.gpa)
  const c = Number(form.credits)
  const max = Math.max(...scale.map((x) => x.points))
  const errors = {
    gpa: form.gpa.trim() && g >= 0 && g <= max ? '' : `Enter a GPA from 0 to ${max}.`,
    credits: form.credits.trim() && c >= 0 && c <= 1000 ? '' : 'Enter credit hours from 0 to 1000.',
  }
  const discard = () => { clear(); onClose() }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (errors.gpa || errors.credits) return focusFirstError(e.currentTarget)
    update((d) => ({ ...d, settings: { ...d.settings, priorGpa: g, priorCredits: c } }))
    discard()
  }
  return (
    <Drawer title="Edit earlier results" onClose={onClose}>
      <p className="muted">Enter totals only for courses you have not added here. Earlier courses that you did add are counted automatically.</p>
      <form onSubmit={submit} noValidate>
        <div data-invalid={Boolean(errors.credits)}><Field label="Credit hours" type="number" autoFocus value={form.credits} onChange={(v) => set({ credits: v })} error={errors.credits} submitted={submitted} /></div>
        <div data-invalid={Boolean(errors.gpa)}><Field label="Cumulative GPA" type="number" value={form.gpa} onChange={(v) => set({ gpa: v })} error={errors.gpa} submitted={submitted} /></div>
        <div className="actions end">
          <button type="button" className="btn" onClick={discard}>Discard changes</button>
          <button type="submit" className="btn primary">Save results</button>
        </div>
      </form>
    </Drawer>
  )
}
