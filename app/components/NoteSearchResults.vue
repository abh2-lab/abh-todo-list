<script setup lang="ts">
import { FileTextIcon, LoaderCircleIcon, LockIcon } from '@lucide/vue'
import { SEARCH_MIN, searchPattern, type FoundNote, type SearchAnswer } from '#shared/noteSearch'
import type { FocusLine } from '~/composables/useFocusLine'

// What the search found: each note with the lines the words are in.
// Click a line to open the note at that line, or the name to open the note.
const props = defineProps<{ query: string; activeId: string | null }>()
const emit = defineEmits<{
  select: [id: string]
  'open-line': [line: FocusLine]
}>()

const answer = ref<SearchAnswer | null>(null)
/** The words the shown answer is for. */
const answered = ref('')
const failed = ref(false)
const loading = ref(false)
const tooShort = computed(() => !searchPattern(props.query))

let timer: ReturnType<typeof setTimeout> | null = null
let running: AbortController | null = null

function stop() {
  if (timer) clearTimeout(timer)
  running?.abort()
  running = null
}

async function search(typed: string) {
  const mine = running = new AbortController()
  try {
    const found = await $fetch<SearchAnswer>('/api/note-search', { query: { q: typed }, signal: mine.signal })
    if (running !== mine) return
    answer.value = found
    answered.value = typed
    failed.value = false
  } catch {
    if (running !== mine) return
    failed.value = true
  }
  loading.value = false
}

// Search a moment after the last letter, not at every letter.
watch(() => props.query, (typed, before) => {
  stop()
  failed.value = false
  if (tooShort.value) {
    answer.value = null
    loading.value = false
    return
  }
  loading.value = true
  timer = setTimeout(() => void search(typed), before === undefined ? 0 : 250)
}, { immediate: true })
onBeforeUnmount(stop)

/** The name of a note in parts, with the found words apart. */
function nameParts(note: FoundNote) {
  const name = note.title || 'Untitled'
  const m = searchPattern(answered.value)?.exec(name)
  return m
    ? { before: name.slice(0, m.index), hit: m[0], after: name.slice(m.index + m[0].length) }
    : { before: name, hit: '', after: '' }
}

function day(date: string) {
  return new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
</script>

<template>
  <div class="min-h-0 flex-1 overflow-y-auto py-1.5" role="region" aria-label="Search results">
    <p v-if="tooShort" class="px-4 py-3 text-xs text-[#777] select-none">Type at least {{ SEARCH_MIN }} letters.</p>
    <p v-else-if="failed" class="px-4 py-3 text-xs text-[#fca5a5]" role="alert">Could not search. Check your connection and try again.</p>
    <p v-else-if="!answer" class="flex items-center gap-2 px-4 py-3 text-xs text-[#999] select-none" role="status">
      <LoaderCircleIcon :size="14" class="animate-spin text-[#818cf8]" /> Searching…
    </p>
    <p v-else-if="answer.notes.length === 0" class="px-4 py-3 text-xs text-[#999] break-words" role="status">
      Nothing found for “{{ answered }}”.
    </p>
    <template v-else>
      <p class="px-4 pb-1.5 pt-1 text-2xs text-[#777] select-none" role="status">
        {{ answer.more ? `The first ${answer.notes.length} notes` : plural(answer.notes.length, 'note') }}
      </p>
      <section v-for="note in answer.notes" :key="note.id" class="border-b border-[#121212] pb-1.5 mb-1.5" :class="{ 'opacity-60': loading }">
        <button
          class="group flex w-full items-start gap-2 px-4 py-1.5 text-left transition-colors hover:bg-[#0d0d0d]"
          :title="note.title || 'Untitled'"
          @click="emit('select', note.id)"
        >
          <component
            :is="note.isPrivate ? LockIcon : FileTextIcon"
            :size="14"
            class="mt-0.5 shrink-0"
            :class="note.id === activeId ? 'text-[#6366f1]' : 'text-[#555]'"
          />
          <span class="min-w-0 flex-1 text-sm font-medium leading-snug text-[#ccc] break-words group-hover:text-white">
            {{ nameParts(note).before }}<mark v-if="nameParts(note).hit" class="found">{{ nameParts(note).hit }}</mark>{{ nameParts(note).after }}
          </span>
          <span class="mt-0.5 shrink-0 text-2xs text-[#555]">{{ day(note.createdAt) }}</span>
        </button>
        <button
          v-for="line in note.lines"
          :key="line.nth"
          data-found-line
          class="block w-full py-1 pl-10 pr-4 text-left text-xs leading-relaxed text-[#888] break-words transition-colors hover:bg-[#0d0d0d] hover:text-[#ddd]"
          title="Open the note at this line"
          @click="emit('open-line', { docId: note.id, typed: answered, nth: line.nth })"
        >{{ line.before }}<mark class="found">{{ line.hit }}</mark>{{ line.after }}</button>
        <p v-if="note.total > note.lines.length" class="py-1 pl-10 pr-4 text-2xs text-[#555] select-none">
          and {{ plural(note.total - note.lines.length, 'more line') }}
        </p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.found { @apply rounded-sm bg-[#facc15]/25 text-[#fde68a]; }
</style>
