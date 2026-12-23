// Jump to a line found with the search, and light up the found words for a moment.
// (The search: server/api/note-search.get.ts. The rules for what counts: shared/noteSearch.ts.)
import type { Editor } from '@tiptap/core'
import { Extension } from '@tiptap/vue-3'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { searchPattern } from '#shared/noteSearch'

interface Hit {
  marks: DecorationSet
  /** The words are lit up until this time. (A note that was left meanwhile must not show it later.) */
  until: number
}

const hitKey = new PluginKey<Hit>('noteHit')
const SHOW_MS = 5000

export const NoteHit = Extension.create({
  name: 'noteHit',
  addProseMirrorPlugins() {
    return [
      new Plugin<Hit>({
        key: hitKey,
        state: {
          init: () => ({ marks: DecorationSet.empty, until: 0 }),
          apply: (tr, old) => {
            const hit = tr.getMeta(hitKey) as { from: number; to: number } | undefined
            if (hit) {
              const mark = Decoration.inline(hit.from, hit.to, { class: 'note-hit' })
              return { marks: DecorationSet.create(tr.doc, [mark]), until: Date.now() + SHOW_MS }
            }
            return tr.docChanged && old.until ? { ...old, marks: old.marks.map(tr.mapping, tr.doc) } : old
          },
        },
        props: {
          decorations: (state) => {
            const hit = hitKey.getState(state)
            return hit && Date.now() < hit.until ? hit.marks : DecorationSet.empty
          },
        },
      }),
    ]
  },
})

/** Scroll to the found line number `nth` (0 = the first) and light up the words. False if it is not there any more. */
export function revealHit(editor: Editor, typed: string, nth: number): boolean {
  const pattern = searchPattern(typed)
  if (!pattern || editor.isDestroyed) return false
  let left = nth
  let hit: { from: number; to: number } | null = null
  editor.view.state.doc.descendants((node, pos) => {
    if (hit) return false
    if (!node.isTextblock) return true
    // A line break counts as one letter, in the text and in the editor, so the places are the same.
    let start = 0
    for (const line of node.textBetween(0, node.content.size, '\n', '\n').split('\n')) {
      const m = pattern.exec(line)
      if (m && left-- === 0) {
        const from = pos + 1 + start + m.index
        hit = { from, to: from + m[0].length }
        break
      }
      start += line.length + 1
    }
    return false
  })
  if (!hit) return false

  // Not a change in the note: nothing to undo, nothing to save.
  const redraw = () => editor.view.state.tr.setMeta('addToHistory', false)
  editor.view.dispatch(redraw().setMeta(hitKey, hit))
  // A plain jump (a smooth scroll does not run while the window is not being drawn).
  editor.view.dom.querySelector('.note-hit')?.scrollIntoView({ block: 'center' })
  setTimeout(() => { if (!editor.isDestroyed) editor.view.dispatch(redraw()) }, SHOW_MS + 50)
  return true
}
