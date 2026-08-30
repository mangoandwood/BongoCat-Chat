import type { Locale as AntdLocale } from 'ant-design-vue/es/locale'

import antdEnUS from 'ant-design-vue/locale/en_US'
import antdPtBR from 'ant-design-vue/locale/pt_BR'
import antdViVN from 'ant-design-vue/locale/vi_VN'
import antdZhCN from 'ant-design-vue/locale/zh_CN'
import antdZhTW from 'ant-design-vue/locale/zh_TW'
import { createI18n } from 'vue-i18n'

import type { Language } from '@/stores/general'

import { LANGUAGE } from '@/constants'

import enUS from './en-US.json'
import ptBR from './pt-BR.json'
import viVN from './vi-VN.json'
import zhCN from './zh-CN.json'
import zhTW from './zh-TW.json'

export const baseMessages = {
  [LANGUAGE.ZH_CN]: zhCN,
  [LANGUAGE.ZH_TW]: zhTW,
  [LANGUAGE.EN_US]: enUS,
  [LANGUAGE.VI_VN]: viVN,
  [LANGUAGE.PT_BR]: ptBR,
}

const TEXT_OVERRIDES_KEY = 'bongocat-text-overrides-v1'

function mergeMessages(base: Record<string, unknown>, overrides: Record<string, string>) {
  const result = structuredClone(base)
  for (const [path, value] of Object.entries(overrides)) {
    const parts = path.split('.')
    let target = result
    for (const part of parts.slice(0, -1)) target = target[part] as Record<string, unknown>
    target[parts.at(-1)!] = value
  }
  return result
}

export function getTextOverrides(): Record<string, Record<string, string>> {
  try {
    return JSON.parse(localStorage.getItem(TEXT_OVERRIDES_KEY) || '{}')
  } catch {
    return {}
  }
}

export function saveTextOverrides(language: Language, overrides: Record<string, string>) {
  const all = getTextOverrides()
  all[language] = overrides
  localStorage.setItem(TEXT_OVERRIDES_KEY, JSON.stringify(all))
  i18n.global.setLocaleMessage(language, mergeMessages(baseMessages[language] as Record<string, unknown>, overrides))
}

const storedOverrides = getTextOverrides()

export const i18n = createI18n({
  legacy: false,
  locale: LANGUAGE.EN_US,
  fallbackLocale: LANGUAGE.EN_US,
  messages: Object.fromEntries(Object.entries(baseMessages).map(([language, messages]) => [
    language,
    mergeMessages(messages as Record<string, unknown>, storedOverrides[language] || {}),
  ])),
})

export function getAntdLocale(language: Language = LANGUAGE.EN_US) {
  const antdLanguage: Record<Language, AntdLocale> = {
    [LANGUAGE.ZH_CN]: antdZhCN,
    [LANGUAGE.ZH_TW]: antdZhTW,
    [LANGUAGE.EN_US]: antdEnUS,
    [LANGUAGE.VI_VN]: antdViVN,
    [LANGUAGE.PT_BR]: antdPtBR,
  }

  return antdLanguage[language]
}
