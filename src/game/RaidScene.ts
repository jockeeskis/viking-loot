import Phaser from 'phaser'
import { levels, worlds, startGame, type Level, type LevelLootPlaced } from './levels'
import { mechanicsOf } from './intros'
import {
  createGame, selectViking, isAvailable, gateLeft, carriesNothing, mainSeats, SELECTABLE, TIDE_EVERY,
  type GameEvent, type GameState, type LootColor, type LossReason, type GameStatus, type Viking,
} from './engine'
import {
  COLORS, GOLD, INK, shade, cartoonText, drawColorMark, drawLoot, drawChibi, drawPortrait, drawHead,
  drawTree, drawRock, drawShip, drawPanel, drawTab, type LootKind,
} from './art'
import {
  preloadAssets, createAnims, ensureVikings, assetFor, teamAsset, hasSheet, hasLoot, hasShip, hasIsland, hasBoats, lootAsset, shipAsset,
  islandAsset, islandKey, boatsAsset, lootFrame, namedLootFrame, sheetKey, animKey, portraitKey, LOOT_KEY, SHIP_KEY, BOATS_KEY, ensureShip, ensureCosmetic, cosmeticKey, cosmeticSheet, ensureDecor, decorKey, shipKey, shipAnimKey, ensureBoss, bossKey, bossAsset, hasRaven, RAVEN_KEY, ravenAsset, type IslandStyle,
  type VikingAnim, type VikingAsset,
} from './assets'
import { createFxTextures, coinBurst, woodChips, dustPuff, rockBits, floatText, victory, iceShards, sparkle, explosion, wave, CAMERA_ZOOM } from './fx'
import { sfx } from './sfx'
import { starsFor } from './progress'
import { haptics } from './haptics'
import { t, say } from './i18n'
import { hint } from './solver'
import { lossExplanation, fatalMove, blockReason, findsNothing, whoOf, type Text, type Who } from './feedback'
import type { TutorialTarget } from './tutorial'
import { describeStart, describeMove, describeUndo, describeHint } from './a11y'

export type RaidUpdate = {
  busy: boolean // an animation is playing; undo and hints wait for it
  canUndo: boolean
  waits: number
  status: GameStatus
  lossReason: LossReason | null
  remaining: number
  queue: number
  waiting: number
  moves: number
}

// ---------- Layout (360×640 canvas) ----------
const ISLAND = { x: 8, y: 58, w: 344, h: 326 }
const ISLAND_CY = ISLAND.y + ISLAND.h / 2
const SHIP = { x: 186, y: 428 }
const BOARD = { x: SHIP.x, y: SHIP.y - 10 } // where vikings climb aboard
const PANEL_Y = 462
const WAIT_PANEL = { x: 6, w: 150 }
const QUEUE_PANEL = { x: 160, w: 194 }
const slotPos = (i: number) => ({ x: WAIT_PANEL.x + 30 + i * 45, y: PANEL_Y + 32 })
const SLOT_SCALE = 0.62
// The small colour ship (0.4) sails beside the longship; its seats are on its deck.
const BOAT = { x: 314, y: 436 }
const BOAT_W = 88
/** How many moves can wait while an earlier one animates (0.6). */
const MOVES_AHEAD = 3
const DECK_DECOR = { dx: 50, dy: 0, h: 50 } // an event's decoration on the longship's deck
const AHEAD_Y = 401 // the row of waiting moves, by the dock (clear of the seat warning below)
const SHIP_SHIFT = 28 // the longship makes room for the colour ship
const BOAT_SCALE = 0.48
const SCOUT_COLOR = 0x3e7d6a
const VALKYRIE_COLOR = 0x7fb6dc
/** 0.7: the draug, a pale undead viking (his own art comes in phase 4). */
const DRAUG_COLOR = 0x8a9a8c
/** 0.7: Danny Dingus, and the colours of his two swap pairs. */
const DANNY_COLOR = 0x8e5cc4
const GIANT_COLOR = 0x6f8196 // 0.8: the giant, grey as the mountain
const SWAP_COLORS = [0xb05cd9, 0x2fb8a6]
const TAP_SLOP = 24 // game pixels a finger may move and still count as a tap
const boatSeatPos = (i: number, seats: number) => ({ x: BOAT.x + (i - (seats - 1) / 2) * 28, y: BOAT.y - 10 })
const PREVIEW_MAX = 6
const CARD = { y: 584, w: 108, h: 100 }
const cardX = (i: number) => 62 + i * 118
const ROW_H = 80 // vertical distance between loot rows
// Bosses (0.5): a small figure right of the title, and big over the island when the raid starts or ends.
const BOSS_HOME = { x: 332, y: 30, size: 62 }
const BOSS_BIG = { x: 180, y: 220, size: 220 }
// Display scales for the rendered sprites (frame sizes come from the manifest).
// On-screen widths in logical px; the scale follows from the rendered frame size.
const VIKING_W = 92
const LOOT_W = 81
const SHIP_W = 210

// Houses are introduced later (ui-settings.md §5), so only levels that set `kind: 'house'` get them.
const KINDS: LootKind[] = ['barrel', 'chest']
function kindFor(id: string): LootKind {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return KINDS[h % KINDS.length]
}

type Sprite = Phaser.GameObjects.Container

/** Which island a level is played on: by its world, or for generated raids by the newest mechanics it uses. */
function islandStyleOf(data: Level): IslandStyle {
  // A hero level (0.8) is a copy of its level with fewer seats; it shares the loot, so it gets the same island.
  const index = levels.findIndex(l => l === data || l.loot === data.loot)
  if (index >= 0) {
    if (index >= (worlds[7]?.first ?? Infinity)) return 'mine'
    if (index >= (worlds[6]?.first ?? Infinity)) return 'mountain'
    if (index >= (worlds[5]?.first ?? Infinity)) return 'mist'
    if (index >= (worlds[4]?.first ?? Infinity)) return 'gold'
    return index >= (worlds[3]?.first ?? Infinity) ? 'lava' : index >= (worlds[2]?.first ?? Infinity) ? 'snow' : 'grass'
  }
  const m = mechanicsOf(data)
  if (m.some(x => x === 'dwarf' || x === 'cart' || x === 'cavein')) return 'mine'
  if (m.some(x => x === 'heavy' || x === 'avalanche' || x === 'giant')) return 'mountain'
  if (m.some(x => x === 'wisp' || x === 'chain' || x === 'draug')) return 'mist'
  if (m.some(x => x === 'gold' || x === 'gate' || x === 'valkyrie')) return 'gold'
  if (m.some(x => x === 'keg' || x === 'tide' || x === 'cage' || x === 'raven')) return 'lava'
  return m.some(x => x === 'key' || x === 'ice' || x === 'ships' || x === 'scout') ? 'snow' : 'grass'
}

/** The colour a viking is drawn in. A wild viking without a colour yet uses Freja's look plus a rainbow ring. */
const lookOf = (v: Viking): LootColor => v.color ?? 'yellow'

export class RaidScene extends Phaser.Scene {
  private state!: GameState
  private level = 0 // campaign index, only used before create() has run
  private levelData!: Level
  private titleText = ''
  private pending?: { data: Level; title: string; boss?: string } // a level asked for before the assets were loaded
  // Boss raids (0.5): the boss in the sea at the top right and a bar for how much of its hoard is left.
  private bossId?: string
  private bossSprite?: Phaser.GameObjects.Sprite | Phaser.GameObjects.Text
  private bossBar?: Phaser.GameObjects.Graphics
  private bossLeft = 0
  private bossTotal = 0
  private entrance: 'none' | 'waiting' | 'wanted' = 'none' // the boss's entrance waits for the story card
  private busy = false
  // Moves chosen while an earlier move still animates (0.6). The engine applies each at once; the scene
  // replays them in order. `this.state` is always the newest state, and the cards always show it.
  private ahead: { before: GameState; after: GameState; viking: Viking }[] = []
  private aheadChips?: Phaser.GameObjects.Container // the waiting moves, shown as numbered heads by the dock
  private generation = 0
  private lootSprites = new Map<string, Sprite>()
  private actors = new Map<string, Sprite>() // vikings out on the island or seated on the ship
  private cards: Sprite[] = []
  private preview: Phaser.GameObjects.GameObject[] = []
  private slotsGfx?: Phaser.GameObjects.Graphics
  private waitTab?: Phaser.GameObjects.Graphics
  private warning?: Phaser.GameObjects.Text
  private title?: Phaser.GameObjects.Text
  private lootOffsetY = 0
  private lootScale = 1
  private chainGfx?: Phaser.GameObjects.Graphics
  private ready = false
  // The state before the latest move. Only one step can be undone; then a new move is needed first.
  private history: GameState[] = []
  // 0.6: every state before a move this attempt (undo pops it too), to find where the raid was lost.
  private trail: { state: GameState; id: string }[] = []
  private reduced = false // less motion: no shaking, no endless bobbing, less confetti
  private saver = false // battery saver: fewer particles (the frame rate is set by the app)
  private tip?: Phaser.GameObjects.Text // the explanation shown when an item is tapped
  private pointTarget: TutorialTarget = null
  private pointer?: Phaser.GameObjects.Text
  private hintGfx?: Phaser.GameObjects.Graphics
  private onUpdate?: (u: RaidUpdate) => void
  private onSay?: (text: string) => void // 0.9: what the screen reader hears
  private islandImg?: Phaser.GameObjects.Image
  private boat?: Phaser.GameObjects.GameObject
  private longship?: Phaser.GameObjects.Sprite
  private shipId = 'ormen'
  // 0.6: sail and shield overlays drawn on top of the longship, frame by frame
  private overlays: Partial<Record<'sail' | 'shields', Phaser.GameObjects.Sprite>> = {}
  // 0.6 fas 5: an event's look – a decoration on a free corner of the island, the island style and mist
  private eventLook: { decor: string; island: IslandStyle; mist: boolean } | null = null
  private eventDecor: Phaser.GameObjects.GameObject[] = []
  private deckDecor?: Phaser.GameObjects.Image
  private looks: Record<'sail' | 'shields', string | null> = { sail: null, shields: null }
  private queueLabel?: Phaser.GameObjects.Text
  private seatsLabel?: Phaser.GameObjects.Text
  private colorMarks = false // colour-blind mode: symbols on everything whose colour matters
  private decor: Phaser.GameObjects.GameObject[] = [] // per-level marks on the island (tide water)
  private tideText?: Phaser.GameObjects.Text // moves until the tide turns
  private ravenText?: Phaser.GameObjects.Text // moves until the raven comes
  private snowText?: Phaser.GameObjects.Text // 0.8: moves until the next avalanche
  private cartText?: Phaser.GameObjects.Text // 0.9: moves until the mine cart rolls
  private rails?: Phaser.GameObjects.Graphics // 0.9: the mine cart's rails under its pile

  constructor() { super('Raid') }

  preload() { preloadAssets(this) }

  create() {
    // The game canvas is 720x1280; zoom 2 keeps all coordinates in the 360x640 layout but renders sharper.
    this.cameras.main.setZoom(CAMERA_ZOOM).centerOn(180, 320)
    createAnims(this)
    createFxTextures(this)
    this.drawEnvironment()
    this.ready = true
    if (this.shipId !== 'ormen') this.setShip(this.shipId)
    this.setLooks(this.looks.sail, this.looks.shields)
    if (this.pending) { const p = this.pending; this.pending = undefined; this.play(p.data, p.title, p.boss) } else this.reset(this.level)
  }

  setUpdate(fn: (u: RaidUpdate) => void) { this.onUpdate = fn }
  /** 0.9: every start, move, undo and hint is also told in words (for the live region). */
  setSay(fn: (text: string) => void) { this.onSay = fn }

  /** 0.9: the keys 1–3 choose among the three front vikings, like a tap on the card. */
  pickFront(index: number) {
    const v = this.ready && index < SELECTABLE ? this.state.queue[index] : undefined
    if (v) this.choose(v.id)
  }

  /** Less motion and the battery saver (0.6). Redraws a resting board so endless bobbing starts or stops. */
  setMotion(reduced: boolean, saver: boolean) {
    const changed = reduced !== this.reduced
    this.reduced = reduced
    this.saver = saver
    if (changed && this.ready && this.levelData && !this.busy) this.rebuild(this.state)
  }

  /** Why the raid was lost (null while playing or after a win). */
  explainLoss(): Text | null { return this.ready && this.state ? lossExplanation(this.state) : null }

  /**
   * The move after which the raid could no longer be won: its number (from 1), who was sent and
   * whether it was the latest move (then Undo takes exactly it back). Null when there is none.
   */
  whereWrong(): { move: number; who: Who; last: boolean } | null {
    if (!this.ready || this.state.status !== 'lost') return null
    const i = fatalMove([...this.trail.map(x => x.state), this.state])
    if (i === null) return null
    const step = this.trail[i]
    const v = step.state.queue.find(x => x.id === step.id)
    return v ? { move: i + 1, who: whoOf(v), last: i === this.trail.length - 1 } : null
  }

  /** The guided first raid points at a card (the move the hint would make) or at the ship's seats. */
  pointAt(target: TutorialTarget) {
    this.pointTarget = target
    this.drawPointer()
  }

  private drawPointer() {
    this.pointer?.destroy(); this.pointer = undefined
    if (!this.ready || !this.pointTarget || this.busy || this.state.status !== 'playing') return
    let x = slotPos(1).x, y = PANEL_Y - 18
    if (this.pointTarget === 'card') {
      const id = hint(this.state)
      const index = Math.max(0, this.state.queue.findIndex(v => v.id === id))
      if (!this.cards[index]) return
      x = this.cards[index].x; y = CARD.y - CARD.h / 2 - 22
    }
    const p = this.add.text(x, y, '👇', { fontSize: '34px', resolution: 2 }).setOrigin(0.5).setDepth(60)
    if (!this.reduced) this.tweens.add({ targets: p, y: y + 10, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
    this.pointer = p
  }

  private shake() {
    if (this.reduced) return
    this.cameras.main.shake(260, 0.012)
  }

  /** Tapping an item says what keeps it (ice, lock, something in front) or who can take it. */
  private explainItem(id: string) {
    if (this.busy || this.state.status !== 'playing') return
    const why = blockReason(this.state, id)
    const sprite = this.lootSprites.get(id)
    if (!why || !sprite) return
    this.tip?.destroy()
    const y = Math.max(70, sprite.y - 48)
    const tip = this.add.text(Phaser.Math.Clamp(sprite.x, 110, 250), y, say(why), {
      ...cartoonText(12), backgroundColor: '#2a190cee', padding: { x: 8, y: 6 }, align: 'center', wordWrap: { width: 200 },
    }).setOrigin(0.5, 1).setDepth(55)
    this.tip = tip
    this.tweens.add({ targets: tip, alpha: 0, delay: 2200, duration: 300, onComplete: () => { tip.destroy(); if (this.tip === tip) this.tip = undefined } })
    sfx.click()
  }

  /** Where the items of a tide pile stand: the remaining items fill the pile's back slots in tide order. */
  private placeTidePile(state: GameState, pile: number, animate: boolean) {
    const slots = this.levelData.loot.filter(l => l.tidePile === pile).map(l => l.at)
    state.tides[pile].forEach((id, k) => {
      const sprite = this.lootSprites.get(id)
      if (!sprite || !slots[k]) return
      const { x, y } = this.lootPos(slots[k])
      sprite.setDepth(2 + slots[k][1] * 0.01)
      if (animate) this.tweens.add({ targets: sprite, x, y, duration: 360, ease: 'Sine.easeInOut' })
      else sprite.setPosition(x, y)
    })
  }

  /** Redraw texts after a language change (the title comes from the app). */
  relabel(title: string) {
    this.titleText = title
    this.title?.setText(title)
    this.queueLabel?.setText(t('scene.queue'))
    this.seatsLabel?.setText(t('scene.seats'))
    if (this.ready && this.state && !this.busy) this.layout(false)
  }

  /** Colour-blind mode on or off; the board is redrawn without animation. */
  setColorMarks(on: boolean) {
    if (on === this.colorMarks) return
    this.colorMarks = on
    if (this.ready && this.state && !this.busy) this.rebuild(this.state)
  }

  /** A colour symbol (▲ ● ■) when colour-blind mode is on, otherwise nothing. */
  private mark(color: LootColor | null | undefined, x: number, y: number, r: number): Phaser.GameObjects.Graphics[] {
    if (!this.colorMarks || !color) return []
    const g = this.add.graphics().setName('mark')
    drawColorMark(g, color, x, y, r)
    return [g]
  }

  /** Sail with another longship style (Skeppsvarvet). Loaded the first time it is chosen. */
  setShip(id: string) {
    this.shipId = id
    if (!this.ready || !this.longship) return
    ensureShip(this, id, () => {
      if (this.shipId !== id || !this.longship) return
      this.longship.setTexture(shipKey(id), 0).play(shipAnimKey(id))
    })
  }

  /** Sail and shield row from Skeppsvarvet (0.6); null keeps the ship's own. Loaded on first use. */
  setLooks(sail: string | null, shields: string | null) {
    this.looks = { sail, shields }
    if (!this.ready || !this.longship) return
    for (const slot of ['sail', 'shields'] as const) {
      const id = this.looks[slot], ov = this.overlays[slot]
      if (!ov) continue
      if (!id || !cosmeticSheet(id)) { ov.setVisible(false); continue }
      ensureCosmetic(this, id, () => {
        if (this.looks[slot] !== id || !this.longship) return
        ov.setTexture(cosmeticKey(id)).setVisible(true)
        this.syncOverlays()
      })
    }
  }

  /** Keep the overlays on the longship's frame and place. */
  private syncOverlays() {
    const ship = this.longship
    if (!ship) return
    this.deckDecor?.setPosition(ship.x + DECK_DECOR.dx, ship.y + DECK_DECOR.dy)
    for (const ov of Object.values(this.overlays)) {
      if (!ov?.visible) continue
      ov.setPosition(ship.x, ship.y)
      ov.setFrame(ship.frame.name)
    }
  }

  /** The look of the event being played (null outside events). Takes effect with the next play(). */
  setEventLook(look: { decor: string; island: IslandStyle; mist: boolean } | null) { this.eventLook = look }

  /**
   * The event's decoration stands on the longship's deck, between the mast and the dragon (the island is
   * full of loot), and follows the ship; Alvablot also gets a drifting mist over the island.
   */
  private drawEventDecor() {
    this.eventDecor.forEach(o => o.destroy()); this.eventDecor = []; this.deckDecor = undefined
    const look = this.eventLook
    // 0.7: Niflheim lies in mist, outside the events too.
    if (!look) {
      if (this.levelData && islandStyleOf(this.levelData) === 'mist') this.drawMist()
      return
    }
    const gen = this.generation
    ensureDecor(this, look.decor, () => {
      if (gen !== this.generation || this.eventLook !== look) return
      const img = this.add.image(0, 0, decorKey(look.decor)).setOrigin(0.5, 0.86).setDepth(1.7)
      img.setScale(DECK_DECOR.h / img.height)
      this.eventDecor.push(img)
      this.deckDecor = img
      this.syncOverlays()
    })
    if (look.mist) this.drawMist()
  }

  /** A thin drifting haze over the loot (Alvablot and Niflheim). */
  private drawMist() {
    for (let i = 0; i < 4; i++) {
      const y = 120 + i * 70
      const g = this.add.ellipse(60 + ((i * 97) % 240), y, 280, 64, 0xc9d2e6, 0.26).setDepth(2.9)
      this.eventDecor.push(g)
      if (!this.reduced) this.tweens.add({ targets: g, x: g.x + 70, duration: 5200 + i * 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
    }
  }

  /** Start a campaign level by index. */
  reset(index: number) {
    const i = Phaser.Math.Clamp(index, 0, levels.length - 1)
    this.level = i
    this.play(levels[i], `${i + 1}. ${levels[i].name}`)
  }

  /** Start any level: a campaign level, Dagens räd or a round of the endless raid. */
  play(data: Level, title: string, boss?: string) {
    // Before create() has run (assets still loading) just remember the level; create() will draw it.
    if (!this.ready) { this.pending = { data, title, boss }; return }
    // 0.7: a short fade between raids (not the very first, and not with less motion)
    if (this.levelData && !this.reduced) this.cameras.main.fadeIn(240, 6, 26, 37)
    this.levelData = data
    this.bossId = boss
    this.titleText = title
    this.history = []
    this.trail = []
    this.title?.setText(title)
    // Isriket is a winter island and Muspelheim a volcano – and so are generated raids that use their mechanics.
    if (this.islandImg && hasIsland(this)) this.islandImg.setTexture(islandKey(this.eventLook?.island ?? islandStyleOf(data)))
    const state = startGame(data)
    this.rebuild(state)
    this.onSay?.(describeStart(state, title))
    // Harald, Ylva and Sigrid are downloaded the first time a level needs them; refresh the cards when they arrive.
    const special = state.queue.filter(v => v.kind !== 'normal').map(assetFor).filter((a): a is VikingAsset => !!a)
    if (special.some(a => !hasSheet(this, a))) ensureVikings(this, special, () => { if (this.levelData === data && !this.busy) this.layout(false) })
  }

  /** Play the current level again from the start. */
  restart() {
    if (this.ready && this.levelData) { this.play(this.levelData, this.titleText, this.bossId); this.bossEntrance() }
  }

  /** Draw any state of the current level from scratch, without animation (restart and undo). */
  private rebuild(state: GameState) {
    this.generation++
    this.tweens.killAll()
    this.time.removeAllEvents()
    this.cameras.main.setZoom(CAMERA_ZOOM) // never carry a half-finished victory punch into the next level
    this.busy = false
    this.ahead = []
    this.drawAhead()
    this.state = state
    this.lootSprites.forEach(s => s.destroy()); this.lootSprites.clear()
    this.actors.forEach(s => s.destroy()); this.actors.clear()
    this.decor.forEach(d => d.destroy()); this.decor = []
    this.tip?.destroy(); this.tip = undefined
    this.drawLootSprites()
    this.drawEventDecor()
    this.drawBoat()
    this.layout(false)
    this.placeBoss(state)
    this.notify()
  }

  // ---------- Bosses (0.5) ----------

  /** Put the boss (if any) in the sea at the top right, bobbing, with its hoard bar under the title. */
  private placeBoss(state: GameState) {
    this.bossSprite?.destroy(); this.bossSprite = undefined
    this.bossBar?.destroy(); this.bossBar = undefined
    const id = this.bossId
    // The raven's countdown moves to the left side so the boss has the corner.
    this.ravenText?.setPosition(id ? 38 : 322, id && state.tides.length ? 54 : 26)
    if (!id) return
    this.bossTotal = state.loot.filter(l => l.kind === 'loot').length
    this.bossLeft = state.loot.filter(l => l.kind === 'loot' && !l.collected).length
    this.bossBar = this.add.graphics().setDepth(41)
    this.drawBossBar()
    const fresh = state.moves === 0
    const gen = this.generation
    const show = () => {
      if (this.bossId !== id || this.bossSprite || gen !== this.generation) return
      const a = bossAsset(id)
      const key = bossKey(id)
      const sprite = a && this.textures.exists(key)
        ? this.add.sprite(BOSS_HOME.x, BOSS_HOME.y, key).play(`${key}-idle`)
        : this.add.text(BOSS_HOME.x, BOSS_HOME.y, '👹', { fontSize: '52px' }).setOrigin(0.5)
      const base = a ? 1 / a.frameWidth : 1 / 60
      sprite.setData('small', BOSS_HOME.size * base).setData('big', BOSS_BIG.size * base)
      sprite.setDepth(41).setScale(BOSS_HOME.size * base)
      this.bossSprite = sprite
      if (!fresh) { this.bobBoss(); return }
      sprite.setAlpha(0)
      if (this.entrance === 'wanted') { this.entrance = 'none'; void this.bossIntro(sprite) }
    }
    this.entrance = fresh ? 'waiting' : 'none'
    ensureBoss(this, id, show)
  }

  /** Let the boss make its entrance (the app calls this once any story card is closed). */
  bossEntrance() {
    if (this.entrance === 'none') return
    if (this.bossSprite) { this.entrance = 'none'; void this.bossIntro(this.bossSprite) } else this.entrance = 'wanted'
  }

  /** The boss rises big over the island with a roar, then shrinks to its corner by the title. */
  private async bossIntro(b: Phaser.GameObjects.Sprite | Phaser.GameObjects.Text) {
    const gen = this.generation
    b.setDepth(45).setPosition(BOSS_BIG.x, BOSS_BIG.y + 50).setScale(b.getData('big')).setAlpha(0)
    sfx.bossRoar()
    await this.tween({ targets: b, y: BOSS_BIG.y, alpha: 1, duration: 550, ease: 'Back.easeOut' })
    await this.tween({ targets: b, scale: b.getData('big') * 1.08, duration: 220, yoyo: true, ease: 'Sine.easeInOut' })
    await this.delay(350)
    if (gen !== this.generation) return
    await this.tween({ targets: b, x: BOSS_HOME.x, y: BOSS_HOME.y, scale: b.getData('small'), duration: 480, ease: 'Sine.easeInOut' })
    if (gen !== this.generation) return
    b.setDepth(41)
    this.bobBoss()
  }

  private bobBoss() {
    if (!this.bossSprite || this.reduced) return
    this.tweens.add({ targets: this.bossSprite, y: BOSS_HOME.y + 2, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
  }

  private drawBossBar() {
    const g = this.bossBar
    if (!g) return
    const x = 120, y = 46, w = 120, h = 9
    const share = this.bossTotal ? this.bossLeft / this.bossTotal : 0
    g.clear()
    g.fillStyle(0x2a190c, 0.9); g.fillRoundedRect(x - 2, y - 2, w + 4, h + 4, 6)
    if (share > 0) { g.fillStyle(0xe0392b); g.fillRoundedRect(x, y, Math.max(h, w * share), h, 4) }
    g.lineStyle(2, 0xffd45a, 0.9); g.strokeRoundedRect(x - 2, y - 2, w + 4, h + 4, 6)
  }

  /** A piece of the boss's hoard is taken: the bar shrinks and the boss flinches. */
  private bossHit() {
    if (!this.bossId) return
    this.bossLeft = Math.max(0, this.bossLeft - 1)
    this.drawBossBar()
    const b = this.bossSprite
    if (!b) return
    sfx.bossHit()
    if (b instanceof Phaser.GameObjects.Sprite) { b.setTint(0xff8a80); this.time.delayedCall(140, () => b.clearTint()) }
    this.tweens.add({ targets: b, angle: { from: -6, to: 6 }, duration: 70, yoyo: true, repeat: 1, onComplete: () => b.setAngle(0) })
  }

  /** The end of a boss raid: the boss sinks (won) or rises up and roars (lost). */
  private async bossEnd(won: boolean) {
    const b = this.bossSprite
    if (!this.bossId || !b) return
    this.tweens.killTweensOf(b)
    b.setDepth(45).setAngle(0)
    await this.tween({ targets: b, x: BOSS_BIG.x, y: BOSS_BIG.y, scale: b.getData('big'), duration: 420, ease: 'Sine.easeOut' })
    if (won) {
      // Beaten: it sinks into the sea.
      sfx.bossDefeat()
      wave(this, b.x, b.y + 20, b.y + 90)
      await this.tween({ targets: b, y: b.y + 90, alpha: 0, angle: 10, duration: 1000, ease: 'Sine.easeIn' })
    } else {
      // The raid is lost: it laughs and roars, and stays.
      sfx.bossRoar()
      await this.tween({ targets: b, scale: b.getData('big') * 1.15, duration: 260, yoyo: true, repeat: 1, ease: 'Sine.easeOut' })
    }
  }

  /** Take back the latest move (one step only). Allowed after a loss too, but not while a move is animating. */
  undo() {
    if (!this.ready || this.busy || !this.history.length || this.state.status === 'won') return
    this.trail.pop()
    this.rebuild(this.history.pop()!)
    this.onSay?.(describeUndo(this.state))
  }

  /**
   * Point at a move that can still win (fewest waits first). Returns false when the raid is
   * already lost or cannot be won any more.
   */
  showHint(): boolean {
    if (!this.ready || this.busy || this.state.status !== 'playing') return false
    const id = hint(this.state)
    if (!id) return false
    this.onSay?.(describeHint(this.state, id))
    const index = this.state.queue.findIndex(v => v.id === id)
    const card = this.cards[index]
    if (!card) return false
    this.clearHint()
    const g = this.add.graphics().setDepth(21)
    g.lineStyle(4, GOLD); g.strokeRoundedRect(card.x - CARD.w / 2 - 4, CARD.y - CARD.h / 2 - 4, CARD.w + 8, CARD.h + 8, 18)
    this.hintGfx = g
    this.tweens.add({ targets: g, alpha: { from: 1, to: 0.35 }, duration: 420, yoyo: true, repeat: -1 })
    this.tweens.add({ targets: card, y: CARD.y - 8, duration: 160, yoyo: true, repeat: 2, ease: 'Sine.easeOut' })
    sfx.reveal()
    return true
  }

  private clearHint() { this.hintGfx?.destroy(); this.hintGfx = undefined }

  // ---------- Scenery ----------

  private drawEnvironment() {
    const g = this.add.graphics()
    // sea
    g.fillStyle(0x1f6fb0); g.fillRect(0, 0, 360, 640)
    g.fillStyle(0x2f8fd0); g.fillRect(0, 40, 360, 420)
    g.lineStyle(2, 0x7cc4ef, 0.5)
    for (let i = 0; i < 14; i++) {
      const x = (i * 83) % 360, y = 392 + (i * 29) % 60
      g.beginPath(); g.arc(x, y, 7, Math.PI * 1.15, Math.PI * 1.85); g.strokePath()
    }
    // foam around the island
    g.fillStyle(0xbfe6f7, 0.35); g.fillRoundedRect(ISLAND.x - 6, ISLAND.y + 2, ISLAND.w + 12, ISLAND.h + 14, 36)
    if (hasIsland(this)) {
      // rendered 3D island (trees, rocks and cobbles included)
      const is = islandAsset()!
      this.islandImg = this.add.image(is.x, is.y, islandKey()).setOrigin(0, 0).setDisplaySize(is.width, is.height)
    } else this.drawIsland(g)
    if (hasShip(this)) {
      const sh = shipAsset()!
      this.longship = this.add.sprite(SHIP.x, SHIP.y - 2, SHIP_KEY).setOrigin(sh.originX, sh.originY).setScale(SHIP_W / sh.frameWidth).play('ship-bob')
      for (const slot of ['sail', 'shields'] as const) {
        this.overlays[slot] = this.add.sprite(SHIP.x, SHIP.y - 2, SHIP_KEY).setOrigin(sh.originX, sh.originY)
          .setScale(SHIP_W / sh.frameWidth).setVisible(false)
      }
      this.longship.on(Phaser.Animations.Events.ANIMATION_UPDATE, () => this.syncOverlays())
    } else drawShip(this.add.graphics(), SHIP.x, SHIP.y)
    this.drawHud()
  }

  /** Code-drawn island, used when the rendered image is missing. */
  private drawIsland(g: Phaser.GameObjects.Graphics) {
    // island: rocky rim, sand, grass, cobbles
    const { x, y, w, h } = ISLAND
    g.fillStyle(0x7d8086); g.fillRoundedRect(x, y + 6, w, h, 30)
    g.fillStyle(0xe6cf98); g.fillRoundedRect(x, y, w, h - 4, 30)
    g.fillStyle(0x5fae45); g.fillRoundedRect(x + 8, y + 6, w - 16, h - 22, 24)
    g.fillStyle(0x76c04f); g.fillRoundedRect(x + 14, y + 10, w - 28, h - 34, 20)
    g.fillStyle(0x86cc5b, 0.7)
    for (const [px, py, pw, ph] of [[70, 110, 70, 26], [260, 150, 80, 30], [120, 330, 90, 24], [300, 300, 50, 22]]) g.fillEllipse(px, py, pw, ph)
    g.fillStyle(0xcfc6b3, 0.55)
    for (let r = 0; r < 7; r++) for (let c = 0; c < 9; c++) if ((r * 7 + c * 3) % 4 !== 0) g.fillEllipse(48 + c * 33 + (r % 2) * 15, 92 + r * 42, 22, 12)
    // decorations along the edges
    drawTree(g, 26, 120, 0.8); drawTree(g, 334, 104, 0.9); drawTree(g, 30, 300, 0.75); drawTree(g, 336, 260, 0.8)
    drawRock(g, 22, 210, 0.8); drawRock(g, 340, 350, 0.9); drawRock(g, 300, 76, 0.7); drawRock(g, 60, 368, 0.8)
  }

  private drawHud() {
    // HUD sign
    const s = this.add.graphics()
    s.fillStyle(0x000000, 0.25); s.fillRoundedRect(72, 10, 220, 40, 12)
    s.fillStyle(0x5b3a20); s.fillRoundedRect(70, 6, 220, 40, 12)
    s.fillStyle(0x8a5a33); s.fillRoundedRect(75, 10, 210, 32, 9)
    s.fillStyle(0xc9925a); s.fillCircle(84, 26, 3); s.fillCircle(276, 26, 3)
    this.title = this.add.text(180, 26, '', cartoonText(18)).setOrigin(0.5)
    // bottom panels
    const p = this.add.graphics()
    p.fillStyle(0x3f2613); p.fillRect(0, PANEL_Y - 10, 360, 200)
    p.fillStyle(0x4f311a); for (let yy = PANEL_Y - 4; yy < 640; yy += 20) p.fillRect(0, yy, 360, 16)
    drawPanel(p, WAIT_PANEL.x, PANEL_Y, WAIT_PANEL.w, 62)
    drawPanel(p, QUEUE_PANEL.x, PANEL_Y, QUEUE_PANEL.w, 62)
    drawTab(p, QUEUE_PANEL.x + QUEUE_PANEL.w / 2, PANEL_Y - 10, 100)
    this.queueLabel = this.add.text(QUEUE_PANEL.x + QUEUE_PANEL.w / 2, PANEL_Y - 1, t('scene.queue'), cartoonText(10)).setOrigin(0.5)
    this.waitTab = this.add.graphics()
    this.seatsLabel = this.add.text(WAIT_PANEL.x + WAIT_PANEL.w / 2, PANEL_Y - 1, t('scene.seats'), cartoonText(10)).setOrigin(0.5).setDepth(1)
    this.slotsGfx = this.add.graphics().setDepth(2)
    this.warning = this.add.text(180, 436, '', { ...cartoonText(11), padding: { x: 8, y: 3 } }).setOrigin(0.5).setDepth(40)
    // Countdowns for the tide (left of the title) and the raven (right of it), shown only when the level has them.
    const badge = { ...cartoonText(12), padding: { x: 6, y: 2 } }
    this.tideText = this.add.text(38, 26, '', { ...badge, backgroundColor: '#1f6fb0ee' }).setOrigin(0.5).setDepth(41).setVisible(false)
    this.ravenText = this.add.text(322, 26, '', { ...badge, backgroundColor: '#2b2f38ee' }).setOrigin(0.5).setDepth(41).setVisible(false)
    this.snowText = this.add.text(38, 26, '', { ...badge, backgroundColor: '#5f7f9cee' }).setOrigin(0.5).setDepth(41).setVisible(false)
    this.cartText = this.add.text(322, 26, '', { ...badge, backgroundColor: '#6b4a2aee' }).setOrigin(0.5).setDepth(41).setVisible(false)
  }

  private drawSlots(waiting: Viking[] = this.state.waiting) {
    // Only the main ship can sink the raid: one seated viking is a caution, the second-to-last seat the danger zone.
    const slots = this.state.ships[0].slots
    const used = waiting.filter(v => v.ship === 0).length
    const risk = used >= slots - 1 ? 0xe0392b : used >= 1 ? 0xe8a21b : null
    const g = this.slotsGfx!
    g.clear()
    for (let i = 0; i < slots; i++) {
      const { x, y } = slotPos(i)
      g.fillStyle(0x2a190c); g.fillCircle(x, y, 19)
      g.lineStyle(3, i < used && risk ? risk : 0xc9925a, i < used ? 1 : 0.7); g.strokeCircle(x, y, 19)
    }
    // Seats on the colour ship: safe, so they are drawn in its colour and never turn red.
    const boat = this.state.ships[1]
    if (boat?.color) {
      const onBoat = waiting.filter(v => v.ship === 1).length
      for (let i = 0; i < boat.slots; i++) {
        const { x, y } = boatSeatPos(i, boat.slots)
        g.fillStyle(0x2a190c, 0.55); g.fillEllipse(x, y + 10, 20, 8)
        g.lineStyle(2.5, COLORS[boat.color], i < onBoat ? 1 : 0.8); g.strokeEllipse(x, y + 10, 20, 8)
      }
    }
    const tab = this.waitTab!
    tab.clear(); drawTab(tab, WAIT_PANEL.x + WAIT_PANEL.w / 2, PANEL_Y - 10, 104, risk ?? 0x8a5a33)
    const w = this.warning!
    if (used >= slots) w.setText(t('scene.full')).setBackgroundColor('#a3261bee')
    else if (used === slots - 1) w.setText(t('scene.last')).setBackgroundColor('#a3261bee')
    else if (used >= 1) w.setText(t('scene.one')).setBackgroundColor('#9a6a10ee')
    else w.setText('').setBackgroundColor('#00000000')
  }

  /** Where a seated viking sits: on the longship panel or on the colour ship's deck. */
  private seatFor(waiting: Viking[], id: string): { x: number; y: number; s: number } | null {
    const v = waiting.find(w => w.id === id)
    if (!v) return null
    const index = waiting.filter(w => w.ship === v.ship).indexOf(v)
    return this.seatPos(v.ship, index)
  }
  private seatPos(ship: number, index: number) {
    if (ship === 0) return { ...slotPos(index), s: SLOT_SCALE }
    return { ...boatSeatPos(index, this.state.ships[ship].slots), s: BOAT_SCALE }
  }

  /** The colour ship (only on levels that have one). */
  private drawBoat() {
    this.boat?.destroy(); this.boat = undefined
    const color = this.state.ships[1]?.color
    this.longship?.setX(color ? SHIP.x - SHIP_SHIFT : SHIP.x)
    this.syncOverlays()
    if (!color) return
    let boat: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics | Phaser.GameObjects.Container
    if (hasBoats(this)) {
      const a = boatsAsset()!
      boat = this.add.image(BOAT.x, BOAT.y, BOATS_KEY, a.frames[color]).setOrigin(a.originX, a.originY).setScale(BOAT_W / a.frameWidth)
    } else {
      const g = this.add.graphics()
      g.fillStyle(0x8c624a); g.fillEllipse(0, 0, 64, 18)
      g.fillStyle(COLORS[color]); g.fillRect(-14, -36, 28, 22)
      g.lineStyle(3, 0x5b3a20); g.lineBetween(0, -40, 0, -4)
      boat = g.setPosition(BOAT.x, BOAT.y)
    }
    boat.setDepth(1)
    const marks = this.mark(color, 0, 0, 8)
    if (marks.length) boat = this.add.container(BOAT.x, BOAT.y, [boat.setPosition(0, 0), ...marks]).setDepth(1)
    if (!this.reduced) this.tweens.add({ targets: boat, y: BOAT.y + 2, angle: 1.5, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
    this.boat = boat
  }

  // ---------- Loot ----------

  private lootPos(at: [number, number]) { return { x: 54 + at[0] * 84, y: 112 + at[1] * ROW_H + this.lootOffsetY } }
  /** Where an item stands now: its place in the level, or (0.8) just in front of the item the giant put it before. */
  private itemPos(id: string, state: GameState, depth = 0): { x: number; y: number } {
    const item = state.loot.find(l => l.id === id)
    if (item?.onto && depth < 20) { const p = this.itemPos(item.onto, state, depth + 1); return { x: p.x, y: p.y + ROW_H * 0.55 } }
    const at = this.levelData.loot.find(l => l.id === id)?.at ?? [1.5, 1.5]
    return this.lootPos(at)
  }
  /** How many giant moves deep an item stands in front of its original place (draws it in front). */
  private ontoDepth(id: string, state: GameState): number {
    let n = 0
    for (let item = state.loot.find(l => l.id === id); item?.onto && n < 20; item = state.loot.find(l => l.id === item!.onto)) n++
    return n
  }

  /** One loot object: a rendered sprite with a ground shadow, or the code-drawn fallback. */
  private makeLootGraphic(kind: LootKind, color: LootColor): Sprite {
    const frame = lootFrame(kind, color)
    if (hasLoot(this) && frame !== undefined) {
      const a = lootAsset()!
      const shadow = this.add.ellipse(0, 22, 54, 15, 0x000000, 0.22)
      const img = this.add.image(0, 22, LOOT_KEY, frame).setOrigin(a.originX, a.originY).setScale(LOOT_W / a.frameWidth).setName('img')
      const parts: Phaser.GameObjects.GameObject[] = [shadow, img, ...this.mark(color, 25, 12, 7)]
      if (kind === 'wisp') {
        // 0.7: the will-o'-wisp glows and floats a little (not with less motion).
        const glow = this.add.circle(0, -6, 30, COLORS[color], 0.22)
        parts.unshift(glow)
        if (!this.reduced) {
          this.tweens.add({ targets: glow, scale: { from: 0.85, to: 1.15 }, alpha: { from: 0.14, to: 0.3 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
          this.tweens.add({ targets: img, y: 18, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
        }
      }
      return this.add.container(0, 0, parts).setName('art')
    }
    const g = this.add.graphics()
    drawLoot(g, kind, color)
    return this.add.container(0, 0, [g, ...this.mark(color, 25, 12, 7)]).setName('art')
  }

  /** Stones (no colour) and hidden loot (colour not yet known) use their own looks. */
  private makeItemGraphic(p: { kind?: LootKind; id: string; color?: LootColor; stone?: boolean; gold?: boolean }, hiddenNow: boolean): Sprite {
    const named = p.stone ? namedLootFrame('stone') : hiddenNow ? namedLootFrame('hidden') : undefined
    if (named !== undefined && hasLoot(this)) {
      const a = lootAsset()!
      const shadow = this.add.ellipse(0, 22, 58, 16, 0x000000, 0.22)
      const img = this.add.image(0, 22, LOOT_KEY, named).setOrigin(a.originX, a.originY).setScale(LOOT_W / a.frameWidth).setName('img')
      const parts: Phaser.GameObjects.GameObject[] = [shadow, img]
      if (hiddenNow) parts.push(this.add.text(0, -4, '?', cartoonText(22, '#f5c542')).setOrigin(0.5).setName('q'))
      return this.add.container(0, 0, parts).setName('art')
    }
    if (p.stone) {
      const g = this.add.graphics()
      g.fillStyle(0x000000, 0.22); g.fillEllipse(0, 20, 58, 16)
      drawRock(g, 0, 6, 2.6)
      return this.add.container(0, 0, [g]).setName('art')
    }
    if (hiddenNow) {
      const g = this.add.graphics()
      g.fillStyle(0x000000, 0.22); g.fillEllipse(0, 20, 54, 15)
      g.fillStyle(0x6b5a48); g.fillRoundedRect(-24, -22, 48, 44, 14)
      g.fillStyle(0x8c7660); g.fillRoundedRect(-21, -20, 42, 30, 12)
      g.lineStyle(3, 0x3b2414); g.strokeRoundedRect(-24, -22, 48, 44, 14)
      const q = this.add.text(0, 0, '?', cartoonText(24, '#f5c542')).setOrigin(0.5)
      return this.add.container(0, 0, [g, q]).setName('art')
    }
    if (p.gold) return this.makeGoldGraphic()
    return this.makeLootGraphic(p.kind ?? this.kindOf(p.id), p.color ?? 'yellow')
  }

  /** Asgård's golden treasure (0.6): a heap of coins that glitters now and then. */
  private makeGoldGraphic(): Sprite {
    const frame = namedLootFrame('gold')
    const parts: Phaser.GameObjects.GameObject[] = []
    if (hasLoot(this) && frame !== undefined) {
      const a = lootAsset()!
      parts.push(this.add.ellipse(0, 22, 58, 16, 0x000000, 0.22))
      parts.push(this.add.image(0, 22, LOOT_KEY, frame).setOrigin(a.originX, a.originY).setScale(LOOT_W / a.frameWidth).setName('img'))
    } else {
      const g = this.add.graphics()
      g.fillStyle(0x000000, 0.22); g.fillEllipse(0, 20, 58, 16)
      g.fillStyle(GOLD); g.fillEllipse(0, 8, 54, 30)
      g.lineStyle(2.5, INK); g.strokeEllipse(0, 8, 54, 30)
      g.fillStyle(shade(GOLD, 0.4)); g.fillCircle(-8, 2, 7); g.fillCircle(9, 6, 6)
      parts.push(g)
    }
    const twinkle = this.add.text(12, -10, '✦', cartoonText(16, '#fff8d0')).setOrigin(0.5).setAlpha(0).setName('twinkle')
    parts.push(twinkle)
    if (!this.reduced) {
      this.tweens.add({
        targets: twinkle, alpha: { from: 0, to: 1 }, scale: { from: 0.4, to: 1.1 }, angle: 90,
        duration: 380, yoyo: true, repeat: -1, repeatDelay: 1400 + Math.random() * 1400, delay: Math.random() * 1600,
      })
    }
    return this.add.container(0, 0, parts).setName('art')
  }

  /** The look of an item that is about to be shown again (after a reveal, or carried home). */
  private artFor(target: Sprite): Sprite {
    return target.getData('gold') ? this.makeGoldGraphic() : this.makeLootGraphic(target.getData('kind'), target.getData('color'))
  }

  /** Valhalla's gate (0.6): a marble arch in the gate's colour with the count on its plaque. */
  private makeGate(color: LootColor, taken: number, need: number): Phaser.GameObjects.GameObject {
    const frame = lootFrame('gate', color)
    const a = lootAsset()
    const parts: Phaser.GameObjects.GameObject[] = []
    let px = 0, py = -38
    if (hasLoot(this) && a && frame !== undefined) {
      parts.push(this.add.image(0, 22, LOOT_KEY, frame).setOrigin(a.originX, a.originY).setScale(LOOT_W / a.frameWidth))
      const [fx, fy] = a.gatePlaque ?? [0.39, 0.4]
      px = (fx - a.originX) * LOOT_W
      py = 22 + (fy - a.originY) * a.frameHeight * (LOOT_W / a.frameWidth)
    } else {
      const g = this.add.graphics()
      g.fillStyle(0xf4f0e8); g.fillRect(-28, -30, 8, 50); g.fillRect(20, -30, 8, 50)
      g.fillStyle(COLORS[color]); g.fillRect(-32, -42, 64, 12)
      g.lineStyle(2, INK); g.strokeRect(-32, -42, 64, 12)
      parts.push(g)
    }
    const text = this.add.text(px, py, `${taken}/${need}`, { ...cartoonText(9, '#ffffff'), resolution: 3 }).setOrigin(0.5).setName('gateText')
    parts.push(text, ...this.mark(color, px + 16, py + 2, 5))
    return this.add.container(0, 0, parts).setName('gate')
  }

  /** The small badge on a will-o'-wisp: the colour it glows after the next move (0.7). */
  private makeWispNext(color: LootColor): Phaser.GameObjects.GameObject {
    const g = this.add.graphics()
    g.fillStyle(INK); g.fillCircle(-25, -26, 10)
    g.fillStyle(COLORS[color]); g.fillCircle(-25, -26, 8)
    const arrow = this.add.text(-25, -40, '⟳', cartoonText(11, '#ffffff')).setOrigin(0.5)
    return this.add.container(0, 0, [g, arrow, ...this.mark(color, -25, -26, 5)]).setName('wispNext')
  }

  /** Danny Dingus' pairs in level order: 0 for the first pair, 1 for the second. */
  private swapPairNo(id: string): number {
    const firsts: string[] = []
    for (const l of this.levelData.loot) if (l.swap && !firsts.includes(l.swap)) firsts.push(l.id)
    const item = this.levelData.loot.find(l => l.id === id)
    return Math.max(0, firsts.indexOf(firsts.includes(id) ? id : item?.swap ?? id))
  }

  /** The look of an item: after Danny's swap it keeps the look of the item that landed here (0.7). */
  private lookKindOf(p: LevelLootPlaced, item: GameState['loot'][number]): LootKind {
    const own = p.kind ?? this.kindOf(p.id)
    if (!item.swap || item.color === p.color) return own
    const other = this.levelData.loot.find(l => l.id === item.swap)
    return other ? other.kind ?? this.kindOf(other.id) : own
  }

  /** The 🔀 badge on an item Danny Dingus will swap (0.7), in the colour of its pair. */
  private makeSwapBadge(pair: number): Phaser.GameObjects.GameObject {
    const g = this.add.graphics()
    g.fillStyle(INK); g.fillCircle(25, -28, 11)
    g.fillStyle(SWAP_COLORS[pair % 2]); g.fillCircle(25, -28, 9)
    const icon = this.add.text(25, -28, '🔀', { fontSize: '11px', resolution: 2 }).setOrigin(0.5)
    return this.add.container(0, 0, [g, icon]).setName('swapBadge')
  }

  /** The iron shackle on a chained item (0.7): the rendered overlay, or a drawn ring. */
  private makeShackle(): Phaser.GameObjects.GameObject {
    const frame = namedLootFrame('shackle')
    if (hasLoot(this) && frame !== undefined) {
      const a = lootAsset()!
      return this.add.image(0, 22, LOOT_KEY, frame).setOrigin(a.originX, a.originY).setScale(LOOT_W / a.frameWidth).setName('shackle')
    }
    const g = this.add.graphics().setName('shackle')
    g.lineStyle(5, 0x4a4f57); g.strokeCircle(-14, 14, 9)
    g.lineStyle(2, INK); g.strokeCircle(-14, 14, 11)
    return g
  }

  /** Iron chains between the two items of every chained pair still on the island (0.7). */
  private drawChains(state: GameState) {
    this.chainGfx?.destroy(); this.chainGfx = undefined
    const pairs = state.loot.filter(l => l.chain && !l.collected && l.id < l.chain)
    const swaps = state.queue.some(v => v.kind === 'danny')
      ? state.loot.filter(l => l.swap && !l.collected && l.id < l.swap && !state.loot.find(o => o.id === l.swap)?.collected) : []
    if (!pairs.length && !swaps.length) return
    const g = this.add.graphics().setDepth(1.95)
    for (const l of swaps) {
      // A dotted arc between the two items Danny Dingus will swap, in the pair's colour.
      const a = this.lootSprites.get(l.id), b = this.lootSprites.get(l.swap!)
      if (!a || !b) continue
      const col = SWAP_COLORS[this.swapPairNo(l.id) % 2]
      const steps = Math.max(4, Math.round(Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) / 10))
      for (let k = 1; k < steps; k++) {
        const u = k / steps
        const x = a.x + (b.x - a.x) * u, y = a.y - 30 + (b.y - a.y) * u - Math.sin(Math.PI * u) * 22
        g.fillStyle(INK); g.fillCircle(x, y, 3.2)
        g.fillStyle(col); g.fillCircle(x, y, 2.2)
      }
    }
    for (const l of pairs) {
      const a = this.lootSprites.get(l.id), b = this.lootSprites.get(l.chain!)
      if (!a || !b) continue
      const steps = Math.max(3, Math.round(Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) / 12))
      for (let k = 0; k <= steps; k++) {
        const u = k / steps
        const x = a.x + (b.x - a.x) * u, y = a.y + 14 + (b.y - a.y) * u + Math.sin(Math.PI * u) * 10 // a sagging chain
        g.lineStyle(3, INK); g.strokeEllipse(x, y, k % 2 ? 7 : 11, k % 2 ? 11 : 7)
        g.lineStyle(2, 0x8a929c); g.strokeEllipse(x, y, k % 2 ? 6 : 10, k % 2 ? 10 : 6)
      }
    }
    this.chainGfx = g
  }

  /** Update every gate's count after a move (with a little pulse when it changes). */
  private updateGates(state: GameState) {
    for (const item of state.loot) {
      if (!item.gate || item.collected) continue
      const text = (this.lootSprites.get(item.id)?.getByName('gate') as Sprite | null)?.getByName('gateText') as Phaser.GameObjects.Text | null
      if (!text) continue
      const label = `${item.gate - gateLeft(state, item)}/${item.gate}`
      if (text.text === label) continue
      text.setText(label)
      this.tweens.add({ targets: text, scale: { from: 1.6, to: 1 }, duration: 260, ease: 'Back.easeOut' })
    }
  }

  /** A house that took its first hit: show the broken-open model (or cracks on drawn art). */
  private markOpened(target: Sprite) {
    const img = (target.getByName('art') as Sprite | null)?.getByName('img') as Phaser.GameObjects.Image | null
    const frame = lootFrame('house-open', target.getData('color'))
    this.tweens.add({ targets: target, angle: { from: -6, to: 0 }, duration: 260, ease: 'Back.easeOut' })
    if (img && frame !== undefined) { img.setFrame(frame); return }
    const crack = this.add.graphics()
    crack.lineStyle(2.5, INK)
    crack.beginPath(); crack.moveTo(-10, -18); crack.lineTo(-3, -8); crack.lineTo(-8, 0); crack.lineTo(2, 10); crack.strokePath()
    crack.beginPath(); crack.moveTo(12, -12); crack.lineTo(6, -2); crack.lineTo(12, 6); crack.strokePath()
    target.add(crack)
  }

  private drawLootSprites() {
    const placed = this.levelData.loot
    const rows = placed.map(p => p.at[1])
    // Centred a little above the island's middle so the longship's sail never reaches the front row.
    this.lootOffsetY = ISLAND_CY - 14 - (112 + ((Math.min(...rows) + Math.max(...rows)) / 2) * ROW_H)
    let minGap = Infinity
    placed.forEach(a => placed.forEach(b => {
      if (a !== b && a.at[0] === b.at[0]) minGap = Math.min(minGap, Math.abs(a.at[1] - b.at[1]) * ROW_H)
    }))
    const scale = Phaser.Math.Clamp(minGap / 60, 0.68, 1)
    this.lootScale = scale
    // Back rows first so blockers stand in front of what they block.
    ;[...placed].sort((a, b) => a.at[1] - b.at[1]).forEach(p => {
      const item = this.state.loot.find(l => l.id === p.id)!
      if (!item.collected) this.placeLoot(p, item, this.state) // not already plundered (after undo)
    })
    this.state.tides.forEach((_, i) => { this.drawTideWater(i, scale); this.placeTidePile(this.state, i, false) })
    this.drawRails()
    this.refreshLocks(this.state, false)
  }

  /** 0.9: rails under the mine cart's pile, running off the island's side so it is clear where the cart goes. */
  private drawRails() {
    const onCart = this.levelData.loot.filter(l => l.cart)
    if (!onCart.length) return
    const pos = onCart.map(l => this.itemPos(l.id, this.state))
    const x = pos.reduce((a, p) => a + p.x, 0) / pos.length
    const top = Math.min(...pos.map(p => p.y)) - 34, bottom = Math.max(...pos.map(p => p.y)) + 20
    const g = this.add.graphics().setDepth(1.9)
    g.fillStyle(0x5b3a20, 0.9)
    for (let y = top; y <= bottom; y += 16) g.fillRect(x - 26, y, 52, 6) // sleepers
    g.lineStyle(4, 0x8a8f99, 1)
    for (const dx of [-17, 17]) { g.lineBetween(x + dx, top - 6, x + dx, bottom + 10) }
    // The track bends off towards the edge of the island, where the cart goes when it is out.
    const side = x < 180 ? -1 : 1
    for (const dx of [-17, 17]) g.lineBetween(x + dx, top - 6, x + dx + side * 40, top - 26)
    this.decor.push(g)
  }

  /** Draw one item of the level as it is in `state` (0.7: also when the draug puts one back). */
  private placeLoot(p: LevelLootPlaced, item: GameState['loot'][number], state: GameState) {
    const placed = this.levelData.loot
    const scale = this.lootScale
    const keyLevel = placed.some(l => l.lockedBy?.length)
    const depth = [...placed].sort((a, b) => a.at[1] - b.at[1]).indexOf(p) + this.ontoDepth(p.id, state) * placed.length
    {
      const { x, y } = this.itemPos(p.id, state)
      const kind = this.lookKindOf(p, item)
      // A will-o'-wisp is drawn in the colour it has right now (0.7).
      const art = this.makeItemGraphic(item.wisp || item.swap ? { ...p, kind, color: item.color ?? p.color } : p, item.hidden)
      if (p.cage && !item.hidden) this.addPrisoner(art, p.cage)
      const shadeG = this.add.graphics().setName('shade')
      // Sprites are darkened with a tint instead (see refreshLocks); the box is only for drawn art.
      if (!art.getByName('img')) { shadeG.fillStyle(0x0b1a22, 0.55); shadeG.fillRoundedRect(-33, -36, 66, 62, 12) }
      const lock = this.add.graphics().setName('lock')
      // The small "blocked" lock would be mistaken for a key padlock, so levels with keys only darken.
      if (!keyLevel) {
        lock.lineStyle(3, GOLD); lock.beginPath(); lock.arc(22, -30, 5, Math.PI, 0); lock.strokePath()
        lock.fillStyle(GOLD); lock.fillRoundedRect(14, -30, 16, 13, 3)
        lock.fillStyle(INK); lock.fillRect(21, -26, 2, 5)
      }
      const overlays: Phaser.GameObjects.GameObject[] = []
      // A chest whose keys are not all taken carries a big padlock.
      if (item.lockedBy.some(k => !state.loot.find(l => l.id === k)?.collected)) overlays.push(this.makePadlock(this.keyColor(item.lockedBy)))
      // Frozen loot sits in a block of ice with the number of moves until it thaws.
      if (item.frozenLeft > 0) overlays.push(this.makeIce(item.rubble ? 'rubble' : item.snow ? 'snow' : 'ice'), this.makeIceCounter(item.frozenLeft, item.rubble))
      // A shut gate stands over its loot and counts the items of its colour taken so far.
      if (item.gate && item.color && gateLeft(state, item) > 0) overlays.push(this.makeGate(item.color, item.gate - gateLeft(state, item), item.gate))
      // 0.7: a will-o'-wisp shows the colour it turns into after the next move; a chained item wears a shackle.
      if (item.wisp && !item.hidden) overlays.push(this.makeWispNext(item.wisp))
      if (item.chain) overlays.push(this.makeShackle())
      // 0.8: heavy loot carries a small "2" for its two carry slots.
      if (item.heavy) overlays.push(this.makeHeavyBadge())
      // 0.9: an item that holds up the roof.
      if (item.cavein.length) overlays.push(this.makeNamedOverlay('props', 'cavein') ?? this.add.text(-22, 14, '🧱', { fontSize: '20px', resolution: 2, backgroundColor: '#3b2414cc', padding: { x: 2, y: 1 } }).setOrigin(0.5).setName('cavein'))
      // 0.9: loot on the mine cart sits in it (the cart's front is drawn over the item).
      if (item.cart) { const cart = this.makeNamedOverlay('cart', 'cart'); if (cart) overlays.push(cart) }
      // Danny Dingus has not swapped yet: a 🔀 badge in the pair's colour.
      if (item.swap && state.queue.some(v => v.kind === 'danny')) overlays.push(this.makeSwapBadge(this.swapPairNo(p.id)))
      const c = this.add.container(x, y, [art, shadeG, lock, ...overlays]).setScale(scale).setDepth(2 + depth * 0.01)
      c.setData('kind', kind).setData('color', item.color ?? p.color ?? (p.gold ? 'yellow' : undefined)).setData('stone', !!p.stone).setData('gold', !!p.gold)
      c.setSize(66, 62).setInteractive()
      c.on('pointerup', (ptr: Phaser.Input.Pointer) => {
        if (!ptr.wasCanceled && ptr.getDistance() < TAP_SLOP && ptr.getDuration() < 900) this.explainItem(p.id)
      })
      if (item.hitsLeft < (p.hits ?? 1)) this.markOpened(c)
      this.lootSprites.set(p.id, c)
      return c
    }
  }

  /** A strip of shallow water with waves under a tide pile, so it is clear which pile the tide moves. */
  private drawTideWater(pile: number, scale: number) {
    const spots = this.levelData.loot.filter(l => l.tidePile === pile).map(l => this.lootPos(l.at))
    if (!spots.length) return
    const x = spots[0].x, top = Math.min(...spots.map(p => p.y)) - 34 * scale, bottom = Math.max(...spots.map(p => p.y)) + 30 * scale
    const g = this.add.graphics().setDepth(1.5)
    g.fillStyle(0x2f8fd0, 0.42); g.fillRoundedRect(x - 38, top, 76, bottom - top, 26)
    g.lineStyle(2, 0xbfe6f7, 0.8); g.strokeRoundedRect(x - 38, top, 76, bottom - top, 26)
    g.lineStyle(2.5, 0xffffff, 0.75)
    for (let y = top + 16; y < bottom - 6; y += 26) {
      g.beginPath(); g.arc(x - 26, y, 6, Math.PI * 1.1, Math.PI * 1.9); g.strokePath()
      g.beginPath(); g.arc(x + 26, y + 10, 6, Math.PI * 1.1, Math.PI * 1.9); g.strokePath()
    }
    this.decor.push(g)
  }

  /** The prisoner's face behind the bars of a cage (plus its colour symbol in colour-blind mode). */
  private addPrisoner(art: Sprite, color: LootColor) {
    const asset = teamAsset(color)
    let face: Phaser.GameObjects.GameObject
    if (asset && this.textures.exists(portraitKey(asset))) {
      const img = this.add.image(0, -6, portraitKey(asset))
      img.setScale(46 / img.width)
      face = img
    } else {
      const g = this.add.graphics()
      drawHead(g, color, 14, 0, -6)
      face = g
    }
    art.addAt(face.setName('prisoner'), Math.min(1, art.length))
    art.add(this.mark(color, -24, -22, 6))
  }

  /** On levels with keys every chest is a locked chest, so plain loot is drawn as barrels there. */
  private kindOf(id: string): LootKind {
    return this.levelData.loot.some(l => l.lockedBy?.length) ? 'barrel' : kindFor(id)
  }

  /** The colour of the key(s) that open a chest. */
  private keyColor(lockedBy: string[]): LootColor {
    return this.levelData.loot.find(l => l.id === lockedBy[0])?.color ?? 'yellow'
  }

  /** A padlock in the colour of its key, drawn on top of the chest (same frame layout, so they line up). */
  private makePadlock(color: LootColor): Phaser.GameObjects.GameObject {
    const frame = lootFrame('padlock', color)
    if (hasLoot(this) && frame !== undefined) {
      const a = lootAsset()!
      const img = this.add.image(0, 22, LOOT_KEY, frame).setOrigin(a.originX, a.originY).setScale(LOOT_W / a.frameWidth)
      return this.add.container(0, 0, [img, ...this.mark(color, -14, 4, 6)]).setName('padlock')
    }
    const g = this.add.graphics().setName('padlock')
    g.lineStyle(4, 0xa9b3bd); g.beginPath(); g.arc(0, 0, 7, Math.PI, 0); g.strokePath()
    g.fillStyle(COLORS[color]); g.fillRoundedRect(-11, 0, 22, 18, 3)
    g.lineStyle(2, INK); g.strokeRoundedRect(-11, 0, 22, 18, 3)
    g.fillStyle(GOLD); g.fillRoundedRect(-6, 3, 12, 12, 2)
    g.fillStyle(INK); g.fillCircle(0, 8, 2); g.fillRect(-1, 8, 2, 5)
    return g
  }

  /** A key flies in an arc from its spot on the island into a chest's padlock. */
  private async flyKey(from: { x: number; y: number }, color: LootColor, chest: Sprite, delay: number) {
    const frame = lootFrame('key', color)
    let key: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics
    if (hasLoot(this) && frame !== undefined) {
      const a = lootAsset()!
      key = this.add.image(from.x, from.y, LOOT_KEY, frame).setOrigin(0.5, 0.6).setScale((LOOT_W / a.frameWidth) * 0.8)
    } else {
      const g = this.add.graphics({ x: from.x, y: from.y })
      drawLoot(g, 'key', color)
      key = g.setScale(0.8)
    }
    key.setDepth(40)
    await this.delay(delay)
    const to = { x: chest.x, y: chest.y + 6 * chest.scale }
    const midY = Math.min(from.y, to.y) - 70
    await this.tween({
      targets: key, duration: 520, ease: 'Sine.easeInOut',
      x: to.x, angle: 360,
      onUpdate: (tw: Phaser.Tweens.Tween) => {
        const t = tw.progress
        key.y = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * midY + t * t * to.y
      },
    })
    await this.tween({ targets: key, scale: key.scale * 0.5, alpha: 0, duration: 140 })
    key.destroy()
  }

  /** An ice block drawn on top of a loot object (same frame layout, so they line up). */
  /** A block of ice, (0.8) a heap of avalanche snow or (0.9) rubble from a cave-in, over an item. */
  private makeIce(look: 'ice' | 'snow' | 'rubble' = 'ice'): Phaser.GameObjects.GameObject {
    const frame = look === 'rubble' ? namedLootFrame('rubble') : namedLootFrame(look) ?? namedLootFrame('ice')
    if (hasLoot(this) && frame !== undefined) {
      const a = lootAsset()!
      return this.add.image(0, 22, LOOT_KEY, frame).setOrigin(a.originX, a.originY).setScale(LOOT_W / a.frameWidth).setName('ice')
    }
    const g = this.add.graphics().setName('ice')
    if (look === 'rubble') {
      // Until its own art comes (phase 3): a heap of grey-brown rocks.
      for (const [x, y, r, col] of [[-16, 8, 13, 0x7a6a5a], [12, 10, 15, 0x6b5d4f], [-2, -8, 14, 0x8a7a68], [18, -12, 10, 0x7a6a5a], [-20, -14, 9, 0x6b5d4f]] as const) {
        g.fillStyle(col, 0.95); g.fillCircle(x, y, r); g.lineStyle(2, 0x3b2414, 0.8); g.strokeCircle(x, y, r)
      }
      return g
    }
    g.fillStyle(0xbfe8f7, 0.55); g.fillRoundedRect(-30, -34, 60, 58, 10); g.lineStyle(2, 0xffffff, 0.8); g.strokeRoundedRect(-30, -34, 60, 58, 10)
    return g
  }

  /** 0.9: a colourless overlay frame from the loot sheet (the cart, the timber props), or null without art. */
  private makeNamedOverlay(frameName: 'cart' | 'props', name: string): Phaser.GameObjects.Image | null {
    const frame = namedLootFrame(frameName)
    if (!hasLoot(this) || frame === undefined) return null
    const a = lootAsset()!
    return this.add.image(0, 22, LOOT_KEY, frame).setOrigin(a.originX, a.originY).setScale(LOOT_W / a.frameWidth).setName(name)
  }

  private makeHeavyBadge() {
    return this.add.text(24, 16, '⚖2', { ...cartoonText(11, '#ffffff'), backgroundColor: '#4a3a2cdd', padding: { x: 3, y: 1 } })
      .setOrigin(0.5).setName('heavy')
  }

  private makeIceCounter(n: number, rubble = false) {
    return this.add.text(0, -40, `${rubble ? '🧱' : '❄'}${n}`, { ...cartoonText(13, '#ffffff'), backgroundColor: rubble ? '#6b5d4fdd' : '#3b86b4dd', padding: { x: 5, y: 1 } })
      .setOrigin(0.5).setName('iceText')
  }

  private refreshLocks(state: GameState, animate: boolean) {
    this.drawChains(state)
    for (const item of state.loot) {
      const c = this.lootSprites.get(item.id)
      if (!c || item.collected) continue
      // Stones are never plundered, so they never look locked; they simply crumble. Ice and padlocks
      // show for themselves, so only blockers in front grey an item out.
      // 0.9: while the mine cart is out its loot is pale (it is out of reach, not blocked).
      if (item.cart) {
        const a = state.cartIn ? 1 : 0.35
        if (c.alpha !== a) { if (animate) this.tweens.add({ targets: c, alpha: a, duration: 320 }); else c.setAlpha(a) }
      }
      const open = item.kind === 'stone' || isAvailable(state, { ...item, frozenLeft: 0, lockedBy: [], gate: 0, cart: false })
      const img = (c.getByName('art') as Sprite | null)?.getByName('img') as Phaser.GameObjects.Image | null
      if (img) { if (open) img.clearTint(); else img.setTint(0xaeb4c4) }
      const parts = [c.getByName('shade'), c.getByName('lock')] as unknown as Phaser.GameObjects.Components.Alpha[]
      const target = open ? 0 : 1
      if (parts[0].alpha === target) continue
      if (animate) {
        this.tweens.add({ targets: parts, alpha: target, duration: 260 })
        if (open) this.tweens.add({ targets: c, scale: c.scale * 1.12, yoyo: true, duration: 160 })
      } else parts.forEach(p => p.setAlpha(target))
    }
  }

  // ---------- Vikings ----------

  /** A chibi viking. The drawing sits in an inner "rig" so it can hop while the container moves. */
  private makeActor(v: Viking): Sprite {
    const color = lookOf(v)
    const asset = assetFor(v)
    let parts: Phaser.GameObjects.GameObject[]
    if (hasSheet(this, asset)) {
      const shadow = this.add.ellipse(0, 29, 34, 10, 0x000000, 0.22)
      const body = this.add.sprite(0, 29, sheetKey(asset)).setOrigin(asset.originX, asset.originY).setScale(VIKING_W / asset.frameWidth).setName('body')
      body.play(animKey(asset, 'idle'))
      parts = [shadow, body]
    } else {
      const g = this.add.graphics()
      drawChibi(g, color)
      parts = [g]
    }
    if (v.kind === 'wild') parts.unshift(v.color ? this.colorRing(v.color) : this.rainbowRing())
    const rig = this.add.container(0, 0, parts).setName('rig')
    rig.setData('asset', hasSheet(this, asset) ? asset : null)
    rig.setData('size', v.kind === 'jarl' ? 1.12 : v.kind === 'dwarf' ? 0.82 : 1) // the jarl stands a bit taller, a dwarf shorter
    rig.setScale(rig.getData('size'))
    const carry = this.add.container(0, -36).setName('carry')
    const badge = this.add.text(0, 34, '', { ...cartoonText(14), padding: { x: 4, y: 0 } }).setOrigin(0.5).setName('badge').setVisible(false)
    const marks: Phaser.GameObjects.GameObject[] = carriesNothing(v) ? [] : this.mark(v.color, -20, 24, 7)
    if (v.kind === 'dwarf') marks.push(this.add.text(18, -6, '⛏️', { fontSize: '14px', resolution: 2 }).setOrigin(0.5))
    return this.add.container(0, 0, [rig, carry, badge, ...marks]).setDepth(30)
  }

  /** Play one of the rendered animations (no-op for the drawn fallback). Resolves when a one-shot ends. */
  private animate(actor: Sprite, anim: VikingAnim): Promise<void> {
    const rig = actor.getByName('rig') as Sprite
    const body = rig.getByName('body') as Phaser.GameObjects.Sprite | null
    if (!body) return Promise.resolve()
    const asset = rig.getData('asset') as VikingAsset | null
    if (!asset || !asset.anims[anim]) return Promise.resolve()
    const key = animKey(asset, anim)
    if (anim !== 'attack') { body.play(key, true); return Promise.resolve() }
    return new Promise(res => { body.play(key); body.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => res()) })
  }

  private rainbowRing() {
    const g = this.add.graphics().setName('ring')
    ;[COLORS.red, COLORS.blue, COLORS.yellow].forEach((col, i) => {
      g.lineStyle(4, col); g.beginPath(); g.arc(0, 29, 20, (i * 2 * Math.PI) / 3, ((i + 1) * 2 * Math.PI) / 3); g.strokePath()
    })
    g.setScale(1, 0.32)
    return g
  }

  /** A ring on the ground in one colour: shows which colour the wild viking chose. */
  private colorRing(color: LootColor) {
    const g = this.add.graphics().setName('ring')
    g.fillStyle(COLORS[color], 0.35); g.fillCircle(0, 29, 20)
    g.lineStyle(4, COLORS[color]); g.strokeCircle(0, 29, 20)
    g.setScale(1, 0.32)
    return g
  }

  /** A wild viking took its colour: the rainbow ring becomes a ring in that colour. */
  private recolor(actor: Sprite, color: LootColor) {
    const rig = actor.getByName('rig') as Sprite
    rig.getByName('ring')?.destroy()
    rig.addAt(this.colorRing(color), 0)
    const s = rig.getData('size') as number
    this.tweens.add({ targets: rig, scaleX: Math.sign(rig.scaleX) * s * 1.2, scaleY: s * 1.2, yoyo: true, duration: 140 })
    floatText(this, actor.x, actor.y - 40, '✦', color)
    if (!actor.getByName('mark')) actor.add(this.mark(color, -20, 24, 7))
  }

  private setBadge(actor: Sprite, collected: number | null, capacity = 2) {
    const b = actor.getByName('badge') as Phaser.GameObjects.Text
    if (collected === null) b.setVisible(false)
    else b.setText(`${collected}/${capacity}`).setBackgroundColor('#3b2414cc').setVisible(true)
  }

  private makeCard(v: Viking, index: number): Sprite {
    const color = lookOf(v)
    const asset = assetFor(v)
    const c = v.kind === 'scout' ? SCOUT_COLOR : v.kind === 'valkyrie' ? VALKYRIE_COLOR : v.kind === 'draug' ? DRAUG_COLOR : v.kind === 'danny' ? DANNY_COLOR : v.kind === 'giant' ? GIANT_COLOR : v.kind === 'wild' && !v.color ? GOLD : COLORS[color]
    const { w, h } = CARD
    const g = this.add.graphics()
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, 16)
    g.fillStyle(0xf3dfb4); g.fillRoundedRect(-w / 2, -h / 2, w, h, 16)
    g.fillStyle(shade(c, -0.25)); g.fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 12)
    g.fillStyle(c); g.fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 26, 12)
    g.fillStyle(shade(c, 0.35), 0.5); g.fillEllipse(-14, -h / 2 + 22, 50, 22)
    let portrait: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image
    if (asset && this.textures.exists(portraitKey(asset))) {
      portrait = this.add.image(0, -2, portraitKey(asset))
      portrait.setScale(104 / portrait.width)
    } else {
      portrait = this.add.graphics()
      drawPortrait(portrait, color, 25)
      portrait.setPosition(0, -4)
    }
    // Clip the shoulders to the card. The mask lives in world space, so it is placed at the card's slot.
    const mask = this.make.graphics({}, false)
    mask.fillStyle(0xffffff); mask.fillRoundedRect(cardX(index) - w / 2 + 5, CARD.y - h / 2 + 5, w - 10, h - 10, 12)
    portrait.setMask(mask.createGeometryMask())
    const extras: Phaser.GameObjects.GameObject[] = []
    if (v.kind === 'jarl') extras.push(this.add.text(w / 2 - 14, -h / 2 + 14, '👑', { fontSize: '18px', resolution: 2 }).setOrigin(0.5))
    if (v.kind === 'jarl') extras.push(this.add.text(0, h / 2 - 12, t('scene.carries3'), cartoonText(10)).setOrigin(0.5))
    if (v.kind === 'scout') {
      extras.push(this.add.text(w / 2 - 14, -h / 2 + 14, '🔭', { fontSize: '16px', resolution: 2 }).setOrigin(0.5))
      extras.push(this.add.text(0, h / 2 - 12, t('scene.scout'), cartoonText(10)).setOrigin(0.5))
    }
    if (v.kind === 'wild') {
      const stripes = this.add.graphics()
      ;[COLORS.red, COLORS.blue, COLORS.yellow].forEach((col, i) => { stripes.fillStyle(col); stripes.fillRect(-w / 2 + 8 + i * ((w - 16) / 3), h / 2 - 18, (w - 16) / 3, 8) })
      extras.push(stripes, this.add.text(w / 2 - 14, -h / 2 + 14, '✦', cartoonText(14, '#ffffff')).setOrigin(0.5))
    }
    if (v.kind === 'valkyrie') {
      extras.push(this.add.text(w / 2 - 14, -h / 2 + 14, '🪽', { fontSize: '16px', resolution: 2 }).setOrigin(0.5))
      extras.push(this.add.text(0, h / 2 - 12, t('scene.valkyrie'), cartoonText(10)).setOrigin(0.5))
    }
    if (v.kind === 'draug') {
      extras.push(this.add.text(w / 2 - 14, -h / 2 + 14, '💀', { fontSize: '16px', resolution: 2 }).setOrigin(0.5))
      extras.push(this.add.text(0, h / 2 - 12, t('scene.draug'), cartoonText(10)).setOrigin(0.5))
    }
    if (v.kind === 'giant') {
      extras.push(this.add.text(w / 2 - 14, -h / 2 + 14, '🧌', { fontSize: '16px', resolution: 2 }).setOrigin(0.5))
      extras.push(this.add.text(0, h / 2 - 12, t('scene.giant'), cartoonText(10)).setOrigin(0.5))
    }
    if (v.kind === 'dwarf') {
      extras.push(this.add.text(w / 2 - 14, -h / 2 + 14, '⛏️', { fontSize: '16px', resolution: 2 }).setOrigin(0.5))
      extras.push(this.add.text(0, h / 2 - 12, t('scene.dwarf'), cartoonText(10)).setOrigin(0.5))
    }
    if (v.kind === 'danny') {
      extras.push(this.add.text(w / 2 - 14, -h / 2 + 14, '🔀', { fontSize: '16px', resolution: 2 }).setOrigin(0.5))
      extras.push(this.add.text(0, h / 2 - 12, t('scene.danny'), cartoonText(10)).setOrigin(0.5))
    }
    // A viking the valkyrie put back in the queue still carries its load.
    if (v.collectedCount > 0) extras.push(this.add.text(-w / 2 + 18, h / 2 - 30, `${v.collectedCount}/${v.capacity}`, { ...cartoonText(11), backgroundColor: '#3b2414cc', padding: { x: 3, y: 0 } }).setOrigin(0.5))
    if (!carriesNothing(v)) extras.push(...this.mark(v.color, -w / 2 + 16, -h / 2 + 16, 9))
    const card = this.add.container(cardX(index), CARD.y, [g, portrait, ...extras]).setSize(w, h).setDepth(20)
    card.once(Phaser.GameObjects.Events.DESTROY, () => mask.destroy())
    return card
  }

  /** Rebuild cards, the queue preview and seated vikings from the current state. */
  private layout(animate: boolean) {
    this.layoutCards(animate)
    this.layoutBoard(this.state, animate)
  }

  /** The three cards and the queue preview, always from the newest state (moves can be chosen ahead). */
  private layoutCards(animate: boolean) {
    const playing = this.state.status === 'playing'
    this.clearHint()
    const oldX = new Map(this.cards.map(c => [c.getData('vid') as string, c.x]))
    this.cards.forEach(c => c.destroy())
    this.cards = []
    this.state.queue.slice(0, SELECTABLE).forEach((v, i) => {
      const card = this.makeCard(v, i)
      card.setData('vid', v.id)
      if (playing) {
        card.setInteractive({ useHandCursor: true })
        // Choose on release, and only for a tap: a swipe that starts on a card scrolls the page instead
        // (the browser then cancels the touch) and must never send a viking.
        card.on('pointerup', (p: Phaser.Input.Pointer) => {
          if (!p.wasCanceled && p.getDistance() < TAP_SLOP && p.getDuration() < 900) this.choose(v.id)
        })
        card.on('pointerover', () => card.setScale(1.04))
        card.on('pointerout', () => card.setScale(1))
        // A viking that would find nothing right now is dimmed and shows the seat it would take.
        if (findsNothing(this.state, v.id)) {
          const veil = this.add.graphics()
          veil.fillStyle(0x0b1a22, 0.32); veil.fillRoundedRect(-CARD.w / 2, -CARD.h / 2, CARD.w, CARD.h, 16)
          card.add([veil, this.add.text(CARD.w / 2 - 14, CARD.h / 2 - 14, '⛵', { fontSize: '15px', resolution: 2 }).setOrigin(0.5)])
        }
      }
      const x0 = oldX.get(v.id)
      if (animate && x0 !== undefined) {
        // A card that was already showing slides to its new place.
        const x = card.x
        if (x0 !== x) { card.setX(x0); this.tweens.add({ targets: card, x, duration: 200, ease: 'Sine.easeOut' }) }
      } else if (animate) {
        card.setAlpha(0).setY(CARD.y + 16)
        this.tweens.add({ targets: card, alpha: 1, y: CARD.y, duration: 240, delay: i * 50, ease: 'Back.easeOut' })
      }
      this.cards.push(card)
    })

    this.preview.forEach(o => o.destroy()); this.preview = []
    const rest = this.state.queue.slice(SELECTABLE)
    const g = this.add.graphics().setDepth(5)
    this.preview.push(g)
    rest.slice(0, PREVIEW_MAX).forEach((v, i) => {
      const x = QUEUE_PANEL.x + 24 + i * 29, y = PANEL_Y + 34
      g.fillStyle(0x2a190c); g.fillCircle(x, y, 13)
      g.lineStyle(v.kind === 'jarl' ? 3.5 : 2.5, v.kind === 'scout' ? SCOUT_COLOR : v.kind === 'valkyrie' ? VALKYRIE_COLOR : v.kind === 'draug' ? DRAUG_COLOR : v.kind === 'danny' ? DANNY_COLOR : v.kind === 'giant' ? GIANT_COLOR : v.color ? COLORS[v.color] : GOLD); g.strokeCircle(x, y, 13)
      const asset = assetFor(v)
      if (asset && this.textures.exists(portraitKey(asset))) {
        const head = this.add.image(x, y + 1, portraitKey(asset)).setDepth(6)
        head.setScale(34 / head.width)
        const m = this.make.graphics({}, false)
        m.fillStyle(0xffffff); m.fillCircle(x, y, 12)
        head.setMask(m.createGeometryMask())
        head.once(Phaser.GameObjects.Events.DESTROY, () => m.destroy())
        this.preview.push(head)
      } else drawHead(g, lookOf(v), 9, x, y + 1)
      if (!carriesNothing(v)) this.mark(v.color, x + 10, y + 9, 5).forEach(m => this.preview.push(m.setDepth(7)))
    })
    if (rest.length > PREVIEW_MAX) this.preview.push(this.add.text(QUEUE_PANEL.x + QUEUE_PANEL.w - 10, PANEL_Y + 34, `+${rest.length - PREVIEW_MAX}`, cartoonText(12)).setOrigin(1, 0.5).setDepth(6))
    if (rest.length === 0) this.preview.push(this.add.text(QUEUE_PANEL.x + QUEUE_PANEL.w / 2, PANEL_Y + 34, this.state.queue.length ? t('scene.lastVikings') : t('scene.emptyQueue'), cartoonText(11, '#e8d6bb')).setOrigin(0.5).setDepth(6))
  }

  /** Seated vikings, the seats and the countdowns for a state that has been played out on the board. */
  private layoutBoard(state: GameState, animate: boolean) {
    const seated = new Set(state.waiting.map(v => v.id))
    // Keep the victory crew on deck; everyone else not seated has left.
    this.actors.forEach((a, id) => { if (!seated.has(id) && !id.startsWith('cheer-')) { a.destroy(); this.actors.delete(id) } })
    state.waiting.forEach(v => {
      let a = this.actors.get(v.id)
      if (!a) { a = this.makeActor(v); this.actors.set(v.id, a) }
      const { x, y, s: scale } = this.seatFor(state.waiting, v.id)!
      this.tweens.killTweensOf(a)
      if (animate) this.tweens.add({ targets: a, x, y: y - 6, scale, duration: 240 })
      else a.setPosition(x, y - 6).setScale(scale)
      this.setBadge(a, v.collectedCount, v.capacity)
    })
    this.drawSlots(state.waiting)
    this.updateCountdowns(state)
    this.drawPointer()
  }

  /** How many vikings can be sent before the tide turns / the raven comes (it happens as the N-th is sent). */
  private updateCountdowns(state: GameState) {
    const left = (every: number) => every - (state.moves % every)
    this.tideText?.setVisible(state.tides.length > 0).setText(`🌊 ${left(TIDE_EVERY)}`)
    this.ravenText?.setVisible(state.raven > 0).setText(`🐦‍⬛ ${state.raven ? left(state.raven) : ''}`)
    // The avalanche falls at the end of the N-th move, so the count is the moves left including that one.
    this.snowText?.setVisible(state.avalanche > 0).setText(`🏔️ ${state.avalanche ? left(state.avalanche) : ''}`)
      .setPosition(38, state.tides.length ? 54 : 26)
    // 0.9: the cart rolls at the end of the N-th move too; an arrow says which way it goes next.
    this.cartText?.setVisible(state.cart > 0).setText(`🛤️${state.cartIn ? '→' : '←'} ${state.cart ? left(state.cart) : ''}`)
      .setBackgroundColor(state.cartIn ? '#6b4a2aee' : '#3b3f48ee')
    // The boss sits in the top right corner, so on a boss raid the counter joins the ones on the left.
    const onLeft = [state.tides.length > 0, state.avalanche > 0, !!this.bossId && state.raven > 0].filter(Boolean).length
    this.cartText?.setPosition(this.bossId ? 38 : 322, this.bossId ? 26 + 28 * onLeft : state.raven ? 54 : 26)
  }

  // ---------- Moves ----------

  private choose(vikingId: string) {
    if (this.state.status !== 'playing') return
    const tapped = this.cards.find(c => c.getData('vid') === vikingId)
    if (this.ahead.length >= MOVES_AHEAD) {
      // Already three moves waiting: a small shake says "not yet".
      if (tapped) this.tweens.add({ targets: tapped, x: tapped.x + 4, duration: 50, yoyo: true, repeat: 2 })
      return
    }
    const before = this.state
    const after = selectViking(before, vikingId)
    if (after === before) return
    const viking = before.queue.find(v => v.id === vikingId)!
    // The outcome is decided here; the animation only replays the engine's events.
    this.history = [before]
    this.trail.push({ state: before, id: vikingId })
    this.state = after
    this.onSay?.(describeMove(before, after, vikingId))
    this.tip?.destroy(); this.tip = undefined
    this.pointer?.destroy(); this.pointer = undefined
    // The tapped card fades away and the row moves up to the newest state, so the next move can be chosen at once.
    if (tapped) {
      this.cards = this.cards.filter(c => c !== tapped)
      tapped.disableInteractive()
      this.tweens.add({ targets: tapped, scale: 0.88, alpha: 0, duration: 200, onComplete: () => tapped.destroy() })
    }
    this.layoutCards(true)
    sfx.click()
    this.ahead.push({ before, after, viking })
    if (!this.busy) {
      this.busy = true
      void this.replay()
    } else this.drawAhead(tapped?.x)
    this.notify()
  }

  /**
   * Moves chosen ahead wait by the dock as a row of numbered heads (1 plays next). A new one flies
   * there from the tapped card (fromX); when a move starts playing its head leaves the row.
   */
  private drawAhead(fromX?: number) {
    this.aheadChips?.destroy(); this.aheadChips = undefined
    if (!this.ahead.length) return
    const R = 10, GAP = 23, X0 = 14 + R, Y = AHEAD_Y
    const box = this.add.container(0, 0).setDepth(40)
    const bg = this.add.graphics()
    bg.fillStyle(0x2a190c, 0.88); bg.fillRoundedRect(6, Y - R - 5, 16 + this.ahead.length * GAP, 2 * R + 10, 10)
    bg.lineStyle(2, GOLD, 0.9); bg.strokeRoundedRect(6, Y - R - 5, 16 + this.ahead.length * GAP, 2 * R + 10, 10)
    box.add(bg)
    this.ahead.forEach(({ viking: v }, i) => {
      const x = X0 + 2 + i * GAP
      const chip = this.add.container(x, Y)
      const g = this.add.graphics()
      g.fillStyle(0x3b2414); g.fillCircle(0, 0, R)
      g.lineStyle(2.5, v.kind === 'scout' ? SCOUT_COLOR : v.kind === 'valkyrie' ? VALKYRIE_COLOR : v.kind === 'draug' ? DRAUG_COLOR : v.kind === 'danny' ? DANNY_COLOR : v.kind === 'giant' ? GIANT_COLOR : v.color ? COLORS[v.color] : GOLD)
      g.strokeCircle(0, 0, R)
      chip.add(g)
      const asset = assetFor(v)
      if (asset && this.textures.exists(portraitKey(asset))) {
        const head = this.add.image(0, 1, portraitKey(asset))
        head.setScale((2 * R + 6) / head.width)
        const m = this.make.graphics({}, false)
        m.fillStyle(0xffffff); m.fillCircle(0, 0, R - 1)
        const mask = m.createGeometryMask()
        head.setMask(mask)
        // The mask is drawn in world space; keep it on the chip while the chip moves.
        const follow = () => m.setPosition(chip.x, chip.y)
        follow()
        this.events.on(Phaser.Scenes.Events.POST_UPDATE, follow)
        chip.once(Phaser.GameObjects.Events.DESTROY, () => { this.events.off(Phaser.Scenes.Events.POST_UPDATE, follow); m.destroy() })
        chip.add(head)
      } else {
        const hg = this.add.graphics()
        drawHead(hg, lookOf(v), 7, 0, 1)
        chip.add(hg)
      }
      const n = this.add.text(R - 2, R - 3, String(i + 1), { ...cartoonText(9), backgroundColor: '#d9a441', padding: { x: 2, y: 0 } }).setOrigin(0.5)
      chip.add(n)
      box.add(chip)
      if (fromX !== undefined && i === this.ahead.length - 1) {
        chip.setPosition(fromX, CARD.y - 20).setScale(1.6)
        this.tweens.add({ targets: chip, x, y: Y, scale: 1, duration: 260, ease: 'Sine.easeOut' })
      }
    })
    this.aheadChips = box
  }

  /** Play the chosen moves one after another, then settle the board. */
  private async replay() {
    const gen = this.generation
    while (this.ahead.length) {
      const { before, after } = this.ahead.shift()!
      this.drawAhead()
      await this.playEvents(before, after, gen)
      if (gen !== this.generation) return
      if (after.status === 'won') {
        void this.bossEnd(true)
        victory(this, { few: this.saver || this.reduced, calm: this.reduced, stars: starsFor(after.waits, this.levelData?.par ?? 0) })
        sfx.win(); haptics.win(); this.celebrate()
        await this.delay(1100)
      } else if (after.status === 'lost') {
        void this.bossEnd(false)
        sfx.lose(); haptics.lose()
        this.actors.forEach(a => this.animate(a, 'fail'))
        await this.delay(900)
      }
      if (gen !== this.generation) return
      this.layoutBoard(after, true)
    }
    this.busy = false
    this.layoutCards(false)
    this.drawPointer()
    this.notify()
  }

  /** The three team vikings jump onto the longship and cheer; anyone still seated cheers too. */
  private celebrate() {
    this.actors.forEach(a => this.animate(a, 'victory'))
    ;(['red', 'blue', 'yellow'] as LootColor[]).forEach((color, i) => {
      const asset = teamAsset(color)
      if (!hasSheet(this, asset)) return
      const crew = this.makeActor({ id: `cheer-${i}`, kind: 'normal', color, capacity: 2, collectedCount: 0, ship: 0 })
      crew.setPosition(BOARD.x - 40 + i * 40, BOARD.y + 30).setScale(0.3).setAlpha(0).setDepth(31)
      this.actors.set(`cheer-${i}`, crew)
      this.tweens.add({
        targets: crew, y: BOARD.y - 4, scale: 0.85, alpha: 1, duration: 260, delay: i * 90, ease: 'Back.easeOut',
        onComplete: () => this.animate(crew, 'victory'),
      })
    })
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise(resolve => this.tweens.add({ ...config, onComplete: () => resolve() }))
  }
  private delay(ms: number) { return new Promise<void>(r => this.time.delayedCall(ms, r)) }

  /** Run with a little hop in the step, facing the direction of travel. */
  private async runTo(actor: Sprite, x: number, y: number, scale = 1) {
    const rig = actor.getByName('rig') as Sprite
    const dist = Phaser.Math.Distance.Between(actor.x, actor.y, x, y)
    const duration = Phaser.Math.Clamp(dist * 1.1, 160, 520)
    const size = (rig.getData('size') as number | undefined) ?? 1
    if (Math.abs(x - actor.x) > 4) rig.scaleX = (x < actor.x ? -1 : 1) * size
    const sprite = !!rig.getByName('body')
    const carrying = (actor.getByName('carry') as Sprite).length > 0
    this.animate(actor, carrying ? 'carry' : 'run')
    // The rendered run cycle already bobs, so the hop is smaller for sprites.
    const hop = this.tweens.add({ targets: rig, y: sprite ? -2 : -5, duration: 90, yoyo: true, repeat: -1 })
    await this.tween({ targets: actor, x, y, scale, duration, ease: 'Sine.easeInOut' })
    hop.stop(); rig.y = 0
    this.animate(actor, 'idle')
  }

  private async playEvents(before: GameState, after: GameState, gen: number) {
    const events = after.events
    let view = before
    const seatOf = (id: string) => view.waiting.findIndex(w => w.id === id)
    const setLoot = (id: string, patch: Partial<GameState['loot'][number]>) => {
      view = { ...view, loot: view.loot.map(l => (l.id === id ? { ...l, ...patch } : l)) }
      // A collected item also leaves its tide pile.
      if (patch.collected) view = { ...view, tides: view.tides.map(p => p.filter(x => x !== id)) }
    }
    const bumpWaiter = (actor: Sprite, vikingId: string, slots = 1) => {
      const seat = seatOf(vikingId)
      if (seat < 0) return
      view = { ...view, waiting: view.waiting.map(v => (v.id === vikingId ? { ...v, collectedCount: v.collectedCount + slots } : v)) }
      this.setBadge(actor, view.waiting[seat].collectedCount, view.waiting[seat].capacity)
    }
    for (let i = 0; i < events.length; i++) {
      if (gen !== this.generation) return
      const e = events[i]

      // Board-only events (no viking involved).
      if (e.type === 'crumble') {
        const target = this.lootSprites.get(e.lootId)
        setLoot(e.lootId, { collected: true })
        if (target) {
          this.lootSprites.delete(e.lootId)
          sfx.crumble()
          dustPuff(this, target.x - 12, target.y + 10); dustPuff(this, target.x + 12, target.y + 6)
          rockBits(this, target.x, target.y)
          this.tweens.add({ targets: target, scaleY: 0.2, alpha: 0, duration: 260, ease: 'Sine.easeIn', onComplete: () => target.destroy() })
        }
        this.refreshLocks(view, true)
        await this.delay(120)
        continue
      }
      if (e.type === 'reveal') {
        setLoot(e.lootId, { hidden: false })
        const target = this.lootSprites.get(e.lootId)
        if (target) {
          const old = target.getByName('art') as Sprite | null
          const tarp = (old?.getByName('img') as Phaser.GameObjects.Image | null)
          if (tarp) {
            // Lift the tarp off as a separate image so the loot underneath appears right away.
            const fly = this.add.image(target.x, target.y + 22 * target.scale, LOOT_KEY, tarp.frame.name)
              .setOrigin(tarp.originX, tarp.originY).setScale(tarp.scaleX * target.scale).setDepth(35)
            this.tweens.add({ targets: fly, y: fly.y - 46, x: fly.x + 26, angle: 35, alpha: 0, duration: 420, ease: 'Sine.easeOut', onComplete: () => fly.destroy() })
          }
          old?.destroy()
          const art = this.artFor(target)
          const cageOf = this.levelData.loot.find(l => l.id === e.lootId)?.cage
          if (cageOf) this.addPrisoner(art, cageOf)
          target.addAt(art, 0)
          sfx.reveal()
          coinBurst(this, target.x, target.y - 6, target.getData('color'))
          this.tweens.add({ targets: target, scale: { from: target.scale * 0.6, to: target.scale }, duration: 260, ease: 'Back.easeOut' })
        }
        this.refreshLocks(view, false)
        continue
      }
      if (e.type === 'unlock' && e.gate) {
        // Valhalla's gate opens: a burst of light, then the arch rises and fades away.
        const target = this.lootSprites.get(e.lootId)
        const arch = target?.getByName('gate') as Sprite | null
        if (target && arch) {
          sfx.gate()
          const glow = this.add.circle(target.x, target.y - 6, 30, 0xfff4c0, 0.85).setDepth(target.depth + 0.005)
          this.tweens.add({ targets: glow, scale: 2.2, alpha: 0, duration: this.reduced ? 200 : 520, ease: 'Sine.easeOut', onComplete: () => glow.destroy() })
          sparkle(this, target.x, target.y - 20)
          await this.tween({ targets: arch, y: arch.y - 18, alpha: 0, duration: 420, ease: 'Sine.easeIn' })
          arch.destroy()
        }
        this.refreshLocks(view, true)
        await this.delay(120)
        continue
      }
      if (e.type === 'unlock') {
        // The padlock springs open and drops off the chest.
        const target = this.lootSprites.get(e.lootId)
        const pad = target?.getByName('padlock') as Phaser.GameObjects.Image | null
        if (target && pad) {
          // The key(s) fly from where they were plundered into the padlock, so it is clear which key opens which chest.
          const keys = this.levelData.loot.filter(l => this.levelData.loot.find(c => c.id === e.lootId)?.lockedBy?.includes(l.id))
          await Promise.all(keys.map((k, i) => this.flyKey(this.itemPos(k.id, view), k.color!, target, i * 90)))
          sfx.unlock()
          sparkle(this, target.x, target.y - 4)
          await this.tween({ targets: pad, y: pad.y - 8, angle: -18, duration: 140, ease: 'Back.easeOut' })
          this.tweens.add({ targets: pad, y: pad.y + 30, alpha: 0, angle: 40, duration: 320, ease: 'Sine.easeIn', onComplete: () => pad.destroy() })
        }
        this.refreshLocks(view, true)
        await this.delay(120)
        continue
      }
      if (e.type === 'thaw') {
        setLoot(e.lootId, { frozenLeft: 0 })
        const target = this.lootSprites.get(e.lootId)
        if (target) {
          sfx.thaw()
          iceShards(this, target.x, target.y - 4)
          const ice = target.getByName('ice') as Phaser.GameObjects.Image | null
          ;(target.getByName('iceText') as Phaser.GameObjects.Text | null)?.destroy()
          if (ice) this.tweens.add({ targets: ice, alpha: 0, scaleX: ice.scaleX * 1.15, scaleY: ice.scaleY * 0.7, duration: 300, onComplete: () => ice.destroy() })
          this.tweens.add({ targets: target, scale: target.scale * 1.1, yoyo: true, duration: 150 })
        }
        this.refreshLocks(view, true)
        await this.delay(160)
        continue
      }

      // 0.7: a will-o'-wisp changes colour. (Its own art and glow come in phase 4.)
      if (e.type === 'flicker') {
        const before = view.loot.find(l => l.id === e.lootId)
        setLoot(e.lootId, { color: e.color, wisp: before?.color ?? null })
        const target = this.lootSprites.get(e.lootId)
        if (target) {
          target.setData('color', e.color)
          ;(target.getByName('art') as Sprite | null)?.destroy()
          target.addAt(this.artFor(target), 0)
          const badge = target.getByName('wispNext')
          if (badge && before?.color) { badge.destroy(); target.add(this.makeWispNext(before.color)) }
          sparkle(this, target.x, target.y - 10)
          sfx.shimmer()
          this.tweens.add({ targets: target, scale: { from: target.scale * 0.85, to: target.scale }, duration: 220, ease: 'Back.easeOut' })
        }
        this.refreshLocks(view, false)
        continue
      }
      if (e.type === 'chain') {
        // The chain snaps open: a clang and a spark between the pair, then both are carried off.
        const a = this.lootSprites.get(e.lootId), b = this.lootSprites.get(e.partnerId)
        sfx.unlock()
        if (a && b) sparkle(this, (a.x + b.x) / 2, (a.y + b.y) / 2 + 10)
        this.chainGfx?.destroy(); this.chainGfx = undefined
        continue
      }

      // 0.7: Danny Dingus steps out of the queue by himself, swaps his pairs and leaves.
      if (e.type === 'danny') {
        const index = Math.max(0, view.queue.findIndex(v => v.id === e.vikingId))
        const danny = view.queue[index]
        view = { ...view, queue: view.queue.filter(v => v.id !== e.vikingId) }
        const actor = danny ? this.makeActor(danny).setPosition(cardX(index), CARD.y - 10).setScale(0.4) : undefined
        if (actor) {
          await this.tween({ targets: actor, scale: 1, y: CARD.y - 46, duration: 180, ease: 'Back.easeOut' })
          await this.runTo(actor, 180, ISLAND_CY + 60)
          this.animate(actor, 'victory')
        }
        sfx.swap()
        const moves = e.pairs.map(([a, b]) => {
          const sa = this.lootSprites.get(a), sb = this.lootSprites.get(b)
          if (!sa || !sb) return Promise.resolve()
          const flyTo = (s: Sprite, x: number, y: number) => {
            const from = { x: s.x, y: s.y }
            s.setDepth(s.depth + 1)
            if (this.reduced) return Promise.resolve()
            return this.tween({
              targets: { u: 0 }, u: 1, duration: 620, ease: 'Sine.easeInOut',
              onUpdate: (tw: Phaser.Tweens.Tween) => {
                const u = tw.getValue() ?? 0
                s.setPosition(from.x + (x - from.x) * u, from.y + (y - from.y) * u - Math.sin(Math.PI * u) * 46)
              },
            })
          }
          const pa = { x: sa.x, y: sa.y, d: sa.depth }, pb = { x: sb.x, y: sb.y, d: sb.depth }
          return Promise.all([flyTo(sa, pb.x, pb.y), flyTo(sb, pa.x, pa.y)]).then(() => {
            // Back to their own places, now wearing each other's look and colour.
            sa.setPosition(pa.x, pa.y).setDepth(pa.d); sb.setPosition(pb.x, pb.y).setDepth(pb.d)
            const look = (s: Sprite) => ({ kind: s.getData('kind'), color: s.getData('color') })
            const la = look(sa), lb = look(sb)
            sa.setData('kind', lb.kind).setData('color', lb.color)
            sb.setData('kind', la.kind).setData('color', la.color)
            for (const s of [sa, sb]) {
              ;(s.getByName('art') as Sprite | null)?.destroy()
              s.getByName('swapBadge')?.destroy()
              s.addAt(this.artFor(s), 0)
              sparkle(this, s.x, s.y - 8)
            }
          })
        })
        await Promise.all(moves)
        for (const [a, b] of e.pairs) {
          const ca = view.loot.find(l => l.id === a)?.color ?? null, cb = view.loot.find(l => l.id === b)?.color ?? null
          setLoot(a, { color: cb }); setLoot(b, { color: ca })
        }
        // Badges of pairs that were not swapped (one of the two was already taken) go too.
        this.lootSprites.forEach(s => s.getByName('swapBadge')?.destroy())
        this.refreshLocks(view, true)
        if (actor) {
          await this.delay(200)
          await this.tween({ targets: actor, y: actor.y - 30, alpha: 0, scale: 0.6, duration: 360, ease: 'Sine.easeIn' })
          actor.destroy()
        }
        continue
      }

      // 0.8: the avalanche covers the front item of every pile with snow (its own art comes in phase 4).
      if (e.type === 'avalanche') {
        sfx.avalanche()
        if (!this.reduced) this.cameras.main.shake(180, 0.004)
        for (const id of e.lootIds) {
          setLoot(id, { frozenLeft: 2, snow: true })
          const target = this.lootSprites.get(id)
          if (!target) continue
          target.getByName('ice')?.destroy(); target.getByName('iceText')?.destroy()
          target.add([this.makeIce('snow'), this.makeIceCounter(2)])
          iceShards(this, target.x, target.y - 20)
          if (!this.reduced) this.tweens.add({ targets: target, y: { from: target.y - 6, to: target.y }, duration: 220, ease: 'Bounce.easeOut' })
        }
        this.refreshLocks(view, true)
        await this.delay(260)
        continue
      }

      // 0.9: the mine cart rolls out or back in (its own art comes in phase 3).
      if (e.type === 'cart') {
        view = { ...view, cartIn: e.in }
        sfx.cart()
        const cartItems = view.loot.filter(l => l.cart && !l.collected).map(l => this.lootSprites.get(l.id)).filter((c): c is Sprite => !!c)
        if (!this.reduced) {
          await Promise.all(cartItems.map(c => this.tween({ targets: c, x: c.x + (e.in ? 0 : 14), duration: 160, yoyo: !e.in ? true : false, ease: 'Sine.easeInOut' })))
        }
        this.refreshLocks(view, true)
        this.updateCountdowns(view)
        await this.delay(200)
        continue
      }
      // 0.9: a cave-in brings rock down on the fronts of the neighbouring piles.
      if (e.type === 'cavein') {
        sfx.cavein()
        if (!this.reduced) this.cameras.main.shake(160, 0.005)
        for (const id of e.covered) {
          setLoot(id, { frozenLeft: 2, rubble: true })
          const target = this.lootSprites.get(id)
          if (!target) continue
          target.getByName('ice')?.destroy(); target.getByName('iceText')?.destroy()
          target.add([this.makeIce('rubble'), this.makeIceCounter(2, true)])
          rockBits(this, target.x, target.y - 20)
          if (!this.reduced) this.tweens.add({ targets: target, y: { from: target.y - 6, to: target.y }, duration: 220, ease: 'Bounce.easeOut' })
        }
        this.refreshLocks(view, true)
        await this.delay(260)
        continue
      }

      // 0.5 board events: powder kegs, the tide, cages and the raven.
      if (e.type === 'explode') {
        const p = this.itemPos(e.lootId, view)
        sfx.explode(); haptics.overflow()
        explosion(this, p.x, p.y)
        this.shake()
        await this.delay(220)
        continue
      }
      if (e.type === 'tide') {
        view = { ...view, tides: view.tides.map((p, i) => (i === e.pile ? [p[p.length - 1], ...p.slice(0, -1)] : p)) }
        const spots = this.levelData.loot.filter(l => l.tidePile === e.pile).map(l => this.lootPos(l.at))
        if (spots.length) wave(this, spots[0].x, Math.min(...spots.map(p => p.y)), Math.max(...spots.map(p => p.y)))
        sfx.wave()
        await this.delay(180)
        this.placeTidePile(view, e.pile, true)
        this.refreshLocks(view, true)
        await this.delay(360)
        continue
      }
      if (e.type === 'free') {
        const cage = this.levelData.loot.find(l => l.id === e.lootId)
        const color = cage?.cage ?? 'red'
        view = { ...view, queue: [{ id: e.vikingId, kind: 'normal', color, capacity: 2, collectedCount: 0, ship: 0 }, ...view.queue] }
        // The prisoner leaves the (now plundered) cage and runs down to the front of the queue.
        const from = cage ? this.itemPos(cage.id, view) : { x: 180, y: ISLAND_CY }
        const runner = this.makeActor({ id: e.vikingId, kind: 'normal', color, capacity: 2, collectedCount: 0, ship: 0 }).setPosition(from.x, from.y)
        sfx.free()
        sparkle(this, from.x, from.y - 8)
        this.animate(runner, 'run')
        await this.tween({ targets: runner, x: cardX(0), y: CARD.y - 30, scale: 0.7, duration: 520, ease: 'Sine.easeInOut' })
        await this.tween({ targets: runner, alpha: 0, scale: 0.4, duration: 160 })
        runner.destroy()
        continue
      }
      if (e.type === 'valkyrie') {
        // The valkyrie flies to the longest-waiting viking on the main ship and carries it to the end of the queue.
        const valk = this.actors.get(e.vikingId)
        const lifted = e.carriedId ? this.actors.get(e.carriedId) : undefined
        const carried = view.waiting.find(w => w.id === e.carriedId)
        sfx.valkyrie()
        if (valk) {
          this.animate(valk, 'fly')
          const end = { x: QUEUE_PANEL.x + QUEUE_PANEL.w - 18, y: PANEL_Y + 30 }
          if (lifted && carried) {
            await this.tween({ targets: valk, x: lifted.x, y: lifted.y - 34, scale: 1, duration: 420, ease: 'Sine.easeInOut' })
            view = { ...view, waiting: view.waiting.filter(w => w.id !== carried.id), queue: [...view.queue, { ...carried, ship: 0 }] }
            this.drawSlots(view.waiting)
            this.actors.delete(carried.id)
            this.setBadge(lifted, null)
            this.animate(lifted, 'carry')
            await Promise.all([
              this.tween({ targets: valk, x: end.x, y: end.y - 40, duration: 620, ease: 'Sine.easeInOut' }),
              this.tween({ targets: lifted, x: end.x, y: end.y - 6, scale: 0.45, duration: 620, ease: 'Sine.easeInOut' }),
            ])
            sparkle(this, end.x, end.y)
            await this.tween({ targets: lifted, alpha: 0, scale: 0.3, duration: 160 })
            lifted.destroy()
          } else {
            await this.tween({ targets: valk, y: valk.y - 30, duration: 300, ease: 'Sine.easeOut' })
          }
          await this.tween({ targets: valk, y: -50, alpha: 0, duration: 380, ease: 'Sine.easeIn' })
          valk.destroy()
          this.actors.delete(e.vikingId)
        }
        continue
      }
      if (e.type === 'raven') {
        const victim = this.actors.get(e.vikingId)
        view = { ...view, waiting: view.waiting.filter(w => w.id !== e.vikingId) }
        sfx.raven()
        if (victim) {
          this.actors.delete(e.vikingId)
          let bird: Phaser.GameObjects.Sprite | Phaser.GameObjects.Text
          if (hasRaven(this)) {
            const a = ravenAsset()!
            bird = this.add.sprite(380, 120, RAVEN_KEY).setScale(70 / a.frameWidth).setFlipX(true).play('raven-fly')
          } else bird = this.add.text(380, 120, '🐦‍⬛', { fontSize: '30px' }).setOrigin(0.5)
          bird.setDepth(45)
          await this.tween({ targets: bird, x: victim.x + 6, y: victim.y - 34, duration: 520, ease: 'Sine.easeInOut' })
          this.tweens.add({ targets: victim, x: -40, y: 60, scale: victim.scale * 0.6, duration: 700, ease: 'Sine.easeIn' })
          await this.tween({ targets: bird, x: -34, y: 26, duration: 700, ease: 'Sine.easeIn' })
          victim.destroy(); bird.destroy()
        }
        this.drawSlots(view.waiting)
        continue
      }

      // Does the same viking keep raiding after this event (looking past board-only events)?
      const nextOwn = events.slice(i + 1).find(n => 'vikingId' in n)
      const continues = !!nextOwn && nextOwn.vikingId === e.vikingId &&
        (nextOwn.type === 'collect' || nextOwn.type === 'hit' || nextOwn.type === 'return' || nextOwn.type === 'color' || nextOwn.type === 'chain')

      if (e.type === 'dispatch') {
        let dripped = false
        view = { ...view, loot: view.loot.map(l => {
          if (l.frozenLeft <= 1) return l
          const t = this.lootSprites.get(l.id)?.getByName('iceText') as Phaser.GameObjects.Text | null
          if (t) { t.setText(`${l.rubble ? '🧱' : '❄'}${l.frozenLeft - 1}`); this.tweens.add({ targets: t, scale: { from: 1.4, to: 1 }, duration: 220 }); dripped = true }
          return { ...l, frozenLeft: l.frozenLeft - 1 }
        }) }
        if (dripped) sfx.drip()
        view = { ...view, moves: view.moves + 1 }
        this.updateCountdowns(view)
        // The card is already gone (the row shows the newest state); the viking jumps out where it stood.
        const index = view.queue.findIndex(v => v.id === e.vikingId)
        const actor = this.makeActor(view.queue[index]).setPosition(cardX(index), CARD.y - 10).setScale(0.4)
        this.actors.set(e.vikingId, actor)
        sfx.dispatch(); haptics.dispatch()
        await this.tween({ targets: actor, scale: 1, y: CARD.y - 46, duration: 180, ease: 'Back.easeOut' })
        dustPuff(this, actor.x, actor.y + 28)
        continue
      }
      const actor = this.actors.get(e.vikingId)
      if (!actor) continue

      if (e.type === 'giant') {
        // 0.8: the giant lifts the front item of the tallest pile and sets it down in front of the shortest.
        const target = e.lootId ? this.lootSprites.get(e.lootId) : undefined
        if (!e.lootId || !e.onto || !target) {
          await this.runTo(actor, 180, ISLAND_CY + 40)
          this.animate(actor, 'fail')
          await this.delay(260)
          continue
        }
        await this.runTo(actor, target.x - 20, target.y + 30)
        this.animate(actor, 'attack')
        sfx.giant()
        const moved = e.lootId, onto = e.onto
        view = { ...view, loot: view.loot.map(l => {
          if (l.id === moved) return { ...l, blockedBy: [], onto }
          const freed = l.blockedBy.includes(moved) ? { ...l, blockedBy: l.blockedBy.filter(b => b !== moved) } : l
          return l.id === onto ? { ...freed, blockedBy: [...freed.blockedBy, moved] } : freed
        }) }
        const to = this.itemPos(moved, view)
        const from = { x: target.x, y: target.y }
        target.setDepth(30)
        if (!this.reduced) {
          await this.tween({
            targets: { u: 0 }, u: 1, duration: 560, ease: 'Sine.easeInOut',
            onUpdate: (tw: Phaser.Tweens.Tween) => {
              const u = tw.getValue() ?? 0
              target.setPosition(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u - Math.sin(Math.PI * u) * 70)
            },
          })
        }
        // Redraw it at its new place with the right depth.
        const item = view.loot.find(l => l.id === moved)!
        const p = this.levelData.loot.find(l => l.id === moved)!
        target.destroy()
        const c = this.placeLoot(p, item, view)
        dustPuff(this, c.x, c.y + 14)
        sfx.crumble()
        this.refreshLocks(view, true)
        await this.delay(200)
        continue
      }
      if (e.type === 'draug') {
        // The draug walks to where the last plundered item lay, and it is back.
        const spot = e.lootIds.length ? this.levelData.loot.find(l => l.id === e.lootIds[0])?.at : undefined
        const to = spot ? this.lootPos(spot) : { x: 180, y: ISLAND_CY + 40 }
        await this.runTo(actor, to.x, to.y + 34)
        this.animate(actor, 'attack')
        sfx.thud()
        for (const id of e.lootIds) {
          setLoot(id, { collected: false, hitsLeft: 1 })
          const p = this.levelData.loot.find(l => l.id === id)!
          const item = view.loot.find(l => l.id === id)!
          if (item.tidePile >= 0) view = { ...view, tides: view.tides.map((pile, i) => (i === item.tidePile ? [...pile, id] : pile)) }
          this.lootSprites.get(id)?.destroy()
          const c = this.placeLoot(p, item, view)
          dustPuff(this, c.x, c.y + 10)
          iceShards(this, c.x, c.y - 4) // a cold puff of Niflheim
          this.tweens.add({ targets: c, scale: { from: c.scale * 0.4, to: c.scale }, duration: 320, ease: 'Back.easeOut' })
          if (item.tidePile >= 0) this.placeTidePile(view, item.tidePile, true)
        }
        this.refreshLocks(view, true)
        this.updateGates(view)
        await this.delay(240)
        continue
      }
      if (e.type === 'scout') {
        await this.runTo(actor, 180, ISLAND_CY + 40)
        sfx.scout()
        this.animate(actor, 'look')
        await this.tween({ targets: actor, y: actor.y - 6, duration: 260, yoyo: true })
        await this.delay(260)
      } else if (e.type === 'color') {
        view = { ...view, waiting: view.waiting.map(v => (v.id === e.vikingId ? { ...v, color: e.color } : v)) }
        this.recolor(actor, e.color)
        sfx.shimmer()
        await this.delay(120)
      } else if (e.type === 'hit' || e.type === 'collect') {
        const target = this.lootSprites.get(e.lootId)!
        await this.runTo(actor, target.x - 20, target.y + 4)
        const rig = actor.getByName('rig') as Sprite
        rig.scaleX = Math.abs(rig.scaleX) // face the loot
        // plunder swing; the axe lands about 60% into the attack animation
        this.time.delayedCall(rig.getByName('body') ? 320 : 90, () => { sfx.chop(); woodChips(this, target.x, target.y + 4) })
        if (rig.getByName('body')) await this.animate(actor, 'attack')
        else await this.tween({ targets: rig, angle: 20, duration: 90, yoyo: true })
        this.animate(actor, 'idle')
        if (e.type === 'collect') this.bossHit()
        if (e.type === 'hit') {
          // The house is broken open but still standing; the next hit takes the loot.
          const left = view.loot.find(l => l.id === e.lootId)!.hitsLeft - 1
          setLoot(e.lootId, { hitsLeft: left })
          this.markOpened(target)
          sfx.thud()
          floatText(this, target.x, target.y - 22, `${left} kvar`, target.getData('color'))
        } else {
          setLoot(e.lootId, { collected: true })
          this.lootSprites.delete(e.lootId)
          this.tweens.add({ targets: target, scale: 0, alpha: 0, y: target.y - 24, duration: 220, onComplete: () => target.destroy() })
          if (target.getData('gold')) sfx.gold(); else sfx.coin()
          coinBurst(this, target.x, target.y - 4, target.getData('color'))
          floatText(this, target.x, target.y - 22, '+1', target.getData('color'))
          this.refreshLocks(view, true)
          // carry a small copy of the loot above the head
          const carry = actor.getByName('carry') as Sprite
          carry.add(this.artFor(target).setScale(0.32).setPosition(0, -carry.length * 13))
          this.updateGates(view)
        }
        bumpWaiter(actor, e.vikingId, e.type === 'collect' && view.loot.find(l => l.id === e.lootId)?.heavy ? 2 : 1)
        await this.delay(80)
        if (!continues) {
          const home = this.seatFor(view.waiting, e.vikingId) ?? { x: BOARD.x, y: BOARD.y + 6, s: 0.9 }
          await this.runTo(actor, home.x, home.y - 6, home.s)
        }
      } else if (e.type === 'return') {
        if (e.fromWaiting) {
          view = { ...view, waiting: view.waiting.filter(v => v.id !== e.vikingId) }
          this.drawSlots(view.waiting)
        }
        this.setBadge(actor, null)
        await this.runTo(actor, BOARD.x, BOARD.y, 0.9)
        await this.tween({ targets: actor, y: BOARD.y + 8, scale: 0.3, alpha: 0, duration: 260, ease: 'Sine.easeIn' })
        actor.destroy()
        this.actors.delete(e.vikingId)
      } else if (e.type === 'wait') {
        const { x, y, s: scale } = this.seatPos(e.ship, e.slot)
        await this.runTo(actor, x, y - 6, scale)
        sfx.wait()
        const seated = after.waiting.find(v => v.id === e.vikingId)
        if (seated) {
          this.setBadge(actor, seated.collectedCount, seated.capacity)
          view = { ...view, waiting: [...view.waiting, seated] }
        }
        this.drawSlots(view.waiting)
      } else if (e.type === 'overflow') {
        // The viking has just taken the last seat (the preceding `wait` event put it there).
        sfx.overflow(); haptics.overflow()
        this.shake()
        if (!this.reduced) this.cameras.main.flash(220, 160, 30, 20)
        await this.tween({ targets: actor, angle: { from: -12, to: 12 }, duration: 70, yoyo: true, repeat: 3 })
      }
    }
  }

  private notify() {
    const s = this.state
    this.onUpdate?.({
      busy: this.busy,
      canUndo: this.history.length > 0 && s.status !== 'won',
      waits: s.waits,
      status: s.status,
      lossReason: s.lossReason,
      remaining: s.loot.filter(l => l.kind === 'loot' && !l.collected).length,
      queue: s.queue.length,
      waiting: mainSeats(s),
      moves: s.moves,
    })
  }
}
