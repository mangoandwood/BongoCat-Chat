<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Language } from '@/stores/general'

import { baseMessages, getTextOverrides, saveTextOverrides } from '@/locales'
import { useGeneralStore } from '@/stores/general'

interface TextRow { key: string, original: string }
const generalStore = useGeneralStore()
const search = ref('')
const history = ref<Record<string, string>[]>([])
const editing = ref('')
const draft = ref('')
const revision = ref(0)

const language = computed(() => generalStore.appearance.language as Language)

function flatten(value: unknown, prefix = ''): TextRow[] {
  if (typeof value === 'string') return [{ key: prefix, original: value }]
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) => flatten(child, prefix ? `${prefix}.${key}` : key))
}

const overrides = computed(() => {
  void revision.value
  return getTextOverrides()[language.value] || {}
})
const rows = computed(() => flatten(baseMessages[language.value]).filter((item) => {
  const keyword = search.value.trim().toLowerCase()
  return !keyword || item.original.toLowerCase().includes(keyword) || item.key.toLowerCase().includes(keyword)
}))

function begin(row: TextRow) {
  editing.value = row.key
  draft.value = overrides.value[row.key] ?? row.original
}

function save() {
  if (!editing.value || !draft.value.trim()) return
  history.value.push({ ...overrides.value })
  saveTextOverrides(language.value, { ...overrides.value, [editing.value]: draft.value.trim() })
  revision.value++
  editing.value = ''
}

function undo() {
  const previous = history.value.pop()
  if (!previous) return
  saveTextOverrides(language.value, previous)
  revision.value++
}

function reset(row: TextRow) {
  history.value.push({ ...overrides.value })
  const next = { ...overrides.value }
  delete next[row.key]
  saveTextOverrides(language.value, next)
  revision.value++
}
</script>

<template>
  <div class="mx-auto max-w-4xl pb-8 space-y-4">
    <section class="rounded-2xl bg-white p-5 dark:bg-color-3">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="m-0 text-xl font-bold">
            本地文案编辑
          </h1>
          <p class="mb-0 mt-2 text-sm text-color-4">
            铅笔可以修改当前语言的界面文字。修改只保存在本机，不会改变聊天消息和对方的软件。
          </p>
        </div>
        <button
          class="rounded-lg bg-primary-1 px-4 py-2 text-primary-6 disabled:opacity-40"
          :disabled="!history.length"
          @click="undo"
        >
          ↶ 撤销上一次
        </button>
      </div>
      <input
        v-model="search"
        class="mt-4 w-full b b-color-2 rounded-xl px-4 py-3"
        placeholder="搜索要修改的文字"
      >
    </section>

    <section class="overflow-hidden rounded-2xl bg-white dark:bg-color-3">
      <div
        v-for="row in rows"
        :key="row.key"
        class="flex items-center gap-3 b-b b-color-2 px-5 py-3"
      >
        <div class="min-w-0 flex-1">
          <div class="break-words">
            {{ overrides[row.key] ?? row.original }}
          </div>
          <div class="mt-1 truncate text-xs text-color-4">
            {{ row.key }}
          </div>
        </div>
        <button
          v-if="overrides[row.key]"
          class="shrink-0 rounded-lg px-2 py-1 text-xs text-color-4"
          title="恢复默认"
          @click="reset(row)"
        >
          默认
        </button>
        <button
          class="size-8 shrink-0 rounded-full bg-primary-1 text-primary-6"
          title="编辑这段文字"
          @click="begin(row)"
        >
          ✎
        </button>
      </div>
    </section>

    <div
      v-if="editing"
      class="fixed inset-0 z-100 flex items-center justify-center bg-black/25 p-6"
      @click.self="editing = ''"
    >
      <div class="max-w-lg w-full rounded-2xl bg-white p-5 shadow-xl dark:bg-color-3">
        <h2 class="mt-0 text-base">
          修改文字
        </h2>
        <textarea
          v-model="draft"
          autofocus
          class="h-28 w-full resize-y b b-color-2 rounded-xl p-3"
          @keydown.ctrl.enter.prevent="save"
        />
        <div class="mt-4 flex justify-end gap-2">
          <button
            class="rounded-lg px-4 py-2"
            @click="editing = ''"
          >
            取消
          </button>
          <button
            class="rounded-lg bg-primary-5 px-4 py-2 text-white"
            @click="save"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
