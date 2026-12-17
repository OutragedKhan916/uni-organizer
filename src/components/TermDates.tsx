import { useState } from 'react'
import { useStore } from '../lib/store'
import { Field } from './ui'

/** One semester's first and last day of classes. Saves once both make sense. */
export default function TermDates({ name }: { name: string }) {
  const { data, update } = useStore()
  const saved = data.settings.terms?.[name]
  const [start, setStart] = useState(saved?.start ?? '')
  const [end, setEnd] = useState(saved?.end ?? '')
  const backwards = Boolean(start && end && end < start)
  const change = (nextStart: string, nextEnd: string) => {
    setStart(nextStart)
    setEnd(nextEnd)
    if (nextStart && nextEnd && nextEnd >= nextStart) {
      update((d) => ({ ...d, settings: { ...d.settings, terms: { ...d.settings.terms, [name]: { start: nextStart, end: nextEnd } } } }))
    }
  }
  return (
    <div className="term-dates">
      <Field label={`${name}: first day of classes`} type="date" value={start} onChange={(v) => change(v, end)} />
      <Field label={`${name}: last day of classes`} type="date" value={end} onChange={(v) => change(start, v)} error={backwards ? 'Choose a day after the first one.' : ''} submitted />
    </div>
  )
}
