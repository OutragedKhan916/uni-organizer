import { useState } from 'react'
import { encodeShare } from '../lib/course-edit'
import type { Course } from '../lib/types'
import { Modal } from './ui'

/** A link that gives someone else this course's setup, without any grades. */
export default function ShareCourse({ course, onClose }: { course: Course; onClose: () => void }) {
  const [status, setStatus] = useState('')
  const link = `${window.location.origin}${window.location.pathname}#/courses?share=${encodeShare(course)}`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setStatus('Link copied')
    } catch {
      setStatus('Your browser blocked copying. Select the link and copy it.')
    }
  }
  return (
    <Modal title={`Share ${course.code}`} onClose={onClose}>
      <p className="muted">Anyone with this link can add the course’s assignments, weights and grade cutoffs to their own account. Your grades and notes are not included.</p>
      <div className="field">
        <label htmlFor="share-link">Share link</label>
        <input id="share-link" readOnly value={link} onFocus={(e) => e.target.select()} />
      </div>
      <p className="muted small" role="status">{status}</p>
      <div className="actions end"><button className="btn primary" data-autofocus onClick={() => void copy()}>Copy link</button></div>
    </Modal>
  )
}
