import type { Data } from './types'

/** Cheap fingerprint, used only to tell whether the data changed since it was last saved. */
export const hashOf = (text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return String(h)
}

export const hasContent = (d: Data) =>
  d.courses.length > 0 || d.tasks.length > 0 || d.settings.priorCredits > 0 || d.settings.priorGpa > 0 || (d.settings.transferCredits ?? 0) > 0
