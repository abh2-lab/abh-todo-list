// Search in all notes (the search box in the notes list). The server finds the lines
// (server/api/note-search.get.ts), and the app finds the same line again in the open note,
// to jump to it (app/lib/noteHit.ts). Both use the same rules, so they are here.

/** Fewer letters than this would find almost every note. */
export const SEARCH_MIN = 2
export const SEARCH_MAX = 100

/**
 * What to look for: the typed words, anywhere in a line ("ping" also finds "shipping"),
 * big or small letters. Null when it is too short.
 */
export function searchPattern(typed: string): RegExp | null {
  const words = typed.slice(0, SEARCH_MAX).trim().split(/\s+/)
  if ([...words.join(' ')].length < SEARCH_MIN) return null
  // The typed text is plain text: signs like % . * ( have no special meaning.
  return new RegExp(words.map((w) => w.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')).join('\\s+'), 'iu')
}

/** One line of a note with the found words in it (cut short around them). */
export interface FoundLine {
  /** Its number among the found lines of this note (0 = the first), to jump to it. */
  nth: number
  before: string
  hit: string
  after: string
}

export interface FoundNote {
  id: string
  title: string
  isPrivate: boolean
  createdAt: string
  /** The first lines found. */
  lines: FoundLine[]
  /** How many lines were found in all. */
  total: number
}

export interface SearchAnswer {
  notes: FoundNote[]
  /** There are more notes than we show. */
  more: boolean
}

/** The found words with some text around them. Null when they are not in this line. */
export function findInLine(line: string, pattern: RegExp): Omit<FoundLine, 'nth'> | null {
  const m = pattern.exec(line)
  if (!m) return null
  const end = m.index + m[0].length
  const before = line.slice(0, m.index).trimStart()
  const after = line.slice(end).trimEnd()
  return {
    before: before.length > 40 ? `…${[...before.slice(-80)].slice(-36).join('')}` : before,
    hit: m[0],
    after: after.length > 160 ? `${[...after.slice(0, 320)].slice(0, 150).join('')}…` : after,
  }
}
