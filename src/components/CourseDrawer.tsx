import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { DEFAULT_SCHEME } from '../lib/gpa'
import { newId, upsert, useStore } from '../lib/store'
import type { Course } from '../lib/types'
import SchemeEditor, { parseRows, rescaleRows, toRows, withAllLetters, type SchemeRow } from './SchemeEditor'
import { ConfirmDialog, Field, focusFirstError, Modal, useDraft } from './ui'

const splitCode = (code: string) => {
  const m = code.trim().match(/^([A-Za-z]+)\s*(\d+)/)
  return { subject: m ? m[1].toUpperCase().slice(0, 4) : '', number: m ? m[2].slice(0, 4) : '' }
}

export default function CourseDrawer({ course, semester, onClose }: { course?: Course; semester?: string; onClose: () => void }) {
  const { data, update } = useStore()
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const basis = course?.basis ?? 'percent'
  const startTotal = basis === 'points' && course?.totalPoints ? course.totalPoints : 100
  const startRows: SchemeRow[] = withAllLetters(
    course?.scheme.length
      ? course.scheme.map((g) => ({ letter: g.letter, min: String(g.min), points: String(g.points), off: Boolean(g.off) }))
      : toRows(course ? data.settings.scale : DEFAULT_SCHEME, startTotal),
    startTotal,
  )
  const initial = {
    ...splitCode(course?.code ?? ''), credits: String(course?.credits ?? 3),
    basis: basis as string, totalPoints: String(startTotal), rowsTotal: startTotal, scheme: startRows,
    custom: Boolean(course?.scheme.length),
    finalLetter: course?.finalLetter ?? '',
  }
  const [form, set, clear] = useDraft(`course:${course?.id ?? `new:${semester ?? ''}`}`, initial)
  const [submitted, setSubmitted] = useState(false)

  // The course goes into the semester that was open when it was added; it is not asked for here.
  const termName = course?.semester ?? semester ?? data.settings.currentSemester
  const credits = Number(form.credits)
  const isPoints = form.basis === 'points'
  const totalPoints = Number(form.totalPoints)
  const total = isPoints ? totalPoints : 100
  const safeTotal = total > 0 ? total : 100
  const parsed = parseRows(form.scheme, safeTotal)
  const errors = {
    subject: /^[A-Z]{3,4}$/.test(form.subject) ? '' : 'Enter the 3 or 4 letters of the subject, such as MTH.',
    number: /^\d{3,4}$/.test(form.number) ? '' : 'Enter the 3 or 4 digit course number, such as 103.',
    credits: form.credits.trim() && credits >= 0 && credits <= 30 ? '' : 'Enter credit hours from 0 to 30.',
    totalPoints: !isPoints || (form.totalPoints.trim() && totalPoints > 0 && totalPoints <= 100000) ? '' : 'Enter the total points in the course, such as 500.',
    scheme: parsed.error,
  }
  const discard = () => { clear(); onClose() }

  const changeBasis = (next: string) => {
    const nextTotal = next === 'points' ? (totalPoints > 0 ? totalPoints : 100) : 100
    set({ basis: next, rowsTotal: nextTotal, scheme: rescaleRows(form.scheme, form.rowsTotal, nextTotal) })
  }
  const changeTotal = (value: string) => {
    const next = Number(value)
    if (value.trim() && next > 0 && Number.isFinite(next)) set({ totalPoints: value, rowsTotal: next, scheme: rescaleRows(form.scheme, form.rowsTotal, next) })
    else set({ totalPoints: value })
  }

  const save = () => {
    // A course that follows the global scale keeps following it unless its cutoffs were changed here.
    const followsGlobal = Boolean(course) && !course!.scheme.length && !form.custom && !isPoints
    const scheme = followsGlobal ? [] : parsed.scheme
    const next: Course = {
      id: course?.id ?? newId(), code: `${form.subject} ${form.number}`, name: course?.name ?? '', credits,
      semester: termName, instructor: course?.instructor ?? '', room: course?.room ?? '', schedule: course?.schedule ?? '', notes: course?.notes ?? '',
      basis: isPoints ? 'points' : 'percent', totalPoints: isPoints ? totalPoints : 100, scheme,
      finalLetter: parsed.scheme.some((g) => !g.off && g.letter === form.finalLetter) ? form.finalLetter : '',
      assessments: course?.assessments ?? [],
      bonus: course?.bonus,
    }
    update((d) => ({ ...d, courses: upsert(d.courses, next) }))
    discard()
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return focusFirstError(e.currentTarget)
    save()
  }
  const linked = course ? data.tasks.filter((t) => t.courseId === course.id).length : 0
  const remove = () => {
    update((d) => ({
      ...d,
      courses: d.courses.filter((c) => c.id !== course!.id),
      tasks: d.tasks.map((t) => (t.courseId === course!.id ? { ...t, courseId: '' } : t)),
    }))
    discard()
    navigate('/courses', { replace: true })
  }

  const text = (key: 'credits' | 'finalLetter') => ({
    value: form[key], onChange: (v: string) => set({ [key]: v }), submitted,
  })
  const finalOptions: [string, string][] = [['', 'Calculate from scores'], ...parsed.scheme.filter((g) => !g.off).map((g): [string, string] => [g.letter, g.letter])]

  return (
    <>
      <Modal title={course ? 'Edit Course' : 'New Course'} onClose={onClose}>
        <form className="course-form" onSubmit={submit} noValidate>
          <div className="course-fields">
            <div data-invalid={Boolean(errors.subject)}>
              <Field label="Subject Code:" autoFocus placeholder="MTH" error={errors.subject} submitted={submitted}
                value={form.subject} onChange={(v) => set({ subject: v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) })} />
            </div>
            <div data-invalid={Boolean(errors.number)}>
              <Field label="Course Number:" placeholder="103" error={errors.number} submitted={submitted}
                value={form.number} onChange={(v) => set({ number: v.replace(/\D/g, '').slice(0, 4) })} />
            </div>
            <div data-invalid={Boolean(errors.credits)}>
              <Field label="GPA Credit Hours:" type="number" {...text('credits')} error={errors.credits}
                help="GPA Credit hours are used for insights and estimation into your GPA. Enter 0 if this course will not affect your GPA." />
            </div>
            <Field label="Assignments are weighted by:" value={form.basis} onChange={changeBasis} options={[['percent', 'Percentages'], ['points', 'Points']]} />
            {isPoints && (
              <div data-invalid={Boolean(errors.totalPoints)}>
                <Field label="Total points in the course:" type="number" value={form.totalPoints} onChange={changeTotal} error={errors.totalPoints} submitted={submitted} />
              </div>
            )}
            {course && (
              <Field label="Official final grade:" optional {...text('finalLetter')} options={finalOptions}
                help="Set this once the grade is posted. It replaces the calculated grade." />
            )}
          </div>

          <div className="course-cutoffs" data-invalid={Boolean(errors.scheme)}>
            <SchemeEditor
              rows={form.scheme} unit={isPoints ? 'pts' : '%'} total={safeTotal}
              error={errors.scheme}
              onChange={(scheme) => set({ scheme, custom: true })}
              onReset={() => set({ scheme: toRows(DEFAULT_SCHEME, safeTotal), rowsTotal: safeTotal, custom: true })}
            />
          </div>

          <div className="course-actions">
            {course && <button type="button" className="btn danger-quiet delete-course" onClick={() => setDeleting(true)}>Delete</button>}
            <button type="button" className="btn quiet" onClick={discard}>Cancel</button>
            <button type="submit" className="btn primary">Save Course</button>
          </div>
        </form>
      </Modal>
      {deleting && course && (
        <ConfirmDialog
          title={`Delete course “${course.code}”?`}
          body={`Its details and graded items (${course.assessments.length}) are removed. Linked tasks (${linked}) stay, without a course. This cannot be undone.`}
          action="Delete course"
          onClose={() => setDeleting(false)}
          onConfirm={remove}
        />
      )}
    </>
  )
}
