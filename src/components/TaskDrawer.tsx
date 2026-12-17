import { useState, type FormEvent } from 'react'
import { eventKey } from '../lib/calendar-plan'
import { templateLink, useGoogle } from '../lib/google'
import { newId, upsert, useStore } from '../lib/store'
import type { Task, TaskKind } from '../lib/types'
import { ConfirmDialog, Drawer, Field, focusFirstError, useDraft } from './ui'

/** Slide-over for creating or editing a task. Pass `task` to edit. */
export default function TaskDrawer({ task, defaults, onClose }: { task?: Task; defaults?: Partial<Task>; onClose: () => void }) {
  const { data, update } = useStore()
  const google = useGoogle()
  const blank: Task = { id: '', title: '', kind: 'todo', courseId: '', due: '', notes: '', done: false, ...defaults }
  const draftKey = task ? `task:${task.id}` : `task:new:${defaults?.courseId ?? ''}:${defaults?.due ?? ''}`
  const [form, set, clear] = useDraft(draftKey, task ?? blank)
  const [submitted, setSubmitted] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const titleError = form.title.trim() ? '' : 'Enter a title, such as “Read chapter 4”.'
  const saved = task && data.tasks.find((t) => t.id === task.id)

  const discard = () => { clear(); onClose() }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (titleError) return focusFirstError(e.currentTarget)
    // Completion and the calendar link come from the saved task, not from an older draft.
    const next: Task = { ...form, id: task?.id ?? newId(), title: form.title.trim(), eventId: saved?.eventId, eventKey: saved?.eventKey, done: saved?.done ?? false }
    update((d) => ({ ...d, tasks: upsert(d.tasks, next) }))
    discard()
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
          {saved.eventId && saved.eventKey === eventKey(saved) ? (
            <p className="muted">On your calendar. Changes you save here are sent to it.</p>
          ) : google.connected ? (
            <p className="muted">Adding this task to your calendar…</p>
          ) : (
            <>
              <p className="muted">Not on your calendar yet. Connect once and your dated tasks are added automatically.</p>
              {google.configured
                ? <button type="button" className="btn" onClick={google.connect}>Connect Google Calendar</button>
                : <p><a href={templateLink(saved.title, saved.due, saved.notes)} target="_blank" rel="noreferrer">Add in Google Calendar (opens a new tab)</a></p>}
              {google.error && <p className="field-error" role="alert">{google.error}</p>}
            </>
          )}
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
          body={saved.eventId ? 'This cannot be undone. Its Google Calendar event is removed too.' : 'This cannot be undone.'}
          action="Delete task"
          onClose={() => setConfirming(false)}
          onConfirm={() => { update((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== saved.id) })); discard() }}
        />
      )}
    </Drawer>
  )
}
