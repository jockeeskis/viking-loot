// Viking Loot – pure rules engine. No Phaser, no DOM.
//
// Mutation model: every exported function treats its input as immutable and
// returns a new GameState. The renderer only *reads* state and the `events`
// describing the last move, so animations can never change the logical outcome.
//
// 0.3 additions (all optional in level data, so 0.2 levels behave exactly as before):
// - houses: loot with `hits: 2`; every hit costs one carry slot, the item is taken on the last hit
// - stones: `stone: true`, no colour; crumble on their own as soon as ANY item in `clearedBy` is taken
// - jarl: a viking that carries 3; wild: a viking whose colour is set by the first item it takes
// - hidden loot: colour not shown until the item becomes available (presentation only)
//
// 0.4 additions (also optional, so 0.2/0.3 levels behave exactly as before):
// - keys and locked chests: a chest with `lockedBy` is unreachable until every listed key is taken
// - ice: `frozen: N` keeps an item unreachable until move N starts (it thaws before that viking raids)
// - ships: an optional colour ship gives extra safe seats to one colour; only the main ship sinks the raid
// - scout: a queue entry that carries nothing; dispatching it reveals every hidden item
//
// 0.5 additions (also optional, so earlier levels behave exactly as before):
// - powder kegs: loot with `keg: true`; when taken, it clears the stones, ice and tarps listed in `blasts`
// - tide: items with the same `tidePile` form a pile whose front item is washed to the back every
//   TIDE_EVERY moves (at the start of the move); inside such a pile only the current front is reachable
// - cages: loot with `cage: <colour>`; taking it frees a prisoner of that colour at the front of the queue
// - the raven: with `raven: N`, at the start of every N-th move the longest-waiting viking is carried off
//
// 0.6 additions, Asgård (also optional, so earlier levels behave exactly as before):
// - gold: loot with `gold: true` and no colour; any viking may take it (a wild viking keeps no colour from it)
// - Valhalla's gate: `gate: N` keeps an item shut until N other items of its colour have been taken
// - the valkyrie: a queue entry that carries nothing; she lifts the longest-waiting viking off the main
//   ship and puts it last in the queue with its load
//
// 0.7 additions, Niflheim (also optional, so earlier levels behave exactly as before):
// - the will-o'-wisp: loot with `wisp: <colour>` switches between its colour and that one at the end
//   of every move, so the viking sent sees the colour shown before the move
// - the chain: two items with `chain` pointing at each other are only taken together, by one viking with
//   two free carry slots; both must be reachable at the same time
// - the draug: a queue entry that carries nothing; he puts the most recently plundered item (both items
//   of a chain) back where it was
// - Danny Dingus (0.7): a queue entry nobody picks. At the end of the move that brings him among the
//   SELECTABLE front vikings he plays himself – free, no move is counted – and swaps the colours of every
//   pair of items with `swap` pointing at each other that are both still on the island, then leaves
//
// 0.8 additions, Jotunheim (also optional, so earlier levels behave exactly as before):
// - heavy loot: `heavy: true` fills both carry slots of a normal viking, so only a viking with two free
//   slots can take it (a jarl takes a heavy item and one more)
// - the avalanche: with `avalanche: N`, at the end of every N-th move snow covers the front item of every
//   pile (like ice, `frozenLeft = 2`), so it cannot be taken during the next move
// - the giant: a queue entry that carries nothing; he lifts the front item of the tallest pile and puts it
//   in front of the shortest one (it may help or hinder). Ties go to the pile first in the level.

export type LootColor = 'red' | 'blue' | 'yellow'
export type ItemKind = 'loot' | 'stone'
export type VikingKind = 'normal' | 'jarl' | 'wild' | 'scout' | 'valkyrie' | 'draug' | 'danny' | 'giant' | 'dwarf'

export type LootItem = {
  id: string
  kind: ItemKind
  color: LootColor | null // null only for stones
  blockedBy: string[]
  lockedBy: string[] // chests only: keys that must all be taken first (anywhere on the island)
  key: boolean // a key is ordinary loot that also unlocks chests
  frozenLeft: number // moves until the ice thaws (0 = not frozen)
  clearedBy: string[] // stones only: crumbles when any of these is collected
  hitsLeft: number // 1 for ordinary loot, 2 for an unopened house
  hidden: boolean // colour not yet revealed to the player
  collected: boolean // for stones: crumbled
  keg: boolean // a powder keg: taking it clears `blasts`
  blasts: string[] // stones, ice and tarps a keg clears
  cage: LootColor | null // a cage: taking it frees a prisoner of this colour
  tidePile: number // index in GameState.tides, -1 when not in a tide pile
  gold: boolean // gold: no colour, any viking may take it
  gate: number // Valhalla's gate: other items of this colour to take before it opens (0 = no gate)
  wisp: LootColor | null // a will-o'-wisp: the other colour it switches to after every move
  chain: string | null // the item this one is chained to (taken together)
  swap: string | null // the item Danny Dingus swaps this one with
  heavy: boolean // 0.8: fills two carry slots
  snow: boolean // 0.8: the frozenLeft comes from an avalanche (looks like snow, not ice)
  onto: string | null // 0.8: the item the giant put this one in front of (null = where the level put it)
  cart: boolean // 0.9: rides the mine cart – only reachable while the cart is in
  cavein: string[] // 0.9: taking it brings rock down on the fronts among these items (the neighbouring piles)
  rubble: boolean // 0.9: the frozenLeft comes from a cave-in (looks like rock, not ice)
}

export type Viking = {
  id: string
  kind: VikingKind
  color: LootColor | null // null for a scout and for a wild viking that has not taken anything yet
  capacity: number
  collectedCount: number
  ship: number // index in GameState.ships of the seat it took (only meaningful while waiting)
}

/** A ship with seats for waiting vikings. Ship 0 is the main ship; a colour ship only seats its colour. */
export type Ship = { slots: number; color: LootColor | null }

export type GameStatus = 'playing' | 'won' | 'lost'
export type LossReason = 'slots-full' | 'stuck'

export type GameEvent =
  | { type: 'dispatch'; vikingId: string }
  | { type: 'color'; vikingId: string; color: LootColor } // a wild viking picked its colour
  | { type: 'hit'; vikingId: string; lootId: string; fromWaiting: boolean } // a non-final hit on a house
  | { type: 'collect'; vikingId: string; lootId: string; fromWaiting: boolean }
  | { type: 'crumble'; lootId: string } // a stone disappeared
  | { type: 'reveal'; lootId: string } // a hidden item became available and shows its colour
  | { type: 'unlock'; lootId: string; gate?: true } // the last key of a chest was taken, or a gate's count was reached
  | { type: 'thaw'; lootId: string } // the ice around an item melted
  | { type: 'scout'; vikingId: string } // a scout looked over the island (reveal events follow)
  | { type: 'return'; vikingId: string; fromWaiting: boolean }
  | { type: 'wait'; vikingId: string; ship: number; slot: number }
  | { type: 'overflow'; vikingId: string }
  | { type: 'explode'; lootId: string } // a powder keg went off (crumble/thaw/reveal events follow)
  | { type: 'tide'; pile: number; lootId: string } // the tide washed the front item to the back of its pile
  | { type: 'free'; lootId: string; vikingId: string } // a prisoner left its cage and joined the front of the queue
  | { type: 'raven'; vikingId: string } // the raven carried off a waiting viking
  | { type: 'valkyrie'; vikingId: string; carriedId: string | null } // the valkyrie put a waiting viking last in the queue
  | { type: 'flicker'; lootId: string; color: LootColor } // a will-o'-wisp changed colour at the end of the move
  | { type: 'chain'; vikingId: string; lootId: string; partnerId: string } // a chained pair is taken (two collect events follow)
  | { type: 'draug'; vikingId: string; lootIds: string[] } // the draug put these items back (empty: nothing taken yet)
  | { type: 'danny'; vikingId: string; pairs: [string, string][] } // Danny Dingus swapped these pairs and left
  | { type: 'avalanche'; lootIds: string[] } // 0.8: snow covered the front item of every pile
  | { type: 'giant'; vikingId: string; lootId: string | null; onto: string | null } // 0.8: the giant moved an item (null: nothing to move)
  | { type: 'cart'; in: boolean } // 0.9: the mine cart rolled in (its loot can be reached) or out
  | { type: 'cavein'; lootId: string; covered: string[] } // 0.9: taking lootId brought rock down on these fronts

export type GameState = {
  loot: LootItem[]
  queue: Viking[]
  waiting: Viking[] // every seated viking, in arrival order (`ship` says where it sits)
  ships: Ship[]
  status: GameStatus
  lossReason: LossReason | null
  moves: number
  waits: number // how many times a viking had to take a seat (used for stars)
  events: GameEvent[] // what happened during the most recent move
  tides: string[][] // tide piles: ids of the items still there, back→front
  raven: number // the raven comes every N-th move (0 = no raven)
  taken: string[] // ids of taken items in the order they were taken (the draug puts back the last)
  avalanche: number // 0.8: snow falls at the end of every N-th move (0 = no avalanche)
  cart: number // 0.9: the mine cart rolls in or out at the end of every N-th move (0 = no cart)
  cartIn: boolean // 0.9: the cart is in, so its loot can be reached (it starts in)
}

export const SELECTABLE = 3
/** Seats on the main longship. Filling the last one loses, so at most WAITING_SLOTS - 1 can wait safely. */
export const WAITING_SLOTS = 3
export const CAPACITY = 2
export const JARL_CAPACITY = 3
/** The tide washes a tide pile's front item to the back at the start of every third move. */
export const TIDE_EVERY = 3

export type LevelLoot = {
  id: string
  color?: LootColor // required for loot, omitted for stones
  blockedBy?: string[]
  hits?: number
  stone?: boolean
  clearedBy?: string[]
  hidden?: boolean
  key?: boolean
  lockedBy?: string[]
  frozen?: number
  keg?: boolean
  blasts?: string[]
  cage?: LootColor
  tidePile?: number
  gold?: boolean
  gate?: number
  wisp?: LootColor
  chain?: string
  swap?: string
  heavy?: boolean
  cart?: boolean // 0.9
  cavein?: string[] // 0.9
}
/** Level-wide options (0.5; 0.8 the avalanche; 0.9 the mine cart). */
export type GameOptions = { raven?: number; avalanche?: number; cart?: number }
export type QueueEntry = LootColor | { kind: 'jarl'; color: LootColor } | { kind: 'wild' } | { kind: 'scout' } | { kind: 'valkyrie' } | { kind: 'draug' } | { kind: 'danny' } | { kind: 'giant' }
  | { kind: 'dwarf'; color: LootColor }
export type ShipSpec = { slots: number; color?: LootColor }
/** One ship with WAITING_SLOTS seats, as in every level before 0.4. */
export const DEFAULT_SHIPS: ShipSpec[] = [{ slots: WAITING_SLOTS }]

export function makeViking(entry: QueueEntry, index: number): Viking {
  const base = { id: `v${index + 1}`, collectedCount: 0, ship: 0 }
  if (typeof entry === 'string') return { ...base, kind: 'normal', color: entry, capacity: CAPACITY }
  if (entry.kind === 'jarl') return { ...base, kind: 'jarl', color: entry.color, capacity: JARL_CAPACITY }
  if (entry.kind === 'scout') return { ...base, kind: 'scout', color: null, capacity: 0 }
  if (entry.kind === 'valkyrie') return { ...base, kind: 'valkyrie', color: null, capacity: 0 }
  if (entry.kind === 'draug') return { ...base, kind: 'draug', color: null, capacity: 0 }
  if (entry.kind === 'danny') return { ...base, kind: 'danny', color: null, capacity: 0 }
  if (entry.kind === 'giant') return { ...base, kind: 'giant', color: null, capacity: 0 }
  if (entry.kind === 'dwarf') return { ...base, kind: 'dwarf', color: entry.color, capacity: CAPACITY }
  return { ...base, kind: 'wild', color: null, capacity: CAPACITY }
}

export function createGame(loot: LevelLoot[], queue: QueueEntry[], ships: ShipSpec[] = DEFAULT_SHIPS, options: GameOptions = {}): GameState {
  // A chain may be written on one item only; both ends know their partner.
  const partner = new Map<string, string>()
  for (const l of loot) if (l.chain) { partner.set(l.id, l.chain); partner.set(l.chain, l.id) }
  const swapWith = new Map<string, string>()
  for (const l of loot) if (l.swap) { swapWith.set(l.id, l.swap); swapWith.set(l.swap, l.id) }
  const items: LootItem[] = loot.map(l => ({
    id: l.id,
    kind: l.stone ? 'stone' : 'loot',
    color: l.stone || l.gold ? null : l.color ?? null,
    blockedBy: [...(l.blockedBy ?? [])],
    lockedBy: [...(l.lockedBy ?? [])],
    key: !!l.key,
    frozenLeft: Math.max(0, l.frozen ?? 0),
    clearedBy: [...(l.clearedBy ?? [])],
    hitsLeft: l.stone ? 1 : Math.max(1, l.hits ?? 1),
    hidden: !!l.hidden,
    collected: false,
    keg: !!l.keg,
    blasts: [...(l.blasts ?? [])],
    cage: l.cage ?? null,
    tidePile: l.tidePile ?? -1,
    gold: !!l.gold,
    gate: l.gate ?? 0,
    wisp: l.wisp ?? null,
    chain: partner.get(l.id) ?? null,
    swap: swapWith.get(l.id) ?? null,
    heavy: !!l.heavy,
    snow: false,
    onto: null,
    cart: !!l.cart,
    cavein: [...(l.cavein ?? [])],
    rubble: false,
  }))
  // Tide piles keep the level order of their items (back→front).
  const tides: string[][] = []
  for (const l of items) if (l.tidePile >= 0) (tides[l.tidePile] ??= []).push(l.id)
  let state: GameState = {
    loot: items,
    queue: queue.map(makeViking),
    waiting: [],
    ships: ships.map(sh => ({ slots: sh.slots, color: sh.color ?? null })),
    status: 'playing',
    lossReason: null,
    moves: 0,
    waits: 0,
    events: [],
    tides: Array.from(tides, p => p ?? []),
    raven: options.raven ?? 0,
    taken: [],
    avalanche: options.avalanche ?? 0,
    cart: options.cart ?? 0,
    cartIn: true,
  }
  // Anything reachable from the start is visible from the start.
  const start = state
  state = { ...state, loot: state.loot.map(l => (l.hidden && isAvailable(start, l) ? { ...l, hidden: false } : l)) }
  return { ...state, status: evaluateGameStatus(state) }
}

export function isAvailable(state: GameState, item: LootItem): boolean {
  if (!isAvailableAlone(state, item)) return false
  // A chained item can only be reached together with its partner.
  if (!item.chain) return true
  const other = state.loot.find(l => l.id === item.chain)
  return !!other && isAvailableAlone(state, other)
}

/** Whether an item could be reached if it were not chained to anything (0.7). */
export function isAvailableAlone(state: GameState, item: LootItem): boolean {
  if (item.collected || item.frozenLeft > 0) return false
  if (item.cart && !state.cartIn) return false // 0.9: the mine cart is out
  // In a tide pile only the current front item can be reached.
  if (item.tidePile >= 0) {
    const pile = state.tides[item.tidePile]
    if (pile[pile.length - 1] !== item.id) return false
  }
  const gone = (id: string) => state.loot.find(l => l.id === id)?.collected ?? true
  return item.blockedBy.every(gone) && item.lockedBy.every(gone) && gateLeft(state, item) === 0
}

/** How many more items of its colour must be taken before a gate opens (0 = open or no gate). */
export function gateLeft(state: GameState, item: LootItem): number {
  if (!item.gate) return 0
  const taken = state.loot.filter(l => l.id !== item.id && l.collected && l.kind === 'loot' && !l.gold && l.color === item.color).length
  return Math.max(0, item.gate - taken)
}

/** Vikings that carry nothing: Sigrid the scout, the valkyrie, the draug, Danny Dingus and the giant. */
export const carriesNothing = (v: Pick<Viking, 'kind'>) =>
  v.kind === 'scout' || v.kind === 'valkyrie' || v.kind === 'draug' || v.kind === 'danny' || v.kind === 'giant'

/**
 * The back of a pile (0.9): nothing still on the island stands behind it. A dwarf digs his way in
 * from below and takes the back item instead of the front one – but only loot whose colour shows,
 * outside the tide and not chained (a chained pair is always taken from the front).
 */
export function isBack(state: GameState, item: LootItem): boolean {
  return !state.loot.some(l => !l.collected && l.blockedBy.includes(item.id))
}
export function dwarfCanReach(state: GameState, item: LootItem): boolean {
  if (item.kind !== 'loot' || item.collected || item.hidden || item.frozenLeft > 0 || item.tidePile >= 0 || item.chain) return false
  if (item.cart && !state.cartIn) return false
  const gone = (id: string) => state.loot.find(l => l.id === id)?.collected ?? true
  return item.lockedBy.every(gone) && gateLeft(state, item) === 0 && isBack(state, item)
}
/** Whether this viking can get at the item: a dwarf from the back of a pile, everyone else from the front. */
export const canReach = (state: GameState, v: Pick<Viking, 'kind'>, item: LootItem) =>
  (v.kind === 'dwarf' ? dwarfCanReach(state, item) : isAvailable(state, item))

/** Loot (not stones) that a viking could take right now. */
export function getAvailableLoot(state: GameState): LootItem[] {
  return state.loot.filter(l => l.kind === 'loot' && isAvailable(state, l))
}

export function getSelectableVikings(state: GameState): Viking[] {
  // Danny Dingus plays himself, so he is never picked (he leaves as soon as he reaches the front three).
  return state.status === 'playing' ? state.queue.slice(0, SELECTABLE).filter(v => v.kind !== 'danny') : []
}

const isFull = (v: Viking) => v.collectedCount >= v.capacity
/** Carry slots an item fills: two for heavy loot (0.8), otherwise one per hit. */
export const slotsFor = (l: Pick<LootItem, 'heavy'>) => (l.heavy ? 2 : 1)
/** Whether a viking may take an item: its colour (or gold), and two free carry slots for a chained pair or heavy loot. */
const canTake = (v: Viking, l: LootItem) =>
  !carriesNothing(v) && (l.gold || v.color === null || l.color === v.color) && (!(l.chain || l.heavy) || v.capacity - v.collectedCount >= 2)

/** Reveal hidden items that just became reachable. */
function revealReachable(state: GameState, events: GameEvent[]): GameState {
  let s = state
  for (const l of s.loot) {
    if (l.hidden && isAvailable(s, l)) {
      s = { ...s, loot: s.loot.map(x => (x.id === l.id ? { ...x, hidden: false } : x)) }
      events.push({ type: 'reveal', lootId: l.id })
    }
  }
  return s
}

/** After an item is taken: open chests whose last key it was, crumble the stones it clears, then reveal. */
function settleBoard(state: GameState, takenId: string, events: GameEvent[]): GameState {
  let s = state
  const taken = s.loot.find(l => l.id === takenId)!
  if (taken.tidePile >= 0) s = { ...s, tides: s.tides.map((p, i) => (i === taken.tidePile ? p.filter(id => id !== takenId) : p)) }
  if (taken.keg) s = explode(s, taken, events)
  if (taken.cage) {
    // The prisoner joins the front of the queue, so it can be chosen at once.
    const prisoner: Viking = { id: `p-${taken.id}`, kind: 'normal', color: taken.cage, capacity: CAPACITY, collectedCount: 0, ship: 0 }
    s = { ...s, queue: [prisoner, ...s.queue] }
    events.push({ type: 'free', lootId: taken.id, vikingId: prisoner.id })
  }
  const gone = (id: string) => s.loot.find(l => l.id === id)?.collected ?? true
  for (const ch of s.loot) {
    if (!ch.collected && ch.lockedBy.includes(takenId) && ch.lockedBy.every(gone)) events.push({ type: 'unlock', lootId: ch.id })
  }
  // A gate opens on exactly the item that completes its count.
  if (taken.kind === 'loot' && !taken.gold) {
    for (const g of s.loot) {
      const before = { ...s, loot: s.loot.map(l => (l.id === takenId ? { ...l, collected: false } : l)) }
      if (g.gate && !g.collected && g.id !== takenId && g.color === taken.color && gateLeft(s, g) === 0 && gateLeft(before, g) === 1) {
        events.push({ type: 'unlock', lootId: g.id, gate: true })
      }
    }
  }
  if (taken.cavein.length) s = caveIn(s, taken, events)
  for (const st of s.loot) {
    if (st.kind === 'stone' && !st.collected && st.clearedBy.includes(takenId)) {
      s = { ...s, loot: s.loot.map(l => (l.id === st.id ? { ...l, collected: true } : l)) }
      events.push({ type: 'crumble', lootId: st.id })
    }
  }
  return revealReachable(s, events)
}

/**
 * A cave-in (0.9): taking a marked item brings rock down on the front items of the neighbouring piles.
 * Like the avalanche's snow it reuses the ice: covered for the next move, clear the move after.
 */
function caveIn(state: GameState, taken: LootItem, events: GameEvent[]): GameState {
  const covered = state.loot.filter(l => taken.cavein.includes(l.id) && l.kind === 'loot' && isFront(state, l) && l.frozenLeft < 2).map(l => l.id)
  events.push({ type: 'cavein', lootId: taken.id, covered })
  if (!covered.length) return state
  return { ...state, loot: state.loot.map(l => (covered.includes(l.id) ? { ...l, frozenLeft: 2, rubble: l.rubble || l.frozenLeft === 0 } : l)) }
}

/** A powder keg goes off: stones in reach crumble, ice melts and tarps blow away. Loot is never destroyed. */
function explode(state: GameState, keg: LootItem, events: GameEvent[]): GameState {
  events.push({ type: 'explode', lootId: keg.id })
  const loot = state.loot.map(l => {
    if (!keg.blasts.includes(l.id) || l.collected) return l
    if (l.kind === 'stone') { events.push({ type: 'crumble', lootId: l.id }); return { ...l, collected: true } }
    let n = l
    if (n.frozenLeft > 0) { events.push({ type: 'thaw', lootId: n.id }); n = { ...n, frozenLeft: 0, snow: false, rubble: false } }
    if (n.hidden) { events.push({ type: 'reveal', lootId: n.id }); n = { ...n, hidden: false } }
    return n
  })
  return { ...state, loot }
}

/** Every TIDE_EVERY moves the front item of each tide pile is washed to the back. */
function turnTide(state: GameState, events: GameEvent[]): GameState {
  if (!state.tides.length || state.moves % TIDE_EVERY !== 0) return state
  const tides = state.tides.map((p, i) => {
    if (p.length < 2) return p
    events.push({ type: 'tide', pile: i, lootId: p[p.length - 1] })
    return [p[p.length - 1], ...p.slice(0, -1)]
  })
  return revealReachable({ ...state, tides }, events)
}

/** Every `raven` moves the raven carries off the viking that has waited longest (main ship first). */
function ravenVisit(state: GameState, events: GameEvent[]): GameState {
  if (!state.raven || state.moves % state.raven !== 0 || !state.waiting.length) return state
  const victim = state.waiting.find(w => w.ship === 0) ?? state.waiting[0]
  events.push({ type: 'raven', vikingId: victim.id })
  return { ...state, waiting: state.waiting.filter(w => w !== victim) }
}

/** At the start of every move the ice melts a little; items whose ice is gone thaw. */
function meltIce(state: GameState, events: GameEvent[]): GameState {
  if (!state.loot.some(l => l.frozenLeft > 0)) return state
  const loot = state.loot.map(l => {
    if (l.frozenLeft <= 0) return l
    if (l.frozenLeft === 1) { events.push({ type: 'thaw', lootId: l.id }); return { ...l, frozenLeft: 0, snow: false, rubble: false } }
    return { ...l, frozenLeft: l.frozenLeft - 1 }
  })
  return revealReachable({ ...state, loot }, events)
}

/** Seat a viking: its colour ship first (if it has room), otherwise the main ship. */
function seatFor(state: GameState, v: Viking): { ship: number; slot: number } {
  const used = (i: number) => state.waiting.filter(w => w.ship === i).length
  const own = state.ships.findIndex((sh, i) => i > 0 && sh.color !== null && sh.color === v.color && used(i) < sh.slots)
  const ship = own >= 0 ? own : 0
  return { ship, slot: used(ship) }
}

/** Seats taken on the main ship – the only ship whose last seat sinks the raid. */
export const mainSeats = (state: GameState) => state.waiting.filter(w => w.ship === 0).length
const mainFull = (state: GameState) => mainSeats(state) >= state.ships[0].slots

/**
 * Let one viking take hits until it is full or nothing it may take is available.
 * Items are chosen one hit at a time in level order (front of the level list first),
 * re-checking availability after each, so a viking can empty a whole pile of its colour.
 */
function collectInto(state: GameState, viking: Viking, fromWaiting: boolean, events: GameEvent[]): { state: GameState; viking: Viking } {
  let s = state
  let v = viking
  while (!isFull(v)) {
    const item = s.loot.find(l => l.kind === 'loot' && canReach(s, v, l) && canTake(v, l))
    if (!item) break
    if (v.color === null && !item.gold) {
      v = { ...v, color: item.color }
      events.push({ type: 'color', vikingId: v.id, color: item.color! })
    }
    if (item.chain) {
      // A chained pair: both items go to this viking, one carry slot each.
      const partnerId = item.chain
      events.push({ type: 'chain', vikingId: v.id, lootId: item.id, partnerId })
      v = { ...v, collectedCount: v.collectedCount + 2 }
      for (const id of [item.id, partnerId]) {
        s = { ...s, loot: s.loot.map(l => (l.id === id ? { ...l, hitsLeft: 0, collected: true } : l)), taken: [...s.taken, id] }
        events.push({ type: 'collect', vikingId: v.id, lootId: id, fromWaiting })
        s = settleBoard(s, id, events)
      }
      continue
    }
    v = { ...v, collectedCount: v.collectedCount + slotsFor(item) }
    const hitsLeft = item.hitsLeft - 1
    if (hitsLeft > 0) {
      s = { ...s, loot: s.loot.map(l => (l.id === item.id ? { ...l, hitsLeft } : l)) }
      events.push({ type: 'hit', vikingId: v.id, lootId: item.id, fromWaiting })
    } else {
      s = { ...s, loot: s.loot.map(l => (l.id === item.id ? { ...l, hitsLeft: 0, collected: true } : l)), taken: [...s.taken, item.id] }
      events.push({ type: 'collect', vikingId: v.id, lootId: item.id, fromWaiting })
      s = settleBoard(s, item.id, events)
    }
  }
  return { state: s, viking: v }
}

/** Waiting vikings, in arrival order, retry until nobody makes progress. Finished vikings leave. */
function resolveWaiting(state: GameState, events: GameEvent[]): GameState {
  let s = state
  let progress = true
  while (progress) {
    progress = false
    const stillWaiting: Viking[] = []
    for (const w of s.waiting) {
      const r = collectInto(s, w, true, events)
      if (r.viking.collectedCount !== w.collectedCount) progress = true
      s = r.state
      if (isFull(r.viking)) events.push({ type: 'return', vikingId: w.id, fromWaiting: true })
      else stillWaiting.push(r.viking)
    }
    s = { ...s, waiting: stillWaiting }
  }
  return s
}

/**
 * The end of a move (0.7): every will-o'-wisp still on the island switches colour, then the waiting
 * vikings get a chance at the new colours. Only levels with wisps change here.
 */
function endMove(state: GameState, events: GameEvent[]): GameState {
  let s = state
  if (s.loot.some(l => l.wisp && !l.collected)) {
    const loot = s.loot.map(l => {
      if (!l.wisp || l.collected) return l
      events.push({ type: 'flicker', lootId: l.id, color: l.wisp })
      return { ...l, color: l.wisp, wisp: l.color }
    })
    s = resolveWaiting({ ...s, loot }, events)
  }
  if (isWon(s)) return s
  s = cartRolls(s, events)
  if (isWon(s)) return s
  return dannyVisit(avalancheFalls(s, events), events)
}

/**
 * The mine cart (0.9) rolls out or back in at the end of every N-th move. While it is out its loot
 * cannot be reached; when it rolls in, the waiting vikings get a chance at once.
 */
function cartRolls(state: GameState, events: GameEvent[]): GameState {
  if (!state.cart || state.moves === 0 || state.moves % state.cart !== 0) return state
  const cartIn = !state.cartIn
  events.push({ type: 'cart', in: cartIn })
  const s = { ...state, cartIn }
  return cartIn ? resolveWaiting(revealReachable(s, events), events) : s
}
/** Moves left until the cart rolls (in or out) next, counting the move that makes it roll. */
export const cartLeft = (state: GameState) => (state.cart ? state.cart - (state.moves % state.cart) : 0)

/**
 * The front item of a pile: not taken, and nothing left in front of it. Stones count as fronts too
 * (the giant leaves them alone), so an item behind a stone is never a front.
 */
const isFront = (state: GameState, l: LootItem) => {
  if (l.collected) return false
  if (l.tidePile >= 0) { const p = state.tides[l.tidePile]; return p[p.length - 1] === l.id }
  return l.blockedBy.every(id => state.loot.find(x => x.id === id)?.collected ?? true)
}

/**
 * The avalanche (0.8): at the end of every N-th move snow covers the front item of every pile for the
 * next move. It reuses the ice: frozenLeft 2 melts to 1 as the next move starts and thaws the move after.
 */
function avalancheFalls(state: GameState, events: GameEvent[]): GameState {
  if (!state.avalanche || state.moves === 0 || state.moves % state.avalanche !== 0) return state
  const hit = state.loot.filter(l => l.kind === 'loot' && isFront(state, l) && l.frozenLeft < 2).map(l => l.id)
  if (!hit.length) return state
  events.push({ type: 'avalanche', lootIds: hit })
  const loot = state.loot.map(l => (hit.includes(l.id) ? { ...l, frozenLeft: 2, snow: l.snow || l.frozenLeft === 0 } : l))
  return { ...state, loot }
}

/** Uncollected items in a pile counted from its front: the front and everything (transitively) behind it. */
function pileSize(state: GameState, frontId: string): number {
  const seen = new Set([frontId])
  const todo = [frontId]
  while (todo.length) {
    const id = todo.pop()!
    for (const l of state.loot) if (!l.collected && !seen.has(l.id) && l.blockedBy.includes(id)) { seen.add(l.id); todo.push(l.id) }
  }
  return seen.size
}

/**
 * The giant (0.8) lifts the front item of the tallest pile and puts it in front of the shortest other
 * pile. Only piles with loot in front count (a stone stays where it is). Ties go to the pile whose
 * front comes first in the level. With fewer than two such piles he does nothing.
 */
function giantVisit(state: GameState, vikingId: string, events: GameEvent[]): GameState {
  const fronts = state.loot.filter(l => l.kind === 'loot' && isFront(state, l)).map(l => ({ id: l.id, size: pileSize(state, l.id) }))
  if (fronts.length < 2) {
    events.push({ type: 'giant', vikingId, lootId: null, onto: null })
    return state
  }
  const from = fronts.reduce((a, b) => (b.size > a.size ? b : a))
  const to = fronts.filter(f => f !== from).reduce((a, b) => (b.size < a.size ? b : a))
  events.push({ type: 'giant', vikingId, lootId: from.id, onto: to.id })
  const loot = state.loot.map(l => {
    if (l.id === from.id) return { ...l, blockedBy: [], onto: to.id }
    // What stood behind the lifted item is free of it; the shortest pile's front now stands behind it.
    const freed = l.blockedBy.includes(from.id) ? { ...l, blockedBy: l.blockedBy.filter(b => b !== from.id) } : l
    return l.id === to.id ? { ...freed, blockedBy: [...freed.blockedBy, from.id] } : freed
  })
  return revealReachable({ ...state, loot }, events)
}

/**
 * Danny Dingus (0.7): once he stands among the front SELECTABLE vikings he plays himself – no move is
 * counted – swapping the colours of every swap pair still on the island. Then he leaves
 * and the waiting vikings get a chance at what moved.
 */
function dannyVisit(state: GameState, events: GameEvent[]): GameState {
  const danny = state.queue.slice(0, SELECTABLE).find(v => v.kind === 'danny')
  if (!danny) return state
  const byId = new Map(state.loot.map(l => [l.id, l]))
  const pairs: [string, string][] = []
  for (const l of state.loot) {
    const other = l.swap ? byId.get(l.swap) : undefined
    if (!other || l.collected || other.collected || pairs.some(p => p.includes(l.id))) continue
    pairs.push([l.id, other.id])
  }
  events.push({ type: 'danny', vikingId: danny.id, pairs })
  const loot = state.loot.map(l => {
    const pair = pairs.find(p => p.includes(l.id))
    if (!pair) return l
    const other = byId.get(pair[0] === l.id ? pair[1] : pair[0])!
    return { ...l, color: other.color }
  })
  return resolveWaiting({ ...state, loot, queue: state.queue.filter(v => v !== danny) }, events)
}

/** The draug puts the most recently taken item back where it was – both items, if it was a chained pair. */
function draugVisit(state: GameState, vikingId: string, events: GameEvent[]): GameState {
  const lastId = state.taken[state.taken.length - 1]
  const last = state.loot.find(l => l.id === lastId)
  const back = !last ? [] : last.chain ? [last.chain, last.id] : [last.id]
  events.push({ type: 'draug', vikingId, lootIds: back })
  if (!back.length) return state
  const loot = state.loot.map(l => (back.includes(l.id) ? { ...l, collected: false, hitsLeft: 1 } : l))
  // A tide item goes back to the front of its pile.
  const tides = state.tides.map((p, i) => [...p, ...back.filter(id => loot.find(l => l.id === id)!.tidePile === i)])
  return { ...state, loot, tides, taken: state.taken.filter(id => !back.includes(id)) }
}

export function resolveWaitingVikings(state: GameState): GameState {
  const events: GameEvent[] = []
  const s = resolveWaiting(state, events)
  const next = { ...s, events: [...state.events, ...events] }
  return { ...next, ...statusFields(next) }
}

export function selectViking(state: GameState, vikingId: string): GameState {
  if (state.status !== 'playing') return state
  const index = state.queue.findIndex(v => v.id === vikingId)
  if (index < 0 || index >= SELECTABLE) return state

  const events: GameEvent[] = [{ type: 'dispatch', vikingId }]
  const viking = state.queue[index]
  let s: GameState = { ...state, queue: state.queue.filter((_, i) => i !== index), moves: state.moves + 1, events }
  // 0. A new move begins: the ice melts, the tide turns and the raven visits before anyone raids.
  s = meltIce(s, events)
  s = turnTide(s, events)
  s = ravenVisit(s, events)

  if (viking.kind === 'scout') {
    // The scout looks over the island and sails home; she carries nothing and never takes a seat.
    events.push({ type: 'scout', vikingId })
    for (const l of s.loot) if (l.hidden) events.push({ type: 'reveal', lootId: l.id })
    s = { ...s, loot: s.loot.map(l => (l.hidden ? { ...l, hidden: false } : l)) }
    events.push({ type: 'return', vikingId, fromWaiting: false })
    s = resolveWaiting(s, events) // thawed items may be waiting for a seated viking
    s = { ...endMove(s, events), events }
    return { ...s, ...statusFields(s) }
  }

  if (viking.kind === 'draug') {
    // The draug carries nothing and takes no seat; he puts the last plundered item back.
    s = draugVisit(s, vikingId, events)
    events.push({ type: 'return', vikingId, fromWaiting: false })
    s = resolveWaiting(s, events) // a waiting viking may take it again at once
    s = { ...endMove(s, events), events }
    return { ...s, ...statusFields(s) }
  }

  if (viking.kind === 'giant') {
    // The giant carries nothing and takes no seat; he moves one item from the tallest pile to the shortest.
    s = giantVisit(s, vikingId, events)
    events.push({ type: 'return', vikingId, fromWaiting: false })
    s = resolveWaiting(s, events) // the lifted item (or what stood behind it) may suit a waiting viking
    s = { ...endMove(s, events), events }
    return { ...s, ...statusFields(s) }
  }

  if (viking.kind === 'valkyrie') {
    // The valkyrie lifts the viking that has waited longest on the main ship and puts it last in the
    // queue with its load. It frees a seat, but the viking has to be sent again. She takes no seat.
    const lifted = s.waiting.find(w => w.ship === 0) ?? null
    events.push({ type: 'valkyrie', vikingId, carriedId: lifted?.id ?? null })
    if (lifted) s = { ...s, waiting: s.waiting.filter(w => w !== lifted), queue: [...s.queue, { ...lifted, ship: 0 }] }
    events.push({ type: 'return', vikingId, fromWaiting: false })
    s = resolveWaiting(s, events) // thawed items may be waiting for a seated viking
    s = { ...endMove(s, events), events }
    return { ...s, ...statusFields(s) }
  }

  // 1. The new viking raids immediately.
  const first = collectInto(s, viking, false, events)
  s = first.state

  if (isFull(first.viking)) {
    events.push({ type: 'return', vikingId, fromWaiting: false })
    s = resolveWaiting(s, events)
  } else {
    // 2. Existing waiters get their chance first (the board just changed) …
    s = resolveWaiting(s, events)
    // 3. … then the newcomer tries again, in case they unlocked something for it.
    const again = collectInto(s, first.viking, false, events)
    s = again.state
    if (isFull(again.viking)) {
      events.push({ type: 'return', vikingId, fromWaiting: false })
      s = resolveWaiting(s, events)
    } else {
      // Take a seat. The seat itself changes nothing on the board.
      const seat = seatFor(s, again.viking)
      events.push({ type: 'wait', vikingId, ship: seat.ship, slot: seat.slot })
      s = { ...s, waiting: [...s.waiting, { ...again.viking, ship: seat.ship }], waits: s.waits + 1 }
      if (seat.ship === 0 && mainFull(s) && !isWon(s)) {
        // Filling the last seat of the main ship sinks the raid (ui-settings.md §4). Win still beats loss.
        events.push({ type: 'overflow', vikingId })
        return { ...s, events, status: 'lost', lossReason: 'slots-full' }
      }
      // 0.8: if the newcomer's second try took something, what it uncovered may suit a waiter
      // (without this the raid could stall with an empty queue and a waiter who could move).
      if (again.viking.collectedCount !== first.viking.collectedCount) s = resolveWaiting(s, events)
    }
  }

  s = { ...endMove(s, events), events }
  return { ...s, ...statusFields(s) }
}

/** Stones never need to be cleared: the raid is won when all real loot is taken. */
function isWon(state: GameState) {
  return state.loot.every(l => l.kind === 'stone' || l.collected)
}

function statusFields(state: GameState): { status: GameStatus; lossReason: LossReason | null } {
  if (state.status === 'lost') return { status: 'lost', lossReason: state.lossReason }
  const status = evaluateGameStatus(state)
  if (status !== 'lost') return { status, lossReason: null }
  return { status, lossReason: mainFull(state) ? 'slots-full' : 'stuck' }
}

/**
 * Win has priority. A playing game is stuck when no viking can be chosen and
 * no waiting viking can take anything (waiters are always resolved to a fixed
 * point after each move, but we re-check here so the function stands alone).
 * Ice only melts when a viking is dispatched, so with an empty queue it stays frozen.
 */
export function evaluateGameStatus(state: GameState): GameStatus {
  if (isWon(state)) return 'won'
  if (state.status === 'lost') return 'lost'
  if (mainFull(state)) return 'lost'
  if (state.queue.length > 0) return 'playing'
  const waiterCanMove = state.waiting.some(w => state.loot.some(l => l.kind === 'loot' && canReach(state, w, l) && canTake(w, l)))
  return waiterCanMove ? 'playing' : 'lost'
}

/** Throws if a level references unknown ids, contains a blocking cycle or a malformed item or ship. */
export function validateLevelGraph(loot: LevelLoot[], ships: ShipSpec[] = DEFAULT_SHIPS, queue?: QueueEntry[], options: GameOptions = {}): void {
  const ids = new Set(loot.map(l => l.id))
  if (ids.size !== loot.length) throw new Error('Duplicate loot id')
  const byId = new Map(loot.map(l => [l.id, l]))
  for (const l of loot) {
    for (const b of l.blockedBy ?? []) if (!ids.has(b)) throw new Error(`${l.id} blocked by unknown ${b}`)
    for (const k of l.lockedBy ?? []) {
      if (!ids.has(k)) throw new Error(`${l.id} locked by unknown ${k}`)
      if (!byId.get(k)!.key) throw new Error(`${l.id} is locked by ${k}, which is not a key`)
    }
    if (l.frozen !== undefined && !(Number.isInteger(l.frozen) && l.frozen > 0)) throw new Error(`${l.id} needs a whole number of frozen moves > 0`)
    if (l.key && (l.stone || l.lockedBy?.length)) throw new Error(`Key ${l.id} cannot be a stone or locked itself`)
    if (l.stone) {
      if (!l.clearedBy?.length) throw new Error(`Stone ${l.id} needs clearedBy`)
      for (const c of l.clearedBy) {
        if (!ids.has(c)) throw new Error(`${l.id} cleared by unknown ${c}`)
        if (byId.get(c)!.stone) throw new Error(`Stone ${l.id} cannot be cleared by another stone`)
      }
    } else if (l.gold) {
      if (l.color) throw new Error(`Gold ${l.id} has no colour`)
      if (l.key || l.lockedBy?.length || l.keg || l.cage || l.gate || (l.hits ?? 1) > 1) throw new Error(`Gold ${l.id} must be plain loot`)
    } else {
      if (!l.color) throw new Error(`${l.id} needs a colour`)
      if (l.clearedBy?.length) throw new Error(`Only stones use clearedBy (${l.id})`)
    }
    // 0.5: kegs, cages and tide piles.
    if (l.blasts?.length && !l.keg) throw new Error(`Only powder kegs use blasts (${l.id})`)
    for (const b of l.blasts ?? []) if (!ids.has(b)) throw new Error(`${l.id} blasts unknown ${b}`)
    if (l.keg && (l.stone || l.key || l.cage || l.lockedBy?.length)) throw new Error(`Powder keg ${l.id} must be plain loot`)
    if (l.cage !== undefined) {
      if (!['red', 'blue', 'yellow'].includes(l.cage)) throw new Error(`Cage ${l.id} needs a prisoner colour`)
      if (l.stone || l.key || l.lockedBy?.length || (l.hits ?? 1) > 1) throw new Error(`Cage ${l.id} must be plain loot`)
    }
    if (l.gate !== undefined) {
      if (!(Number.isInteger(l.gate) && l.gate > 0)) throw new Error(`Gate ${l.id} needs a whole number of items > 0`)
      if (l.stone || l.gold) throw new Error(`Gate ${l.id} needs a colour`)
      if (l.hidden) throw new Error(`Gate ${l.id} shows its colour, so it cannot be hidden`)
      if (l.key || l.keg || l.cage || l.lockedBy?.length || l.tidePile !== undefined) throw new Error(`Gate ${l.id} must be plain loot outside the tide`)
    }
    // 0.7: will-o'-wisps and chains are plain coloured loot, never hidden.
    const plain = !l.stone && !l.gold && !l.key && !l.keg && !l.cage && !l.gate && !l.lockedBy?.length && (l.hits ?? 1) === 1 && !l.hidden && l.tidePile === undefined
    if (l.wisp !== undefined) {
      if (!['red', 'blue', 'yellow'].includes(l.wisp) || l.wisp === l.color) throw new Error(`Will-o'-wisp ${l.id} needs a second colour`)
      if (!plain || l.chain) throw new Error(`Will-o'-wisp ${l.id} must be plain loot`)
    }
    if (l.chain !== undefined) {
      const p = byId.get(l.chain)
      if (!p || p.id === l.id) throw new Error(`${l.id} is chained to unknown ${l.chain}`)
      if (p.chain !== undefined && p.chain !== l.id) throw new Error(`${p.id} is chained twice`)
      if (loot.some(o => o.id !== l.id && o.chain === l.chain)) throw new Error(`${l.chain} is chained twice`)
      if (!plain || p.stone || p.gold || p.color !== l.color) throw new Error(`Chained items ${l.id} and ${p.id} must be plain loot of one colour`)
    }
    // Danny Dingus: swap pairs are plain coloured loot that shows its colour (so a swap is a swap of places).
    if (l.swap !== undefined) {
      const p = byId.get(l.swap)
      if (!p || p.id === l.id) throw new Error(`${l.id} swaps with unknown ${l.swap}`)
      if (p.swap !== undefined && p.swap !== l.id) throw new Error(`${p.id} swaps twice`)
      if (loot.some(o => o.id !== l.id && o.swap === l.swap)) throw new Error(`${l.swap} swaps twice`)
      for (const x of [l, p]) {
        if (x.stone || x.gold || x.key || x.keg || x.cage || x.gate || x.chain || x.wisp || (x.hits ?? 1) > 1 || x.lockedBy?.length || x.hidden || x.tidePile !== undefined) {
          throw new Error(`Danny can only swap plain coloured loot (${x.id})`)
        }
      }
      if (p.color === l.color) throw new Error(`Swapping ${l.id} and ${p.id} changes nothing (same colour)`)
    }
    // 0.8: heavy loot is plain coloured loot (it may be hidden, frozen or in the tide), never chained.
    if (l.heavy) {
      if (l.stone || l.gold || !l.color) throw new Error(`Heavy ${l.id} needs a colour`)
      if (l.chain || loot.some(o => o.chain === l.id)) throw new Error(`Heavy ${l.id} cannot be chained`)
      if (l.key || l.keg || l.cage || l.gate || l.wisp || l.swap || l.lockedBy?.length || (l.hits ?? 1) > 1) throw new Error(`Heavy ${l.id} must be plain loot`)
    }
    // 0.9: the mine cart carries loot (no stones), never tide items or chains.
    if (l.cart) {
      if (l.stone) throw new Error(`No stones in the mine cart (${l.id})`)
      if (l.tidePile !== undefined || l.chain || loot.some(o => o.chain === l.id)) throw new Error(`The mine cart holds no tide items or chains (${l.id})`)
    }
    // 0.9: a cave-in item is loot that brings rock down on other loot.
    if (l.cavein !== undefined) {
      if (l.stone) throw new Error(`A stone cannot cause a cave-in (${l.id})`)
      if (!l.cavein.length) throw new Error(`Cave-in ${l.id} reaches nothing`)
      for (const c of l.cavein) {
        if (!ids.has(c)) throw new Error(`${l.id} caves in on unknown ${c}`)
        if (c === l.id) throw new Error(`Cave-in ${l.id} cannot cover itself`)
      }
    }
    if (l.tidePile !== undefined) {
      if (!(Number.isInteger(l.tidePile) && l.tidePile >= 0)) throw new Error(`${l.id} has a bad tide pile`)
      if (l.stone || l.lockedBy?.length) throw new Error(`No stones or locked chests in a tide pile (${l.id})`)
      if (l.blockedBy?.length) throw new Error(`Items in a tide pile are ordered by the tide, not blockedBy (${l.id})`)
    }
  }
  if (options.raven !== undefined && options.raven !== 0 && !(Number.isInteger(options.raven) && options.raven >= 2)) {
    throw new Error('The raven needs a whole number of moves ≥ 2')
  }
  if (options.avalanche !== undefined && options.avalanche !== 0 && !(Number.isInteger(options.avalanche) && options.avalanche >= 2)) {
    throw new Error('The avalanche needs a whole number of moves ≥ 2')
  }
  // 0.9: the mine cart needs both a period and loot to carry.
  const carts = loot.some(l => l.cart)
  if (options.cart !== undefined && options.cart !== 0 && !(Number.isInteger(options.cart) && options.cart >= 2)) {
    throw new Error('The mine cart needs a whole number of moves ≥ 2')
  }
  if (carts !== !!options.cart) throw new Error(carts ? 'Loot in the mine cart needs a cart period' : 'A cart period needs loot in the mine cart')
  // 0.8: the giant rearranges piles, so he stays away from the tide, chains, Danny's swaps and the draug
  // (who would put an item back where the giant had taken it from).
  if (queue?.some(q => typeof q !== 'string' && q.kind === 'giant')) {
    if (loot.some(l => l.tidePile !== undefined)) throw new Error('The giant cannot be used with the tide')
    if (loot.some(l => l.chain || l.swap)) throw new Error('The giant cannot be used with chains or swaps')
    if (queue.some(q => typeof q !== 'string' && q.kind === 'draug')) throw new Error('The giant cannot be used with the draug')
    if (carts) throw new Error('The giant cannot be used with the mine cart') // 0.9: he would lift loot off a moving cart
  }
  // Blocking and locking together must not form a cycle (a key behind its own chest, …).
  // A chained pair is taken at once, so it needs everything in front of either item (0.7).
  const partnerOf = new Map<string, string>()
  for (const l of loot) if (l.chain) { partnerOf.set(l.id, l.chain); partnerOf.set(l.chain, l.id) }
  const depsOf = (l: LevelLoot) => [...(l.blockedBy ?? []), ...(l.lockedBy ?? [])]
  const state = new Map<string, 'visiting' | 'done'>()
  const visit = (id: string) => {
    if (state.get(id) === 'done') return
    if (state.get(id) === 'visiting') throw new Error(`Blocking cycle through ${id}`)
    state.set(id, 'visiting')
    const l = byId.get(id)!
    const p = partnerOf.get(id)
    const deps = [...depsOf(l), ...(p ? depsOf(byId.get(p)!) : [])]
    if (p && (deps.includes(p) || deps.includes(id))) throw new Error(`Chained ${id} lies behind its partner ${p}`)
    for (const b of deps) visit(b)
    state.set(id, 'done')
  }
  loot.forEach(l => visit(l.id))
  // A stone needs at least one clearer that is not stuck behind the stone itself.
  const behind = (id: string, target: string): boolean =>
    (byId.get(id)!.blockedBy ?? []).some(b => b === target || behind(b, target))
  for (const st of loot.filter(l => l.stone)) {
    if (st.clearedBy!.every(c => behind(c, st.id))) throw new Error(`Stone ${st.id} blocks every item that clears it`)
  }
  // 0.6: every gate must be able to open. Grow the set of items that can ever be reached: an item
  // needs everything in front of it and its keys (a stone needs one clearer), a gate also enough
  // reachable items of its colour. A gate left out can never open (too few items, or they lie behind it).
  if (loot.some(l => l.gate)) {
    const reach = new Set<string>()
    let grew = true
    while (grew) {
      grew = false
      for (const l of loot) {
        if (reach.has(l.id)) continue
        const deps = l.stone ? [...(l.blockedBy ?? [])] : [...(l.blockedBy ?? []), ...(l.lockedBy ?? [])]
        if (!deps.every(d => reach.has(d))) continue
        if (l.stone && !l.clearedBy!.some(c => reach.has(c))) continue
        if (l.gate && loot.filter(o => o.id !== l.id && reach.has(o.id) && !o.stone && !o.gold && o.color === l.color).length < l.gate) continue
        reach.add(l.id); grew = true
      }
    }
    for (const g of loot.filter(l => l.gate)) if (!reach.has(g.id)) throw new Error(`Gate ${g.id} can never open`)
  }
  if (queue?.some(q => typeof q !== 'string' && q.kind === 'valkyrie') && queue.every(q => typeof q !== 'string' && (q.kind === 'valkyrie' || q.kind === 'scout' || q.kind === 'draug' || q.kind === 'danny' || q.kind === 'giant'))) {
    throw new Error('A valkyrie needs vikings to lift')
  }
  // 0.7: Danny Dingus – at most one, never among the front three from the start, and 1–2 swap pairs.
  const dannies = queue?.filter(q => typeof q !== 'string' && q.kind === 'danny').length ?? 0
  const swapPairs = loot.filter(l => l.swap).length
  if (queue) {
    if (dannies > 1) throw new Error('Only one Danny Dingus per level')
    if (dannies && queue.findIndex(q => typeof q !== 'string' && q.kind === 'danny') < SELECTABLE) throw new Error('Danny Dingus cannot start among the front three')
    if (dannies && !swapPairs) throw new Error('Danny Dingus needs swap pairs')
    if (!dannies && swapPairs) throw new Error('Swap pairs need Danny Dingus in the queue')
  }
  if (swapPairs > 4) throw new Error('Danny Dingus swaps at most two pairs')
  // 0.7: a cage the draug put back would free a second prisoner.
  if (queue?.some(q => typeof q !== 'string' && q.kind === 'draug') && loot.some(l => l.cage)) {
    throw new Error('The draug cannot be used with cages')
  }
  // Ships: the main ship comes first and has no colour; colour ships need a colour some viking can have.
  if (!ships.length || ships[0].color) throw new Error('The first ship must be the main ship (no colour)')
  for (const [i, sh] of ships.entries()) {
    if (!(Number.isInteger(sh.slots) && sh.slots > 0)) throw new Error(`Ship ${i} needs at least one seat`)
    if (i > 0 && !sh.color) throw new Error(`Ship ${i} needs a colour (only the main ship has none)`)
    if (i > 0 && queue && !queue.some(q => typeof q !== 'string' && q.kind === 'wild') &&
      !queue.some(q => (typeof q === 'string' ? q : q.kind === 'jarl' || q.kind === 'dwarf' ? q.color : null) === sh.color)) {
      throw new Error(`No viking in the queue can use the ${sh.color} ship`)
    }
  }
}
