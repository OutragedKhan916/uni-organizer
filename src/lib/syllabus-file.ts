/**
 * Turns a Word or PDF syllabus into lines of text, with table cells separated by " | ".
 * Everything happens in the browser; the file is never uploaded.
 */

type TextItem = { str: string; x: number; y: number; width: number; height: number }

/** Groups a PDF page's text pieces into lines, top to bottom, marking wide gaps as cell breaks. */
export function toLines(items: TextItem[]): string[] {
  const rows: TextItem[][] = []
  for (const item of items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(row[0].y - item.y) <= 3) row.push(item)
    else rows.push([item])
  }
  return rows.map((row) => {
    let text = ''
    let end = 0
    for (const item of row.sort((a, b) => a.x - b.x)) {
      const gap = item.x - end
      if (text) text += gap > item.height * 1.2 ? ' | ' : gap > item.height * 0.15 ? ' ' : ''
      text += item.str.trim()
      end = item.x + item.width
    }
    return text.replace(/[ \t]+/g, ' ')
  })
}

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs')

export async function pdfLines(pdfjs: PdfJs, bytes: Uint8Array): Promise<string[]> {
  const task = pdfjs.getDocument({ data: bytes })
  try {
    const doc = await task.promise
    const lines: string[] = []
    for (let number = 1; number <= Math.min(doc.numPages, 30); number++) {
      const { items } = await (await doc.getPage(number)).getTextContent()
      lines.push(...toLines(items.flatMap((i) => ('str' in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width, height: i.height }] : []))))
    }
    return lines
  } finally {
    await task.destroy()
  }
}

/** One named file out of a zip archive (a .docx is a zip), or null when it is not there. */
async function unzip(bytes: Uint8Array, name: string): Promise<string | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // The archive's table of contents is found through its end record.
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('Not a zip file')
  let at = view.getUint32(end + 16, true)
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const nameLength = view.getUint16(at + 28, true)
    const next = at + 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    if (new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)) === name) {
      const local = view.getUint32(at + 42, true)
      const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const data = bytes.slice(from, from + view.getUint32(at + 20, true))
      if (view.getUint16(at + 10, true) === 0) return new TextDecoder().decode(data)
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
    }
    at = next
  }
  return null
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** Word's XML as lines: one per paragraph, or one per table row with its cells separated. */
export function wordLines(xml: string): string[] {
  const lines: string[] = []
  let line = ''
  let cells: string[] | null = null
  const push = (text: string) => { if (text.replace(/[|\s]/g, '')) lines.push(text.replace(/\s+/g, ' ').trim()) }
  for (const [, text, tag] of xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<(\/?w:(?:p|tr|tc|tab|br))(?=[ />])[^>]*>/g)) {
    if (text !== undefined) line += text.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => ENTITIES[e])
    else if (tag === 'w:tr') cells = []
    else if (tag === 'w:tab' || tag === 'w:br') line += ' '
    else if (tag === '/w:p') {
      if (cells) line += ' '
      else { push(line); line = '' }
    } else if (tag === '/w:tc') { cells?.push(line.trim()); line = '' }
    else if (tag === '/w:tr' && cells) { push(cells.join(' | ')); cells = null }
  }
  push(line)
  return lines
}

export async function docxLines(bytes: Uint8Array): Promise<string[]> {
  const body = await unzip(bytes, 'word/document.xml')
  if (body === null) throw new Error('Not a Word document')
  return wordLines(body)
}
