import { inArray, sql } from 'drizzle-orm'
import { documents } from '../../db/schema'
import { useDb } from '../db'

// The text of notes, line by line, for the search. Notes can be big because of the pictures in
// them, so the database takes out only the text, and we keep it in memory: each version of a note
// is read once. The memory is only a copy: who may see which note is checked at every search.

interface KeptLines {
  /** The time of the version these lines are from. */
  version: number
  lines: string[]
  letters: number
}

const kept = new Map<string, KeptLines>()
let keptLetters = 0
/** About 40 MB of memory at most. More text than that: the notes read longest ago go first. */
const MAX_LETTERS = 20_000_000
const READ_AT_ONCE = 20

// Every part of a note that holds text (a paragraph, a heading, a code block…): its pieces, in order.
const TEXT_PARTS = sql<unknown>`jsonb_path_query_array(${documents.content}::jsonb, 'strict $.** ? (@.content[*].type == "text").content')`

/** One part of a note as lines: its pieces are put together ("**pi**ng" is "ping"), and split at line breaks. */
function toLines(parts: unknown): string[] {
  const lines: string[] = []
  for (const part of Array.isArray(parts) ? parts : []) {
    let text = ''
    for (const piece of Array.isArray(part) ? part : []) {
      if (piece?.type === 'hardBreak') text += '\n'
      else if (typeof piece?.text === 'string') text += piece.text
    }
    for (const line of text.split('\n')) if (line.trim()) lines.push(line)
  }
  return lines
}

/** The same parts, found here instead of in the database (only for a note the database can't take apart). */
function textParts(node: any, out: unknown[] = []): unknown[] {
  if (!Array.isArray(node?.content)) return out
  if (node.content.some((c: any) => c?.type === 'text')) out.push(node.content)
  for (const child of node.content) textParts(child, out)
  return out
}

async function readLines(ids: string[]): Promise<{ id: string; version: number; lines: string[] }[]> {
  const db = useDb()
  try {
    const rows = await db
      .select({ id: documents.id, updatedAt: documents.updatedAt, parts: TEXT_PARTS })
      .from(documents)
      .where(inArray(documents.id, ids))
    return rows.map((r) => ({ id: r.id, version: r.updatedAt.getTime(), lines: toLines(r.parts) }))
  } catch (e) {
    // One old note with a strange character must not stop the search in all the others.
    if (ids.length > 1) {
      const out = []
      for (const id of ids) out.push(...await readLines([id]))
      return out
    }
    console.error('[search] the database could not take the text out of a note, so we do it here:', hideQueryValues(e))
    const rows = await db
      .select({ id: documents.id, updatedAt: documents.updatedAt, content: documents.content })
      .from(documents)
      .where(inArray(documents.id, ids))
    return rows.map((r) => ({ id: r.id, version: r.updatedAt.getTime(), lines: toLines(textParts(r.content)) }))
  }
}

function keep(id: string, version: number, lines: string[]) {
  forget(id)
  const letters = lines.reduce((n, l) => n + l.length, 0)
  kept.set(id, { version, lines, letters })
  keptLetters += letters
}

function forget(id: string) {
  keptLetters -= kept.get(id)?.letters ?? 0
  kept.delete(id)
}

// One reading at a time: fast typing starts a few searches, and they must not all read the same notes.
let reading: Promise<unknown> = Promise.resolve()

/** The lines of these notes, by note id. */
export async function linesOfNotes(notes: { id: string; updatedAt: Date }[]): Promise<Map<string, string[]>> {
  const run = reading.then(async () => {
    const out = new Map<string, string[]>()
    const missing: string[] = []
    for (const n of notes) {
      const have = kept.get(n.id)
      if (have && have.version === n.updatedAt.getTime()) out.set(n.id, have.lines)
      else missing.push(n.id)
    }
    for (let i = 0; i < missing.length; i += READ_AT_ONCE) {
      for (const r of await readLines(missing.slice(i, i + READ_AT_ONCE))) {
        out.set(r.id, r.lines)
        keep(r.id, r.version, r.lines)
      }
    }
    for (const id of kept.keys()) {
      if (keptLetters <= MAX_LETTERS) break
      forget(id)
    }
    return out
  })
  reading = run.catch(() => {})
  return run
}
