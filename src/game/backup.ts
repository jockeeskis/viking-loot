// Moving the save (0.9): everything the player has earned, as a file or a code to copy, so a new
// phone or the Play Store app (which has its own storage) can take over without an account.
// Pure: the storage is passed in, so the tests need no localStorage.
import { parseProgress, PROGRESS_KEY, LEGACY_KEY, type Progress } from './progress.ts'
import { parseMeta, META_KEY, totalStars, unlockedShips, type Meta } from './achievements.ts'
import { parseModes, MODES_KEY, type ModeProgress } from './modes.ts'
import { parseQuests, QUESTS_KEY, type QuestProgress } from './quests.ts'
import { parseSeen, villageOf, builtCount, VILLAGE_KEY, type Seen } from './village.ts'
import { parseSettings, SETTINGS_KEY, type Settings } from './settings.ts'
import { MUTE_KEY, MUSIC_KEY } from './sfx.ts'
import { hashString } from './generator.ts'
import { worlds } from './levels.ts'

export const BACKUP_VERSION = 1
const CODE_PREFIX = 'VL1.'

export type SaveData = {
  progress: Progress
  meta: Meta
  modes: ModeProgress
  quests: QuestProgress
  village: { seen: Seen }
  settings: Settings
  sound: { muted: boolean; music: boolean }
}
export type Backup = { app: 'viking-loot'; v: number; version: string; made: string; data: SaveData }
export type BackupSummary = {
  made: string
  version: string
  stars: number
  levels: number // levels won
  worlds: number // worlds whose last level is won
  bosses: number
  crowns: number
  ships: number
  buildings: number
}
export type BackupError = 'empty' | 'format' | 'checksum' | 'app' | 'newer'
export type ParsedBackup =
  | { ok: true; backup: Backup; summary: BackupSummary; writes: Record<string, string>; removes: string[] }
  | { ok: false; error: BackupError }

type Read = (key: string) => string | null

/** Everything the game would load from these stored values, cleaned exactly as a normal start cleans it. */
export function collectSave(read: Read): SaveData {
  return {
    progress: parseProgress(read(PROGRESS_KEY), read(LEGACY_KEY)),
    meta: parseMeta(read(META_KEY)),
    modes: parseModes(read(MODES_KEY)),
    quests: parseQuests(read(QUESTS_KEY)),
    village: { seen: parseSeen(read(VILLAGE_KEY)) },
    settings: parseSettings(read(SETTINGS_KEY)),
    sound: { muted: read(MUTE_KEY) === '1', music: read(MUSIC_KEY) !== '0' },
  }
}

/** Cleans data from a backup with the same parsers, so a hand-edited file can never break the game. */
function clean(d: Record<string, unknown>): SaveData {
  const raw = (v: unknown) => (v === undefined ? null : JSON.stringify(v))
  const sound = (d.sound && typeof d.sound === 'object' ? d.sound : {}) as Record<string, unknown>
  return {
    progress: parseProgress(raw(d.progress), null),
    meta: parseMeta(raw(d.meta)),
    modes: parseModes(raw(d.modes)),
    quests: parseQuests(raw(d.quests)),
    village: { seen: parseSeen(raw(d.village)) },
    settings: parseSettings(raw(d.settings)),
    sound: { muted: sound.muted === true, music: sound.music !== false },
  }
}

export function makeBackup(read: Read, version: string, made: string): Backup {
  return { app: 'viking-loot', v: BACKUP_VERSION, version, made, data: collectSave(read) }
}

const sum = (s: string) => hashString(s).toString(36)

function toBase64(s: string): string {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function fromBase64(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
}

/** A code to copy: `VL1.<base64url JSON>.<checksum>`. */
export function backupCode(b: Backup): string {
  const body = toBase64(JSON.stringify(b))
  return `${CODE_PREFIX}${body}.${sum(body)}`
}
/** The file: readable JSON with a checksum over the rest. */
export function backupFile(b: Backup): string {
  return JSON.stringify({ ...b, sum: sum(JSON.stringify(b)) }, null, 1)
}
export const backupFileName = (b: Backup) => `viking-loot-${b.made}.json`

export function summarize(b: Backup): BackupSummary {
  const { progress: p, meta, quests } = b.data
  return {
    made: b.made,
    version: b.version,
    stars: totalStars(p),
    levels: p.stars.filter(s => s > 0).length,
    worlds: worlds.filter(w => (p.stars[w.last] ?? 0) > 0).length,
    bosses: p.bossStars.filter(s => s > 0).length,
    crowns: p.heroCrowns.length,
    ships: unlockedShips(p).length,
    buildings: builtCount(villageOf({ stats: meta.stats, progress: p, quests })),
  }
}

/** What to write to the storage to load this backup (and the old 0.2 key to remove). */
export function storageWrites(d: SaveData): Record<string, string> {
  return {
    [PROGRESS_KEY]: JSON.stringify(d.progress),
    [META_KEY]: JSON.stringify(d.meta),
    [MODES_KEY]: JSON.stringify(d.modes),
    [QUESTS_KEY]: JSON.stringify(d.quests),
    [VILLAGE_KEY]: JSON.stringify(d.village),
    [SETTINGS_KEY]: JSON.stringify(d.settings),
    [MUTE_KEY]: d.sound.muted ? '1' : '0',
    [MUSIC_KEY]: d.sound.music ? '1' : '0',
  }
}

/** Reads a code or a file. A changed or broken backup is refused rather than half loaded. */
export function parseBackup(text: string): ParsedBackup {
  const s = text.trim()
  if (!s) return { ok: false, error: 'empty' }
  let d: Record<string, unknown>
  try {
    if (s.startsWith(CODE_PREFIX)) {
      const [body, check] = s.slice(CODE_PREFIX.length).replace(/\s+/g, '').split('.')
      if (!body || !check) return { ok: false, error: 'format' }
      if (sum(body) !== check) return { ok: false, error: 'checksum' }
      d = JSON.parse(fromBase64(body))
    } else if (s.startsWith('{')) {
      const { sum: check, ...rest } = JSON.parse(s) as Record<string, unknown>
      if (typeof check !== 'string' || sum(JSON.stringify(rest)) !== check) return { ok: false, error: 'checksum' }
      d = rest
    } else return { ok: false, error: 'format' }
  } catch { return { ok: false, error: 'format' } }
  if (!d || typeof d !== 'object' || d.app !== 'viking-loot') return { ok: false, error: 'app' }
  if (!Number.isInteger(d.v) || (d.v as number) < 1) return { ok: false, error: 'format' }
  if ((d.v as number) > BACKUP_VERSION) return { ok: false, error: 'newer' }
  if (!d.data || typeof d.data !== 'object') return { ok: false, error: 'format' }
  const made = typeof d.made === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.made) ? d.made : ''
  const backup: Backup = {
    app: 'viking-loot', v: d.v as number, version: typeof d.version === 'string' ? d.version.slice(0, 20) : '?', made,
    data: clean(d.data as Record<string, unknown>),
  }
  return { ok: true, backup, summary: summarize(backup), writes: storageWrites(backup.data), removes: [LEGACY_KEY] }
}
