<script setup lang="ts">
// The settings panel (0.5): music, sound effects, vibration, colour-blind mode and language.
// 0.8: installing the app (Android) and the Add to Home Screen guide (iOS).
// 0.9: text size and moving the save.
import type { Lang, TextSize } from '../game/settings'

defineProps<{
  t: (key: string, params?: Record<string, string | number>) => string
  lang: Lang
  music: boolean
  sound: boolean
  vibration: boolean
  colorMarks: boolean
  reducedMotion: boolean
  batterySaver: boolean
  textSize: TextSize
  canInstall?: boolean // Android/Chrome offers to install (beforeinstallprompt)
  iosGuide?: boolean // on iOS in the browser: the guide can be shown again
}>()
const emit = defineEmits<{
  music: []
  sound: []
  vibration: [on: boolean]
  colorMarks: [on: boolean]
  reducedMotion: [on: boolean]
  batterySaver: [on: boolean]
  lang: [lang: Lang]
  textSize: [size: TextSize]
  backup: []
  install: []
  iosGuide: []
  close: []
}>()
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="result settings" role="dialog" :aria-label="t('settings.title')">
      <h2>{{ t('settings.title') }}</h2>
      <label class="setting">
        <span>{{ t('settings.music') }}</span>
        <input type="checkbox" :checked="music" @change="emit('music')" />
      </label>
      <label class="setting">
        <span>{{ t('settings.sound') }}</span>
        <input type="checkbox" :checked="sound" @change="emit('sound')" />
      </label>
      <label class="setting">
        <span>{{ t('settings.vibration') }}<small>{{ t('settings.vibrationNote') }}</small></span>
        <input type="checkbox" :checked="vibration" @change="emit('vibration', ($event.target as HTMLInputElement).checked)" />
      </label>
      <label class="setting">
        <span>{{ t('settings.colorMarks') }}<small>{{ t('settings.colorMarksNote') }}</small></span>
        <input type="checkbox" :checked="colorMarks" @change="emit('colorMarks', ($event.target as HTMLInputElement).checked)" />
      </label>
      <label class="setting">
        <span>{{ t('settings.motion') }}<small>{{ t('settings.motionNote') }}</small></span>
        <input type="checkbox" :checked="reducedMotion" @change="emit('reducedMotion', ($event.target as HTMLInputElement).checked)" />
      </label>
      <label class="setting">
        <span>{{ t('settings.saver') }}<small>{{ t('settings.saverNote') }}</small></span>
        <input type="checkbox" :checked="batterySaver" @change="emit('batterySaver', ($event.target as HTMLInputElement).checked)" />
      </label>
      <div class="setting">
        <span>{{ t('settings.lang') }}</span>
        <span class="lang-buttons">
          <button :class="{ on: lang === 'sv' }" :aria-pressed="lang === 'sv'" @click="emit('lang', 'sv')">Svenska</button>
          <button :class="{ on: lang === 'en' }" :aria-pressed="lang === 'en'" @click="emit('lang', 'en')">English</button>
        </span>
      </div>
      <div class="setting">
        <span>{{ t('settings.text') }}<small>{{ t('settings.textNote') }}</small></span>
        <span class="lang-buttons text-sizes">
          <button
            v-for="n in ([0, 1, 2] as const)" :key="n" :class="{ on: textSize === n }" :style="{ fontSize: `${12 + n * 3}px` }"
            :aria-label="t(`settings.text${n}`)" :aria-pressed="textSize === n" @click="emit('textSize', n)"
          >A</button>
        </span>
      </div>
      <div class="setting">
        <span>{{ t('settings.backup') }}<small>{{ t('settings.backupNote') }}</small></span>
        <button class="small" @click="emit('backup')">{{ t('settings.backupButton') }}</button>
      </div>
      <div v-if="canInstall" class="setting">
        <span>{{ t('settings.install') }}<small>{{ t('settings.installNote') }}</small></span>
        <button class="small" @click="emit('install')">{{ t('settings.installButton') }}</button>
      </div>
      <div v-if="iosGuide" class="setting">
        <span>{{ t('settings.iosGuide') }}<small>{{ t('settings.iosGuideNote') }}</small></span>
        <button class="small" @click="emit('iosGuide')">{{ t('settings.iosGuideButton') }}</button>
      </div>
      <button class="done" @click="emit('close')">{{ t('settings.close') }}</button>
    </div>
  </div>
</template>
