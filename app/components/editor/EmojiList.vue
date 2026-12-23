<script setup lang="ts">
import type { Emoji } from '~/lib/emojis'
import type { EmojiChoice } from '~/lib/emojiTyping'

// The small list that opens while you type ":ta…" in a note. The cursor stays in the note:
// arrow keys go up and down, Enter or Tab picks, Esc closes (EditorRoot.vue sends the keys here).
const props = defineProps<{ choice: EmojiChoice }>()

const active = ref(0)
watch(() => props.choice.items, () => { active.value = 0 })

function pick(emoji: Emoji | undefined) {
  if (emoji) props.choice.command(emoji)
}

/** True = this key was for the list. */
function onKey(e: KeyboardEvent): boolean {
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false
  const n = props.choice.items.length
  if (e.key === 'ArrowDown') active.value = (active.value + 1) % n
  else if (e.key === 'ArrowUp') active.value = (active.value + n - 1) % n
  else if (e.key === 'Enter' || e.key === 'Tab') pick(props.choice.items[active.value])
  else return false
  return true
}
defineExpose({ onKey })

/** The name with the typed letters in it (":+1" is also ":thumbsup"). */
function nameOf(e: Emoji) {
  const q = props.choice.query.toLowerCase()
  return e.names.find((n) => n.startsWith(q)) ?? e.names.find((n) => n.includes(q)) ?? e.names[0]!
}

// ---- Where it shows: under the typed letters, or above them when there is no room ----
const panel = ref<HTMLElement | null>(null)
const pos = ref({ top: -9999, left: 0 })
function place() {
  const at = props.choice.clientRect?.()
  const el = panel.value
  if (!at || !el) return
  const { width, height } = el.getBoundingClientRect()
  const below = at.bottom + 6
  const top = below + height > window.innerHeight - 8 && at.top - 6 - height > 8 ? at.top - 6 - height : below
  pos.value = { top, left: Math.max(8, Math.min(at.left, window.innerWidth - width - 8)) }
}
watch(() => props.choice, () => void nextTick(place))
onMounted(() => {
  place()
  // "capture": the note scrolls, not the page.
  window.addEventListener('scroll', place, { passive: true, capture: true })
  window.addEventListener('resize', place)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', place, { capture: true })
  window.removeEventListener('resize', place)
})
</script>

<template>
  <div
    ref="panel"
    data-emoji-list
    role="listbox"
    aria-label="Emojis"
    class="fixed z-[9990] w-60 max-w-[calc(100vw-16px)] rounded-lg border border-[#262626] bg-[#0b0b0b] p-1 shadow-2xl shadow-black"
    :style="{ top: `${pos.top}px`, left: `${pos.left}px` }"
    @mousedown.prevent
  >
    <button
      v-for="(e, i) in choice.items"
      :key="e.char"
      type="button"
      role="option"
      tabindex="-1"
      :aria-selected="i === active"
      class="flex w-full items-center gap-2.5 rounded px-2 py-1 text-left text-sm"
      :class="i === active ? 'bg-[#1a1a2e] text-[#f0f0f0]' : 'text-[#999]'"
      @mousemove="active = i"
      @click="pick(e)"
    >
      <span class="w-6 shrink-0 text-center text-lg leading-7">{{ e.char }}</span>
      <span class="min-w-0 truncate">:{{ nameOf(e) }}:</span>
    </button>
  </div>
</template>
