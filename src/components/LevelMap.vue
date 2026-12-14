<script setup lang="ts">
// World map (0.8): one world at a time – a winding path of islands with stars underneath, ◀ ▶ or a swipe
// to the next world, and the boss under the islands. 0.8 fas 5: a switch between the normal levels and
// Hjältemod, where every island shows its 👑 hero crown instead of stars.
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { sfx } from '../game/sfx'
import { swipeStep, stepWorld } from '../game/nav'

type World = { name: string; first: number; last: number }
type BossCard = { world: number; icon: string; name: string; stars: number; open: boolean; current: boolean }
const props = defineProps<{
  worlds: World[]
  names: string[] // level names (only levels that exist)
  stars: number[]
  unlocked: number
  current: number
  t: (key: string, params?: Record<string, string | number>) => string
  bosses?: BossCard[]
  reduced?: boolean
  world: number // the world shown
  active?: boolean // whether the map tab is showing
  hero?: boolean // Hjältemod shown instead of the normal levels
  heroOpen?: boolean[] // per world: its boss is beaten
  crowns?: number[] // levels with a hero crown
  heroCurrent?: number // the hero level being played (-1 for none)
}>()
const emit = defineEmits<{
  select: [index: number]; boss: [world: number]; 'update:world': [world: number]; 'update:hero': [hero: boolean]; hero: [index: number]
}>()
const anyHero = computed(() => !!props.heroOpen?.some(Boolean))
const heroHere = computed(() => !!props.heroOpen?.[shown.value.world])
const crowned = (i: number) => !!props.crowns?.includes(i)
const crownCount = computed(() => shown.value.nodes.filter(n => crowned(n.index)).length)

const COLS = 4

const view = computed(() => props.worlds.map((w, world) => {
  const last = Math.min(w.last, props.names.length - 1)
  const indices = last >= w.first ? Array.from({ length: last - w.first + 1 }, (_, k) => w.first + k) : []
  const rows = Math.ceil(indices.length / COLS)
  // Snake layout: even rows run left→right, odd rows right→left.
  const nodes = indices.map((index, k) => {
    const row = Math.floor(k / COLS)
    const col = row % 2 === 0 ? k % COLS : COLS - 1 - (k % COLS)
    return { index, row, col }
  })
  const path = nodes.map(n => `${n.col + 0.5},${n.row + 0.42}`).join(' ')
  const earned = indices.reduce((sum, i) => sum + (props.stars[i] ?? 0), 0)
  const status = !indices.length ? 'soon' : w.first > props.unlocked ? 'locked' : 'open'
  const boss = props.bosses?.find(b => b.world === world)
  return { ...w, world, nodes, rows, path, earned: earned + (boss?.stars ?? 0), max: (indices.length + (boss ? 1 : 0)) * 3, status, boss }
}))
const shown = computed(() => view.value[Math.min(props.world, view.value.length - 1)])

// The ship marks the furthest open island and glides there after each win.
const ship = computed(() => {
  for (const w of view.value) {
    const n = w.nodes.find(x => x.index === props.unlocked)
    if (n) return { world: w.world, left: `calc(${((n.col + 0.5) / COLS) * 100}% + 16px)`, top: `${n.row * 86 - 2}px` }
  }
  return null
})

// Browsing: the arrows, a swipe, or a dot per world. The islands slide in from the side they come from.
const dir = ref<1 | -1>(1)
function go(step: number) {
  const next = stepWorld(props.world, step, props.worlds.length)
  if (next === props.world) return
  dir.value = next > props.world ? 1 : -1
  emit('update:world', next)
}
let touch: { x: number; y: number } | null = null
function onTouchStart(e: TouchEvent) { const p = e.touches[0]; touch = p ? { x: p.clientX, y: p.clientY } : null }
function onTouchEnd(e: TouchEvent) {
  const p = e.changedTouches[0]
  if (touch && p) { const s = swipeStep(p.clientX - touch.x, p.clientY - touch.y); if (s) go(s) }
  touch = null
}
watch(() => props.world, (now, before) => { if (now !== before) dir.value = now > before ? 1 : -1 })

// When a new world opens, the ship sails into it the first time that world is shown on the map.
const pending = ref<number | null>(null) // a world opened but not yet seen
const opening = ref<number | null>(null) // the world playing its opening right now
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => props.unlocked, (now, before) => {
  const w = props.worlds.findIndex(x => x.first === now)
  if (w > 0 && now > before && !props.reduced) pending.value = w
})
watch([() => props.active, () => props.world, pending], () => {
  if (!props.active || pending.value === null || pending.value !== props.world) return
  opening.value = pending.value
  pending.value = null
  sfx.sail()
  clearTimeout(timer)
  timer = setTimeout(() => { opening.value = null }, 2200)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="world-nav" :class="{ opening: opening === shown.world }">
    <button class="arrow" :disabled="world <= 0" :aria-label="t('map.prev')" @click="go(-1)">◀</button>
    <div class="world-title">
      <h3>{{ shown.name }}</h3>
      <span v-if="hero && heroHere" class="total">{{ t('hero.crowns', { n: crownCount, max: shown.nodes.length }) }}</span>
      <span v-else-if="shown.status === 'open'" class="total">★ {{ shown.earned }}/{{ shown.max }}</span>
      <span v-else class="total">🔒</span>
    </div>
    <button class="arrow" :disabled="world >= worlds.length - 1" :aria-label="t('map.next')" @click="go(1)">▶</button>
  </div>
  <div class="world-dots" role="tablist">
    <button
      v-for="w in view" :key="w.world" role="tab" :aria-selected="w.world === world" :aria-label="w.name"
      :class="{ on: w.world === world, locked: w.status !== 'open', here: ship?.world === w.world }"
      @click="go(w.world - world)"
    ></button>
  </div>
  <div v-if="anyHero" class="hero-switch" role="radiogroup">
    <button role="radio" :aria-checked="!hero" :class="{ on: !hero }" @click="emit('update:hero', false)">{{ t('hero.normal') }}</button>
    <button role="radio" :aria-checked="hero" :class="{ on: hero }" @click="emit('update:hero', true)">{{ t('hero.hero') }}</button>
  </div>
  <div class="world-stage" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
    <Transition :name="reduced ? '' : dir > 0 ? 'world-next' : 'world-prev'" mode="out-in">
      <section :key="`${shown.world}-${hero ? 'h' : 'n'}`" class="world" :class="{ opening: opening === shown.world, heroic: hero }">
        <div v-if="shown.status === 'soon'" class="world-locked">{{ t('map.soon') }}</div>
        <template v-else-if="hero">
          <div v-if="!heroHere" class="world-locked">{{ t('hero.locked', { name: shown.boss?.name ?? '' }) }}</div>
          <div v-else class="map hero-map" :style="{ gridTemplateRows: `repeat(${shown.rows}, 86px)` }">
            <svg class="path" :viewBox="`0 0 ${COLS} ${shown.rows}`" preserveAspectRatio="none" aria-hidden="true">
              <polyline :points="shown.path" />
            </svg>
            <button
              v-for="n in shown.nodes" :key="n.index"
              class="node" :class="{ current: n.index === heroCurrent, done: crowned(n.index) }"
              :style="{ gridRow: n.row + 1, gridColumn: n.col + 1 }"
              :title="names[n.index]"
              @click="emit('hero', n.index)"
            >
              <span class="isle">{{ n.index + 1 }}</span>
              <span class="crown" :class="{ on: crowned(n.index) }" :aria-label="t('hero.crownAria', { yes: crowned(n.index) ? '✔' : '–' })">👑</span>
            </button>
          </div>
        </template>
        <div v-else-if="shown.status === 'locked'" class="world-locked">{{ t('map.locked', { n: shown.first }) }}</div>
        <div v-else class="map" :style="{ gridTemplateRows: `repeat(${shown.rows}, 86px)` }">
          <svg class="path" :viewBox="`0 0 ${COLS} ${shown.rows}`" preserveAspectRatio="none" aria-hidden="true">
            <polyline :points="shown.path" />
          </svg>
          <span v-if="ship && ship.world === shown.world" class="ship-marker" :class="{ still: reduced }" :style="{ left: ship.left, top: ship.top }" aria-hidden="true">⛵</span>
          <button
            v-for="n in shown.nodes" :key="n.index"
            class="node" :class="{ current: n.index === current, locked: n.index > unlocked, done: (stars[n.index] ?? 0) > 0 }"
            :style="{ gridRow: n.row + 1, gridColumn: n.col + 1 }"
            :disabled="n.index > unlocked"
            :title="names[n.index]"
            @click="emit('select', n.index)"
          >
            <span class="isle">{{ n.index > unlocked ? '🔒' : n.index + 1 }}</span>
            <span class="stars" :aria-label="t('stars.aria', { n: stars[n.index] ?? 0 })">
              <i v-for="s in 3" :key="s" :class="{ on: s <= (stars[n.index] ?? 0) }">★</i>
            </span>
          </button>
        </div>
        <button
          v-if="shown.boss && shown.status === 'open' && !hero" class="boss-node" :class="{ locked: !shown.boss.open, current: shown.boss.current, done: shown.boss.stars > 0 }"
          :disabled="!shown.boss.open" @click="emit('boss', shown.boss.world)"
        >
          <span class="boss-icon">{{ shown.boss.open ? shown.boss.icon : '🔒' }}</span>
          <span class="boss-text">
            <strong>{{ t('map.boss', { name: shown.boss.name }) }}</strong>
            <small v-if="!shown.boss.open">{{ t('map.bossLocked', { world: shown.name }) }}</small>
            <span v-else class="stars" :aria-label="t('stars.aria', { n: shown.boss.stars })">
              <i v-for="s in 3" :key="s" :class="{ on: s <= shown.boss.stars }">★</i>
            </span>
          </span>
        </button>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.world{margin:0 0 6px}
.world-nav{display:flex;align-items:center;gap:8px;margin:0 0 6px}
.world-nav .arrow{flex:none;width:44px;min-height:44px;padding:7px 0;font-size:calc(15px * var(--ts, 1))}
.world-title{flex:1;display:flex;flex-direction:column;align-items:center;min-width:0}
.world-title h3{margin:0;font-family:"Arial Black","Segoe UI Black",Arial,sans-serif;font-size:calc(16px * var(--ts, 1));color:#ffd45a;text-shadow:0 2px 0 #3b2414}
.total{font-weight:800;color:#ffe3a8;font-size:calc(13px * var(--ts, 1))}
.world-locked{padding:14px;border-radius:14px;background:#00000033;border:2px dashed #ffffff33;color:#cfe3ee;font-size:calc(13px * var(--ts, 1));text-align:center}
.map{position:relative;display:grid;grid-template-columns:repeat(4,1fr);padding:4px 0;border-radius:18px;background:radial-gradient(circle at 30% 20%,#2f8fd0,#1f6fb0);border:3px solid #3b2414;box-shadow:inset 0 0 0 2px #7cc4ef55}
.path{position:absolute;inset:4px 0;width:100%;height:calc(100% - 8px);pointer-events:none}
.path polyline{fill:none;stroke:#f3e3c5;stroke-width:4;stroke-dasharray:2 7;stroke-linecap:round;vector-effect:non-scaling-stroke;opacity:.85}
.node{position:relative;justify-self:center;align-self:start;margin-top:8px;display:flex;flex-direction:column;align-items:center;gap:3px;padding:0;background:none;border:0;box-shadow:none;cursor:pointer}
.node:active{transform:translateY(2px)}
.isle{display:grid;place-items:center;width:52px;height:46px;border-radius:50% 50% 46% 46%;background:radial-gradient(circle at 40% 35%,#86cc5b,#5fae45 60%,#3f7f2f);border:3px solid #3b2414;box-shadow:0 5px 0 #e6cf98,0 7px 0 #3b2414;font-family:"Arial Black","Segoe UI Black",Arial,sans-serif;font-size:18px;color:#fff;text-shadow:0 2px 0 #3b2414,0 0 3px #3b2414,0 0 1px #3b2414}
.node.current .isle{outline:3px solid #ffd45a;outline-offset:3px}
.node.locked{cursor:not-allowed}
.node.locked .isle{filter:grayscale(.8) brightness(.75);font-size:16px}
.stars{display:flex;gap:1px;font-style:normal;margin-top:4px}
.stars i{font-style:normal;font-size:13px;color:#00000055;text-shadow:0 1px 0 #ffffff22}
.stars i.on{color:#ffd45a;text-shadow:0 1px 0 #b86b12,0 0 1px #3b2414}
.node:disabled{opacity:1}
.boss-node{display:flex;align-items:center;gap:12px;width:100%;margin-top:8px;padding:8px 12px;text-align:left;border-radius:16px;background:linear-gradient(#6b2a1c,#3f1810);border:3px solid #3b2414;box-shadow:inset 0 2px 0 #b5543a,0 4px 0 #2a120a}
.boss-node.current{outline:3px solid #ffd45a;outline-offset:2px}
.boss-node.locked{filter:grayscale(.7) brightness(.8);cursor:not-allowed}
.boss-node:disabled{opacity:1}
.boss-icon{display:grid;place-items:center;width:46px;height:46px;flex:none;border-radius:50%;background:radial-gradient(circle at 40% 35%,#ff9d5c,#c2412b 70%);border:3px solid #3b2414;font-size:24px}
.boss-text{display:flex;flex-direction:column;gap:2px;color:#fff}
.boss-text strong{font-family:"Arial Black","Segoe UI Black",Arial,sans-serif;font-size:calc(14px * var(--ts, 1));color:#ffd45a;text-shadow:0 2px 0 #3b2414}
.boss-text small{color:#ffe3a8;font-size:calc(12px * var(--ts, 1))}
.boss-text .stars{margin-top:0}
.ship-marker{position:absolute;z-index:2;font-size:26px;line-height:1;pointer-events:none;filter:drop-shadow(0 2px 0 #3b2414);transition:left .8s cubic-bezier(.4,0,.2,1),top .8s cubic-bezier(.4,0,.2,1);animation:ship-bob 2.4s ease-in-out infinite}
.ship-marker.still{transition:none;animation:none}
@keyframes ship-bob{50%{transform:translateY(-3px) rotate(-4deg)}}
.world.opening .map{animation:world-open .9s cubic-bezier(.3,1.3,.5,1) both}
.world.opening .ship-marker{animation:ship-sail-in 1.4s cubic-bezier(.3,.9,.4,1) both}
.world-nav.opening h3{animation:world-glow 1.6s ease-out}
@keyframes world-open{from{transform:scale(.92);opacity:.2;box-shadow:inset 0 0 0 2px #7cc4ef55,0 0 0 0 #ffd45a00}60%{box-shadow:inset 0 0 0 2px #7cc4ef55,0 0 0 6px #ffd45a88}to{transform:none;opacity:1}}
@keyframes ship-sail-in{from{transform:translateX(-220px) rotate(6deg);opacity:0}30%{opacity:1}to{transform:none}}
@keyframes world-glow{0%,100%{text-shadow:0 2px 0 #3b2414}40%{text-shadow:0 2px 0 #3b2414,0 0 14px #ffd45a}}
@media (prefers-reduced-motion:reduce){.ship-marker,.world.opening .map,.world.opening .ship-marker,.world-nav.opening h3{animation:none;transition:none}}
.world-dots{display:flex;justify-content:center;gap:0;margin:-8px 0 2px}
/* 0.9: a 44 px tap target around the small dot */
.world-dots button{width:44px;height:44px;padding:0;border:0;border-radius:50%;background:transparent;box-shadow:none;display:grid;place-items:center}
.world-dots button:active{transform:none;box-shadow:none}
.world-dots button::before{content:'';width:11px;height:11px;border-radius:50%;background:#ffffff40;border:2px solid #3b2414;transition:transform .15s}
.world-dots button.locked::before{background:#00000044}
.world-dots button.here::before{background:#7cc4ef}
.world-dots button.on::before{background:#ffd45a;transform:scale(1.25)}
.world-stage{overflow:hidden;touch-action:pan-y}
.hero-switch{display:flex;justify-content:center;gap:0;margin:-4px auto 10px;width:max-content;border:3px solid #3b2414;border-radius:999px;overflow:hidden;background:#00000033}
.hero-switch button{min-height:44px;padding:5px 16px;border:0;border-radius:0;box-shadow:none;background:transparent;color:#ffe3a8;font-weight:800;font-size:calc(13px * var(--ts, 1))}
.hero-switch button.on{background:linear-gradient(#ffd45a,#e0a82e);color:#3b2414}
.hero-map{background:radial-gradient(circle at 30% 20%,#7a3b2e,#4a2018);box-shadow:inset 0 0 0 2px #ffd45a55}
.hero-map .isle{background:radial-gradient(circle at 40% 35%,#c9c3b8,#8d877c 60%,#5f5a52)}
.crown{font-size:16px;line-height:1;margin-top:3px;filter:grayscale(1) brightness(.45) drop-shadow(0 1px 0 #3b2414);opacity:.7}
.crown.on{filter:drop-shadow(0 1px 0 #3b2414);opacity:1}
.world-next-enter-active,.world-next-leave-active,.world-prev-enter-active,.world-prev-leave-active{transition:transform .22s ease,opacity .22s ease}
.world-next-enter-from,.world-prev-leave-to{transform:translateX(40%);opacity:0}
.world-next-leave-to,.world-prev-enter-from{transform:translateX(-40%);opacity:0}
@media (prefers-reduced-motion:reduce){.world-next-enter-active,.world-next-leave-active,.world-prev-enter-active,.world-prev-leave-active{transition:none}}
</style>
