import { useState, type FormEvent } from 'react'
import { createEvent, templateLink, useGoogle } from '../lib/google'
import { newId, upsert, useStore } from '../lib/store'
import type { Task, TaskKind } from '../lib/types'
import { ConfirmDialog, Drawer, Field, focusFirstError, useDraft, useDelayed } from './ui'

/** Slide-over for creating or editing a task. Pass `task` to edit. */
export default function TaskDrawer({ task, defaults, onClose }: { task?: Task; defaults?: Partial<Task>; onClose: () => void }) {
  const { data, update } = useStore()
  const google = useGoogle()
  const blank: Task = { id: '', title: '', kind: 'todo', courseId: '', due: '', notes: '', done: false, ...defaults }
  const draftKey = task ? `task:${task.id}` : `task:new:${defaults?.courseId ?? ''}:${defaults?.due ?? ''}`
  const [form, set, clear] = useDraft(draftKey, task ?? blank)
  const [submitted, setSubmitted] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [calendar, setCalendar] = useState({ busy: false, error: '' })
  const titleError = form.title.trim() ? '' : 'Enter a title, such as “Read chapter 4”.'
  const saved = task && data.tasks.find((t) => t.id === task.id)

  const slow = useDelayed(calendar.busy)
  const discard = () => { clear(); onClose() }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (titleError) return focusFirstError(e.currentTarget)
    // Completion and the calendar link come from the saved task, not from an older draft.
    const next: Task = { ...form, id: task?.id ?? newId(), title: form.title.trim(), eventId: saved?.eventId, done: saved?.done ?? false }
    update((d) => ({ ...d, tasks: upsert(d.tasks, next) }))
    discard()
  }

  const addToCalendar = async () => {
    if (!saved) return
    setCalendar({ busy: true, error: '' })
    try {
      const eventId = await createEvent(saved.title, saved.due, saved.notes)
      update((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === saved.id ? { ...t, eventId } : t)) }))
      setCalendar({ busy: false, error: '' })
    } catch (e) {
      setCalendar({ busy: false, error: (e as Error).message })
    }
  }

  return (
    <Drawer title={task ? 'Edit task' : 'Create task'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div data-invalid={Boolean(titleError)}>
          <Field label="Title" autoFocus value={form.title} onChange={(title) => set({ title })} error={titleError} submitted={submitted} />
        </div>
        <Field label="Type" value={form.kind} onChange={(kind) => set({ kind: kind as TaskKind })} options={[['todo', 'To-do'], ['homework', 'Homework']]} />
        <Field
          label="Course" optional value={form.courseId} onChange={(courseId) => set({ courseId })}
          options={[['', 'No course'], ...data.courses.map((c): [string, string] => [c.id, `${c.code} · ${c.semester}`])]}
        />
        <Field label="Due date" type="date" optional value={form.due} onChange={(due) => set({ due })} />
        <Field label="Notes" multiline optional value={form.notes} onChange={(notes) => set({ notes })} />
        <div className="actions end">
          <button type="button" className="btn" onClick={discard}>Discard changes</button>
          <button type="submit" className="btn primary">Save task</button>
        </div>
      </form>

      {saved?.due && (
        <section className="drawer-section">
          <h3>Google Calendar</h3>
          {saved.eventId ? (
            <p className="muted">Added to your calendar. Later edits here do not change that event.</p>
          ) : google.connected ? (
            <>
              <p className="muted">Creates an all-day event from the saved task, with a reminder the day before.</p>
              <button type="button" className="btn" disabled={calendar.busy} aria-busy={calendar.busy} onClick={addToCalendar}>
                {slow ? 'Adding event…' : 'Add to calendar'}
              </button>
            </>
          ) : (
            <p><a href={templateLink(saved.title, saved.due, saved.notes)} target="_blank" rel="noreferrer">Add in Google Calendar (opens a new tab)</a></p>
          )}
          {calendar.error && <p className="field-error" role="alert">{calendar.error}</p>}
        </section>
      )}

      {saved && (
        <section className="drawer-section">
          <button type="button" className="btn danger-quiet" onClick={() => setConfirming(true)}>Delete task</button>
        </section>
      )}
      {saved && confirming && (
        <ConfirmDialog
          title={`Delete task “${saved.title}”?`}
          body={saved.eventId ? 'This cannot be undone. Its Google Calendar event stays in your calendar.' : 'This cannot be undone.'}
          action="Delete task"
          onClose={() => setConfirming(false)}
          onConfirm={() => { update((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== saved.id) })); discard() }}
        />
      )}
    </Drawer>
  )
}
