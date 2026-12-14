<script setup lang="ts">
// Vikingabyn (0.8 fas 6): the painted village. The ground and every building level are rendered in
// Blender with one camera, so they stack in place; buildings not yet built show a small sign on their
// plot. The vikings from the queue walk round the square – standing still with less motion, and at a
// lower frame rate with the battery saver. Tap a building to see what its next level needs.
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { MANIFEST } from '../game/assets.generated'
import type { VikingAsset } from '../game/assets'
import type { VillagerKey } from '../game/village'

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
}>()

const base = import.meta.env.BASE_URL
const V = MANIFEST.village ?? null
const url = (p: string) => `url(${base}${p})`

const built = computed(() => props.cards.reduce((n, c) => n + c.level, 0))
const most = computed(() => props.cards.reduce((n, c) => n + c.max, 0))

/** Each building's picture (its current level) or, unbuilt, the sign on its plot, nearest the camera last. */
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
function choose(id: string) { chosen.value = chosen.value === id ? null : id }

// ---------- the villagers ----------
const SHEETS: Record<VillagerKey, VikingAsset | null | undefined> = {
  ragnar: MANIFEST.vikings.red, bjorn: MANIFEST.vikings.blue, ylva: MANIFEST.wild, sigrid: MANIFEST.scout, danny: MANIFEST.danny,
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
      key,
      style: {
        left: `${p.x * 100 - a.originX * w}%`, top: `${p.y * 100 - a.originY * h}%`, width: `${w}%`, height: `${h}%`,
        zIndex: Math.round(p.y * 1000),
        backgroundImage: url(a.sheet), backgroundSize: `${COLS * 100}% ${rows * 100}%`,
        backgroundPosition: `${(col / (COLS - 1)) * 100}% ${(row / Math.max(1, rows - 1)) * 100}%`,
        transform: p.dx * dir < 0 ? 'scaleX(-1)' : undefined,
      },
    }
  }).filter(Boolean) as { key: string; style: Record<string, string | number | undefined> }[]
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
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="village" :class="{ still: reduced }">
    <h2 class="section-title">{{ t('village.title') }} <small>{{ t('village.count', { n: built, max: most }) }}</small></h2>
    <p class="village-sub">{{ t('village.sub') }}</p>
    <div v-if="V" class="village-scene" :style="{ backgroundImage: url(V.ground) }" role="group" :aria-label="t('village.aria', { n: built, max: most })">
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
      <div v-for="w in walkers" :key="w.key" class="villager" :style="w.style" aria-hidden="true" />
    </div>
    <div v-if="card" class="village-card" role="status">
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
.villager{position:absolute;pointer-events:none;background-repeat:no-repeat}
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
