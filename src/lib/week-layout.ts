/** Times are minutes after midnight. */
export type Span = { from: number; to: number }

/** Places overlapping events side by side: `left` and `width` are shares of the day column. */
export function sideBySide<T extends Span>(items: T[]): (T & { left: number; width: number })[] {
  const out: (T & { left: number; width: number })[] = []
  let cluster: { item: T; lane: number }[] = []
  let ends: number[] = []
  const flush = () => {
    for (const { item, lane } of cluster) out.push({ ...item, left: lane / ends.length, width: 1 / ends.length })
    cluster = []
    ends = []
  }
  for (const item of [...items].sort((a, b) => a.from - b.from || b.to - a.to)) {
    if (ends.length && item.from >= Math.max(...ends)) flush()
    let lane = ends.findIndex((end) => end <= item.from)
    if (lane < 0) lane = ends.length
    ends[lane] = item.to
    cluster.push({ item, lane })
  }
  flush()
  return out
}

/** "11am – 12:15pm", or "2 – 4:50pm" when both ends share am or pm. */
export function timeRange(from: number, to: number) {
  const part = (total: number) => {
    const hour = Math.floor(total / 60) % 24
    const minute = total % 60
    return { time: `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''}`, half: hour < 12 ? 'am' : 'pm' }
  }
  const [a, b] = [part(from), part(to)]
  return `${a.time}${a.half === b.half ? '' : a.half} – ${b.time}${b.half}`
}

/** Black or white, whichever reads better on a hex colour. */
export function textOn(hex: string) {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const light = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  return light > 0.18 ? '#111111' : '#ffffff'
}
