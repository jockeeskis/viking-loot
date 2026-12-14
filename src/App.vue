<script setup lang="ts">
import { ref, computed, shallowRef, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import Phaser from 'phaser'
import { RaidScene, type RaidUpdate } from './game/RaidScene'
import { levels, worlds, type Level } from './game/levels'
import { WAITING_SLOTS } from './game/engine'
import { isMuted, setMuted, unlockAudio, isMusicOn, setMusicOn, setMusicTheme, WORLD_THEMES, sfx, type ThemeId } from './game/sfx'
import pkg from '../package.json'
import { loadProgress, saveProgress, recordWin, recordBossWin, bossUnlocked, seeStory, starsFor } from './game/progress'
import { bosses, bossOf } from './game/bosses'
import { STORY, storyCard, worldStory, bossStory, eventBossStory, type StoryId } from './game/story'
import StoryCard from './components/StoryCard.vue'
import { INTROS, mechanicsOf, type Mechanic } from './game/intros'
import {
  dateKey, tierFor, type Tier, loadModes, saveModes, recordDailyWin, currentStreak, startEndlessRun, recordEndlessRound,
  weekKey, daysLeftInWeek, recordWeeklyWin, weekDone, WEEKLY_ISLANDS, recordEventWin, eventDone, EVENT_ISLANDS,
} from './game/modes'
import { activeEvent, eventYear, eventKey, eventDaysLeft, eventRings, eventOfReward, EVENTS, type EventId } from './game/events'
import { requestLevel, isEmergency, type LevelRequest } from './game/levelGen'
import {
  ACHIEVEMENTS, SHIPS, loadMeta, saveMeta, migrate, newlyEarned, unlock, recordRaid, lootOf, totalStars, shipUnlocked, unlockedShips,
  type ShipId,
} from './game/achievements'
import { shipSheet, cosmeticSheet } from './game/assets'
import { COSMETICS, equip, owns, allOwned, overlayOf, cosmetic, grant, weeklyReward, type Slot, type Source, type OwnCtx } from './game/cosmetics'
import { RELICS } from './game/relics'
import {
  loadQuests, saveQuests, startDay, todaysQuests, recordQuestWin, chestItems, runesToChest, QUEST_ICONS, RUNES_PER_CHEST,
  type Quest, type QuestWin,
} from './game/quests'
import LevelMap from './components/LevelMap.vue'
import VillageView from './components/Village.vue'
import {
  villageOf, villagersFor, unseen, seeAll, grown, loadSeen, saveSeen, BUILDINGS, KEEPSAKES, keepsakesOf, dayTime, villagerLines, feastStarts, seasonOf,
  loadFeast, saveFeast, type Goal, type BuildingId, type VillagerKey,
} from './game/village'
import { MANIFEST } from './game/assets.generated'
import SettingsPanel from './components/Settings.vue'
import BackupPanel from './components/BackupPanel.vue'
import {
  t as tt, tn as ttn, tr as ttr, getLang, setLang, detectLang, levelName, levelHint, worldName, dayLabel, bossName, bossHint, say as tsay, whoText,
} from './game/i18n'
import { loadSettings, saveSettings, motionReduced, TEXT_SCALES, type Lang, type TextSize } from './game/settings'
import type { Text as FeedbackText } from './game/feedback'
import { wantsTutorial, nextStep, TARGET, TUTORIAL_ID, type TutorialStep } from './game/tutorial'
import { setVibration, haptics } from './game/haptics'
import { registerSW } from 'virtual:pwa-register'
import { TABS, isTab, mapWorldFor, wipeFor, type Tab, type Wipe } from './game/nav'
import { heroLevel, heroRule, heroOpen, anyHeroOpen, recordCrown, heroWorldDone, HERO_KEEPS_THREE } from './game/hero'
import { dailyShareText, shareText, isIos, offerIosGuide, INSTALL_SEEN_KEY } from './game/share'

// ---------- app updates (PWA) ----------
// A new version is downloaded in the background; it is only activated when the player says so,
// so a raid is never interrupted by a reload.
const updateReady = ref(false)
const updateSW = registerSW({
  onNeedRefresh() { updateReady.value = true },
  // An installed app is often resumed rather than reopened, which never re-checks for a new version.
  // Check whenever it comes back to the foreground (at most every few minutes) and once an hour.
  onRegisteredSW(_url, reg) {
    if (!reg) return
    let last = Date.now()
    const check = () => {
      if (Date.now() - last < 5 * 60 * 1000 || !navigator.onLine) return
      last = Date.now()
      void reg.update().catch(() => { /* offline or server hiccup – try again later */ })
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check() })
    setInterval(check, 60 * 60 * 1000)
  },
})
function reloadApp() { updateSW(true) }

// ---------- installing the app (0.8) ----------
// Android/Chrome: the browser's own install prompt is kept and offered under Inställningar.
// iPhone/iPad: Safari has no prompt, so a short guide explains Dela → Lägg till på hemskärmen.
type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
const installEvt = shallowRef<InstallPrompt | null>(null)
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt.value = e as InstallPrompt })
window.addEventListener('appinstalled', () => { installEvt.value = null })
async function installApp() {
  const e = installEvt.value
  if (!e) return
  try { await e.prompt(); await e.userChoice } catch { /* dismissed */ }
  installEvt.value = null
}
const standalone = (() => {
  try { return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true } catch { return false }
})()
const onIos = isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints ?? 0)
const showIosGuide = ref(false)
function installSeen() { try { return localStorage.getItem(INSTALL_SEEN_KEY) === '1' } catch { return true } }
function closeIosGuide() {
  showIosGuide.value = false
  try { localStorage.setItem(INSTALL_SEEN_KEY, '1') } catch { /* private mode */ }
}
function openIosGuide() { showSettings.value = false; showIosGuide.value = true }
const base = import.meta.env.BASE_URL

// ---------- settings and language (0.5) ----------
const settings = ref(loadSettings())
setLang(settings.value.lang ?? detectLang())
setVibration(settings.value.vibration)
const lang = ref<Lang>(getLang())
// Texts read `lang` so that the page re-renders when the language changes.
const t = (key: string, params?: Record<string, string | number>) => { void lang.value; return tt(key, params) }
const tn = (key: string, n: number) => { void lang.value; return ttn(key, n) }
const tr = (sv: string, enKey: string, params?: Record<string, string | number>) => { void lang.value; return ttr(sv, enKey, params) }
const dayLbl = (d: string) => { void lang.value; return dayLabel(d) }
const lvlName = (i: number) => { void lang.value; return levelName(i) }
const wName = (i: number) => { void lang.value; return worldName(i) }
const bName = (w: number) => { void lang.value; return bossName(w) }
const showSettings = ref(false)
const showBackup = ref(false) // 0.9: moving the save

// ---------- tabs (0.8) ----------
// Räd, Karta, Byn and Varvet instead of one long page. The game stays on the page (hidden, and its
// loop asleep) while another tab shows. Android's back button goes back to the previous tab.
const tab = ref<Tab>('raid')
const mapWorld = ref(0)
const mapHero = ref(false) // 0.8: the map shows Hjältemod
function setTab(next: Tab, push = true) {
  if (next === tab.value) return
  if (next === 'map') {
    mapWorld.value = mode.value === 'hero'
      ? worldOf(heroIndex.value)
      : mapWorldFor(worlds, { mode: mode.value, current: current.value, bossWorld: bossWorld.value, unlocked: unlocked.value })
    if (mode.value === 'hero') mapHero.value = true
  }
  tab.value = next
  if (push) { try { history.pushState({ tab: next }, '') } catch { /* sandboxed */ } }
  window.scrollTo({ top: 0 })
  gameAwake(next === 'raid')
  if (next === 'village') maybeVillageGrows()
  if (next !== 'raid') maybeIosGuide()
}
function gameAwake(on: boolean) {
  const loop = game?.loop
  if (!loop) return
  if (!on) { loop.sleep(); return }
  loop.wake(true)
  void nextTick(() => game?.scale.refresh())
}
function onPopState(e: PopStateEvent) { setTab(isTab(e.state?.tab) ? e.state.tab : 'raid', false) }
/** 0.9: larger text in menus and cards (the CSS variable --ts on the page). */
function changeTextSize(n: TextSize) {
  settings.value = { ...settings.value, textSize: n }
  saveSettings(settings.value)
}
function openBackup() { showSettings.value = false; showBackup.value = true }

// ---------------------------------------------------------------- screen reader and keys (0.9)
/** What the live region says: every start, move, undo and hint in words. */
const spoken = ref('')
function speak(text: string) {
  // The same words twice in a row are only read again if the region changes in between.
  spoken.value = ''
  void nextTick(() => { spoken.value = text })
}
/** 1–3 choose a viking, Z undoes, H gives a hint – on the raid tab, when no card or panel is open. */
function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  const el = e.target as HTMLElement | null
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
  if (tab.value !== 'raid' || showChronicle.value || showAlbum.value || chestView.value || showSettings.value || showBackup.value
    || showIosGuide.value || villageGrows.value || story.value || intro.value || generating.value) return
  const k = e.key.toLowerCase()
  if (k === '1' || k === '2' || k === '3') scene?.pickFront(Number(k) - 1)
  else if (k === 'z') undo()
  else if (k === 'h') showHint()
  else return
  e.preventDefault()
}

function changeSetting(key: 'vibration' | 'colorMarks' | 'reducedMotion' | 'batterySaver', on: boolean) {
  settings.value = { ...settings.value, [key]: on }
  saveSettings(settings.value)
  if (key === 'vibration') { setVibration(on); if (on) haptics.test() }
  else if (key === 'colorMarks') scene?.setColorMarks(on)
  else applyMotion()
}
const reduced = computed(() => motionReduced(settings.value))
/** Less motion and the battery saver (0.6). The frame rate changes at once; smoothing on the next start. */
function applyMotion() {
  scene?.setMotion(reduced.value, settings.value.batterySaver)
  const loop = game?.loop as unknown as { fpsLimit: number; hasFpsLimit: boolean; _limitRate: number; sleep(): void; wake(seamless?: boolean): void } | undefined
  if (!loop) return
  const limit = settings.value.batterySaver ? 30 : 0
  if (loop.fpsLimit === limit) return
  loop.sleep()
  loop.fpsLimit = limit; loop.hasFpsLimit = limit > 0; loop._limitRate = limit ? 1000 / limit : 0
  if (tab.value === 'raid') loop.wake(true)
}
function changeLang(l: Lang) {
  settings.value = { ...settings.value, lang: l }
  saveSettings(settings.value)
  setLang(l)
  lang.value = l
  scene?.relabel(currentTitle())
}

// ---------- progress ----------
const progress = ref(loadProgress())
const modes = ref(loadModes())
const unlocked = computed(() => Math.min(progress.value.unlocked, levels.length - 1))
const current = ref(Math.min(unlocked.value, levels.length - 1))
// Statistics and achievements (0.4). 0.3 progress is counted in once; what it already earned is
// unlocked quietly, so the first start of 0.4 does not flood the screen with toasts.
const savedMeta = loadMeta()
const meta = ref(migrate(savedMeta, progress.value, modes.value))
if (!savedMeta.migrated) {
  meta.value = unlock(meta.value, newlyEarned(meta.value, { stats: meta.value.stats, progress: progress.value, modes: modes.value }), dateKey(new Date()))
  saveMeta(meta.value)
}
/** Generated raids only use mechanics from worlds the player has completed. */
const tier = computed(() => tierFor(worlds.map(w => (progress.value.stars[w.last] ?? 0) > 0)))
// ---------- the daily quests and Skattkistan (0.7) ----------
const quests = ref(loadQuests())
/** Today's quests as the player sees them (a new day starts with fresh counts for the current tier). */
const questDay = computed(() => startDay(quests.value, today.value, tier.value, anyHeroOpen(progress.value)))
const NAMED: Mechanic[] = ['wild', 'danny'] // intro titles that are names keep their capital letter
function mechName(m: Mechanic) {
  const title = tr(INTROS[m].title, `intro.${m}.title`).replace(/^(Nytt|New): /, '')
  return NAMED.includes(m) ? title : title.charAt(0).toLowerCase() + title.slice(1)
}
const questText = (q: Quest) => t(`quest.${q.kind}`, { n: q.n, m: q.mechanic ? mechName(q.mechanic) : '' })
const questRows = computed(() => {
  void lang.value
  const d = questDay.value
  return todaysQuests(d).map((q, i) => ({ icon: QUEST_ICONS[q.kind], text: questText(q), count: d.counts[i], n: q.n, done: d.done[i] }))
})
const runesNow = computed(() => runesToChest(quests.value))
/** The item Skattkistan just gave ('' when the chest is empty), shown in its own box; null when closed. */
const chestOpen = ref<string | null>(null)
const chestView = computed(() => {
  const id = chestOpen.value
  if (id === null) return null
  if (!id) return { icon: '✨', name: t('chest.emptyName'), text: t('chest.empty') }
  const c = cosmetic(id)
  if (c) return { icon: c.slot === 'sail' ? '⛵' : '🛡️', name: cosName(id), text: t(`chest.where.${c.slot}`) }
  const r = RELICS.find(x => x.id === id)!
  return { icon: r.icon, name: relicName(r), text: `${relicText(r)} ${t('chest.where.relic')}` }
})

// ---------- what is being played ----------
type Mode = 'campaign' | 'daily' | 'endless' | 'boss' | 'weekly' | 'event' | 'hero'
const mode = ref<Mode>('campaign')
const bossWorld = ref(0) // the boss being fought (mode 'boss')
const heroIndex = ref(0) // 0.8: the level played in Hjältemod (mode 'hero')
const active = shallowRef<Level>(levels[current.value])
const today = ref(dateKey(new Date()))
const playingDay = ref('') // the day of the Dagens räd being played
// 0.6 fas 5: the weekly challenge and the events
const playingWeek = ref({ week: '', step: 0 }) // the weekly island being played
const playingEvent = ref({ id: 'midvinterblot' as EventId, year: 0, index: 0 }) // the event island being played
/** 0.9: the event boss being fought (the event's last island), if any. */
const eventBossNow = () => (mode.value === 'event' && playingEvent.value.index === EVENT_ISLANDS - 1 ? EVENTS.find(e => e.id === playingEvent.value.id)!.boss : null)
/** In development an event can be forced with ?event=<id>, so every event can be tried on any day. */
const forcedEvent = import.meta.env.DEV ? new URLSearchParams(location.search).get('event') : null
const endless = ref({ round: 0, runSeed: 0, tier: 0 as Tier, over: false, bestBefore: 0 })
let nextEndless: Promise<Level> | null = null // the next round, generated while this one is played
const generating = ref(false)
let ticket = 0 // the newest load request; older ones that finish later are ignored

const info = ref<RaidUpdate>({
  busy: false, canUndo: false, waits: 0, status: 'playing', lossReason: null, remaining: 0, queue: 0, waiting: 0, moves: 0,
})
// The engine decides the outcome before the animation plays, so results are only shown once it is done.
const won = computed(() => info.value.status === 'won' && !info.value.busy)
const lost = computed(() => info.value.status === 'lost' && !info.value.busy)
const lastStars = ref(0)
/** The version the player sees under the logo (from package.json). */
const appVersion = pkg.version
/** 0.7: the music follows the raid – the world's theme, the bosses' or the events'. */
const worldOf = (i: number) => Math.max(0, worlds.findIndex(w => i >= w.first && i <= w.last))
function themeNow(): ThemeId {
  if (mode.value === 'boss') return 'boss'
  if (mode.value === 'event') return eventBossNow() ? 'boss' : 'event' // 0.9: the event bosses fight to the boss theme
  if (mode.value === 'hero') return WORLD_THEMES[worldOf(heroIndex.value)] ?? 'coast'
  return WORLD_THEMES[worldOf(mode.value === 'campaign' ? current.value : unlocked.value)] ?? 'coast'
}
/** 0.7: the world whose last level was just won for the first time ("Världen erövrad"). */
const conquered = ref<number | null>(null)
const dailyCounted = ref(true) // false when today's raid was already won before (replay)
// 0.6: the loss is explained (which colours the waiting vikings wanted, or how much loot was left),
// and "Var gick det fel?" names the move after which the raid could no longer be won.
const lossWhy = shallowRef<FeedbackText | null>(null)
const say = (x: FeedbackText) => { void lang.value; return tsay(x) }
const lossText = computed(() => (lossWhy.value ? say(lossWhy.value) : t(info.value.lossReason === 'slots-full' ? 'loss.full' : 'loss.stuck')))
const wrong = shallowRef<ReturnType<RaidScene['whereWrong']> | 'none' | null>(null)
const wrongText = computed(() => {
  void lang.value
  const w = wrong.value
  if (!w) return ''
  if (w === 'none') return t('fatal.none')
  const text = t('fatal.text', { n: w.move, who: whoText(w.who) })
  return w.last && !noHelp.value ? `${text} ${t('fatal.undo')}` : text
})
function whereWrong() { wrong.value = scene?.whereWrong() ?? 'none' }
const par = computed(() => active.value.par)
const mainSlots = computed(() => active.value.ships?.[0]?.slots ?? WAITING_SLOTS)
const waitsText = (n: number) => tn('waits', n)
const roundsText = (n: number) => tn('rounds', n)
const isEndless = computed(() => mode.value === 'endless')
/** No undo and no hints: the endless raid and Hjältemod (0.8). */
const noHelp = computed(() => isEndless.value || mode.value === 'hero')
/** 0.8: the hero result – 'new' crown, a crown won 'again', or 'none' (won over the limit); worldDone when it completed a world. */
const heroResult = ref<{ crown: 'new' | 'again' | 'none'; worldDone: number | null }>({ crown: 'none', worldDone: null })

let game: Phaser.Game | undefined
let scene: RaidScene | undefined

function update(d: RaidUpdate) {
  // While a move animates, keep the numbers from before the move; only the busy flags change.
  if (d.busy) { info.value = { ...info.value, busy: true, canUndo: false }; return }
  const justWon = d.status === 'won' && info.value.status !== 'won'
  const justLost = d.status === 'lost' && info.value.status !== 'lost'
  info.value = d
  hintMsg.value = ''
  if (d.status !== 'lost') { lossWhy.value = null; wrong.value = null }
  if (justLost) lossWhy.value = scene?.explainLoss() ?? null
  if (tutorial.value === 'send' && d.moves > 0) advanceTutorial('moved')
  if (tutorial.value && d.status !== 'playing') endTutorial()
  if (justWon) {
    const tierAtStart = tier.value // the quests of a day keep the tier the day started with
    const heroAtStart = anyHeroOpen(progress.value) // … and whether Hjältemod was open
    lastStars.value = starsFor(d.waits, active.value.par)
    const shipsBefore = unlockedShips(progress.value)
    const rewardsBefore = allOwned(ownCtx.value)
    conquered.value = null
    if (mode.value === 'campaign') {
      const w = worlds.findIndex(x => x.last === current.value)
      if (w >= 0 && !(progress.value.stars[current.value] > 0)) conquered.value = w
      const openBefore = bosses.filter(b => bossUnlocked(progress.value, worlds[b.world].last)).length
      progress.value = recordWin(progress.value, current.value, lastStars.value, levels.length)
      saveProgress(progress.value)
      const boss = bosses.find(b => worlds[b.world].last === current.value)
      if (boss && bosses.filter(b => bossUnlocked(progress.value, worlds[b.world].last)).length > openBefore) {
        toast(boss.icon, t('toast.boss', { name: bName(boss.world) }), t('toast.bossText'))
      }
    } else if (mode.value === 'hero') {
      const i = heroIndex.value, w = worldOf(i)
      const had = progress.value.heroCrowns.includes(i), worldBefore = heroWorldDone(progress.value.heroCrowns, w)
      if (lastStars.value === 3 && !had) {
        progress.value = recordCrown(progress.value, i)
        saveProgress(progress.value)
      }
      heroResult.value = {
        crown: lastStars.value < 3 ? 'none' : had ? 'again' : 'new',
        worldDone: !worldBefore && heroWorldDone(progress.value.heroCrowns, w) ? w : null,
      }
    } else if (mode.value === 'boss') {
      const heroBefore = heroOpen(progress.value, bossWorld.value)
      progress.value = recordBossWin(progress.value, bossWorld.value, lastStars.value)
      if (!heroBefore) toast('⚔️', t('toast.hero', { world: wName(bossWorld.value) }), t('toast.heroText'))
      saveProgress(progress.value)
      queueStory(bossStory(bossWorld.value, 'after'))
      // The first four bosses free Muspelheim ('finale'), Loke too brings them home ('finale-2'),
      // Hel lights up the north (0.7: 'finale-3'), Trym ends seven worlds (0.8: 'finale-4') and Brokk the story (0.9: 'finale-5').
      const beaten = (b: (typeof bosses)[number]) => (progress.value.bossStars[b.world] ?? 0) > 0
      if (bosses.filter(b => b.world <= 3).every(beaten)) queueStory('finale')
      if (bosses.filter(b => b.world <= 4).every(beaten)) queueStory('finale-2')
      if (bosses.filter(b => b.world <= 5).every(beaten)) queueStory('finale-3')
      if (bosses.filter(b => b.world <= 6).every(beaten)) queueStory('finale-4')
      if (bosses.every(beaten)) queueStory('finale-5')
    } else if (mode.value === 'weekly') {
      const { week, step } = playingWeek.value
      modes.value = recordWeeklyWin(modes.value, week, step, lastStars.value)
      saveModes(modes.value)
      if (weekDone(modes.value, week)) meta.value = grant(meta.value, [weeklyReward(week)])
    } else if (mode.value === 'event') {
      const { id, year, index } = playingEvent.value
      const key = eventKey(EVENTS.find(e => e.id === id)!, year)
      const doneBefore = eventDone(modes.value, key)
      modes.value = recordEventWin(modes.value, key, index, lastStars.value)
      saveModes(modes.value)
      if (eventDone(modes.value, key)) meta.value = grant(meta.value, EVENTS.find(e => e.id === id)!.rewards)
      // 0.9: every year an event is cleared gives a year ring
      if (!doneBefore && eventDone(modes.value, key)) toast('🎗️', t('toast.ring', { name: t(`event.${id}`), year }), t('toast.ringText'))
    } else if (mode.value === 'daily') {
      dailyCounted.value = !modes.value.daily.results[playingDay.value]
      modes.value = recordDailyWin(modes.value, playingDay.value, lastStars.value)
      saveModes(modes.value)
    } else {
      modes.value = recordEndlessRound(modes.value, endless.value.round)
      saveModes(modes.value)
    }
    const { loot, chests, kegs } = lootOf(active.value)
    meta.value = {
      ...meta.value,
      stats: recordRaid(meta.value.stats, {
        mode: mode.value, stars: lastStars.value, par: active.value.par, loot, chests, kegs, usedUndo, usedHint,
      }),
    }
    // 0.7: the daily quests count every win; finished quests give runes, every tenth rune opens the chest.
    today.value = dateKey(new Date())
    const win: QuestWin = {
      mode: mode.value, stars: lastStars.value, loot, usedUndo, usedHint, waits: d.waits,
      gold: active.value.loot.filter(l => l.gold).length, mechanics: mechanicsOf(active.value),
    }
    const qr = recordQuestWin(quests.value, today.value, quests.value.day === today.value ? quests.value.tier : tierAtStart, win, heroAtStart)
    const openedBefore = quests.value.opened
    quests.value = qr.qp
    saveQuests(quests.value)
    const todays = todaysQuests(qr.qp)
    for (const i of qr.finished) toast('📜', t('toast.quest', { q: questText(todays[i]) }), t('toast.questText', { r: runesToChest(qr.qp), max: RUNES_PER_CHEST }))
    if (qr.chests > 0) {
      const items = chestItems(openedBefore, qr.qp.opened)
      meta.value = grant(meta.value, items)
      rewardsBefore.push(...items) // the chest shows them itself
      chestOpen.value = items[0] ?? ''
      sfx.chest()
    }
    checkAchievements()
    if (conquered.value !== null) sfx.conquer()
    else if (lastStars.value === 3) sfx.perfect()
    for (const id of unlockedShips(progress.value)) {
      if (!shipsBefore.includes(id)) toast('⛵', t('toast.ship', { name: shipName(id) }), t('toast.shipText'))
    }
    for (const id of allOwned(ownCtx.value)) if (!rewardsBefore.includes(id)) toastReward(id)
  }
  if (justLost && mode.value === 'endless') endless.value = { ...endless.value, over: true }
}

// ---------- the story (0.5) ----------
// Cards wait in a queue; each is shown once (re-reading from Krönikan is always allowed).
const storyQueue = ref<StoryId[]>([])
const story = computed(() => storyCard(storyQueue.value[0] ?? '') ?? null)
function queueStory(id: StoryId | null, again = false) {
  if (!id || storyQueue.value.includes(id) || (!again && progress.value.seenStory.includes(id))) return
  storyQueue.value = [...storyQueue.value, id]
}
function closeStory() {
  const id = storyQueue.value[0]
  if (!id) return
  storyQueue.value = storyQueue.value.slice(1)
  progress.value = seeStory(progress.value, id)
  saveProgress(progress.value)
  if (!storyQueue.value.length) scene?.bossEntrance()
}
const showChronicle = ref(false)
const chronicle = computed(() => STORY.filter(c => progress.value.seenStory.includes(c.id)))
function readAgain(id: StoryId) { showChronicle.value = false; setTab('raid'); queueStory(id, true) }

// ---------- introductions for new mechanics ----------
const intro = ref<Mechanic | null>(null)
function maybeIntro() {
  intro.value = mechanicsOf(active.value).find(m => !progress.value.seenIntros.includes(m)) ?? null
}
function closeIntro() {
  if (!intro.value) return
  progress.value = { ...progress.value, seenIntros: [...progress.value.seenIntros, intro.value] }
  saveProgress(progress.value)
  maybeIntro() // a level may introduce more than one thing
}

// ---------- the guided first raid (0.6) ----------
const tutorial = ref<TutorialStep | null>(null)
/** Starts once the story card and any intro are closed, on level 1 for a new player. */
function maybeTutorial() {
  if (tutorial.value || story.value || intro.value) return
  if (!wantsTutorial(progress.value, mode.value === 'campaign' ? current.value : null)) return
  tutorial.value = 'send'
  scene?.pointAt(TARGET.send)
}
function advanceTutorial(input: 'moved' | 'ok') {
  if (!tutorial.value) return
  const n = nextStep(tutorial.value, input)
  if (n === null) { endTutorial(); return }
  tutorial.value = n
  scene?.pointAt(TARGET[n])
}
function endTutorial() {
  tutorial.value = null
  scene?.pointAt(null)
  progress.value = seeStory(progress.value, TUTORIAL_ID)
  saveProgress(progress.value)
}
watch([() => story.value, () => intro.value], () => maybeTutorial())

// ---------- starting raids ----------
/** Show a level. `key` identifies it for the one-hint rule (titles change with the language). */
function show(level: Level, title: string, key: string) {
  active.value = level
  usedUndo = usedHint = false
  hintFor = key
  hintsLeft.value = hintsUsed.has(key) ? 0 : HINTS_PER_LEVEL
  info.value = { ...info.value, status: 'playing', busy: false }
  if (tutorial.value) { tutorial.value = null; scene?.pointAt(null) } // leaving level 1 ends the tour for now
  const ev = mode.value === 'event' ? EVENTS.find(e => e.id === playingEvent.value.id) : null
  scene?.setEventLook(ev ? { decor: ev.decor, island: ev.island, mist: !!ev.mist } : null)
  scene?.play(level, title, mode.value === 'boss' ? bossOf(bossWorld.value)?.id : eventBossNow()?.id)
  setMusicTheme(themeNow())
  maybeIntro()
  maybeTutorial()
  const startsWorld = mode.value === 'campaign' && current.value > 0 && worlds.some(w => w.first === current.value)
  sweep(wipeFor({ reduced: reduced.value, first: false, title, newWorld: startsWorld ? wName(worlds.findIndex(w => w.first === current.value)) : null }))
  setTab('raid')
}
/** 0.8: the sail that sweeps away from the game when a level is shown (the level is already there under it). */
const wipe = ref<Wipe | null>(null)
const wipeKey = ref(0)
let wipeTimer: ReturnType<typeof setTimeout> | undefined
function sweep(w: Wipe | null) {
  clearTimeout(wipeTimer)
  wipe.value = w
  if (!w) return
  wipeKey.value++
  if (w.kind === 'world') sfx.sail()
  wipeTimer = setTimeout(() => { wipe.value = null }, w.ms)
}

function openLevel(i: number) {
  if (i > unlocked.value) return
  setTab('raid')
  ticket++
  generating.value = false
  mode.value = 'campaign'
  current.value = i
  show(levels[i], currentTitle(), `c${i}`)
  const w = worlds.findIndex(x => x.first === i)
  if (w >= 0) queueStory(worldStory(w))
}

function openBoss(w: number) {
  const boss = bossOf(w)
  if (!boss || !bossUnlocked(progress.value, worlds[w].last)) return
  setTab('raid')
  ticket++
  generating.value = false
  mode.value = 'boss'
  bossWorld.value = w
  show(boss.level, currentTitle(), `b${w}`)
  queueStory(bossStory(w, 'before'))
  if (!story.value) scene?.bossEntrance()
}
/** 0.8: a level in Hjältemod (open once the world's boss is beaten). */
function openHero(i: number) {
  if (!levels[i] || !heroOpen(progress.value, worldOf(i))) return
  setTab('raid')
  ticket++
  generating.value = false
  mode.value = 'hero'
  heroIndex.value = i
  show(heroLevel(i), currentTitle(), `h${i}`)
}
/** After a hero win: the next level of the same world, or null at the world's end. */
const nextHero = computed(() => {
  if (mode.value !== 'hero') return null
  const n = heroIndex.value + 1
  return n < levels.length && worldOf(n) === worldOf(heroIndex.value) ? n : null
})
/** After winning a world's last level, the result offers its boss. */
const nextBoss = computed(() => {
  if (mode.value !== 'campaign') return null
  const b = bosses.find(x => worlds[x.world].last === current.value)
  return b && bossUnlocked(progress.value, worlds[b.world].last) ? b : null
})
/** The world the next level starts, when the level just won ended one. */
const nextWorld = computed(() => {
  const w = worlds.findIndex(x => x.first === current.value + 1)
  return mode.value === 'campaign' && w > 0 ? w : null
})
function toMap() { setTab('map') }

/** Today's level is kept for the day, so it is only generated once. */
const DAILY_CACHE = 'viking-loot-0.4-daily-cache'
function cachedDaily(day: string, t: number): Level | null {
  try {
    const c = JSON.parse(localStorage.getItem(DAILY_CACHE) ?? 'null')
    return c && c.day === day && c.tier === t && c.level ? (c.level as Level) : null
  } catch { return null }
}
function cacheDaily(day: string, t: number, level: Level) {
  try { localStorage.setItem(DAILY_CACHE, JSON.stringify({ day, tier: t, level })) } catch { /* private mode */ }
}

async function openDaily() {
  setTab('raid')
  const my = ++ticket
  today.value = dateKey(new Date())
  const day = today.value, tierNow = tier.value
  mode.value = 'daily'
  playingDay.value = day
  let level = cachedDaily(day, tierNow)
  if (!level) {
    generating.value = true
    level = await requestLevel({ kind: 'daily', day, tier: tierNow })
    if (my !== ticket) return
    if (!isEmergency(level)) cacheDaily(day, tierNow, level)
    generating.value = false
  }
  show(level, currentTitle(), `d${day}`)
}

/** Generated weekly and event islands are kept (a handful), so each is only generated once. */
const GEN_CACHE = 'viking-loot-0.6-gen-cache'
function cachedLevel(key: string): Level | null {
  try { return (JSON.parse(localStorage.getItem(GEN_CACHE) ?? '{}')[key] as Level | undefined) ?? null } catch { return null }
}
function cacheLevel(key: string, level: Level) {
  if (isEmergency(level)) return
  try {
    const c = JSON.parse(localStorage.getItem(GEN_CACHE) ?? '{}') as Record<string, Level>
    const kept = Object.entries({ ...c, [key]: level }).slice(-12)
    localStorage.setItem(GEN_CACHE, JSON.stringify(Object.fromEntries(kept)))
  } catch { /* private mode */ }
}

/** Generate islands in the background (one after another in the worker) so they are ready when opened. */
const prefetching = new Set<string>()
function prefetch(key: string, r: LevelRequest) {
  if (prefetching.has(key) || cachedLevel(key)) return
  prefetching.add(key)
  void requestLevel(r).then(l => { cacheLevel(key, l); prefetching.delete(key) })
}

async function openWeekly(step: number) {
  setTab('raid')
  const my = ++ticket
  today.value = dateKey(new Date())
  const week = weekKey(new Date()), tierNow = tier.value
  mode.value = 'weekly'
  playingWeek.value = { week, step }
  const key = `w:${week}:${step}:${tierNow}`
  let level = cachedLevel(key)
  if (!level) {
    generating.value = true
    level = await requestLevel({ kind: 'weekly', week, step, tier: tierNow })
    if (my !== ticket) return
    cacheLevel(key, level)
    generating.value = false
  }
  show(level, currentTitle(), `w${week}-${step}`)
  for (let i = 0; i < WEEKLY_ISLANDS; i++) prefetch(`w:${week}:${i}:${tierNow}`, { kind: 'weekly', week, step: i, tier: tierNow })
}

async function openEvent(index: number) {
  const ev = activeEv.value
  if (!ev) return
  setTab('raid')
  const my = ++ticket
  const year = eventYear(ev, new Date()), tierNow = tier.value
  mode.value = 'event'
  playingEvent.value = { id: ev.id, year, index }
  let level: Level | null = index === EVENT_ISLANDS - 1 ? ev.boss.level : cachedLevel(`e:${ev.id}:${year}:${index}:${tierNow}`)
  if (!level) {
    generating.value = true
    level = await requestLevel({ kind: 'event', event: ev.id, year, index, tier: tierNow })
    if (my !== ticket) return
    cacheLevel(`e:${ev.id}:${year}:${index}:${tierNow}`, level)
    generating.value = false
  }
  show(level, currentTitle(), `v${ev.id}${year}-${index}`)
  queueStory(`event-${ev.id}` as StoryId)
  if (index === EVENT_ISLANDS - 1) { queueStory(eventBossStory(ev.id)); if (!story.value) scene?.bossEntrance() } // 0.9: the event boss
  for (let i = index + 1; i < EVENT_ISLANDS - 1; i++) prefetch(`e:${ev.id}:${year}:${i}:${tierNow}`, { kind: 'event', event: ev.id, year, index: i, tier: tierNow })
}
/** After a won weekly or event island: the next one not yet won (or simply the next). */
const nextIsland = computed(() => {
  if (mode.value === 'weekly') {
    const row = modes.value.weekly[playingWeek.value.week] ?? []
    const n = WEEKLY_ISLANDS
    for (let k = 1; k < n; k++) { const i = (playingWeek.value.step + k) % n; if (!row[i]) return i }
    return null
  }
  if (mode.value === 'event') {
    const key = eventKey(EVENTS.find(e => e.id === playingEvent.value.id)!, playingEvent.value.year)
    const row = modes.value.events[key] ?? []
    const n = EVENT_ISLANDS
    for (let k = 1; k < n; k++) { const i = (playingEvent.value.index + k) % n; if (!row[i]) return i }
    return null
  }
  return null
})
/** Whether the result has a way forward; then "play again" is shown small, below it. */
const hasForward = computed(() => !!nextBoss.value || mode.value === 'boss' || mode.value === 'daily' || mode.value === 'hero'
  || (mode.value === 'campaign' && current.value < levels.length - 1)
  || ((mode.value === 'weekly' || mode.value === 'event') && nextIsland.value !== null))
function goNextIsland() {
  if (nextIsland.value === null) return
  if (mode.value === 'weekly') void openWeekly(nextIsland.value)
  else void openEvent(nextIsland.value)
}

async function playEndlessRound(level: Promise<Level>, round: number) {
  const my = ++ticket
  generating.value = true
  const l = await level
  if (my !== ticket) return
  generating.value = false
  endless.value = { ...endless.value, round, over: false }
  show(l, currentTitle(), `e${endless.value.runSeed}-${round}`)
  // Start on the next island while this one is played.
  nextEndless = requestLevel({ kind: 'endless', round: round + 1, tier: endless.value.tier, runSeed: endless.value.runSeed })
}

function startEndless() {
  setTab('raid')
  mode.value = 'endless'
  const runSeed = (Math.random() * 2 ** 32) >>> 0
  endless.value = { round: 0, runSeed, tier: tier.value, over: false, bestBefore: modes.value.endless.best }
  modes.value = startEndlessRun(modes.value)
  saveModes(modes.value)
  void playEndlessRound(requestLevel({ kind: 'endless', round: 1, tier: tier.value, runSeed }), 1)
}

function nextRound() {
  const round = endless.value.round + 1
  const level = nextEndless ?? requestLevel({ kind: 'endless', round, tier: endless.value.tier, runSeed: endless.value.runSeed })
  nextEndless = null
  void playEndlessRound(level, round)
}

// ---------- actions ----------
const hintMsg = ref('')
/** One hint per level, so the puzzles cannot be solved by following hints. Kept when restarting. */
const HINTS_PER_LEVEL = 1
const hintsLeft = ref(HINTS_PER_LEVEL)
let hintFor = `c${current.value}` // the level being played (the first one shown at start)
const hintsUsed = new Set<string>() // levels whose hint is spent – restarting or reopening them gives no new one
let usedUndo = false, usedHint = false // in this attempt (for the "Utan ånger" achievement)
function restart() { if (!isEndless.value) { usedUndo = usedHint = false; scene?.restart() } }
function undo() { if (!noHelp.value && info.value.canUndo) { usedUndo = true; scene?.undo() } }
function showHint() {
  if (!scene || noHelp.value || hintsLeft.value <= 0) return
  // A hint is only used up when there is a winning move to point at.
  if (scene.showHint()) { hintsLeft.value--; hintsUsed.add(hintFor); usedHint = true; hintMsg.value = '' }
  else hintMsg.value = t('hint.none')
}
/** The title of what is being played, in the current language. */
function currentTitle(): string {
  if (mode.value === 'daily') return t('daily.name', { day: dayLabel(playingDay.value) })
  if (mode.value === 'endless') return t('endless.name', { n: endless.value.round })
  if (mode.value === 'boss') return t('boss.title', { name: bossName(bossWorld.value) })
  if (mode.value === 'hero') return t('hero.title', { n: heroIndex.value + 1, name: levelName(heroIndex.value) })
  if (mode.value === 'weekly') return t('weekly.name', { n: playingWeek.value.step + 1 })
  if (mode.value === 'event') {
    const { id, index } = playingEvent.value
    const name = t(`event.${id}`)
    const ev = EVENTS.find(e => e.id === id)!
    return index === EVENT_ISLANDS - 1 ? `${ev.boss.icon} ${tr(ev.boss.level.name, `event.${id}.boss`)}` : t('event.name', { name, n: index + 1 })
  }
  return `${current.value + 1}. ${levelName(current.value)}`
}
const activeHint = computed(() => {
  void lang.value
  if (mode.value === 'daily') return t('daily.hint')
  if (mode.value === 'endless') return t('endless.hint')
  if (mode.value === 'boss') return bossHint(bossWorld.value)
  if (mode.value === 'hero') {
    const r = heroRule(heroIndex.value)
    return t(HERO_KEEPS_THREE.includes(heroIndex.value) ? 'hero.hintThree' : 'hero.hint', { slots: r.slots, waits: waitsText(r.waits) })
  }
  if (mode.value === 'weekly') return t('weekly.hint')
  if (mode.value === 'event') {
    const ev = EVENTS.find(e => e.id === playingEvent.value.id)!
    return playingEvent.value.index === EVENT_ISLANDS - 1 ? tr(ev.boss.level.hint, `event.${ev.id}.bossHint`) : t('event.hint')
  }
  return levelHint(current.value)
})
function next() { if (current.value < levels.length - 1) openLevel(current.value + 1) }

const muted = ref(isMuted())
function toggleSound() { setMuted(!muted.value); muted.value = isMuted(); unlockAudio() }
const music = ref(isMusicOn())
function toggleMusic() { setMusicOn(!music.value); music.value = isMusicOn() }

// ---------- achievements, toasts and Skeppsvarvet ----------
type Toast = { id: number; icon: string; title: string; text: string }
const toasts = ref<Toast[]>([])
let toastId = 0
function toast(icon: string, title: string, text: string) {
  const item = { id: ++toastId, icon, title, text }
  toasts.value = [...toasts.value, item]
  if (!toastTimer) toastTimer = setTimeout(dropToast, 4200)
}
// 0.7: at most three toasts show at once (so they do not cover the result); the rest wait their turn.
const TOASTS_SHOWN = 3
let toastTimer: ReturnType<typeof setTimeout> | undefined
function dropToast() {
  toasts.value = toasts.value.slice(1)
  toastTimer = toasts.value.length ? setTimeout(dropToast, toasts.value.length >= TOASTS_SHOWN ? 1600 : 2400) : undefined
}
function checkAchievements() {
  const ids = newlyEarned(meta.value, { stats: meta.value.stats, progress: progress.value, modes: modes.value, quests: quests.value })
  meta.value = unlock(meta.value, ids, dateKey(new Date()))
  saveMeta(meta.value)
  for (const id of ids) {
    const a = ACHIEVEMENTS.find(x => x.id === id)!
    toast(a.icon, t('toast.achievement', { t: achTitle(a) }), achText(a))
  }
}
const achievementView = computed(() => {
  const c = { stats: meta.value.stats, progress: progress.value, modes: modes.value, quests: quests.value }
  return ACHIEVEMENTS.map(a => {
    const p = a.progress?.(c)
    return { ...a, title: achTitle(a), text: achText(a), earned: !!meta.value.unlocked[a.id], progressText: p ? `${p[0]}/${p[1]}` : '' }
  })
})
const achTitle = (a: { id: string; title: string }) => tr(a.title, `ach.${a.id}.title`)
const achText = (a: { id: string; text: string }) => tr(a.text, `ach.${a.id}.text`, { n: levels.length })
const shipName = (id: ShipId) => tr(SHIPS.find(x => x.id === id)!.name, `ship.${id}.name`)
const introText = (m: Mechanic) => ({
  icon: INTROS[m].icon, title: tr(INTROS[m].title, `intro.${m}.title`), text: tr(INTROS[m].text, `intro.${m}.text`),
})
const bossCards = computed(() => bosses.map(b => ({
  world: b.world, icon: b.icon, name: bName(b.world), stars: progress.value.bossStars[b.world] ?? 0,
  open: bossUnlocked(progress.value, worlds[b.world].last), current: mode.value === 'boss' && bossWorld.value === b.world,
})))
const earnedCount = computed(() => achievementView.value.filter(a => a.earned).length)
const stars = computed(() => totalStars(progress.value))
function chooseShip(id: ShipId) {
  if (!shipUnlocked(id, progress.value)) return
  meta.value = { ...meta.value, ship: id }
  saveMeta(meta.value)
  scene?.setShip(id)
}
// ---------- sails, shields and the album (0.6) ----------
const yardTab = ref<'ship' | Slot>('ship')
const showAlbum = ref(false)
const ownCtx = computed<OwnCtx>(() => ({
  unlocked: meta.value.unlocked, owned: meta.value.owned, bossStars: progress.value.bossStars, heroCrowns: progress.value.heroCrowns,
}))
const looks = () => [overlayOf(meta.value.sail), overlayOf(meta.value.shields)] as const
function chooseLook(id: string) {
  const next = equip(meta.value, id, ownCtx.value)
  if (next === meta.value) return
  meta.value = next
  saveMeta(meta.value)
  scene?.setLooks(...looks())
}
const cosName = (id: string) => { const c = cosmetic(id)!; return tr(c.name, `cos.${id}.name`) }
const cosText = (id: string) => { const c = cosmetic(id)!; return tr(c.text, `cos.${id}.text`) }
const relicName = (r: (typeof RELICS)[number]) => tr(r.name, `relic.${r.id}.name`)
const relicText = (r: (typeof RELICS)[number]) => tr(r.text, `relic.${r.id}.text`)
/** Where a locked cosmetic or relic is found. */
function sourceText(src: Source) {
  if (src.kind === 'achievement') {
    const a = ACHIEVEMENTS.find(x => x.id === src.id)
    return a ? t('reward.fromAch', { t: achTitle(a) }) : ''
  }
  if (src.kind === 'boss') { const b = bosses.find(x => x.id === src.id); return b ? t('reward.fromBoss', { name: bName(b.world) }) : '' }
  if (src.kind === 'event') return t('reward.fromEvent', { name: t(`event.${src.id}`) })
  if (src.kind === 'weekly') return t('reward.fromWeekly')
  if (src.kind === 'chest') return t('reward.fromChest')
  if (src.kind === 'hero') return t('reward.fromHero', { world: wName(src.world) })
  return ''
}
/** The reward an achievement gives, shown under it in the list. */
const rewardOf = (achId: string) => COSMETICS.find(c => c.source.kind === 'achievement' && c.source.id === achId)
function toastReward(id: string) {
  const c = cosmetic(id)
  if (c) { toast(c.slot === 'sail' ? '⛵' : '🛡️', t(c.slot === 'sail' ? 'toast.sail' : 'toast.shields', { name: cosName(id) }), t('toast.lookText')); return }
  const r = RELICS.find(x => x.id === id)
  if (r) toast(r.icon, t('toast.relic', { name: relicName(r) }), t('toast.relicText'))
}
const yardCards = computed(() => yardTab.value === 'ship' ? [] : COSMETICS.filter(c => c.slot === yardTab.value).map(c => {
  const ev = eventOfReward(c.id)
  return { id: c.id, owned: owns(c.id, ownCtx.value), chosen: meta.value[c.slot] === c.id, lock: sourceText(c.source), rings: ev ? eventRings(modes.value, ev.id) : [] }
}))
/** 0.9: the year rings, one per year each event was cleared. */
const ringView = computed(() => EVENTS.map(e => ({ id: e.id, icon: e.icon, name: t(`event.${e.id}`), years: eventRings(modes.value, e.id) })))
const ringCount = computed(() => ringView.value.reduce((n, r) => n + r.years.length, 0))
const albumView = computed(() => RELICS.map(r => ({ ...r, owned: owns(r.id, ownCtx.value), lock: sourceText(r.source) })))
const albumCount = computed(() => albumView.value.filter(r => r.owned).length)
/** A longship card: the ship's sheet with the chosen (or tried) sail and shields on top, frame 0. */
const shipPreview = (id: string, sail = meta.value.sail, shields = meta.value.shields) => {
  const urls = [overlayOf(sail), overlayOf(shields)].filter(Boolean).map(x => cosmeticSheet(x!)).filter(Boolean)
  const sheet = shipSheet(id)
  if (sheet) urls.push(sheet)
  return urls.length ? { backgroundImage: urls.map(u => `url(${import.meta.env.BASE_URL}${u})`).join(', ') } : {}
}
const lookPreview = (id: string) => {
  const c = cosmetic(id)!
  return shipPreview(meta.value.ship, c.slot === 'sail' ? id : meta.value.sail, c.slot === 'shields' ? id : meta.value.shields)
}
const statRows = computed(() => {
  const s = meta.value.stats
  return [
    ['🏆', t('stat.raids'), s.raidsWon],
    ['🪙', t('stat.loot'), s.lootTaken],
    ['✨', t('stat.perfect'), s.perfectRaids],
    ['🗝️', t('stat.chests'), s.chestsOpened],
    ['💥', t('stat.kegs'), s.kegsBlown],
    ['⭐', t('stat.stars'), `${stars.value}/${(levels.length + bosses.length) * 3}`],
    ['📅', t('stat.daily'), s.dailyWins],
    ['🔥', t('stat.streak'), `${streak.value} (${modes.value.daily.bestStreak})`],
    ['♾️', t('stat.endless'), roundsText(modes.value.endless.best)],
    ['👑', t('stat.crowns'), `${progress.value.heroCrowns.length}/${levels.length}`],
    ['🏘️', t('stat.village'), `${villageLevels.value}/${villageMax}`],
  ] as [string, string, string | number][]
})

// ---------- Vikingabyn (0.8 fas 6) ----------
// Worked out from the statistics; only the levels already shown are saved. A toast after the win that
// built something, and "Byn växer!" the next time the Byn tab opens.
const villageCtx = computed(() => ({ stats: meta.value.stats, progress: progress.value, quests: quests.value, modes: modes.value }))
const village = computed(() => villageOf(villageCtx.value))
const villageSeen = ref(loadSeen())
const villageNew = computed(() => unseen(village.value, villageSeen.value))
const villageGrows = ref<{ id: BuildingId; level: number }[] | null>(null)
const building = (id: BuildingId) => BUILDINGS.find(b => b.id === id)!
const bldName = (id: BuildingId) => tr(building(id).name, `bld.${id}.name`)
function goalText(g: Goal, p: [number, number]) {
  const a = Math.min(p[0], p[1]), b = p[1]
  if (g.kind === 'world') return t('goal.world', { a, b, world: wName(g.world) })
  if (g.kind === 'boss') return t('goal.boss', { boss: bName(g.world) })
  if (g.kind === 'heroWorld') return t('goal.heroWorld', { a, b, world: wName(g.world) })
  return t(`goal.${g.kind}`, { a, b })
}
const villageCards = computed(() => village.value.map(v => {
  const b = building(v.id)
  return {
    id: v.id, icon: b.icon, name: bldName(v.id), text: tr(b.text, `bld.${v.id}.text`), level: v.level, max: b.goals.length,
    goal: v.next && v.progress ? t(v.level ? 'village.next' : 'village.first', { goal: goalText(v.next, v.progress) }) : t('village.max'),
    frac: v.progress ? Math.min(1, v.progress[0] / v.progress[1]) : null,
  }
}))
const villageLevels = computed(() => village.value.reduce((n, v) => n + v.level, 0))
const villageMax = BUILDINGS.reduce((n, b) => n + b.goals.length, 0)
const villagers = computed(() => villagersFor(village.value))
const villageImage = (id: BuildingId, level: number) => {
  const img = MANIFEST.village?.buildings[id]?.[level - 1]
  return img ? `${import.meta.env.BASE_URL}${img.image}` : ''
}
const grewText = (g: { id: BuildingId; level: number }) => `${bldName(g.id)}${g.level > 1 ? ` (${t('village.levelUp', { n: g.level })})` : ''}`
watch(village, (now, before) => {
  for (const g of grown(before, now)) toast(building(g.id).icon, t('toast.village', { name: grewText(g) }), t('toast.villageText'))
  // 0.9: a building at its top level (or the whole village finished) means a feast today
  if (feastStarts(before, now)) {
    feastDay.value = dateKey(new Date())
    saveFeast(feastDay.value)
    toast('🎉', t('toast.feast'), t('toast.feastText'))
  }
})
// ---------- 0.9: the living village ----------
const feastDay = ref(loadFeast())
const villageFeast = computed(() => feastDay.value === today.value)
const keepsakeCards = computed(() => keepsakesOf(villageCtx.value).map(id => {
  const k = KEEPSAKES.find(x => x.id === id)!
  return { id, icon: k.icon, name: tr(k.name, `keep.${id}.name`), text: tr(k.text, `keep.${id}.text`) }
}))
const villageDecorNow = computed(() => activeEv.value?.decor ?? null)
const clockNow = ref(new Date())
const villageTime = computed(() => dayTime(clockNow.value))
const villageSeason = computed(() => seasonOf(clockNow.value))
let clockTimer: ReturnType<typeof setInterval> | undefined
watch(() => tab.value === 'village', on => {
  clearInterval(clockTimer)
  if (on) { clockNow.value = new Date(); clockTimer = setInterval(() => { clockNow.value = new Date() }, 60000) }
}, { immediate: true })
onBeforeUnmount(() => clearInterval(clockTimer))
function villagerSay(key: VillagerKey, n: number): string {
  const lines = villagerLines(key, villageCtx.value, new Date())
  const l = lines[n % lines.length]
  return t(l.key, {
    n: l.n ?? 0,
    days: l.n !== undefined ? tn('days', l.n) : '',
    building: l.building ? bldName(l.building) : '',
    world: l.world !== undefined ? wName(l.world) : '',
    boss: l.world !== undefined ? bName(l.world) : '',
    event: l.event ? t(`event.${l.event}`) : '',
  })
}
function maybeVillageGrows() {
  if (tab.value === 'village' && villageNew.value.length && !villageGrows.value) villageGrows.value = villageNew.value
}
function closeVillageGrows() {
  villageGrows.value = null
  villageSeen.value = seeAll(village.value)
  saveSeen(villageSeen.value)
}

// ---------- the raid cards ----------
const streak = computed(() => currentStreak(modes.value, today.value))
const todayStars = computed(() => modes.value.daily.results[today.value] ?? 0)
const stars3 = (n: number) => (n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '–')
const weekView = computed(() => {
  const now = new Date(today.value + 'T12:00:00')
  const week = weekKey(now)
  const row = modes.value.weekly[week] ?? []
  const reward = weeklyReward(week)
  const name = cosmetic(reward) ? cosName(reward) : relicName(RELICS.find(r => r.id === reward)!)
  return {
    week, stars: Array.from({ length: WEEKLY_ISLANDS }, (_, i) => row[i] ?? 0), done: weekDone(modes.value, week),
    left: t('weekly.left', { days: tn('days', daysLeftInWeek(now)) }),
    reward: t(owns(reward, ownCtx.value) ? 'weekly.rewardOwned' : 'weekly.reward', { name }),
  }
})
const activeEv = computed(() => activeEvent(new Date(today.value + 'T12:00:00'), forcedEvent))
const eventView = computed(() => {
  const ev = activeEv.value
  if (!ev) return null
  const now = new Date(today.value + 'T12:00:00')
  const key = eventKey(ev, eventYear(ev, now))
  const row = modes.value.events[key] ?? []
  const rewards = ev.rewards.map(id => (cosmetic(id) ? cosName(id) : relicName(RELICS.find(r => r.id === id)!)))
  return {
    ev, name: t(`event.${ev.id}`), stars: Array.from({ length: EVENT_ISLANDS }, (_, i) => row[i] ?? 0), done: eventDone(modes.value, key),
    left: t('event.left', { days: tn('days', eventDaysLeft(ev, now)) }), rewards: `🎁 ${rewards.join(' · ')}`,
  }
})
/** The iPhone guide shows once by itself, after the first won raid, when no other box is open. */
function maybeIosGuide() {
  if (showIosGuide.value || story.value || chestOpen.value || showSettings.value || villageGrows.value) return
  if (offerIosGuide({ ios: onIos, standalone, seen: installSeen(), raidsWon: meta.value.stats.raidsWon })) showIosGuide.value = true
}

// ---------- sharing Dagens räd (0.8) ----------
async function shareDaily() {
  const text = dailyShareText(t, tn, {
    day: playingDay.value, stars: lastStars.value, moves: info.value.moves, waits: info.value.waits,
    streak: streak.value, url: location.origin + import.meta.env.BASE_URL,
  })
  const r = await shareText(text, navigator)
  if (r === 'copied') toast('📋', t('share.copied'), t('share.copiedText'))
  else if (r === 'failed') toast('⚠️', t('share.failed'), t('share.failedText'))
}
const onVisible = () => { if (!document.hidden) today.value = dateKey(new Date()) }

// A new day may start while the app is open: the quests and Dagens räd follow when it is shown again.
function refreshDay() { if (!document.hidden) today.value = dateKey(new Date()) }
onBeforeUnmount(() => { document.removeEventListener('visibilitychange', refreshDay); window.removeEventListener('popstate', onPopState); window.removeEventListener('keydown', onKey) })
onMounted(() => {
  document.addEventListener('visibilitychange', refreshDay)
  try { history.replaceState({ tab: 'raid' }, '') } catch { /* sandboxed */ }
  window.addEventListener('popstate', onPopState)
  window.addEventListener('keydown', onKey)
  setMusicTheme(themeNow())
  window.addEventListener('pointerdown', unlockAudio, { once: true })
  document.addEventListener('visibilitychange', onVisible)
  scene = new RaidScene()
  game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', width: 720, height: 1280, backgroundColor: '#193a4b',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { pixelArt: false, antialias: !settings.value.batterySaver }, scene: [scene],
    fps: settings.value.batterySaver ? { limit: 30 } : {},
    // Let the page scroll when a swipe starts on the game (taps are told apart in RaidScene).
    input: { touch: { capture: false } },
  })
  if (import.meta.env.DEV) (window as unknown as { __game?: Phaser.Game }).__game = game // for debugging in the console
  game.events.once(Phaser.Core.Events.READY, () => {
    // After a tap the browser also sends mouse events; stop them so a tap never counts twice.
    // (A touch that became a scroll ends with a non-cancelable touchend, so scrolling is not affected.)
    game?.canvas.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault() }, { passive: false })
    scene?.setUpdate(update)
    scene?.setSay(speak)
    scene?.setShip(meta.value.ship)
    scene?.setLooks(...looks())
    scene?.setColorMarks(settings.value.colorMarks)
    scene?.setMotion(reduced.value, settings.value.batterySaver)
    scene?.play(levels[current.value], currentTitle())
    if (tutorial.value) scene?.pointAt(TARGET[tutorial.value])
  })
  queueStory('start')
  maybeIntro()
  maybeTutorial()
  maybeIosGuide()
})
onBeforeUnmount(() => { document.removeEventListener('visibilitychange', onVisible); game?.destroy(true) })
</script>

<template>
  <main class="shell" :class="{ 'less-motion': reduced }" :style="{ '--ts': TEXT_SCALES[settings.textSize] }">
    <div v-if="updateReady" class="update-banner" role="status">
      <span>{{ t('update.ready') }}</span>
      <button @click="reloadApp">{{ t('update.reload') }}</button>
      <button class="close" :aria-label="t('update.later')" @click="updateReady = false">✕</button>
    </div>
    <header class="topbar">
      <div class="logo"><h1>VIKING LOOT</h1><div class="eyebrow">The First Raid · {{ appVersion }}</div></div>
      <div class="top-buttons">
        <button class="icon" :aria-label="t('actions.settings')" :title="t('actions.settings')" @click="showSettings = !showSettings">⚙️</button>
        <button class="icon" :aria-label="muted ? t('sound.on') : t('sound.off')" :title="muted ? t('sound.on') : t('sound.off')" @click="toggleSound">{{ muted ? '🔇' : '🔊' }}</button>
      </div>
    </header>
    <section v-show="tab === 'raid'" class="tab-raid">
    <div class="stats">
      <span>🪙 {{ t('stats.left') }}: <strong>{{ info.remaining }}</strong></span>
      <span>🛡️ {{ t('stats.queue') }}: <strong>{{ info.queue }}</strong></span>
      <span :class="{ risk: info.waiting >= mainSlots - 1 }">⛵ {{ t('stats.waiting') }}: <strong>{{ info.waiting }}/{{ mainSlots }}</strong></span>
      <span :title="t('stats.parTitle')">{{ mode === 'hero' ? '👑' : '⭐' }} <strong>{{ info.waits }}</strong>/{{ par }}</span>
    </div>
    <p class="hint">💡 {{ hintMsg || activeHint }}</p>
    <div class="game-wrap">
      <div id="game" role="img" :aria-label="t('a11y.game')"></div>
      <p class="sr-only" aria-live="polite" aria-atomic="true">{{ spoken }}</p>
      <div v-if="generating" class="overlay">
        <div class="result generating">
          <div class="intro-icon spin">🧭</div>
          <h2>{{ t('gen.title') }}</h2>
          <p>{{ t('gen.text') }}</p>
        </div>
      </div>
      <div v-else-if="won || lost" class="overlay">
        <!-- Endless raid -->
        <div v-if="isEndless" class="result">
          <h2>{{ won ? t('endless.won', { n: endless.round }) : t('endless.over') }}</h2>
          <div v-if="won" class="result-stars" :aria-label="t('stars.aria', { n: lastStars })">
            <i v-for="s in 3" :key="s" :class="{ on: s <= lastStars }" :style="{ animationDelay: `${s * 0.18}s` }">★</i>
          </div>
          <p v-if="won">{{ t('endless.harder') }}<br /><small>{{ t('endless.record', { r: roundsText(modes.endless.best) }) }}</small></p>
          <p v-else>
            {{ lossText }}<br />
            <strong>{{ t('endless.survived', { r: roundsText(endless.round - 1) }) }}</strong><br />
            <small v-if="endless.round - 1 > endless.bestBefore">{{ t('endless.newRecord') }}</small>
            <small v-else>{{ t('endless.record', { r: roundsText(modes.endless.best) }) }}</small>
            <template v-if="wrongText"><br /><small class="wrong">{{ wrongText }}</small></template>
          </p>
          <button v-if="lost && !wrong" class="soft" @click="whereWrong">{{ t('fatal.button') }}</button>
          <button v-if="won" @click="nextRound">{{ t('endless.next') }}</button>
          <button v-else @click="startEndless">{{ t('endless.new') }}</button>
        </div>
        <!-- Campaign and the daily raid -->
        <div v-else class="result" :class="{ conquered: won && conquered !== null }">
          <h2 v-if="won && conquered !== null">{{ t('result.conquered', { world: wName(conquered) }) }}</h2>
          <h2 v-else-if="won && mode === 'hero'">{{ heroResult.crown === 'new' ? t('hero.won') : t('result.win') }}</h2>
          <h2 v-else>{{ won ? (mode === 'boss' ? t('boss.won', { name: bName(bossWorld) }) : t('result.win')) : t('result.lose') }}</h2>
          <p v-if="won && conquered !== null" class="conquered-text">{{ t('result.conqueredText') }}</p>
          <div v-if="won && mode === 'hero'" class="result-crown" :class="{ on: heroResult.crown !== 'none' }" aria-hidden="true">👑</div>
          <div v-else-if="won" class="result-stars" :class="{ perfect: lastStars === 3 }" :aria-label="t('stars.aria', { n: lastStars })">
            <i v-for="s in 3" :key="s" :class="{ on: s <= lastStars }" :style="{ animationDelay: `${s * 0.18}s` }">★</i>
          </div>
          <p v-if="won">
            {{ t('result.summary', { moves: info.moves, waits: waitsText(info.waits) }) }}<br />
            <template v-if="mode === 'hero'">
              <small v-if="heroResult.crown === 'none'">{{ t('hero.noCrown', { waits: waitsText(par) }) }}</small>
              <small v-else-if="heroResult.crown === 'again'">{{ t('hero.wonAgain') }}</small>
              <template v-if="heroResult.worldDone !== null"><br /><strong>{{ t('hero.worldDone', { world: wName(heroResult.worldDone) }) }}</strong></template>
            </template>
            <small v-else-if="lastStars < 3">{{ t('result.threeStars', { waits: waitsText(par) }) }}</small>
            <small v-else>{{ t('result.perfect') }}</small>
            <template v-if="mode === 'daily'">
              <br /><strong v-if="dailyCounted">{{ t('result.dailyDone', { days: tn('days', streak) }) }}</strong>
              <small v-else>{{ t('result.dailyReplay') }}</small>
            </template>
            <template v-else-if="mode === 'campaign' && current === levels.length - 1"><br /><strong>{{ t('result.allDone', { n: levels.length }) }}</strong></template>
            <template v-else-if="mode === 'weekly' && weekDone(modes, playingWeek.week)"><br /><strong>{{ t('weekly.done') }}</strong></template>
            <template v-else-if="mode === 'event' && eventView?.done"><br /><strong>{{ t('event.done', { name: eventView.name }) }}</strong></template>
          </p>
          <p v-else>{{ lossText }}<template v-if="wrongText"><br /><small class="wrong">{{ wrongText }}</small></template></p>
          <button v-if="lost && !wrong" class="soft" @click="whereWrong">{{ t('fatal.button') }}</button>
          <!-- The way forward is big and on top; playing again is small below, so it is not hit by mistake -->
          <div class="result-actions">
            <button v-if="won && mode === 'campaign' && current < levels.length - 1" class="go" @click="next">{{ nextWorld !== null ? t('result.nextWorld', { world: wName(nextWorld) }) : t('result.next') }}</button>
            <button v-if="won && nextBoss" class="boss-go" @click="openBoss(nextBoss.world)"><span class="boss-go-icon">{{ nextBoss.icon }}</span>{{ t('result.bossGo', { name: bName(nextBoss.world) }) }}</button>
            <button v-if="won && mode === 'boss'" class="go" @click="toMap">{{ t('result.map') }}</button>
            <button v-if="won && mode === 'hero' && nextHero !== null" class="go" @click="openHero(nextHero)">{{ t('hero.next') }}</button>
            <button v-if="won && mode === 'hero' && nextHero === null" class="go" @click="toMap">{{ t('result.map') }}</button>
            <button v-if="won && mode === 'daily'" class="go" @click="shareDaily">{{ t('share.button') }}</button>
            <button v-if="won && (mode === 'weekly' || mode === 'event') && nextIsland !== null" class="go" @click="goNextIsland">{{ t('result.nextIsland') }}</button>
            <button v-if="lost" class="go" @click="restart">{{ t('result.retry') }}</button>
            <div class="result-secondary">
              <button v-if="lost && info.canUndo && !noHelp" class="soft" @click="undo">{{ t('actions.undo') }}</button>
              <button v-if="won" :class="{ soft: hasForward }" @click="restart">{{ t('result.again') }}</button>
            </div>
          </div>
        </div>
      </div>
      <div v-if="intro && !generating && !story" class="overlay">
        <div class="result intro">
          <div class="intro-icon">{{ introText(intro).icon }}</div>
          <h2>{{ introText(intro).title }}</h2>
          <p>{{ introText(intro).text }}</p>
          <button @click="closeIntro">{{ t('intro.ok') }}</button>
        </div>
      </div>
      <div v-if="tutorial && !story && !intro && !generating && !won && !lost" class="tutorial" role="status">
        <img class="tutorial-face" :src="`${base}assets/characters/ragnar/portrait.webp`" alt="Ragnar" />
        <div>
          <p>{{ t(`tutorial.${tutorial}`) }}</p>
          <div class="tutorial-buttons">
            <button class="skip" @click="endTutorial">{{ t('tutorial.skip') }}</button>
            <button v-if="tutorial !== 'send'" @click="advanceTutorial('ok')">{{ tutorial === 'goal' ? t('tutorial.done') : t('tutorial.ok') }}</button>
          </div>
        </div>
      </div>
      <div v-if="wipe" :key="wipeKey" class="wipe" :class="wipe.kind" :style="{ animationDuration: `${wipe.ms}ms` }" aria-hidden="true">
        <div v-if="wipe.kind !== 'fade'" class="wipe-plate">
          <span v-if="wipe.world" class="wipe-ship" :style="{ animationDuration: `${wipe.ms}ms` }">⛵</span>
          <strong>{{ wipe.world ?? wipe.title }}</strong>
          <small v-if="wipe.world">{{ wipe.title }}</small>
        </div>
      </div>
      <StoryCard v-if="story" :key="story.id" :card="story" :lang="lang" :t="t" @close="closeStory" />
    </div>
    <div class="actions">
      <button :disabled="isEndless" @click="restart">{{ t('actions.restart') }}</button>
      <button :disabled="noHelp || !info.canUndo || info.busy" @click="undo">{{ t('actions.undo') }}</button>
      <button :disabled="noHelp || hintsLeft <= 0 || info.busy || info.status !== 'playing'" :title="hintsLeft > 0 ? t('hint.left') : t('hint.used')" @click="showHint">{{ t('actions.hint', { n: noHelp ? 0 : hintsLeft }) }}</button>
    </div>
    </section>
    <section v-show="tab === 'map'" class="tab-map">
    <h2 class="section-title">{{ t('section.raids') }}</h2>
    <div class="modes">
      <button class="mode-card" :class="{ current: mode === 'daily', done: todayStars > 0 }" @click="openDaily">
        <span class="mode-icon">📅</span>
        <span class="mode-text">
          <strong>{{ t('daily.title') }}</strong>
          <small>{{ dayLbl(today) }} · {{ todayStars ? '★'.repeat(todayStars) + '☆'.repeat(3 - todayStars) : t('daily.waiting') }}</small>
          <small>{{ t('daily.streak', { days: tn('days', streak) }) }}</small>
        </span>
      </button>
      <button class="mode-card" :class="{ current: mode === 'endless' }" @click="startEndless">
        <span class="mode-icon">♾️</span>
        <span class="mode-text">
          <strong>{{ t('endless.title') }}</strong>
          <small>{{ mode === 'endless' && !endless.over ? t('endless.round', { n: endless.round }) : t('endless.howFar') }}</small>
          <small>{{ t('endless.recordCard', { r: roundsText(modes.endless.best) }) }}</small>
        </span>
      </button>
    </div>
    <div class="mode-wide quests" :class="{ done: questRows.every(q => q.done) }">
      <div class="mode-head">
        <span class="mode-icon">📜</span>
        <span class="mode-text"><strong>{{ t('quests.title') }}</strong><small>{{ t('quests.sub') }}</small></span>
        <span class="chest-meter" :class="{ near: runesNow >= RUNES_PER_CHEST - 2 }" :title="t('quests.chest')">
          <svg class="rune" viewBox="0 0 20 24" aria-hidden="true"><path d="M3 22 4 4Q10 0 16 4l1 18Z" fill="#8e9196" stroke="#3b2414" stroke-width="1.6"/><path d="M8 18V7l5 4-5 3 5 4" fill="none" stroke="#ffd45a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <b>{{ runesNow }}/{{ RUNES_PER_CHEST }}</b><span class="chest-icon">🧰</span>
        </span>
      </div>
      <ul class="quest-list">
        <li v-for="(q, i) in questRows" :key="i" :class="{ done: q.done }">
          <span class="q-icon">{{ q.icon }}</span><span class="q-text">{{ q.text }}</span>
          <span class="q-count">{{ q.done ? '✔' : `${q.count}/${q.n}` }}</span>
        </li>
      </ul>
    </div>
    <div class="mode-wide" :class="{ current: mode === 'weekly', done: weekView.done }">
      <div class="mode-head">
        <span class="mode-icon">🗓️</span>
        <span class="mode-text"><strong>{{ t('weekly.title') }}</strong><small>{{ weekView.left }} · {{ weekView.reward }}</small></span>
      </div>
      <div class="isles">
        <button v-for="(st, i) in weekView.stars" :key="i" :class="{ won: st > 0, on: mode === 'weekly' && playingWeek.step === i }" @click="openWeekly(i)">
          <span>{{ t('weekly.island', { n: i + 1 }) }}</span><small>{{ stars3(st) }}</small>
        </button>
      </div>
    </div>
    <div v-if="eventView" class="mode-wide event" :class="[eventView.ev.id, { current: mode === 'event', done: eventView.done }]">
      <div class="mode-head">
        <span class="mode-icon">{{ eventView.ev.icon }}</span>
        <span class="mode-text"><strong>{{ eventView.name }}</strong><small>{{ eventView.left }} · {{ eventView.rewards }}</small></span>
      </div>
      <div class="isles six">
        <button v-for="(st, i) in eventView.stars" :key="i" :class="{ won: st > 0, on: mode === 'event' && playingEvent.index === i, finale: i === EVENT_ISLANDS - 1 }" @click="openEvent(i)">
          <span>{{ i === EVENT_ISLANDS - 1 ? eventView.ev.boss.icon : i + 1 }}</span><small>{{ stars3(st) }}</small>
        </button>
      </div>
    </div>
    <h2 class="section-title map-title">{{ t('section.map') }}</h2>
    <LevelMap
      v-model:world="mapWorld" :active="tab === 'map'"
      :worlds="worlds.map((w, i) => ({ ...w, name: wName(i) }))"
      :names="levels.map((_, i) => lvlName(i))" :stars="progress.stars" :unlocked="unlocked"
      :current="mode === 'campaign' ? current : -1" :t="t" :reduced="reduced"
      :bosses="bossCards" @select="openLevel" @boss="openBoss"
      v-model:hero="mapHero" :hero-open="worlds.map((_, w) => heroOpen(progress, w))" :crowns="progress.heroCrowns"
      :hero-current="mode === 'hero' ? heroIndex : -1" @hero="openHero"
    />
    </section>
    <section v-show="tab === 'village'" class="tab-village">
      <VillageView
        :cards="villageCards" :villagers="villagers" :t="t" :active="tab === 'village'" :reduced="reduced"
        :battery="settings.batterySaver" :fresh="villageNew.map(v => v.id)"
        :keepsakes="keepsakeCards" :decor="villageDecorNow" :time="villageTime" :feast="villageFeast" :season="villageSeason" :say="villagerSay"
      />
    </section>
    <section v-show="tab === 'yard'" class="tab-yard">
    <h2 class="section-title">{{ t('section.shipyard') }} <small>★ {{ stars }}</small></h2>
    <div class="yard-tabs" role="tablist">
      <button v-for="tab in (['ship', 'sail', 'shields'] as const)" :key="tab" role="tab" :aria-selected="yardTab === tab"
        :class="{ on: yardTab === tab }" @click="yardTab = tab">{{ t(`yard.${tab}`) }}</button>
    </div>
    <div v-if="yardTab !== 'ship'" class="shipyard">
      <button
        v-for="c in yardCards" :key="c.id" class="ship-card"
        :class="{ chosen: c.chosen, locked: !c.owned }" :disabled="!c.owned" @click="chooseLook(c.id)"
      >
        <span class="ship-pic" :style="lookPreview(c.id)"></span>
        <strong>{{ cosName(c.id) }}</strong>
        <span v-if="c.rings.length" class="rings" :aria-label="t('rings.label', { years: c.rings.join(', ') })">
          <span v-for="y in c.rings" :key="y" class="ring">{{ y }}</span>
        </span>
        <small v-if="!c.owned">🔒 {{ c.lock }}</small>
        <small v-else-if="c.chosen">{{ t('ship.sailing') }}</small>
        <small v-else>{{ t('ship.choose') }}</small>
      </button>
    </div>
    <div v-else class="shipyard">
      <button
        v-for="sh in SHIPS" :key="sh.id" class="ship-card"
        :class="{ chosen: meta.ship === sh.id, locked: stars < sh.stars }"
        :disabled="stars < sh.stars" @click="chooseShip(sh.id)"
      >
        <span class="ship-pic" :style="shipPreview(sh.id)"></span>
        <strong>{{ shipName(sh.id) }}</strong>
        <small v-if="stars < sh.stars">🔒 ★ {{ sh.stars }}</small>
        <small v-else-if="meta.ship === sh.id">{{ t('ship.sailing') }}</small>
        <small v-else>{{ t('ship.choose') }}</small>
      </button>
    </div>
    <div class="yard-books">
      <button @click="showAlbum = true">{{ t('map.album') }} <small>{{ albumCount }}/{{ RELICS.length }}</small></button>
      <button @click="showChronicle = true">{{ t('map.chronicle') }}</button>
    </div>
    <details class="panel">
      <summary>{{ t('section.rings') }} <span>🎗️ {{ ringCount }}</span></summary>
      <p class="rings-text"><small>{{ t('rings.text') }}</small></p>
      <ul class="ring-list">
        <li v-for="r in ringView" :key="r.id">
          <span class="badge-icon">{{ r.icon }}</span>
          <strong>{{ r.name }}</strong>
          <span v-if="r.years.length" class="rings"><span v-for="y in r.years" :key="y" class="ring">{{ y }}</span></span>
          <small v-else>{{ t('rings.none') }}</small>
        </li>
      </ul>
    </details>
    <details class="panel">
      <summary>{{ t('section.achievements') }} <span>{{ earnedCount }}/{{ ACHIEVEMENTS.length }}</span></summary>
      <ul class="badges">
        <li v-for="a in achievementView" :key="a.id" :class="{ earned: a.earned }">
          <span class="badge-icon">{{ a.icon }}</span>
          <span class="badge-text"><strong>{{ a.title }}</strong><small>{{ a.text }}</small><small v-if="rewardOf(a.id)" class="badge-reward">🎁 {{ cosName(rewardOf(a.id)!.id) }}</small></span>
          <span v-if="!a.earned && a.progressText" class="badge-progress">{{ a.progressText }}</span>
        </li>
      </ul>
    </details>
    <details class="panel">
      <summary>{{ t('section.stats') }}</summary>
      <dl class="stat-list">
        <template v-for="[icon, label, value] in statRows" :key="label">
          <dt>{{ icon }} {{ label }}</dt><dd>{{ value }}</dd>
        </template>
      </dl>
    </details>
    <p class="foot">{{ t('foot') }}</p>
    </section>
    <div v-if="showChronicle || showAlbum || chestView || showSettings || showBackup || showIosGuide || villageGrows" class="modal-host">
      <div v-if="showChronicle" class="overlay" @click.self="showChronicle = false">
        <div class="result chronicle">
          <h2>{{ t('chronicle.title') }}</h2>
          <p><small>{{ chronicle.length ? t('chronicle.text') : t('chronicle.empty') }}</small></p>
          <ul>
            <li v-for="c in chronicle" :key="c.id"><button @click="readAgain(c.id)">{{ c.icon }} {{ c.title[lang] }}</button></li>
          </ul>
          <button class="close-btn" @click="showChronicle = false">{{ t('story.close') }}</button>
        </div>
      </div>
      <div v-if="showAlbum" class="overlay" @click.self="showAlbum = false">
        <div class="result album">
          <h2>{{ t('album.title') }} <small>{{ albumCount }}/{{ RELICS.length }}</small></h2>
          <p><small>{{ t('album.text') }}</small></p>
          <ul>
            <li v-for="r in albumView" :key="r.id" :class="{ owned: r.owned }">
              <span class="relic-icon">{{ r.owned ? r.icon : '❔' }}</span>
              <span><strong>{{ r.owned ? relicName(r) : t('album.unknown') }}</strong><small>{{ r.owned ? relicText(r) : r.lock }}</small></span>
            </li>
          </ul>
          <button class="close-btn" @click="showAlbum = false">{{ t('story.close') }}</button>
        </div>
      </div>
      <div v-if="villageGrows" class="overlay" @click.self="closeVillageGrows">
        <div class="result village-grows" role="dialog" :aria-label="t('village.grows')">
          <h2>🏘️ {{ t('village.grows') }}</h2>
          <p><small>{{ t('village.growsText') }}</small></p>
          <ul>
            <li v-for="g in villageGrows" :key="g.id">
              <img v-if="villageImage(g.id, g.level)" :src="villageImage(g.id, g.level)" alt="" />
              <span><strong>{{ bldName(g.id) }}</strong><small>{{ g.level > 1 ? t('village.levelUp', { n: g.level }) : t('village.built') }}</small></span>
            </li>
          </ul>
          <button class="go" @click="closeVillageGrows">{{ t('village.ok') }}</button>
        </div>
      </div>
      <div v-if="chestView" class="overlay chest-overlay" @click.self="chestOpen = null">
        <div class="result chest-open" role="dialog" :aria-label="t('chest.title')">
          <div class="chest-anim" :class="{ still: reduced }" aria-hidden="true">🧰</div>
          <h2>{{ t('chest.title') }}</h2>
          <p class="chest-item"><span class="relic-icon">{{ chestView.icon }}</span><strong>{{ chestView.name }}</strong></p>
          <p><small>{{ chestView.text }}</small></p>
          <button class="go" @click="chestOpen = null">{{ t('chest.ok') }}</button>
        </div>
      </div>
      <SettingsPanel
        v-if="showSettings" :t="t" :lang="lang" :music="music" :sound="!muted"
        :vibration="settings.vibration" :color-marks="settings.colorMarks"
        :reduced-motion="reduced" :battery-saver="settings.batterySaver"
        @reduced-motion="changeSetting('reducedMotion', $event)" @battery-saver="changeSetting('batterySaver', $event)"
        @music="toggleMusic" @sound="toggleSound" @vibration="changeSetting('vibration', $event)"
        @color-marks="changeSetting('colorMarks', $event)" @lang="changeLang" @close="showSettings = false"
        :can-install="!!installEvt && !standalone" :ios-guide="onIos && !standalone"
        @install="installApp" @ios-guide="openIosGuide"
        :text-size="settings.textSize" @text-size="changeTextSize" @backup="openBackup"
      />
      <BackupPanel v-if="showBackup" :t="t" :version="appVersion" :today="today" :day-label="dayLbl" @close="showBackup = false" />
      <div v-if="showIosGuide" class="overlay" @click.self="closeIosGuide">
        <div class="result ios-guide" role="dialog" :aria-label="t('ios.title')">
          <h2>{{ t('ios.title') }}</h2>
          <p><small>{{ t('ios.text') }}</small></p>
          <ol class="ios-steps">
            <li>
              <span class="ios-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="#2f7ff0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 10H16" fill="none" stroke="#2f7ff0" stroke-width="2" stroke-linecap="round"/></svg></span>
              <span>{{ t('ios.step1') }}</span>
            </li>
            <li>
              <span class="ios-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="#333" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="#333" stroke-width="2" stroke-linecap="round"/></svg></span>
              <span>{{ t('ios.step2') }}</span>
            </li>
            <li>
              <span class="ios-ico app" aria-hidden="true"><img :src="`${base}icons/apple-touch-icon.png`" alt="" /></span>
              <span>{{ t('ios.step3') }}</span>
            </li>
          </ol>
          <button class="go" @click="closeIosGuide">{{ t('ios.ok') }}</button>
        </div>
      </div>
    </div>
    <nav class="tabbar" role="tablist">
      <button
        v-for="tb in TABS" :key="tb.id" role="tab" :aria-selected="tab === tb.id" :class="{ on: tab === tb.id }"
        @click="setTab(tb.id)"
      >
        <span class="tab-icon">{{ tb.icon }}</span><span>{{ t(`tab.${tb.id}`) }}</span>
        <i v-if="tb.id === 'map' && !todayStars" class="dot" :title="t('daily.title')"></i>
        <i v-if="tb.id === 'village' && villageNew.length" class="dot" :title="t('village.grows')"></i>
      </button>
    </nav>
    <div class="toasts" aria-live="polite">
      <div v-for="item in toasts.slice(0, TOASTS_SHOWN)" :key="item.id" class="toast">
        <span class="toast-icon">{{ item.icon }}</span>
        <span><strong>{{ item.title }}</strong><small>{{ item.text }}</small></span>
      </div>
    </div>
  </main>
</template>
