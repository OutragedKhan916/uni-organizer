import { useState, type FormEvent, type MouseEvent } from 'react'
import { DEFAULT_SCHEME } from '../lib/gpa'
import { newId, upsert, useStore } from '../lib/store'
import type { Course } from '../lib/types'
import SchemeEditor, { parseRows, rescaleRows, toRows, type SchemeRow } from './SchemeEditor'
import { Field, focusFirstError, Modal, useDraft } from './ui'

const splitCode = (code: string) => {
  const m = code.trim().match(/^([A-Za-z]+)\s*(\d+)/)
  return { subject: m ? m[1].toUpperCase().slice(0, 4) : '', number: m ? m[2].slice(0, 4) : '' }
}

export default function CourseDrawer({ course, semester, onClose }: { course?: Course; semester?: string; onClose: () => void }) {
  const { data, update } = useStore()
  const basis = course?.basis ?? 'percent'
  const startTotal = basis === 'points' && course?.totalPoints ? course.totalPoints : 100
  const startRows: SchemeRow[] = course?.scheme.length
    ? course.scheme.map((g) => ({ letter: g.letter, min: String(g.min), points: String(g.points), off: Boolean(g.off) }))
    : toRows(course ? data.settings.scale : DEFAULT_SCHEME)
  const initial = {
    ...splitCode(course?.code ?? ''), credits: String(course?.credits ?? 3),
    basis: basis as string, totalPoints: String(startTotal), rowsTotal: startTotal, scheme: startRows,
    custom: Boolean(course?.scheme.length),
    finalLetter: course?.finalLetter ?? '',
  }
  const [form, set, clear] = useDraft(`course:${course?.id ?? `new:${semester ?? ''}`}`, initial)
  const [submitted, setSubmitted] = useState(false)
  const [step, setStep] = useState(1)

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
    scheme: form.custom ? parsed.error : '',
  }
  const stepErrors = [[errors.subject, errors.number, errors.credits], [errors.totalPoints], [errors.scheme]]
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
    // Skipping keeps an existing scheme, or starts from the default A+ to D scheme.
    const scheme = form.custom || course?.scheme.length ? parsed.scheme : parseRows(toRows(DEFAULT_SCHEME, safeTotal), safeTotal).scheme
    const next: Course = {
      id: course?.id ?? newId(), code: `${form.subject} ${form.number}`, name: course?.name ?? '', credits,
      semester: termName, instructor: course?.instructor ?? '', room: course?.room ?? '', schedule: course?.schedule ?? '', notes: course?.notes ?? '',
      basis: isPoints ? 'points' : 'percent', totalPoints: isPoints ? totalPoints : 100, scheme,
      finalLetter: scheme.some((g) => g.letter === form.finalLetter) ? form.finalLetter : '',
      assessments: course?.assessments ?? [],
      bonus: course?.bonus,
    }
    update((d) => ({ ...d, courses: upsert(d.courses, next) }))
    discard()
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (stepErrors[step - 1].some(Boolean)) return focusFirstError(e.currentTarget)
    if (step < 3) { setStep(step + 1); setSubmitted(false); return }
    save()
  }
  /** Saves now with the standard scheme; the details can be edited later. */
  const saveForLater = (e: MouseEvent<HTMLButtonElement>) => {
    setSubmitted(true)
    if (errors.subject || errors.number || errors.credits || errors.totalPoints) return focusFirstError(e.currentTarget.form!)
    save()
  }

  const text = (key: 'credits' | 'finalLetter') => ({
    value: form[key], onChange: (v: string) => set({ [key]: v }), submitted,
  })
  const finalOptions: [string, string][] = [['', 'Calculate from scores'], ...parsed.scheme.filter((g) => !g.off).map((g): [string, string] => [g.letter, g.letter])]

  return (
    <Modal title={course ? 'Edit course' : 'Add course'} onClose={onClose}>
      <p className="steps" aria-live="polite">Step {step} of 3 · {['Course details', 'Grading basis', 'Grading scheme'][step - 1]}</p>
      <form onSubmit={submit} noValidate>
        {step === 1 && (
          <>
            <div className="field-row">
              <div data-invalid={Boolean(errors.subject)}>
                <Field label="Subject letters" autoFocus placeholder="MTH" error={errors.subject} submitted={submitted}
                  value={form.subject} onChange={(v) => set({ subject: v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) })} />
              </div>
              <div data-invalid={Boolean(errors.number)}>
                <Field label="Course number" placeholder="103" error={errors.number} submitted={submitted}
                  value={form.number} onChange={(v) => set({ number: v.replace(/\D/g, '').slice(0, 4) })} />
              </div>
            </div>
            <div data-invalid={Boolean(errors.credits)}><Field label="Credit hours" type="number" {...text('credits')} error={errors.credits} /></div>
          </>
        )}

        {step === 2 && (
          <>
            <fieldset className="weighted">
              <legend>My assignments are weighted by…</legend>
              <div className="weighted-cards">
                {([['percent', 'Percentages', ['15%', '25%', '25%']], ['points', 'Points', ['75 pts.', '125 pts.', '125 pts.']]] as const).map(([value, title, sample]) => (
                  <label key={value} className="weighted-card">
                    <input type="radio" name="basis" value={value} checked={(value === 'points') === isPoints} onChange={() => changeBasis(value)}
                      {...(value === 'percent' ? { autoFocus: true, 'data-autofocus': true } : {})} />
                    <strong>{title}</strong>
                    <span className="weighted-sample" aria-hidden="true">
                      {['Homework', 'Exam 1', 'Exam 2'].map((name, i) => <span key={name}><span>{name}</span><span className="num">{sample[i]}</span></span>)}
                    </span>
                    <span className="sr-only">
                      {value === 'percent'
                        ? 'Each item has a weight out of 100 percent, such as a midterm worth 30 percent.'
                        : 'Items add up to a point total, such as a midterm out of 100 in a 500 point course.'}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {isPoints && (
              <div data-invalid={Boolean(errors.totalPoints)}>
                <Field label="Total points in the course" type="number" value={form.totalPoints} onChange={changeTotal} error={errors.totalPoints} submitted={submitted} />
              </div>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <fieldset className="choices">
              <legend className="sr-only">Grading scheme</legend>
              <label className="choice">
                <input type="radio" name="scheme" checked={!form.custom} onChange={() => set({ custom: false })} autoFocus data-autofocus />
                <span>
                  <strong>Skip for now</strong>
                  <span className="example">Uses the standard A+ to D scheme. You can change it later by editing the course.</span>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name="scheme" checked={form.custom} onChange={() => set({ custom: true })} />
                <span>
                  <strong>Set this course's grading scheme</strong>
                  <span className="example">Choose the cutoff for each grade, A+ down to D, and turn off the ones it does not use.</span>
                </span>
              </label>
            </fieldset>
            {form.custom && (
              <div data-invalid={Boolean(errors.scheme)}>
                <SchemeEditor
                  rows={form.scheme} unit={isPoints ? 'pts' : '%'} total={safeTotal}
                  error={submitted ? errors.scheme : ''}
                  onChange={(scheme) => set({ scheme })}
                  onReset={() => set({ scheme: toRows(DEFAULT_SCHEME, safeTotal), rowsTotal: safeTotal })}
                />
              </div>
            )}
            {course && (
              <Field label="Official final grade" optional {...text('finalLetter')} options={finalOptions}
                help="Set this once the grade is posted. It replaces the calculated grade." />
            )}
          </>
        )}

        <div className="actions end">
          {step === 1
            ? <button type="button" className="btn" onClick={discard}>Discard changes</button>
            : <button type="button" className="btn" onClick={() => { setStep(step - 1); setSubmitted(false) }}>Go back</button>}
          {step === 2 && !course && <button type="button" className="btn quiet later" onClick={saveForLater}>Set up course later</button>}
          <button type="submit" className="btn primary">{step < 3 ? 'Continue' : 'Save course'}</button>
        </div>
      </form>
    </Modal>
  )
}
