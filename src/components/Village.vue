<script setup lang="ts">
// Vikingabyn (0.8 fas 6): the painted village. The ground and every building level are rendered in
// Blender with one camera, so they stack in place; buildings not yet built show a small sign on their
// plot. The vikings from the queue walk round the square – standing still with less motion, and at a
// lower frame rate with the battery saver. Tap a building to see what its next level needs.
// 0.9: keepsakes and the running event's decoration stand in the village, it gets dark in the evening (with
// lit windows and torches), the villagers answer when tapped, and on a feast day there are flags, a bonfire
// and dancing (no dancing with less motion).
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { MANIFEST } from '../game/assets.generated'
import type { VikingAsset } from '../game/assets'
import { SEASON_LOOK, type VillagerKey, type DayTime, type Season } from '../game/village'

export type VillageCard = {
  id: string; icon: string; name: string; text: string; level: number; max: number
  /** "Byggs när: …" / "Nästa nivå: …" or the top-level text. */
  goal: string
  /** Progress towards the next level (0..1), null at the top. */
  frac: number | null
}
const props = defineProps<{
  cards: VillageCard[]
  villagers: VillagerKey[]
  t: (key: string, params?: Record<string, string | number>) => string
  active: boolean
  reduced: boolean
  battery: boolean
  fresh: string[] // buildings with a level the player has not been shown yet
  keepsakes: { id: string; icon: string; name: string; text: string }[]
  decor: string | null
  time: DayTime
  feast: boolean
  season: Season
  /** A villager's line: the n-th thing they say (it wraps round). */
  say: (key: VillagerKey, n: number) => string
}>()

const base = import.meta.env.BASE_URL
const V = MANIFEST.village ?? null
const url = (p: string) => `url(${base}${p})`

const look = computed(() => SEASON_LOOK[props.season])
const ground = computed(() => (V ? (look.value.ground && V.grounds?.[look.value.ground]) || V.ground : ''))
/** Snow or leaves drifting down (not with less motion or the battery saver): fixed places, so it is calm. */
const flakes = computed(() => (look.value.falling && !props.reduced && !props.battery
  ? Array.from({ length: 22 }, (_, i) => ({ left: `${(i * 37) % 100}%`, delay: `${-((i * 1.7) % 9).toFixed(1)}s`, dur: `${7 + (i % 5)}s`, size: 4 + (i % 3) * 2 }))
  : []))
const built = computed(() => props.cards.reduce((n, c) => n + c.level, 0))
const most = computed(() => props.cards.reduce((n, c) => n + c.max, 0))

/** Each building's picture (its current level) or, unbuilt, the sign on its plot, nearest the camera last. */
/** 0.9: the extras standing in the village now – keepsakes, torches, the event decoration and the feast. */
const extras = computed(() => {
  const E = V?.extras
  if (!E || !V) return []
  const keys = [...props.keepsakes.map(k => k.id), 'torch-0', 'torch-1', 'torch-2', 'torch-3']
  if (props.decor) keys.push(`decor-${props.decor}`)
  if (props.feast) keys.push('bonfire', 'bunting')
  keys.push(...SEASON_LOOK[props.season].extras) // 0.9: the season's things
  return keys.filter(k => E[k]).map(k => {
    const e = E[k]
    const box = (b: { x: number; y: number; width: number; height: number }) =>
      ({ left: `${(b.x / V.width) * 100}%`, top: `${(b.y / V.height) * 100}%`, width: `${(b.width / V.width) * 100}%`, height: `${(b.height / V.height) * 100}%` })
    const keep = props.keepsakes.find(x => x.id === k)
    return { key: k, keep, image: e.image, style: { ...box(e), zIndex: Math.round(e.slot[1] * 1000) }, night: e.night ? { image: e.night.image, style: box(e.night) } : null }
  })
})
/** The night lights: lit windows of the buildings as built now, and the torches' flames. */
const lights = computed(() => {
  if (!V || props.time === 'day') return []
  const box = (b: { x: number; y: number; width: number; height: number }) =>
    ({ left: `${(b.x / V.width) * 100}%`, top: `${(b.y / V.height) * 100}%`, width: `${(b.width / V.width) * 100}%`, height: `${(b.height / V.height) * 100}%` })
  const out: { key: string; image: string; style: Record<string, string> }[] = []
  for (const c of props.cards) {
    const l = c.level > 0 ? V.lights?.[c.id]?.[c.level - 1] : null
    if (l) out.push({ key: c.id, image: l.image, style: box(l) })
  }
  for (const e of extras.value) if (e.night) out.push({ key: e.key, image: e.night.image, style: e.night.style })
  return out
})

const items = computed(() => {
  if (!V) return []
  return props.cards.map(c => {
    const slot = V.slots[c.id] ?? [0.5, 0.5]
    const img = c.level > 0 ? V.buildings[c.id]?.[c.level - 1] : undefined
    return {
      ...c, slot, img,
      z: Math.round(slot[1] * 1000),
      style: img
        ? { left: `${(img.x / V.width) * 100}%`, top: `${(img.y / V.height) * 100}%`, width: `${(img.width / V.width) * 100}%`, height: `${(img.height / V.height) * 100}%`, zIndex: Math.round(slot[1] * 1000) }
        : { left: `${slot[0] * 100}%`, top: `${slot[1] * 100}%`, zIndex: Math.round(slot[1] * 1000) },
    }
  })
})

const chosen = ref<string | null>(null)
const card = computed(() => props.cards.find(c => c.id === chosen.value) ?? null)
const keepCard = computed(() => props.keepsakes.find(c => c.id === chosen.value) ?? null)
function choose(id: string) { chosen.value = chosen.value === id ? null : id }

// ---------- the villagers ----------
const SHEETS: Record<VillagerKey, VikingAsset | null | undefined> = {
  ragnar: MANIFEST.vikings.red, bjorn: MANIFEST.vikings.blue, ylva: MANIFEST.wild, sigrid: MANIFEST.scout, danny: MANIFEST.danny,
  dwarf: MANIFEST.dwarves?.red,
}

// ---------- talking (0.9) ----------
const talks = ref<Partial<Record<VillagerKey, number>>>({}) // how many times each villager has been tapped
const bubble = ref<{ key: VillagerKey; text: string } | null>(null)
let bubbleTimer: ReturnType<typeof setTimeout> | undefined
function talk(key: VillagerKey) {
  const n = talks.value[key] ?? 0
  talks.value = { ...talks.value, [key]: n + 1 }
  bubble.value = { key, text: props.say(key, n) }
  clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => { bubble.value = null }, 5000)
}
const COLS = 8
const WALK = 9, PAUSE = 3, LAP = 70 // seconds walking, standing, and for one lap of the square
const clock = ref(0)
let raf = 0, last = 0
const path = V?.path ?? []
const lengths = (() => {
  const seg = path.map((p, i) => Math.hypot(path[(i + 1) % path.length][0] - p[0], (path[(i + 1) % path.length][1] - p[1]) * 1.33))
  return { seg, total: seg.reduce((a, b) => a + b, 0) }
})()
function along(u: number): { x: number; y: number; dx: number } {
  let d = (((u % 1) + 1) % 1) * lengths.total
  for (let i = 0; i < path.length; i++) {
    const s = lengths.seg[i]
    if (d <= s || i === path.length - 1) {
      const a = path[i], b = path[(i + 1) % path.length], k = s ? Math.min(1, d / s) : 0
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, dx: b[0] - a[0] }
    }
    d -= s
  }
  return { x: 0.5, y: 0.5, dx: 0 }
}
const walkers = computed(() => {
  if (!V || !path.length) return []
  const size = V.villager
  return props.villagers.map((key, i) => {
    const a = SHEETS[key]
    if (!a) return null
    const frames = Math.max(...Object.values(a.anims).map(r => r!.end)) + 1
    const rows = Math.ceil(frames / COLS)
    const dir = i % 2 ? -1 : 1
    const offset = i * 2.7 // villagers start apart and pause at different times
    const t = props.reduced ? 0 : clock.value + offset
    const lapT = Math.floor(t / (WALK + PAUSE)) * WALK + Math.min(t % (WALK + PAUSE), WALK)
    const walking = !props.reduced && t % (WALK + PAUSE) < WALK
    const p = along(i / props.villagers.length + 0.13 + dir * lapT / LAP)
    const anim = walking ? a.anims.run ?? a.anims.idle! : a.anims.idle!
    const count = anim.end - anim.start + 1
    const frame = props.reduced ? anim.start : anim.start + Math.floor(t * anim.fps * (walking ? 0.7 : 1)) % count
    const col = frame % COLS, row = Math.floor(frame / COLS)
    const w = size * 100, h = size * 100 * (V.width / V.height)
    return {
      key, x: p.x, y: p.y - a.originY * h / 100,
      style: {
        left: `${p.x * 100 - a.originX * w}%`, top: `${p.y * 100 - a.originY * h}%`, width: `${w}%`, height: `${h}%`,
        zIndex: Math.round(p.y * 1000),
        backgroundImage: url(a.sheet), backgroundSize: `${COLS * 100}% ${rows * 100}%`,
        backgroundPosition: `${(col / (COLS - 1)) * 100}% ${(row / Math.max(1, rows - 1)) * 100}%`,
        transform: p.dx * dir < 0 ? 'scaleX(-1)' : undefined,
      },
    }
  }).filter(Boolean) as { key: VillagerKey; x: number; y: number; style: Record<string, string | number | undefined> }[]
})
const bubbleAt = computed(() => {
  const b = bubble.value
  const w = b && walkers.value.find(x => x.key === b.key)
  if (!b || !w) return null
  return { text: b.text, style: { left: `${Math.min(80, Math.max(20, w.x * 100))}%`, top: `${Math.max(2, w.y * 100 - 2)}%` } }
})
function tick(now: number) {
  raf = requestAnimationFrame(tick)
  const step = props.battery ? 1000 / 12 : 1000 / 30 // the sprites only have a few frames: 30 fps is plenty
  if (now - last < step) return
  if (last) clock.value += Math.min(0.25, (now - last) / 1000)
  last = now
}
function run(on: boolean) {
  cancelAnimationFrame(raf)
  last = 0
  if (on) raf = requestAnimationFrame(tick)
}
watch(() => props.active && !props.reduced && props.villagers.length > 0, run, { immediate: true })
onBeforeUnmount(() => { cancelAnimationFrame(raf); clearTimeout(bubbleTimer) })
</script>

<template>
  <div class="village" :class="{ still: reduced }">
    <h2 class="section-title">{{ t('village.title') }} <small>{{ t('village.count', { n: built, max: most }) }}</small></h2>
    <p class="village-sub">{{ t('village.sub') }}</p>
    <p class="village-mood">{{ t(`village.season.${season}`) }}<template v-if="time !== 'day'"> · {{ t(`village.${time}`) }}</template><template v-if="feast"> · {{ t('village.feast') }}</template></p>
    <div v-if="V" class="village-scene" :class="[time, { feast, still: reduced }]" :style="{ backgroundImage: url(ground) }" role="group" :aria-label="t('village.aria', { n: built, max: most })">
      <template v-for="it in items" :key="it.id">
        <button
          v-if="it.img" class="vb" :class="{ chosen: chosen === it.id, fresh: fresh.includes(it.id) }" :style="it.style"
          :aria-label="`${it.name}, ${t('village.level', { n: it.level, max: it.max })}`" :aria-pressed="chosen === it.id" @click="choose(it.id)"
        >
          <img :src="base + it.img.image" alt="" draggable="false" />
        </button>
        <button
          v-else class="vsign" :class="{ chosen: chosen === it.id }" :style="it.style"
          :aria-label="`${it.name}, ${t('village.notBuilt')}`" :aria-pressed="chosen === it.id" @click="choose(it.id)"
        ><span aria-hidden="true">{{ it.icon }}</span></button>
      </template>
      <template v-for="e in extras" :key="e.key">
        <button
          v-if="e.keep" class="vb vkeep" :class="{ chosen: chosen === e.key }" :style="e.style"
          :aria-label="e.keep.name" :aria-pressed="chosen === e.key" @click="choose(e.key)"
        ><img :src="base + e.image" alt="" draggable="false" /></button>
        <img v-else class="vextra" :src="base + e.image" alt="" draggable="false" :style="e.style" />
      </template>
      <button
        v-for="w in walkers" :key="w.key" class="villager" :class="{ dance: feast && !reduced }" :style="w.style"
        :aria-label="t('village.talk', { name: t(`vname.${w.key}`) })" @click="talk(w.key)"
      />
      <div class="vnight" aria-hidden="true" />
      <div v-if="flakes.length" class="vfall" :class="look.falling" aria-hidden="true">
        <i v-for="(f, i) in flakes" :key="i" :style="{ left: f.left, animationDelay: f.delay, animationDuration: f.dur, width: `${f.size}px`, height: `${f.size}px` }" />
      </div>
      <img v-for="l in lights" :key="`l-${l.key}`" class="vlight" :src="base + l.image" alt="" aria-hidden="true" draggable="false" :style="l.style" />
      <div v-if="bubbleAt" class="vbubble" role="status" :style="bubbleAt.style">{{ bubbleAt.text }}</div>
    </div>
    <div v-if="keepCard" class="village-card" role="status">
      <div class="vc-head">
        <span class="vc-icon" aria-hidden="true">{{ keepCard.icon }}</span>
        <div><strong>{{ keepCard.name }}</strong><small>{{ t('village.keepsakes') }}</small></div>
        <button class="vc-close" :aria-label="t('village.close')" @click="chosen = null">✕</button>
      </div>
      <p>{{ keepCard.text }}</p>
    </div>
    <div v-else-if="card" class="village-card" role="status">
      <div class="vc-head">
        <span class="vc-icon" aria-hidden="true">{{ card.icon }}</span>
        <div>
          <strong>{{ card.name }}</strong>
          <small>{{ card.level ? t('village.level', { n: card.level, max: card.max }) : t('village.notBuilt') }}</small>
        </div>
        <button class="vc-close" :aria-label="t('village.close')" @click="chosen = null">✕</button>
      </div>
      <p>{{ card.text }}</p>
      <p class="vc-goal">{{ card.goal }}</p>
      <div v-if="card.frac !== null" class="vc-bar"><i :style="{ width: `${Math.round(card.frac * 100)}%` }" /></div>
    </div>
    <ul v-else class="village-list">
      <li v-for="c in cards" :key="c.id" :class="{ done: c.level >= c.max, none: !c.level }">
        <button @click="choose(c.id)">
          <span class="vl-icon" aria-hidden="true">{{ c.icon }}</span>
          <span class="vl-name">{{ c.name }}</span>
          <span class="vl-pips" :aria-label="t('village.level', { n: c.level, max: c.max })"><i v-for="k in c.max" :key="k" :class="{ on: k <= c.level }" /></span>
        </button>
      </li>
    </ul>
    <div v-if="!card && !keepCard" class="village-keeps">
      <h3>{{ t('village.keepsakes') }}</h3>
      <p v-if="!keepsakes.length"><small>{{ t('village.keepsakesNone') }}</small></p>
      <div v-else class="vk-list">
        <button v-for="k in keepsakes" :key="k.id" @click="choose(k.id)"><span aria-hidden="true">{{ k.icon }}</span> {{ k.name }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.village-sub{margin:-4px 0 10px;color:#cfe3ef;font-size:calc(14px * var(--ts, 1));text-align:center}
.village-scene{position:relative;isolation:isolate;width:100%;max-width:440px;margin:0 auto;aspect-ratio:360/480;background-size:100% 100%;border-radius:18px;overflow:hidden;border:4px solid #3b2414;box-shadow:0 10px 30px #0006;touch-action:manipulation}
.vb{position:absolute;padding:0;border:0;background:none;box-shadow:none;border-radius:0;min-width:0;min-height:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.vb:active{transform:none;box-shadow:none}
.vsign:active{transform:translate(-50%,-80%) scale(.94)}
.vb img{display:block;width:100%;height:100%;pointer-events:none;user-select:none}
.vb.chosen img{filter:drop-shadow(0 0 3px #ffd45a) drop-shadow(0 0 6px #ffd45a)}
.vb.fresh img{animation:vb-new 1.6s ease-in-out infinite}
@keyframes vb-new{50%{filter:drop-shadow(0 0 5px #fff6c8) brightness(1.08)}}
.vsign{position:absolute;padding:0;transform:translate(-50%,-80%);width:44px;height:44px;border-radius:10px;border:3px solid #5b3a20;background:#e9d3a8cc;font-size:18px;line-height:1;display:grid;place-items:center;cursor:pointer;filter:grayscale(.6);box-shadow:0 3px 0 #3b241488}
.vsign.chosen{filter:none;background:#ffe9a8;border-color:#ffd45a}
.villager{position:absolute;padding:0;border:0;border-radius:0;box-shadow:none;min-width:0;min-height:0;background-color:transparent;background-repeat:no-repeat;cursor:pointer;-webkit-tap-highlight-color:transparent}
.villager:active{box-shadow:none}
.villager.dance{animation:vdance .42s ease-in-out infinite alternate}
@keyframes vdance{to{translate:0 -9%}}
.vextra{position:absolute;pointer-events:none;user-select:none}
.vnight{position:absolute;inset:0;z-index:4000;pointer-events:none;background:#1c2457;mix-blend-mode:multiply;opacity:0;transition:opacity 1.5s}
.evening .vnight{opacity:.32}
.night .vnight{opacity:.6}
.still .vnight{transition:none}
.vlight{position:absolute;z-index:4001;pointer-events:none;user-select:none;filter:drop-shadow(0 0 3px #ffd36b) drop-shadow(0 0 7px #ffb84a)}
.vbubble{position:absolute;z-index:4100;transform:translate(-50%,-100%);max-width:62%;padding:7px 10px;border-radius:12px;background:#fff8e6;color:#3b2414;border:2px solid #3b2414;font-size:calc(13px * var(--ts, 1));line-height:1.3;box-shadow:0 3px 0 #3b241466;pointer-events:none}
.vbubble::after{content:"";position:absolute;left:50%;bottom:-8px;margin-left:-6px;border:6px solid transparent;border-top-color:#3b2414;border-bottom:0}
.vfall{position:absolute;inset:0;z-index:4050;pointer-events:none;overflow:hidden}
.vfall i{position:absolute;top:-4%;border-radius:50%;background:#fff;opacity:.85;animation:vfall linear infinite}
.vfall.leaves i{border-radius:60% 0;background:#e08a2e;opacity:.9}
.vfall.leaves i:nth-child(3n){background:#f2b53a}.vfall.leaves i:nth-child(3n+1){background:#c9582b}
@keyframes vfall{to{transform:translate(22px,520px) rotate(220deg)}}
.village-mood{margin:-6px 0 8px;text-align:center;color:#ffd45a;font-weight:800;font-size:calc(14px * var(--ts, 1))}
.village-keeps{max-width:440px;margin:12px auto 0}
.village-keeps h3{margin:0 0 6px;color:#ffd45a;font-size:calc(15px * var(--ts, 1))}
.village-keeps p{margin:0;color:#cfe3ef}
.vk-list{display:flex;flex-wrap:wrap;gap:6px}
.vk-list button{padding:6px 10px;min-height:44px;border-radius:12px;border:2px solid #3b2414;background:#6b4423;color:#ffe3a8;font-size:calc(13px * var(--ts, 1));cursor:pointer}
.village-card{max-width:440px;margin:12px auto 0;padding:12px 14px;border-radius:16px;background:linear-gradient(#8a5a33,#5b3a20);border:3px solid #3b2414;color:#ffe3a8;box-shadow:inset 0 2px 0 #c9925a}
.vc-head{display:flex;align-items:center;gap:10px}
.vc-head strong{display:block;color:#ffd45a;font-size:calc(18px * var(--ts, 1))}
.vc-head small{color:#ffe3a8}
.vc-icon{font-size:30px}
.vc-close{margin-left:auto;width:32px;height:32px;border-radius:50%;border:2px solid #3b2414;background:#c9925a;color:#3b2414;font-weight:700;cursor:pointer}
.village-card p{margin:8px 0 0;line-height:1.4}
.vc-goal{font-weight:700;color:#fff}
.vc-bar{height:10px;margin-top:8px;border-radius:6px;background:#3b2414;overflow:hidden}
.vc-bar i{display:block;height:100%;background:linear-gradient(90deg,#ffd45a,#f0a63a);border-radius:6px}
.village-list{list-style:none;max-width:440px;margin:12px auto 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:6px}
.village-list button{width:100%;display:flex;align-items:center;gap:6px;padding:7px 8px;border-radius:12px;border:2px solid #3b2414;background:#6b4423;color:#ffe3a8;font-size:calc(13px * var(--ts, 1));cursor:pointer;text-align:left}
.village-list .none button{background:#4a3a2e;color:#cbb89a}
.village-list .done button{background:linear-gradient(#a8752f,#7a5320);color:#fff3c4}
.vl-icon{font-size:18px}
.vl-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vl-pips{display:flex;gap:3px}
.vl-pips i{width:8px;height:8px;border-radius:50%;background:#2a1a10;border:1px solid #c9925a}
.vl-pips i.on{background:#ffd45a}
.still .vb.fresh img{animation:none}
</style>
