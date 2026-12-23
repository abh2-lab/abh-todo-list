<script setup lang="ts">
import { SmileIcon } from '@lucide/vue'
import { findEmojis, loadEmojis, recentEmojis, type Emoji } from '~/lib/emojis'

// The emoji button in the toolbar: all emojis by group, with a search box and the ones used last.
const emit = defineEmits<{ pick: [char: string] }>()

const open = ref(false)
const list = shallowRef<Emoji[]>([])
const recent = ref<string[]>([])
const failed = ref(false)
const query = ref('')

const button = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const searchBox = ref<HTMLInputElement | null>(null)
const scroller = ref<HTMLElement | null>(null)

const found = computed(() => (query.value.trim() ? findEmojis(list.value, query.value, 120) : null))
const groups = computed(() => {
  const map = new Map<string, Emoji[]>()
  for (const e of list.value) {
    const group = map.get(e.group)
    if (group) group.push(e)
    else map.set(e.group, [e])
  }
  return [...map].map(([name, emojis]) => ({ name, emojis }))
})

async function show() {
  open.value = true
  query.value = ''
  failed.value = false
  recent.value = recentEmojis()
  await nextTick()
  place()
  // With a mouse: type right away. On a phone the keyboard would cover the emojis.
  if (window.matchMedia('(hover: hover)').matches) searchBox.value?.focus()
  try {
    list.value = await loadEmojis()
  } catch {
    failed.value = true
  }
}

function close() {
  open.value = false
}

function pick(char: string | undefined) {
  if (!char) return
  close()
  emit('pick', char)
}

function goTo(i: number) {
  scroller.value?.querySelectorAll('section[data-group]')[i]?.scrollIntoView({ block: 'start' })
}

// ---- Where it shows: under the button, inside the screen ----
const pos = ref({ top: 0, left: 0 })
function place() {
  const at = button.value?.getBoundingClientRect()
  if (!at || !panel.value) return
  const { offsetWidth: width, offsetHeight: height } = panel.value
  pos.value = {
    top: Math.max(8, Math.min(at.bottom + 6, window.innerHeight - height - 8)),
    left: Math.max(8, Math.min(at.left, window.innerWidth - width - 8)),
  }
}

function onOutside(e: Event) {
  const target = e.target as Node
  if (!panel.value?.contains(target) && !button.value?.contains(target)) close()
}
watch(open, (isOpen) => {
  if (isOpen) {
    document.addEventListener('pointerdown', onOutside, true)
    window.addEventListener('resize', place)
  } else {
    stopListening()
  }
})
function stopListening() {
  document.removeEventListener('pointerdown', onOutside, true)
  window.removeEventListener('resize', place)
}
onBeforeUnmount(stopListening)
</script>

<template>
  <button
    ref="button"
    title="Emoji (or type : and a name, like :smile:)"
    class="toolbar-btn"
    :class="{ active: open }"
    aria-haspopup="dialog"
    :aria-expanded="open"
    @click="open ? close() : show()"
  >
    <SmileIcon :size="18" />
  </button>

  <Teleport to="body">
    <div
      v-if="open"
      ref="panel"
      data-emoji-picker
      role="dialog"
      aria-label="Pick an emoji"
      class="fixed z-[9990] flex h-[22rem] max-h-[calc(100vh-16px)] w-[21rem] max-w-[calc(100vw-16px)] flex-col rounded-lg border border-[#262626] bg-[#0b0b0b] shadow-2xl shadow-black"
      :style="{ top: `${pos.top}px`, left: `${pos.left}px` }"
      @keydown.esc.stop="close"
    >
      <div class="shrink-0 border-b border-[#1a1a1a] p-2">
        <input
          ref="searchBox"
          v-model="query"
          type="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="Search emojis…"
          aria-label="Search emojis"
          class="w-full rounded border border-[#1f1f1f] bg-[#0d0d0d] px-2.5 py-1.5 text-sm text-[#f0f0f0] placeholder-[#555] outline-none transition-colors focus:border-[#6366f1]"
          @keydown.enter.prevent="pick(found?.[0]?.char)"
        >
        <!-- Jump to a group -->
        <div v-if="!found && groups.length" class="mt-1.5 flex justify-between">
          <button v-for="(g, i) in groups" :key="g.name" class="emoji-btn !h-7 !text-base opacity-70 hover:opacity-100" :title="g.name" @click="goTo(i)">{{ g.emojis[0]!.char }}</button>
        </div>
      </div>

      <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <p v-if="failed" class="py-6 text-center text-xs text-[#fca5a5]" role="alert">Could not load the emojis. Check your connection and try again.</p>
        <p v-else-if="!list.length" class="py-6 text-center text-xs text-[#888]" role="status">Loading…</p>
        <template v-else-if="found">
          <p v-if="!found.length" class="py-6 text-center text-xs text-[#888]" role="status">No emoji found.</p>
          <div class="emoji-grid pt-2">
            <button v-for="e in found" :key="e.char" class="emoji-btn" :title="`:${e.names[0]}:`" @click="pick(e.char)">{{ e.char }}</button>
          </div>
        </template>
        <template v-else>
          <section v-if="recent.length">
            <h4 class="emoji-title">Used last</h4>
            <div class="emoji-grid">
              <button v-for="c in recent" :key="c" class="emoji-btn" @click="pick(c)">{{ c }}</button>
            </div>
          </section>
          <section v-for="g in groups" :key="g.name" data-group>
            <h4 class="emoji-title">{{ g.name }}</h4>
            <!-- Only the emojis on the screen are drawn; the others keep their place (9 in a row, 2.125rem high). -->
            <div class="emoji-grid emoji-far" :style="{ containIntrinsicHeight: `${Math.ceil(g.emojis.length / 9) * 2.125}rem` }">
              <button v-for="e in g.emojis" :key="e.char" class="emoji-btn" :title="`:${e.names[0]}:`" @click="pick(e.char)">{{ e.char }}</button>
            </div>
          </section>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.emoji-grid { @apply grid grid-cols-9; }
.emoji-far { content-visibility: auto; }
.emoji-btn { @apply flex h-[2.125rem] items-center justify-center rounded text-xl leading-none transition-colors hover:bg-[#1f1f2e] focus-visible:bg-[#1f1f2e] outline-none; }
.emoji-title { @apply sticky top-0 z-[1] bg-[#0b0b0b] pb-1 pt-2.5 text-2xs font-medium text-[#888] select-none; }
</style>
