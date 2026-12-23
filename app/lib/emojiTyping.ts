// Emojis by typing, like on GitHub: ":ta" opens a small list to pick from, and ":tada:" becomes 🎉.
// The list itself is drawn by EmojiList.vue (EditorRoot.vue shows it).
import type { Editor } from '@tiptap/core'
import { Extension, InputRule } from '@tiptap/vue-3'
import { PluginKey, TextSelection } from '@tiptap/pm/state'
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion'
import { emojiByName, findEmojis, loadEmojis, rememberEmoji, type Emoji } from './emojis'

export type EmojiChoice = Pick<SuggestionProps<Emoji, Emoji>, 'items' | 'command' | 'clientRect' | 'query'>

export interface EmojiTypingOptions {
  /** Show this list, or null to close it. */
  onList: (list: EmojiChoice | null) => void
  /** A key while the list is open. True = the list used it. */
  onKey: (event: KeyboardEvent) => boolean
}

// Not after a letter or a number ("10:30", "note:abc"), and at least 2 letters (":D" and ":p" stay).
const TYPED = /(?:^|[^\p{L}\p{N}:]):([a-z0-9_+-]{2,})$/iu
const FULL_NAME = /(?:^|[^\p{L}\p{N}:])(:([a-z0-9_+-]+):)$/iu

export const EmojiTyping = Extension.create<EmojiTypingOptions>({
  name: 'emojiTyping',
  // Enter picks from the open list, before it can start a new line.
  priority: 1100,

  addOptions() {
    return { onList: () => {}, onKey: () => false }
  },

  // The list of emojis is big: get it when someone starts to write, so it is there when needed.
  onFocus() {
    if (this.editor.isEditable) void loadEmojis().catch(() => {})
  },

  addInputRules() {
    return [
      new InputRule({
        find: FULL_NAME,
        handler: ({ state, range, match }) => {
          const char = emojiByName(match[2]!)
          if (!char) return null
          // Only ":name:" is replaced, not the space (or other sign) before it.
          state.tr.insertText(char, range.from + match[0].length - match[1]!.length, range.to)
          rememberEmoji(char)
        },
      }),
    ]
  },

  addProseMirrorPlugins() {
    const { onList, onKey } = this.options
    return [
      Suggestion<Emoji, Emoji>({
        editor: this.editor,
        pluginKey: new PluginKey('emojiTyping'),
        char: ':',
        decorationClass: 'emoji-typing',
        findSuggestionMatch: ({ $position }) => {
          const { parent, parentOffset, pos } = $position
          const before = parent.textBetween(Math.max(0, parentOffset - 60), parentOffset, '\n', '\n')
          const query = TYPED.exec(before)?.[1]
          return query ? { query, text: `:${query}`, range: { from: pos - query.length - 1, to: pos } } : null
        },
        // Code stays as it is typed.
        allow: ({ state }) => {
          const { $from } = state.selection
          return !$from.parent.type.spec.code && !$from.marks().some((m) => m.type.name === 'code')
        },
        items: async ({ query }) => {
          try {
            return findEmojis(await loadEmojis(), query, 8)
          } catch {
            return [] // no connection: no list
          }
        },
        command: ({ editor, range, props }) => {
          editor.chain().focus().command(({ tr }) => {
            tr.insertText(props.char, range.from, range.to)
            return true
          }).run()
          rememberEmoji(props.char)
        },
        render: () => {
          const show = (p: SuggestionProps<Emoji, Emoji>) => {
            // Still looking: keep the list as it is, so it doesn't blink.
            if (!p.loading) onList(p.items.length ? p : null)
          }
          return {
            onStart: show,
            onUpdate: show,
            onKeyDown: ({ event }) => onKey(event),
            onExit: () => onList(null),
          }
        },
      }),
    ]
  },
})

/** Put an emoji where the cursor is (the emoji button in the toolbar). */
export function insertEmoji(editor: Editor, char: string) {
  editor.chain().focus().command(({ tr, state: { schema } }) => {
    const { selection } = tr
    if (selection instanceof TextSelection) {
      tr.insertText(char)
      return true
    }
    const line = schema.nodes.paragraph!.create(null, schema.text(char))
    // A picture or video is selected: a new line after it (never in its place).
    if ('node' in selection) {
      const at = tr.doc.resolve(selection.to)
      if (at.parent.inlineContent) tr.insertText(char, selection.to)
      else tr.insert(selection.to, line).setSelection(TextSelection.near(tr.doc.resolve(selection.to + 2)))
    } else {
      tr.replaceSelectionWith(line)
    }
    return true
  }).run()
  rememberEmoji(char)
}
