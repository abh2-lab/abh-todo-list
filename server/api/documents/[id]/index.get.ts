import { createHash } from 'node:crypto'
import { useDb } from '../../../db'
import { documents } from '../../../../db/schema'
import { and, eq } from 'drizzle-orm'

// One note with its text and pictures. Notes with many pictures are big (some MB), so reading and
// sending them takes time. The browser keeps its copy, and next time it says which version it has
// (ETag / If-None-Match). Nothing changed: we only answer "304, use your copy". We still check
// each time that this person may read the note.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const { user } = await getUserSession(event)
  const db = useDb()
  const readable = and(eq(documents.id, id), viewableBy(user?.id))
  // Same answer for "does not exist" and "private": we don't tell strangers which ids exist.
  const notFound = () => createError({ statusCode: 404, message: 'Document not found' })

  const has = getRequestHeader(event, 'if-none-match')
  if (has) {
    // Only the small facts: quick, also for a big note.
    const [now] = await db
      .select({
        title: documents.title,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        userId: documents.userId,
        shared: documents.shared,
      })
      .from(documents)
      .where(readable)
    if (!now) throw notFound()
    const tag = versionTag(now)
    if (has.split(',').some((t) => t.trim() === tag)) {
      setVersionHeaders(event, tag)
      return sendNoContent(event, 304)
    }
  }

  const [doc] = await db.select().from(documents).where(readable)
  if (!doc) throw notFound()
  setVersionHeaders(event, versionTag(doc))
  return toClientDoc(doc)
})

/** Changes when anything we send about the note changes. */
function versionTag(doc: { title: string; createdAt: Date; updatedAt: Date; userId: string | null; shared: boolean }) {
  const facts = JSON.stringify([1, doc.title, doc.createdAt, doc.updatedAt, doc.userId !== null, doc.shared])
  return `W/"${createHash('sha256').update(facts).digest('base64url').slice(0, 27)}"`
}

/** Only this person's browser keeps a copy, and it asks us each time before it uses it. */
function setVersionHeaders(event: Parameters<typeof setResponseHeaders>[0], tag: string) {
  setResponseHeaders(event, { 'ETag': tag, 'Cache-Control': 'private, no-cache' })
}
