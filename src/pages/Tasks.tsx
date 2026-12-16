import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import TaskDrawer from '../components/TaskDrawer'
import TaskTable from '../components/TaskTable'
import { download, EmptyState, Field, PageHeader, Pagination, toCsv, useSlashFocus } from '../components/ui'
import { useStore } from '../lib/store'
import { byDue } from '../lib/tasks'

const SIZE = 15
const DEFAULTS = { status: 'open', kind: '' }

export default function Tasks() {
  const { data } = useStore()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [local, setLocal] = useState(DEFAULTS)
  const [showFilters, setShowFilters] = useState(false)
  // The course filter lives in the address so the bottom tabs can set it.
  const course = params.get('course') ?? ''
  const filters = { ...local, course }
  const [paging, setPaging] = useState({ course, page: 1 })
  const page = paging.course === course ? paging.page : 1
  const setPage = (next: number) => setPaging({ course, page: next })
  const search = useSlashFocus()

  const editing = data.tasks.find((t) => t.id === params.get('open'))
  const creating = params.has('new')
  const go = (extra: Record<string, string>, id = course) => setParams({ ...(id ? { course: id } : {}), ...extra }, { replace: true })
  const createTask = () => go({ new: '' })
  const closeDrawer = () => go({})

  const needle = query.trim().toLowerCase()
  const shown = data.tasks
    .filter((t) =>
      (filters.status === 'all' || t.done === (filters.status === 'done')) &&
      (!filters.course || t.courseId === filters.course) &&
      (!filters.kind || t.kind === filters.kind) &&
      (!needle || `${t.title} ${t.notes}`.toLowerCase().includes(needle)))
    .sort(byDue)
  const pages = Math.max(1, Math.ceil(shown.length / SIZE))
  const current = Math.min(page, pages)

  const change = ({ course: id, ...patch }: Partial<typeof filters>) => {
    setLocal({ ...local, ...patch })
    if (id !== undefined) go({}, id)
    setPage(1)
  }
  const reset = () => { setQuery(''); setLocal({ status: 'all', kind: '' }); go({}, ''); setPage(1) }
  const code = (id: string) => data.courses.find((c) => c.id === id)?.code ?? ''
  const chips = [
    { on: filters.status !== 'all', label: `Status: ${filters.status === 'open' ? 'Open' : 'Done'}`, clear: { status: 'all' } },
    { on: Boolean(filters.course), label: `Course: ${code(filters.course)}`, clear: { course: '' } },
    { on: Boolean(filters.kind), label: `Type: ${filters.kind === 'homework' ? 'Homework' : 'To-do'}`, clear: { kind: '' } },
  ].filter((c) => c.on)

  const exportCsv = () =>
    download('uni-organizer-tasks.csv', toCsv([
      ['Task', 'Type', 'Course', 'Due', 'Done', 'Notes'],
      ...shown.map((t) => [t.title, t.kind, code(t.courseId), t.due, t.done ? 'yes' : 'no', t.notes]),
    ]), 'text/csv')

  return (
    <>
      <PageHeader title="Tasks" description="Your to-dos and homework, soonest first.">
        <button className="btn primary" onClick={createTask}>Create task</button>
      </PageHeader>

      <div className="toolbar" ref={search}>
        <Field label="Search tasks" type="search" value={query} onChange={(v) => { setQuery(v); setPage(1) }} placeholder="Press / to search" />
        <button className="btn" aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters(!showFilters)}>
          {showFilters ? 'Hide filters' : 'Show filters'}
        </button>
        <button className="btn" onClick={exportCsv}>Export CSV</button>
      </div>
      {showFilters && (
        <div className="panel filters" id="filters">
          <Field label="Status" value={filters.status} onChange={(status) => change({ status })} options={[['open', 'Open'], ['done', 'Done'], ['all', 'All']]} />
          <Field label="Course" value={filters.course} onChange={(course) => change({ course })}
            options={[['', 'All courses'], ...data.courses.map((c): [string, string] => [c.id, `${c.code} · ${c.semester}`])]} />
          <Field label="Type" value={filters.kind} onChange={(kind) => change({ kind })} options={[['', 'All types'], ['todo', 'To-do'], ['homework', 'Homework']]} />
        </div>
      )}
      {chips.length > 0 && (
        <div className="chips">
          {chips.map((c) => (
            <button key={c.label} className="chip" onClick={() => change(c.clear)} aria-label={`Remove filter ${c.label}`}>{c.label} ×</button>
          ))}
          <button className="btn quiet" onClick={reset}>Clear all filters</button>
        </div>
      )}

      <section className="panel">
        <TaskTable caption="Tasks" tasks={shown.slice((current - 1) * SIZE, current * SIZE)} onOpen={(t) => go({ open: t.id })} />
        {!shown.length && (data.tasks.length ? (
          <EmptyState title="No matching tasks" body="Nothing matches this search and these filters.">
            <button className="btn" onClick={reset}>Clear all filters</button>
            <button className="btn primary" onClick={createTask}>Create task</button>
          </EmptyState>
        ) : (
          <EmptyState title="Your tasks go here" body="Track homework and to-dos so due dates do not surprise you.">
            <button className="btn primary" onClick={createTask}>Create your first task</button>
          </EmptyState>
        ))}
      </section>
      <Pagination page={current} pages={pages} onPage={setPage} />

      {(editing || creating) && <TaskDrawer key={editing?.id ?? 'new'} task={editing} defaults={{ courseId: course }} onClose={closeDrawer} />}
    </>
  )
}
