import { useState, type FocusEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Assignments from '../components/Assignments'
import CourseDrawer from '../components/CourseDrawer'
import ShareCourse from '../components/ShareCourse'
import TaskDrawer from '../components/TaskDrawer'
import TaskTable from '../components/TaskTable'
import { ConfirmDialog, EmptyState } from '../components/ui'
import { useStore } from '../lib/store'
import { byDue } from '../lib/tasks'
import type { Course, Task } from '../lib/types'

const TABS = [['grades', 'Grades'], ['homework', 'Homework'], ['details', 'Details']]

const ICONS = {
  edit: 'M12 9a3 3 0 100 6 3 3 0 000-6zM10 3h4l.5 2.5 2.5 1.5 2.500-1 2 3.500-2 1.500v2l2 1.500-2 3.500-2.500-1-2.500 1.500L14 21h-4l-.5-2.500L7 17l-2.500 1-2-3.500 2-1.500v-2l-2-1.500 2-3.500L7 7l2.500-1.500z',
  share: 'M6 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM18 3a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM18 16a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM8.200 10.800l7.600-4.100M8.200 13.200l7.600 4.100',
}

/** The Details tab, typed into directly; each field saves when you leave it. */
const DETAILS = [
  ['instructor', 'Instructor'], ['email', 'Email'], ['office', 'Office number'], ['officeHours', 'Office hours'],
  ['room', 'Room'], ['schedule', 'Class times'], ['notes', 'Notes'],
] as const

export default function CourseDetail() {
  const { id } = useParams()
  const { data, update } = useStore()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [sharing, setSharing] = useState(false)
  const tab = params.get('tab') ?? 'grades'
  const course = data.courses.find((c) => c.id === id)

  if (!course) {
    return (
      <section className="panel">
        <EmptyState title="Course not found" body="It may have been deleted, or the link is from another device.">
          <Link className="btn primary" to="/courses">View courses</Link>
        </EmptyState>
      </section>
    )
  }

  const linked = data.tasks.filter((t) => t.courseId === course.id).length

  return (
    <>
      <div className="course-title">
        <div className="title-row">
          <h1>{course.code}</h1>
          {([['edit', 'Edit course', setEditing], ['share', 'Share course', setSharing]] as const).map(([icon, label, open]) => (
            <button key={icon} className="icon-btn tip" data-tip={label} aria-label={label} onClick={() => open(true)}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[icon]} /></svg>
            </button>
          ))}
        </div>
        <p className="muted small">{[course.name, course.semester, `${course.credits} credits`, course.finalLetter && `Final grade ${course.finalLetter}`].filter(Boolean).join(' · ')}</p>
      </div>

      <nav className="tabs course-tabs" aria-label="Course sections">
        {TABS.map(([key, label]) => (
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setParams({ tab: key }, { replace: true })}>{label}</button>
        ))}
      </nav>

      {tab === 'grades' && <Assignments key={course.id} course={course} />}
      {tab !== 'grades' && (
        <div className="course-extras">
          {tab === 'homework' ? <Homework course={course} /> : (
            <>
              <section className="panel">
                <div className="details">
                  {DETAILS.map(([key, label]) => {
                    const id = `detail-${key}`
                    const value = course[key] ?? ''
                    const props = {
                      id, defaultValue: value, placeholder: key === 'officeHours' ? 'Not added, e.g. Sun, Tue 2:00-3:00 pm' : 'Not added',
                      onBlur: (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                        const next = e.target.value.trim()
                        if (next !== value) update((d) => ({ ...d, courses: d.courses.map((c) => (c.id === course.id ? { ...c, [key]: next } : c)) }))
                      },
                    }
                    return (
                      <div key={`${course.id}:${key}:${value}`}>
                        <label htmlFor={id}>{label}</label>
                        {key === 'notes' || key === 'officeHours'
                          ? <textarea rows={key === 'notes' ? 3 : 1} {...props} />
                          : <input type={key === 'email' ? 'email' : 'text'} {...props} />}
                        {key === 'email' && value.includes('@') && <a href={`mailto:${value}`}>Send email</a>}
                      </div>
                    )
                  })}
                </div>
              </section>
              <button className="btn danger-quiet" onClick={() => setDeleting(true)}>Delete course</button>
            </>
          )}
        </div>
      )}

      {editing && <CourseDrawer course={course} onClose={() => setEditing(false)} />}
      {sharing && <ShareCourse course={course} onClose={() => setSharing(false)} />}
      {deleting && (
        <ConfirmDialog
          title={`Delete course “${course.code}”?`}
          body={`Its details and graded items (${course.assessments.length}) are removed. Linked tasks (${linked}) stay, without a course. This cannot be undone.`}
          action="Delete course"
          onClose={() => setDeleting(false)}
          onConfirm={() => {
            update((d) => ({
              ...d,
              courses: d.courses.filter((c) => c.id !== course.id),
              tasks: d.tasks.map((t) => (t.courseId === course.id ? { ...t, courseId: '' } : t)),
            }))
            navigate('/courses', { replace: true })
          }}
        />
      )}
    </>
  )
}

function Homework({ course }: { course: Course }) {
  const { data } = useStore()
  const [drawer, setDrawer] = useState<{ task?: Task } | null>(null)
  const tasks = data.tasks.filter((t) => t.courseId === course.id).sort(byDue)
  return (
    <>
      <div className="section-head">
        <p className="muted">Homework and to-dos for {course.code}</p>
        <button className="btn primary" onClick={() => setDrawer({})}>Add homework</button>
      </div>
      <section className="panel">
        <TaskTable caption={`Tasks for ${course.code}`} tasks={tasks} onOpen={(task) => setDrawer({ task })} />
        {!tasks.length && (
          <EmptyState title="No homework yet" body="Add assignments to see their due dates here and on your calendar.">
            <button className="btn" onClick={() => setDrawer({})}>Add your first assignment</button>
          </EmptyState>
        )}
      </section>
      {drawer && <TaskDrawer task={drawer.task} defaults={{ courseId: course.id, kind: 'homework' }} onClose={() => setDrawer(null)} />}
    </>
  )
}
