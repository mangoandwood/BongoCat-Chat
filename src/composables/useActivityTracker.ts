import { invoke } from '@tauri-apps/api/core'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { onBeforeUnmount, onMounted } from 'vue'

export type ActivityCategory = 'work' | 'entertainment' | 'communication' | 'other' | 'idle'

export interface ActivityEntry {
  category: ActivityCategory
  processName: string
  title: string
  startedAt: number
  endedAt: number
  seconds: number
}

export interface ActivitySettings {
  enabled: boolean
  idleMinutes: number
  retentionDays: number
}

interface ActiveWindowInfo {
  processName: string
  windowTitle: string
  idleSeconds: number
}

const DATA_KEY = 'bongocat.activity.entries.v1'
const SETTINGS_KEY = 'bongocat.activity.settings.v1'
const POLL_SECONDS = 5

export const defaultActivitySettings: ActivitySettings = {
  enabled: false,
  idleMinutes: 5,
  retentionDays: 30,
}

export function loadActivitySettings(): ActivitySettings {
  try {
    return { ...defaultActivitySettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }
  } catch {
    return { ...defaultActivitySettings }
  }
}

export function saveActivitySettings(settings: ActivitySettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

export function loadActivityEntries(): ActivityEntry[] {
  try {
    const entries = JSON.parse(localStorage.getItem(DATA_KEY) || '[]')
    return Array.isArray(entries) ? entries : []
  } catch {
    return []
  }
}

export function saveActivityEntries(entries: ActivityEntry[]) {
  localStorage.setItem(DATA_KEY, JSON.stringify(entries))
  window.dispatchEvent(new CustomEvent('bongocat-activity-updated'))
}

export function clearActivityEntries() {
  saveActivityEntries([])
}

function classify(processName: string, title: string): ActivityCategory {
  const text = `${processName} ${title}`.toLowerCase()
  if (/steam|epicgames|wegame|riot|valorant|delta force|三角洲|原神|genshin|minecraft|game/.test(text)) return 'entertainment'
  if (/bilibili|youtube|douyin|抖音|twitch|netflix|iqiyi|爱奇艺|腾讯视频|youku|优酷/.test(text)) return 'entertainment'
  if (/wechat|微信|qq|discord|telegram|teams|slack|邮件|mail|outlook/.test(text)) return 'communication'
  if (/code\.exe|cursor|devenv|idea|pycharm|webstorm|terminal|powershell|cmd\.exe|github|gitlab|chatgpt|codex|word|excel|powerpoint|notion|figma/.test(text)) return 'work'
  return 'other'
}

function appendSample(info: ActiveWindowInfo, settings: ActivitySettings) {
  const now = Date.now()
  const isIdle = info.idleSeconds >= settings.idleMinutes * 60
  const sample = {
    category: (isIdle ? 'idle' : classify(info.processName, info.windowTitle)) as ActivityCategory,
    processName: isIdle ? 'idle' : (info.processName || '未知程序'),
    title: isIdle ? '暂离电脑' : (info.windowTitle || info.processName || '未知窗口'),
  }
  const entries = loadActivityEntries()
  const latest = entries.at(-1)
  if (latest && latest.category === sample.category && latest.processName === sample.processName && latest.title === sample.title && now - latest.endedAt < 15_000) {
    latest.endedAt = now
    latest.seconds += POLL_SECONDS
  } else {
    entries.push({ ...sample, startedAt: now - POLL_SECONDS * 1000, endedAt: now, seconds: POLL_SECONDS })
  }
  const cutoff = now - settings.retentionDays * 86_400_000
  saveActivityEntries(entries.filter(item => item.endedAt >= cutoff))
}

export function useActivityTracker() {
  let timer: ReturnType<typeof setInterval> | undefined

  const sample = async () => {
    const settings = loadActivitySettings()
    if (!settings.enabled) return
    try {
      const info = await invoke<ActiveWindowInfo>('get_active_window_info')
      appendSample(info, settings)
    } catch {
      // Web preview has no native foreground-window API.
    }
  }

  onMounted(() => {
    if (getCurrentWebviewWindow().label !== 'main') return
    void sample()
    timer = setInterval(sample, POLL_SECONDS * 1000)
  })
  onBeforeUnmount(() => timer && clearInterval(timer))
}
