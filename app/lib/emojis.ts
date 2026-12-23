// The emojis for notes, with GitHub's names (":tada:" is 🎉). The list comes from the "gemoji"
// package. It is big, so it is loaded only when someone needs it.
// In a note an emoji is a normal letter: it works in search, share links and "Copy for AI".
import type { Gemoji } from 'gemoji'

export interface Emoji {
  char: string
  /** GitHub's names, the first one is the usual one, like "tada". */
  names: string[]
  /** More words to find it by, like "party hooray". */
  words: string[]
  group: string
}

let loading: Promise<Emoji[]> | null = null
let loaded: Emoji[] | null = null
const byName = new Map<string, string>()

export function loadEmojis(): Promise<Emoji[]> {
  loading ??= import('gemoji').then(({ gemoji }) => {
    const shows = canShow()
    const list = gemoji.filter((g) => shows(g.emoji)).map(toEmoji)
    // ":name:" works for all of them, also the ones this computer can't draw (like flags on Windows).
    for (const g of gemoji) for (const name of g.names) byName.set(name, g.emoji)
    return loaded = list
  }).catch((e) => {
    loading = null // try again next time
    throw e
  })
  return loading
}

function toEmoji(g: Gemoji): Emoji {
  return {
    char: g.emoji,
    names: g.names,
    words: [...g.tags, ...g.description.split(/\s+/)].map((w) => w.toLowerCase()),
    group: g.category,
  }
}

/** ":tada:" → 🎉. Null for a name that is not there, or when the list is not loaded yet. */
export function emojiByName(name: string): string | null {
  return byName.get(name.toLowerCase()) ?? null
}

/** The emojis for the typed letters, best first: the name starts with it, a word starts with it, it is in the name. */
export function findEmojis(list: Emoji[], typed: string, max = Infinity): Emoji[] {
  const q = typed.trim().toLowerCase().replace(/\s+/g, '_')
  if (!q) return list.slice(0, max)
  // Numbers: only names that start with them (":100"), so a time like ":30" finds nothing.
  const onlyStart = /^\d/.test(q)
  const found: Emoji[][] = [[], [], [], []]
  for (const e of list) {
    if (e.names.includes(q)) found[0]!.push(e)
    else if (e.names.some((n) => n.startsWith(q))) found[1]!.push(e)
    else if (onlyStart) continue
    else if (e.words.some((w) => w.startsWith(q))) found[2]!.push(e)
    else if (e.names.some((n) => n.includes(q))) found[3]!.push(e)
  }
  return found.flat().slice(0, max)
}

/**
 * Can this computer or phone draw an emoji? Old systems don't have the newest ones (they show an
 * empty box), and Windows has no flags (it shows two letters). Those are not in the lists.
 */
function canShow(): (emoji: string) => boolean {
  const size = 20
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return () => true
  ctx.font = '14px sans-serif'
  ctx.textBaseline = 'middle'
  const draw = (text: string) => {
    ctx.clearRect(0, 0, size, size)
    ctx.fillText(text, 0, size / 2)
    return new Uint32Array(ctx.getImageData(0, 0, size, size).data.buffer)
  }
  const missing = draw('\u{10FFFF}')
  // One emoji made of many (a family) shows as a row of emojis when the system does not know it.
  const oneWide = ctx.measureText('😀').width * 1.4
  // Letters are drawn in black; a real flag has colors.
  const hasColor = (dots: Uint32Array) => dots.some((d) => {
    const [r, g, b] = [d & 255, (d >> 8) & 255, (d >> 16) & 255]
    return Math.max(r, g, b) - Math.min(r, g, b) > 40
  })
  const flags = hasColor(draw('🇮🇳'))
  return (emoji) => {
    if (/^\p{Regional_Indicator}/u.test(emoji) || emoji.includes('\u{E007F}')) return flags
    if (ctx.measureText(emoji).width > oneWide) return false
    const dots = draw(emoji)
    return dots.some((d, i) => d !== missing[i])
  }
}

// ---- The emojis picked last (kept in this browser) ----
const RECENT_KEY = 'recent-emojis'
const RECENT_MAX = 18

export function recentEmojis(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string' && c.length < 40).slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

export function rememberEmoji(char: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([char, ...recentEmojis().filter((c) => c !== char)].slice(0, RECENT_MAX)))
  } catch {
    // Not allowed in this browser: then there are no "recent" ones.
  }
}
