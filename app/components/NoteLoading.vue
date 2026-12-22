<script setup lang="ts">
import { LoaderCircleIcon, TriangleAlertIcon } from '@lucide/vue'

// Shown over the note while it loads, so a big note never looks like an empty one.
// When it could not be opened: it says so, with a "Try again" button.
defineProps<{
  /** The name of the note that is opening. */
  title?: string
  failed?: boolean
}>()

const emit = defineEmits<{ retry: [] }>()

// Taking long: say why, so nobody thinks the text is gone.
const slow = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null
onMounted(() => { timer = setTimeout(() => { slow.value = true }, 1500) })
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })
</script>

<template>
  <div
    data-note-loading
    class="flex flex-col items-center justify-center gap-3 bg-black px-6 text-center select-none"
    :role="failed ? 'alert' : 'status'"
  >
    <template v-if="failed">
      <TriangleAlertIcon :size="28" class="text-[#fca5a5]" />
      <p class="text-sm text-[#d0d0d0]">Could not open your note. Check your connection.</p>
      <button class="btn btn-accent" @click="emit('retry')">Try again</button>
    </template>
    <template v-else>
      <!-- It keeps turning while the browser is busy drawing a big note. -->
      <LoaderCircleIcon :size="32" class="animate-spin text-[#818cf8]" />
      <p class="max-w-md text-sm text-[#d0d0d0] break-words">
        <template v-if="title">Loading “{{ title }}”…</template>
        <template v-else>Loading your note…</template>
      </p>
      <p class="min-h-[1.25rem] text-xs text-[#888]">
        <template v-if="slow">Big notes take a little longer. Your text is safe, please wait.</template>
      </p>
    </template>
  </div>
</template>
