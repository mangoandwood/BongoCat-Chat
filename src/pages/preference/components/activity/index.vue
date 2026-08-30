<script setup lang="ts">
import { save } from '@tauri-apps/plugin-dialog'
import { writeTextFile } from '@tauri-apps/plugin-fs'
import { Modal } from 'ant-design-vue'
import dayjs from 'dayjs'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'

import type { ActivityCategory, ActivityEntry } from '@/composables/useActivityTracker'

import {

  clearActivityEntries,
  loadActivityEntries,
  loadActivitySettings,
  saveActivitySettings,
} from '@/composables/useActivityTracker'

const selectedDate = ref(dayjs().format('YYYY-MM-DD'))
const entries = ref<ActivityEntry[]>([])
const settings = reactive(loadActivitySettings())

const categoryMeta: Record<ActivityCategory, { label: string, color: string }> = {
  work: { label: '工作', color: '#69b1ff' },
  entertainment: { label: '娱乐', color: '#ff85c0' },
  communication: { label: '沟通', color: '#95de64' },
  other: { label: '其他', color: '#ffd666' },
  idle: { label: '暂离', color: '#bfbfbf' },
}

const dayEntries = computed(() => entries.value.filter(item => dayjs(item.startedAt).format('YYYY-MM-DD') === selectedDate.value))
const totalSeconds = computed(() => dayEntries.value.reduce((sum, item) => sum + item.seconds, 0))
const activeSeconds = computed(() => dayEntries.value.filter(item => item.category !== 'idle').reduce((sum, item) => sum + item.seconds, 0))
const categoryTotals = computed(() => Object.entries(categoryMeta).map(([category, meta]) => ({
  category: category as ActivityCategory,
  ...meta,
  seconds: dayEntries.value.filter(item => item.category === category).reduce((sum, item) => sum + item.seconds, 0),
})).filter(item => item.seconds > 0))
const topActivities = computed(() => {
  const totals = new Map<string, { title: string, processName: string, category: ActivityCategory, seconds: number }>()
  for (const item of dayEntries.value.filter(item => item.category !== 'idle')) {
    const key = `${item.processName}\n${item.title}`
    const current = totals.get(key)
    if (current) current.seconds += item.seconds
    else totals.set(key, { title: item.title, processName: item.processName, category: item.category, seconds: item.seconds })
  }
  return [...totals.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 12)
})
const timeline = computed(() => [...dayEntries.value].reverse().slice(0, 100))

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds} 秒`
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return hours ? `${hours} 小时 ${minutes} 分` : `${minutes} 分钟`
}

function refresh() {
  entries.value = loadActivityEntries()
}

function updateSettings() {
  settings.idleMinutes = Math.min(60, Math.max(1, Number(settings.idleMinutes) || 5))
  settings.retentionDays = Math.min(365, Math.max(1, Number(settings.retentionDays) || 30))
  saveActivitySettings({ ...settings })
}

async function exportReport() {
  const path = await save({ defaultPath: `BongoCat-使用报告-${selectedDate.value}.md`, filters: [{ name: 'Markdown', extensions: ['md'] }] })
  if (!path) return
  const rows = topActivities.value.map(item => `- ${formatDuration(item.seconds)}｜${categoryMeta[item.category].label}｜${item.processName}｜${item.title}`)
  const categories = categoryTotals.value.map(item => `- ${item.label}：${formatDuration(item.seconds)}`)
  const report = `# ${selectedDate.value} 使用报告\n\n统计时长：${formatDuration(totalSeconds.value)}\n\n有效使用：${formatDuration(activeSeconds.value)}\n\n## 分类\n\n${categories.join('\n') || '- 暂无数据'}\n\n## 主要活动\n\n${rows.join('\n') || '- 暂无数据'}\n`
  await writeTextFile(path, report)
}

function clearAll() {
  Modal.confirm({
    title: '清空全部记录？',
    content: '此操作无法撤销。',
    okText: '清空',
    cancelText: '取消',
    onOk: () => {
      clearActivityEntries()
      refresh()
    },
  })
}

onMounted(() => {
  refresh()
  window.addEventListener('bongocat-activity-updated', refresh)
})
onBeforeUnmount(() => window.removeEventListener('bongocat-activity-updated', refresh))
</script>

<template>
  <div class="mx-auto max-w-5xl pb-8 space-y-4">
    <section class="rounded-2xl bg-white p-5 dark:bg-color-3">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 class="m-0 text-xl font-bold">
            使用报告
          </h1>
          <p class="mb-0 mt-2 text-sm text-color-4">
            只记录前台程序、窗口标题和使用时长，数据保存在本机，不录屏、不记录输入内容。
          </p>
        </div>
        <label class="flex items-center gap-2 font-medium">
          <input
            v-model="settings.enabled"
            class="size-4"
            type="checkbox"
            @change="updateSettings"
          >
          开启本地统计
        </label>
      </div>
      <div class="grid grid-cols-1 mt-5 gap-4 md:grid-cols-2">
        <label class="rounded-xl bg-color-8 p-4 dark:bg-color-2">暂离判定（分钟）
          <input
            v-model.number="settings.idleMinutes"
            class="mt-2 w-full b b-color-2 rounded-lg p-2"
            max="60"
            min="1"
            type="number"
            @change="updateSettings"
          >
        </label>
        <label class="rounded-xl bg-color-8 p-4 dark:bg-color-2">本地保留（天）
          <input
            v-model.number="settings.retentionDays"
            class="mt-2 w-full b b-color-2 rounded-lg p-2"
            max="365"
            min="1"
            type="number"
            @change="updateSettings"
          >
        </label>
      </div>
    </section>

    <section class="rounded-2xl bg-white p-5 dark:bg-color-3">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <input
          v-model="selectedDate"
          class="b b-color-2 rounded-lg px-3 py-2"
          type="date"
        >
        <div class="flex gap-2">
          <button
            class="rounded-lg bg-primary-5 px-4 py-2 text-white"
            @click="exportReport"
          >
            导出日报
          </button>
          <button
            class="rounded-lg bg-red-1 px-4 py-2 text-red-6"
            @click="clearAll"
          >
            清空记录
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 mt-4 gap-3 md:grid-cols-4">
        <div class="rounded-xl bg-primary-1 p-4">
          <div class="text-sm text-color-4">
            统计时长
          </div><strong class="mt-1 block text-lg">{{ formatDuration(totalSeconds) }}</strong>
        </div>
        <div class="rounded-xl bg-green-1 p-4">
          <div class="text-sm text-color-4">
            有效使用
          </div><strong class="mt-1 block text-lg">{{ formatDuration(activeSeconds) }}</strong>
        </div>
        <div class="rounded-xl bg-pink-1 p-4">
          <div class="text-sm text-color-4">
            主要活动
          </div><strong class="mt-1 block text-lg">{{ topActivities.length }} 项</strong>
        </div>
        <div class="rounded-xl bg-orange-1 p-4">
          <div class="text-sm text-color-4">
            窗口片段
          </div><strong class="mt-1 block text-lg">{{ dayEntries.length }} 段</strong>
        </div>
      </div>

      <div
        v-if="categoryTotals.length"
        class="mt-5 h-5 flex overflow-hidden rounded-full bg-color-8"
      >
        <div
          v-for="item in categoryTotals"
          :key="item.category"
          :style="{ width: `${item.seconds / totalSeconds * 100}%`, background: item.color }"
          :title="`${item.label} ${formatDuration(item.seconds)}`"
        />
      </div>
      <div class="mt-3 flex flex-wrap gap-4 text-sm">
        <span
          v-for="item in categoryTotals"
          :key="item.category"
          class="flex items-center gap-1"
        ><i
          class="size-2 rounded-full"
          :style="{ background: item.color }"
        />{{ item.label }} {{ formatDuration(item.seconds) }}</span>
      </div>
    </section>

    <section class="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div class="rounded-2xl bg-white p-5 dark:bg-color-3">
        <h2 class="mt-0 text-base">
          今天主要做了什么
        </h2>
        <div
          v-if="!topActivities.length"
          class="py-10 text-center text-color-4"
        >
          开启统计后，这里会按窗口分别统计 ChatGPT 任务、软件和游戏。
        </div>
        <div
          v-for="item in topActivities"
          :key="`${item.processName}-${item.title}`"
          class="mb-2 rounded-xl bg-color-8 p-3 dark:bg-color-2"
        >
          <div class="flex justify-between gap-3">
            <strong class="truncate">{{ item.title }}</strong><span class="shrink-0">{{ formatDuration(item.seconds) }}</span>
          </div>
          <div class="mt-1 text-xs text-color-4">
            {{ categoryMeta[item.category].label }} · {{ item.processName }}
          </div>
        </div>
      </div>
      <div class="rounded-2xl bg-white p-5 dark:bg-color-3">
        <h2 class="mt-0 text-base">
          最近时间线
        </h2>
        <div
          v-if="!timeline.length"
          class="py-10 text-center text-color-4"
        >
          暂无记录
        </div>
        <div
          v-for="item in timeline"
          :key="`${item.startedAt}-${item.title}`"
          class="grid grid-cols-[56px_1fr_auto] gap-3 b-b b-color-2 py-3 text-sm"
        >
          <span class="text-color-4">{{ dayjs(item.startedAt).format('HH:mm') }}</span>
          <span class="truncate">{{ item.title }}</span>
          <span>{{ formatDuration(item.seconds) }}</span>
        </div>
      </div>
    </section>
  </div>
</template>
