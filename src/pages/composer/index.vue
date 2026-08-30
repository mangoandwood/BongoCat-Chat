<script setup lang="ts">
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { emitTo } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { nextTick, ref, watch } from 'vue'

import { useTauriListen } from '@/composables/useTauriListen'
import { LISTEN_KEY, WINDOW_LABEL } from '@/constants'

const appWindow = getCurrentWebviewWindow()
const draft = ref('')
const input = ref<HTMLInputElement>()
const measure = ref<HTMLElement>()
const fileError = ref('')
const settings = JSON.parse(localStorage.getItem('bongocat-chat-settings-v1') || '{}')
const clientId = localStorage.getItem('bongocat-chat-client-id') || ''
const mode = ref<'chat' | 'away'>('chat')
let awayEditorTimer: number | undefined
let autoSize = true
let hasCentered = false

async function resizeAroundCenter() {
  if (!autoSize) return
  const contentWidth = Math.ceil(measure.value?.getBoundingClientRect().width || 16)
  const monitor = await appWindow.currentMonitor()
  const scale = await appWindow.scaleFactor()
  const screenWidth = monitor ? monitor.size.width / monitor.scaleFactor : 1200
  const width = Math.min(screenWidth - 32, Math.max(52, contentWidth + 32))
  const oldSize = await appWindow.outerSize()
  const oldPosition = await appWindow.outerPosition()
  const nextWidth = Math.round(width * scale)
  const nextHeight = Math.round(46 * scale)
  await appWindow.setSize(new PhysicalSize(nextWidth, nextHeight))
  await appWindow.setPosition(new PhysicalPosition(
    Math.round(oldPosition.x + (oldSize.width - nextWidth) / 2),
    Math.round(oldPosition.y + (oldSize.height - nextHeight) / 2),
  ))
}

watch(draft, () => void nextTick(resizeAroundCenter))

async function forceFocus() {
  await appWindow.show()
  await appWindow.setAlwaysOnTop(true)
  await appWindow.setFocus()
  if (!hasCentered) {
    await appWindow.center()
    hasCentered = true
  }
  await nextTick()
  const focusInput = () => {
    input.value?.focus({ preventScroll: true })
    input.value?.setSelectionRange(draft.value.length, draft.value.length)
  }
  focusInput()
  window.setTimeout(focusInput, 50)
  window.setTimeout(focusInput, 150)
  window.setTimeout(focusInput, 300)
}

async function submit() {
  const text = draft.value.trim()
  if (!text) return
  if (mode.value === 'away') {
    window.clearTimeout(awayEditorTimer)
    await emitTo(WINDOW_LABEL.MAIN, LISTEN_KEY.AWAY_EDITOR_SUBMIT, text.slice(0, 20))
    draft.value = ''
    mode.value = 'chat'
    await close()
    return
  }
  await emitTo(WINDOW_LABEL.MAIN, LISTEN_KEY.COMPOSER_SUBMIT, text.slice(0, 2000))
  draft.value = ''
  await forceFocus()
}

async function close() {
  await appWindow.hide()
  await emitTo(WINDOW_LABEL.MAIN, LISTEN_KEY.COMPOSER_CLOSED)
}

function beginManualResize() {
  autoSize = false
  void appWindow.startResizeDragging('SouthEast')
}

async function sendFiles(files: File[]) {
  fileError.value = ''
  for (const file of files) {
    if (file.size > 5 * 1024 * 1024) {
      fileError.value = `${file.name} 超过 5MB，未发送。`
      continue
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
    await emitTo(WINDOW_LABEL.MAIN, LISTEN_KEY.COMPOSER_FILE_SUBMIT, {
      id: crypto.randomUUID(),
      type: 'file',
      room: String(settings.room || '').trim(),
      senderId: clientId,
      senderName: String(settings.nickname || '').trim(),
      name: file.name,
      mime: file.type || 'application/octet-stream',
      data,
      sentAt: Date.now(),
    })
  }
  await forceFocus()
}

async function pasteFiles(event: ClipboardEvent) {
  const files = [...(event.clipboardData?.files || [])]
  if (!files.length) return
  event.preventDefault()
  await sendFiles(files)
}

async function dropFiles(event: DragEvent) {
  await sendFiles([...(event.dataTransfer?.files || [])])
}

useTauriListen(LISTEN_KEY.COMPOSER_FOCUS, forceFocus)
useTauriListen<string>(LISTEN_KEY.AWAY_EDITOR_OPEN, async ({ payload }) => {
  window.clearTimeout(awayEditorTimer)
  mode.value = 'away'
  draft.value = payload || '暂离'
  await forceFocus()
  await nextTick()
  input.value?.select()
  awayEditorTimer = window.setTimeout(async () => {
    if (mode.value !== 'away') return
    mode.value = 'chat'
    draft.value = ''
    await close()
  }, 5000)
})
</script>

<template>
  <main
    class="composer-window"
    @dragover.prevent
    @drop.prevent="dropFiles"
    @paste="pasteFiles"
  >
    <span
      class="drag"
      data-tauri-drag-region
      title="拖动输入框"
    >⠿</span>
    <span
      ref="measure"
      class="measure"
    >{{ draft || '字' }}</span>
    <input
      ref="input"
      v-model="draft"
      aria-label="消息输入框"
      autofocus
      maxlength="2000"
      @keydown.enter.exact.prevent="submit"
    >
    <button
      class="resize"
      title="拖动调整大小"
      @pointerdown.prevent="beginManualResize"
    />
  </main>
</template>

<style scoped>
.composer-window {
  position: relative;
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}
input {
  box-sizing: border-box;
  display: block;
  width: 100%;
  height: 100%;
  text-align: center;
  border: 0;
  border-radius: 0;
  padding: 0 16px;
  color: #3a2930;
  background: transparent;
  box-shadow: none;
  outline: none;
  caret-color: #ff6f9d;
  font:
    18px/1 'Microsoft YaHei UI',
    system-ui,
    sans-serif;
  transition:
    border-color 0.18s,
    box-shadow 0.18s;
}
input:focus {
  border: 0;
  box-shadow: none;
  outline: none;
}
.measure {
  position: fixed;
  visibility: hidden;
  white-space: pre;
  font:
    18px/1 'Microsoft YaHei UI',
    system-ui,
    sans-serif;
  pointer-events: none;
}
.drag {
  position: absolute;
  z-index: 2;
  top: 50%;
  left: 2px;
  cursor: move;
  color: #d98ca5;
  opacity: 0;
  transform: translateY(-50%);
  user-select: none;
}
.resize {
  position: absolute;
  z-index: 3;
  right: 1px;
  bottom: 1px;
  width: 15px;
  height: 15px;
  cursor: nwse-resize;
  border: 0;
  background: linear-gradient(
    135deg,
    transparent 45%,
    #ed9db7 46% 55%,
    transparent 56% 68%,
    #ed9db7 69% 78%,
    transparent 79%
  );
  opacity: 0;
}
.composer-window:hover .drag,
.composer-window:hover .resize {
  opacity: 0.75;
}
</style>
