import { desc } from 'drizzle-orm'
import { useDb } from '../db'
import { documents } from '../../db/schema'
import { findInLine, searchPattern, type FoundLine, type FoundNote, type SearchAnswer } from '#shared/noteSearch'

const MAX_NOTES = 50
const LINES_PER_NOTE = 5

// Search in all notes: ?q=ping. Looks in the names and the text of the same notes the notes list
// shows (all public notes, plus your own private notes when logged in; never the Trash).
// Gives the notes with the lines the words are in: notes with the words in their name first,
// then the ones changed last.
export default defineEventHandler(async (event): Promise<SearchAnswer> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { q } = getQuery(event)
  const pattern = searchPattern(typeof q === 'string' ? q : '')
  if (!pattern) return { notes: [], more: false }

  const { user } = await getUserSession(event)
  const rows = await useDb()
    .select({
      id: documents.id,
      title: documents.title,
      userId: documents.userId,
      createdAt: documents.createdAt,
      updatedAt: documents.updatedAt,
    })
    .from(documents)
    .where(editableBy(user?.id))
    .orderBy(desc(documents.updatedAt))
  const linesOf = await linesOfNotes(rows)

  const inName: FoundNote[] = []
  const inText: FoundNote[] = []
  for (const row of rows) {
    const lines: FoundLine[] = []
    let total = 0
    for (const line of linesOf.get(row.id) ?? []) {
      const found = findInLine(line, pattern)
      if (!found) continue
      if (lines.length < LINES_PER_NOTE) lines.push({ nth: total, ...found })
      total++
    }
    const named = pattern.test(row.title)
    if (!named && total === 0) continue
    ;(named ? inName : inText).push({
      id: row.id,
      title: row.title,
      isPrivate: row.userId !== null,
      createdAt: row.createdAt.toISOString(),
      lines,
      total,
    })
  }
  const notes = [...inName, ...inText]
  return { notes: notes.slice(0, MAX_NOTES), more: notes.length > MAX_NOTES }
})
