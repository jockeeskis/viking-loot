<script setup lang="ts">
// Moving the save (0.9): export as a file or a code, import with a summary and a confirmation.
import { computed, ref } from 'vue'
import {
  makeBackup, backupCode, backupFile, backupFileName, parseBackup, type ParsedBackup,
} from '../game/backup'

const props = defineProps<{
  t: (key: string, params?: Record<string, string | number>) => string
  version: string
  today: string // YYYY-MM-DD
  dayLabel: (day: string) => string
}>()
const emit = defineEmits<{ close: [] }>()

const view = ref<'export' | 'import'>('export')
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const backup = computed(() => makeBackup(read, props.version, props.today))
const code = computed(() => backupCode(backup.value))
const note = ref('')

async function copyCode() {
  try { await navigator.clipboard.writeText(code.value); note.value = props.t('backup.copied') } catch {
    // No clipboard (an old browser or no permission): select the code so it can be copied by hand.
    const el = document.getElementById('backup-code') as HTMLTextAreaElement | null
    el?.select()
  }
}

async function saveFile() {
  const name = backupFileName(backup.value)
  const text = backupFile(backup.value)
  const file = new File([text], name, { type: 'application/json' })
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); note.value = props.t('backup.saved'); return }
  } catch (e) { if ((e as Error).name === 'AbortError') return }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  note.value = props.t('backup.saved')
}

const pasted = ref('')
const found = ref<ParsedBackup | null>(null)
function check(text: string) { found.value = parseBackup(text) }
async function pickFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) check(await f.text())
  ;(e.target as HTMLInputElement).value = ''
}
const summary = computed(() => {
  const f = found.value
  if (!f?.ok) return []
  const s = f.summary
  return [
    props.t('backup.stars', { n: s.stars }), props.t('backup.levels', { n: s.levels }), props.t('backup.worlds', { n: s.worlds }),
    props.t('backup.bosses', { n: s.bosses }), props.t('backup.crowns', { n: s.crowns }), props.t('backup.ships', { n: s.ships }),
    props.t('backup.buildings', { n: s.buildings }),
  ]
})

function replace() {
  const f = found.value
  if (!f?.ok) return
  try {
    for (const k of f.removes) localStorage.removeItem(k)
    for (const [k, v] of Object.entries(f.writes)) localStorage.setItem(k, v)
  } catch { return }
  // Start over from the new save; nothing of the old one is kept in memory.
  location.reload()
}
function setView(v: 'export' | 'import') { view.value = v; note.value = ''; found.value = null }
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="result backup" role="dialog" :aria-label="t('backup.title')">
      <h2>💾 {{ t('backup.title') }}</h2>
      <p><small>{{ t('backup.text') }}</small></p>
      <div class="yard-tabs backup-tabs" role="tablist">
        <button role="tab" :aria-selected="view === 'export'" :class="{ on: view === 'export' }" @click="setView('export')">{{ t('backup.export') }}</button>
        <button role="tab" :aria-selected="view === 'import'" :class="{ on: view === 'import' }" @click="setView('import')">{{ t('backup.import') }}</button>
      </div>

      <template v-if="view === 'export'">
        <div class="backup-buttons">
          <button class="go" @click="saveFile">{{ t('backup.share') }}</button>
          <button @click="copyCode">{{ t('backup.copy') }}</button>
        </div>
        <label class="backup-label" for="backup-code">{{ t('backup.code') }}</label>
        <textarea id="backup-code" class="backup-code" readonly rows="4" :value="code" @focus="($event.target as HTMLTextAreaElement).select()"></textarea>
        <p class="backup-note" aria-live="polite">{{ note }}</p>
      </template>

      <template v-else-if="!found?.ok">
        <label class="backup-label" for="backup-paste">{{ t('backup.paste') }}</label>
        <textarea id="backup-paste" v-model="pasted" class="backup-code" rows="4" spellcheck="false" autocomplete="off"></textarea>
        <div class="backup-buttons">
          <button class="go" @click="check(pasted)">{{ t('backup.read') }}</button>
          <label class="file-button">{{ t('backup.file') }}<input type="file" accept=".json,application/json,text/plain" @change="pickFile" /></label>
        </div>
        <p v-if="found && !found.ok" class="backup-error" role="alert">{{ t(`backup.err.${found.error}`) }}</p>
      </template>

      <template v-else>
        <p class="backup-found">{{ t('backup.found', { date: found.summary.made ? dayLabel(found.summary.made) : '?' }) }}</p>
        <ul class="backup-summary">
          <li v-for="line in summary" :key="line">{{ line }}</li>
        </ul>
        <p class="backup-warn" role="alert">⚠️ {{ t('backup.warn') }}</p>
        <div class="backup-buttons">
          <button class="go" @click="replace">{{ t('backup.replace') }}</button>
          <button @click="found = null">{{ t('backup.cancel') }}</button>
        </div>
      </template>

      <button class="close-btn" @click="emit('close')">{{ t('backup.close') }}</button>
    </div>
  </div>
</template>
