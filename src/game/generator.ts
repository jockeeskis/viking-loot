// Random pile levels, checked by the exhaustive solver. Used by `npm run generate-levels` to find
// the campaign levels, and in the browser (in a Web Worker) for Dagens räd and the endless raid.
// Everything is seeded and counts attempts instead of time, so a seed gives the same level on every device.
//
// Pile letters (see `stacks` in levels.ts): r b y loot, R B Y houses (two hits), s stone, ? hidden,
// !r key, #r chest (locked by the keys of its colour), ~N ice (thaws when move N starts),
// *r powder keg, &rb red cage with a blue prisoner, ≈ at the start of a pile: a tide pile,
// $ gold, %3r a red item behind a gate that opens after three other reds,
// r/b a will-o'-wisp (red, then blue after the next move), -r a chained item (pairs in reading order),
// +r heavy loot (fills both carry slots), = at the start of a pile: the mine cart, @r a cave-in item.
import {
  createGame, selectViking, getSelectableVikings, validateLevelGraph,
  type LootColor, type QueueEntry, type ShipSpec,
} from './engine.ts'
import { stacks, startGame, optionsOf, type Level } from './levels.ts'
import { solve } from './solver.ts'

export type Spec = {
  heights: number[]
  min: number // target win share (1 = the level cannot be lost)
  max: number
  houses?: number
  stones?: number
  hidden?: boolean // hide every item that is not reachable from the start
  jarls?: number
  wilds?: number
  keys?: number // key + chest pairs (each pair has its own colour)
  ice?: number // frozen items
  colourShip?: number // seats on a colour ship (0/undefined = only the main ship)
  scouts?: number
  // 0.5
  kegs?: number // powder kegs; each must reach a stone, ice or tarp
  tides?: number // tide piles
  cages?: number // cages, each with a prisoner who joins the queue
  raven?: number // the raven comes every N-th move; adds one spare viking
  // 0.6 (Asgård)
  gold?: number // gold items: any viking may take them
  gates?: number // Valhalla's gates (each opens after 2–3 other items of its colour)
  valkyries?: number // valkyries in the queue
  // 0.7 (Niflheim)
  wisps?: number // will-o'-wisps
  chains?: number // chained pairs (two items of one colour in different piles)
  draugs?: number // draugar in the queue; each adds one spare viking
  // 0.8 (Jotunheim)
  heavies?: number // heavy items (two carry slots each)
  avalanche?: number // snow covers every front item at the end of every N-th move
  giants?: number // giants in the queue
  // 0.9 (Svartalfheim)
  dwarfs?: number // dwarves in the queue (they take the back item of a pile)
  cart?: number // one pile rides the mine cart, which rolls out or in at the end of every N-th move
  caveins?: number // items that bring rock down on the neighbouring piles' fronts
  // Bosses (0.5)
  mainSlots?: number // seats on the main ship (default 3)
  onlySpecial?: boolean // the queue holds only jarls and wild vikings (as many jarls as the colours allow)
}
// Note: total hits (loot + 1 extra per house) minus 3 per jarl must be even, or no queue fits.

export type Candidate = { columns: string[]; queue: QueueEntry[]; ships?: ShipSpec[]; raven?: number; avalanche?: number; cart?: number }
export type Found = Candidate & { rate: number; lines: number; par: number }

/** mulberry32: a small, fast seeded random generator. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A stable 32-bit hash of a string (FNV-1a), used to turn dates into seeds. */
export function hashString(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0
  return h
}

export const shuffle = <T>(arr: T[], rand: () => number) => {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]] }
  return arr
}
const COLORS: LootColor[] = ['red', 'blue', 'yellow']
const LETTER: Record<LootColor, string> = { red: 'r', blue: 'b', yellow: 'y' }

/** Always sending the front viking must lose – otherwise the level is not a real puzzle. */
export function naiveLoses(c: Candidate) {
  let s = startGame({ ...c, loot: stacks(c.columns) })
  while (s.status === 'playing') s = selectViking(s, getSelectableVikings(s)[0].id)
  return s.status === 'lost'
}

type Kind = 'loot' | 'stone' | 'house' | 'key' | 'chest' | 'keg' | 'cage' | 'gold'

/** One random candidate, or null when the colours cannot be split evenly over the vikings. */
export function candidate(spec: Spec, rand: () => number): Candidate | null {
  // 1. Which slot holds what. Stones never stand at the very back (they would block nothing).
  const slots = spec.heights.flatMap((h, c) => Array.from({ length: h }, (_, row) => ({ c, row, back: row === 0, front: row === h - 1 })))
  const order = shuffle(slots.map((_, i) => i), rand)
  const kind: Kind[] = slots.map(() => 'loot')
  const color = slots.map(() => COLORS[Math.floor(rand() * 3)])
  // Tide piles first: they may hold neither stones nor locked chests.
  const tidal = spec.heights.map(() => false)
  for (const c of shuffle(spec.heights.map((_, c) => c), rand).slice(0, spec.tides ?? 0)) tidal[c] = true
  let stones = spec.stones ?? 0
  for (const i of order) if (stones > 0 && !slots[i].back && !tidal[slots[i].c]) { kind[i] = 'stone'; stones-- }
  if (stones > 0) return null
  // 0.9: the mine cart carries one pile without stones, outside the tide. Only drawn when asked for.
  const onCart = spec.heights.map(() => false)
  if (spec.cart) {
    const free = spec.heights.map((_, c) => c).filter(c => !tidal[c] && !slots.some((sl, i) => sl.c === c && kind[i] === 'stone'))
    if (!free.length) return null
    onCart[free[Math.floor(rand() * free.length)]] = true
  }
  // Keys and chests: each pair has its own colour, and the key lies in another pile than its chest.
  const pairColours = shuffle([...COLORS], rand)
  for (let k = 0; k < (spec.keys ?? 0); k++) {
    const chest = shuffle([...order], rand).find(i => kind[i] === 'loot' && !slots[i].front && !tidal[slots[i].c])
    if (chest === undefined) return null
    const key = shuffle([...order], rand).find(i => kind[i] === 'loot' && slots[i].c !== slots[chest].c)
    if (key === undefined) return null
    kind[chest] = 'chest'; kind[key] = 'key'
    color[chest] = color[key] = pairColours[k]
  }
  let houses = spec.houses ?? 0
  for (const i of shuffle([...order], rand)) if (houses > 0 && kind[i] === 'loot') { kind[i] = 'house'; houses-- }
  let kegs = spec.kegs ?? 0
  for (const i of shuffle([...order], rand)) if (kegs > 0 && kind[i] === 'loot') { kind[i] = 'keg'; kegs-- }
  if (kegs > 0) return null
  const prisoners: LootColor[] = []
  for (const i of shuffle([...order], rand)) {
    if (prisoners.length < (spec.cages ?? 0) && kind[i] === 'loot') { kind[i] = 'cage'; prisoners.push(COLORS[Math.floor(rand() * 3)]) }
  }
  if (prisoners.length < (spec.cages ?? 0)) return null
  // 0.6: gold and gates. Only drawn when asked for, so older specs give the same levels as before.
  const gate = slots.map(() => 0)
  if (spec.gold) {
    let gold = spec.gold
    for (const i of shuffle([...order], rand)) if (gold > 0 && kind[i] === 'loot') { kind[i] = 'gold'; gold-- }
    if (gold > 0) return null
  }
  if (spec.gates) {
    let gates = spec.gates
    for (const i of shuffle([...order], rand)) {
      if (gates > 0 && kind[i] === 'loot' && !tidal[slots[i].c]) { gate[i] = 2 + Math.floor(rand() * 2); gates-- }
    }
    if (gates > 0) return null
  }
  // 0.7: will-o'-wisps and chains, plain loot outside the tide. Only drawn when asked for.
  const wisp: (LootColor | null)[] = slots.map(() => null)
  const chain = slots.map(() => false)
  const plain = (i: number) => kind[i] === 'loot' && !tidal[slots[i].c] && !onCart[slots[i].c] && !gate[i] && !wisp[i] && !chain[i]
  if (spec.chains) {
    const picked: number[] = []
    for (const i of shuffle([...order], rand)) if (picked.length < 2 * spec.chains && plain(i)) { picked.push(i); chain[i] = true }
    if (picked.length < 2 * spec.chains) return null
    // Pairs form in reading order (pile by pile, back→front); each pair lies in two piles and has one colour.
    picked.sort((a, b) => a - b)
    for (let k = 0; k < picked.length; k += 2) {
      if (slots[picked[k]].c === slots[picked[k + 1]].c) return null
      color[picked[k + 1]] = color[picked[k]]
    }
  }
  if (spec.wisps) {
    let wisps = spec.wisps
    for (const i of shuffle([...order], rand)) {
      if (wisps > 0 && plain(i)) { const others = COLORS.filter(c => c !== color[i]); wisp[i] = others[Math.floor(rand() * 2)]; wisps-- }
    }
    if (wisps > 0) return null
  }
  // 0.8: heavy loot, plain and outside the tide. Only drawn when asked for.
  const heavy = slots.map(() => false)
  if (spec.heavies) {
    let heavies = spec.heavies
    for (const i of shuffle([...order], rand)) if (heavies > 0 && plain(i)) { heavy[i] = true; heavies-- }
    if (heavies > 0) return null
  }
  // 0.9: cave-in items, plain loot in a pile with a neighbour. Only drawn when asked for.
  const cavein = slots.map(() => false)
  if (spec.caveins) {
    if (spec.heights.length < 2) return null
    let caveins = spec.caveins
    for (const i of shuffle([...order], rand)) if (caveins > 0 && plain(i) && !heavy[i]) { cavein[i] = true; caveins-- }
    if (caveins > 0) return null
  }
  // 2. Colours, and how many hits each colour needs.
  const hits: Record<LootColor, number> = { red: 0, blue: 0, yellow: 0 }
  slots.forEach((_, i) => { if (kind[i] !== 'stone' && kind[i] !== 'gold') hits[color[i]] += kind[i] === 'house' || heavy[i] ? 2 : 1 })
  if (COLORS.some(c => hits[c] === 0)) return null // every colour used
  // Gold fills a carry slot of any colour: give it to a colour that is short of an even count.
  for (let g = 0; g < kind.filter(k => k === 'gold').length; g++) {
    const odd = COLORS.find(c => hits[c] % 2 === 1)
    hits[odd ?? COLORS[Math.floor(rand() * 3)]]++
  }
  // Each prisoner carries two of its colour, so the queue needs one viking less of that colour.
  for (const p of prisoners) { if (hits[p] < 2) return null; hits[p] -= 2 }
  // 3. Vikings that exactly cover those hits: a jarl carries 3, a wild viking covers 2 of any colour, the rest 2 each.
  const queue: QueueEntry[] = []
  for (let j = 0; j < (spec.jarls ?? 0); j++) {
    const c = shuffle([...COLORS], rand).find(x => hits[x] >= 3)
    if (!c) return null
    hits[c] -= 3
    queue.push({ kind: 'jarl', color: c })
  }
  for (let w = 0; w < (spec.wilds ?? 0); w++) {
    const c = shuffle([...COLORS], rand).find(x => hits[x] >= 2)
    if (!c) return null
    hits[c] -= 2
    queue.push({ kind: 'wild' })
  }
  if (spec.onlySpecial) {
    // As many jarls as possible; the even rest of each colour goes to wild vikings.
    for (const c of COLORS) {
      let j = Math.floor(hits[c] / 3)
      if ((hits[c] - 3 * j) % 2) j--
      if (j < 0) return null
      for (let k = 0; k < j; k++) queue.push({ kind: 'jarl', color: c })
      hits[c] -= 3 * j
      for (let k = 0; k < hits[c] / 2; k++) queue.push({ kind: 'wild' })
      hits[c] = 0
    }
  }
  for (const c of COLORS) {
    if (hits[c] % 2) return null
    for (let k = 0; k < hits[c] / 2; k++) queue.push(c)
  }
  // 0.9: dwarves stand in for ordinary vikings of their colour (they carry two as well).
  for (let d = 0; d < (spec.dwarfs ?? 0); d++) {
    const plainOnes = queue.map((q, i) => (typeof q === 'string' ? i : -1)).filter(i => i >= 0)
    if (!plainOnes.length) return null
    const i = plainOnes[Math.floor(rand() * plainOnes.length)]
    queue[i] = { kind: 'dwarf', color: queue[i] as LootColor }
  }
  for (let s = 0; s < (spec.scouts ?? 0); s++) queue.push({ kind: 'scout' })
  for (let v = 0; v < (spec.valkyries ?? 0); v++) queue.push({ kind: 'valkyrie' })
  // With the raven, one spare viking makes up for the one it may carry off.
  if (spec.raven) queue.push(COLORS[Math.floor(rand() * 3)])
  // 0.7: every draug brings a spare viking for the item he puts back.
  for (let d = 0; d < (spec.draugs ?? 0); d++) queue.push({ kind: 'draug' }, COLORS[Math.floor(rand() * 3)])
  for (let g = 0; g < (spec.giants ?? 0); g++) queue.push({ kind: 'giant' })
  // 4. Ice: frozen items thaw somewhere in the first part of the raid, never after the last viking.
  const frozen = slots.map(() => 0)
  let ice = spec.ice ?? 0
  for (const i of shuffle([...order], rand)) {
    if (ice > 0 && kind[i] !== 'stone') { frozen[i] = 2 + Math.floor(rand() * Math.max(1, queue.length - 3)); ice-- }
  }
  // 5. Pile strings, back→front.
  let cageNo = 0
  const prisonerOf = slots.map((_, i) => (kind[i] === 'cage' ? prisoners[cageNo++] : null))
  const columns = spec.heights.map((h, c) => (tidal[c] ? '≈' : onCart[c] ? '=' : '') + slots.map((s, i) => ({ s, i })).filter(o => o.s.c === c).map(({ s, i }) => {
    if (kind[i] === 'stone') return 's'
    const letter = kind[i] === 'gold' ? '$' : kind[i] === 'house' ? LETTER[color[i]].toUpperCase() : LETTER[color[i]]
    const prefix = (spec.hidden && s.row < h - 1 && !gate[i] && !wisp[i] && !chain[i] ? '?' : '') + (chain[i] ? '-' : '') + (heavy[i] ? '+' : '') + (cavein[i] ? '@' : '') + (frozen[i] ? `~${frozen[i]}` : '') + (gate[i] ? `%${gate[i]}` : '') +
      (kind[i] === 'key' ? '!' : kind[i] === 'chest' ? '#' : kind[i] === 'keg' ? '*' : '')
    if (kind[i] === 'cage') return `${prefix}&${letter}${LETTER[prisonerOf[i]!]}`
    return prefix + letter + (wisp[i] ? `/${LETTER[wisp[i]!]}` : '')
  }).join(''))
  // 6. A colour ship for one of the colours in the queue.
  let ships: ShipSpec[] | undefined
  const main = spec.mainSlots ?? 3
  if (spec.colourShip) {
    const used = COLORS.filter(c => queue.some(q => q === c || (typeof q !== 'string' && (q.kind === 'jarl' || q.kind === 'dwarf') && q.color === c)))
    ships = [{ slots: main }, { slots: spec.colourShip, color: used[Math.floor(rand() * used.length)] }]
  } else if (main !== 3) ships = [{ slots: main }]
  const mixed = shuffle(queue, rand)
  // A draug among the first three could be sent before anything is taken, and then he does nothing.
  for (let k = 0; k < Math.min(3, mixed.length); k++) {
    const q = mixed[k]
    if (typeof q === 'string' || q.kind !== 'draug' || mixed.length <= 3) continue
    const to = 3 + Math.floor(rand() * (mixed.length - 3))
    ;[mixed[k], mixed[to]] = [mixed[to], mixed[k]]
  }
  return {
    columns, queue: mixed, ships, ...(spec.raven ? { raven: spec.raven } : {}), ...(spec.avalanche ? { avalanche: spec.avalanche } : {}),
    ...(spec.cart ? { cart: spec.cart } : {}),
  }
}

/** Check a candidate against a spec with the solver. Returns the reason when it is rejected. */
export function evaluate(spec: Spec, cand: Candidate): Found | string {
  let loot
  try {
    loot = stacks(cand.columns)
    validateLevelGraph(loot, cand.ships, cand.queue, optionsOf(cand))
  } catch { return 'invalid' } // e.g. a chest whose key ended up behind it
  if (loot.some(l => l.keg && !l.blasts?.length)) return 'keg reaches nothing'
  const r = solve(startGame({ ...cand, loot }))
  if (!r.winnable) return 'unwinnable'
  const lines = r.winningLines + r.losingLines
  const rate = r.winningLines / lines
  if (rate < spec.min) return 'too hard'
  if (rate > spec.max) return 'too easy'
  // Puzzles (0 < min < 1) must not be solved by always sending the front viking.
  if (spec.min > 0 && spec.min < 1 && !naiveLoses(cand)) return 'front-first wins'
  // A colour ship must matter: without it the level has to be clearly harder (or lose outright).
  if (cand.ships && cand.ships.length > 1) {
    const bare = solve(startGame({ ...cand, loot, ships: [cand.ships[0]] }))
    const bareRate = bare.winningLines / (bare.winningLines + bare.losingLines)
    if (bareRate > rate - (spec.min === 1 ? 0.15 : 0.1)) return 'ship does not matter'
  }
  // 0.6: in a puzzle a valkyrie must matter too: without her the level has to be clearly harder (or lose
  // outright). An intro level cannot be lost anyway, so there she only has to be there.
  if (spec.min < 1 && cand.queue.some(q => typeof q !== 'string' && q.kind === 'valkyrie')) {
    const queue = cand.queue.filter(q => typeof q === 'string' || q.kind !== 'valkyrie')
    const bare = solve(startGame({ ...cand, loot, queue }))
    const bareRate = bare.winnable ? bare.winningLines / (bare.winningLines + bare.losingLines) : 0
    if (bareRate > rate - 0.1) return 'valkyrie does not matter'
  }
  // 0.8: in a puzzle the giant must change something: without him the win share has to differ clearly.
  if (spec.min < 1 && cand.queue.some(q => typeof q !== 'string' && q.kind === 'giant')) {
    const queue = cand.queue.filter(q => typeof q === 'string' || q.kind !== 'giant')
    const bare = solve(startGame({ ...cand, loot, queue }))
    const bareRate = bare.winnable ? bare.winningLines / (bare.winningLines + bare.losingLines) : 0
    if (Math.abs(bareRate - rate) < 0.08) return 'giant does not matter'
  }
  // 0.9: in a puzzle a dwarf must matter too: as an ordinary viking of his colour the win share has to differ clearly.
  if (spec.min < 1 && cand.queue.some(q => typeof q !== 'string' && q.kind === 'dwarf')) {
    const queue = cand.queue.map(q => (typeof q !== 'string' && q.kind === 'dwarf' ? q.color : q))
    const bare = solve(startGame({ ...cand, loot, queue }))
    const bareRate = bare.winnable ? bare.winningLines / (bare.winningLines + bare.losingLines) : 0
    if (Math.abs(bareRate - rate) < 0.08) return 'dwarf does not matter'
  }
  return { ...cand, rate, lines, par: r.minWaits ?? 0 }
}

/** The first candidate from `seed` that meets the spec, or null after `tries` attempts. */
export function generate(spec: Spec, seed: number, tries: number): Found | null {
  const rand = rng(seed)
  for (let t = 0; t < tries; t++) {
    const cand = candidate(spec, rand)
    if (!cand) continue
    const f = evaluate(spec, cand)
    if (typeof f !== 'string') return f
  }
  return null
}

/** Turn a found candidate into a playable level. */
export function toLevel(f: Found, name: string, hint: string): Level {
  return {
    name, hint, par: f.par, queue: f.queue, loot: stacks(f.columns),
    ...(f.ships ? { ships: f.ships } : {}), ...(f.raven ? { raven: f.raven } : {}), ...(f.avalanche ? { avalanche: f.avalanche } : {}),
    ...(f.cart ? { cart: f.cart } : {}),
  }
}
