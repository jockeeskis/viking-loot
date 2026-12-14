import { createGame, type GameOptions, type LevelLoot, type LootColor, type QueueEntry, type ShipSpec } from './engine.ts'
import type { LootKind } from './art.ts'

/**
 * `at` is [column, row] on the island; row 0 is furthest back, blockers stand in front.
 * `kind` only changes the look (barrel, chest or house); if omitted it is derived from the id.
 */
export type LevelLootPlaced = LevelLoot & { at: [number, number]; kind?: LootKind }
/** `par` = fewest waiting-slot seats on a winning line (from the solver); it sets the stars. */
export type Level = {
  name: string; hint: string; par: number; loot: LevelLootPlaced[]; queue: QueueEntry[]
  /** Optional since 0.4: ship 0 is the main ship, more ships are colour ships. Default: one ship, three seats. */
  ships?: ShipSpec[]
  /** Optional since 0.5: the raven carries off the longest-waiting viking every N-th move. */
  raven?: number
  /** Optional since 0.8: snow covers the front item of every pile at the end of every N-th move. */
  avalanche?: number
  /** Optional since 0.9: the mine cart rolls out or back in at the end of every N-th move. */
  cart?: number
}

/** The level-wide options of a level (the raven, the avalanche, the cart), for createGame and validateLevelGraph. */
export const optionsOf = (l: Pick<Level, 'raven' | 'avalanche' | 'cart'>): GameOptions => ({
  raven: l.raven, ...(l.avalanche ? { avalanche: l.avalanche } : {}), ...(l.cart ? { cart: l.cart } : {}),
})
/** Start a game of a level, with every level-wide option (ships, raven, avalanche). */
export const startGame = (l: Pick<Level, 'loot' | 'queue' | 'ships' | 'raven' | 'avalanche' | 'cart'>) =>
  createGame(l.loot, l.queue, l.ships, optionsOf(l))

const R: LootColor = 'red', B: LootColor = 'blue', Y: LootColor = 'yellow'
const item = (id: string, color: LootColor, at: [number, number], ...blockedBy: string[]): LevelLootPlaced => ({ id, color, at, blockedBy })
/** A house that takes two hits (two carry slots) before its loot is taken. */
export const house = (id: string, color: LootColor, at: [number, number], ...blockedBy: string[]): LevelLootPlaced =>
  ({ id, color, at, blockedBy, hits: 2, kind: 'house' })
/** A stone: blocks what is behind it and crumbles when any item in `clearedBy` is plundered. */
export const stone = (id: string, at: [number, number], clearedBy: string[], ...blockedBy: string[]): LevelLootPlaced =>
  ({ id, stone: true, clearedBy, at, blockedBy })
/** Loot whose colour is hidden until it becomes reachable. */
export const hidden = (l: LevelLootPlaced): LevelLootPlaced => ({ ...l, hidden: true })
/** Queue entries for the special vikings. */
export const jarl = (color: LootColor): QueueEntry => ({ kind: 'jarl', color })
export const WILD: QueueEntry = { kind: 'wild' }
export const SCOUT: QueueEntry = { kind: 'scout' }
/** 0.6: the valkyrie puts the longest-waiting viking on the main ship last in the queue. */
export const VALK: QueueEntry = { kind: 'valkyrie' }
/** 0.7: the draug puts the most recently plundered item back. */
export const DRAUG: QueueEntry = { kind: 'draug' }
/** 0.7: Danny Dingus plays himself as soon as he reaches the front three and swaps the 🔀 pairs. */
export const DANNY: QueueEntry = { kind: 'danny' }
/** 0.8: the giant moves the front item of the tallest pile to the front of the shortest. */
export const GIANT: QueueEntry = { kind: 'giant' }
/** 0.9: a dwarf digs in from below and takes the back item of a pile, in his colour. */
export const dwarf = (color: LootColor): QueueEntry => ({ kind: 'dwarf', color })
/** A level as it was before Danny Dingus joined it (the regression tests compare these with older numbers). */
export function withoutDanny<L extends { loot: LevelLoot[]; queue: QueueEntry[] }>(l: L): L {
  return {
    ...l,
    queue: l.queue.filter(q => typeof q === 'string' || q.kind !== 'danny'),
    loot: l.loot.map(x => { if (!x.swap) return x; const { swap: _, ...rest } = x; return rest as typeof x }),
  }
}

const code: Record<string, LootColor> = { r: R, b: B, y: Y }

type Token = {
  ch: string; hidden: boolean; frozen: number; key: boolean; chest: boolean; keg: boolean; cage: LootColor | null; gate: number
  chain: boolean; wisp: LootColor | null; swap: boolean; heavy: boolean; cavein: boolean
}
const fresh = (): Omit<Token, 'ch'> => ({ hidden: false, frozen: 0, key: false, chest: false, keg: false, cage: null, gate: 0, chain: false, wisp: null, swap: false, heavy: false, cavein: false })
/**
 * Split a pile string into tokens. Prefixes (any order) apply to the next letter: `?` hidden, `~N` ice,
 * `!` key, `#` locked chest, `*` powder keg, `%N` gate, `-` chain. `&rb` is a red cage holding a blue prisoner,
 * `r/b` a will-o'-wisp switching between red and blue, `^` an item Danny Dingus swaps, `+` heavy loot,
 * `@` an item that causes a cave-in. A leading `≈` marks a tide pile, a leading `=` the mine cart (handled by `stacks`).
 */
function tokens(col: string): Token[] {
  const out: Token[] = []
  let t = fresh()
  for (let i = col.startsWith('≈') || col.startsWith('=') ? 1 : 0; i < col.length; i++) {
    const c = col[i]
    if (c === '?') t.hidden = true
    else if (c === '!') t.key = true
    else if (c === '#') t.chest = true
    else if (c === '*') t.keg = true
    else if (c === '-') t.chain = true
    else if (c === '^') t.swap = true
    else if (c === '+') t.heavy = true
    else if (c === '@') t.cavein = true
    else if (c === '&') {
      const [loot, prisoner] = [col[i + 1], col[i + 2]]
      if (!loot || !prisoner || !/[rby]/.test(loot) || !/[rby]/.test(prisoner)) throw new Error(`"&" needs a cage colour and a prisoner colour in "${col}"`)
      out.push({ ch: loot, ...t, cage: code[prisoner] })
      t = fresh()
      i += 2
    } else if (c === '~' || c === '%') {
      const m = /^\d+/.exec(col.slice(i + 1))
      if (!m) throw new Error(`"${c}" needs a number in "${col}"`)
      if (c === '~') t.frozen = Number(m[0]); else t.gate = Number(m[0])
      i += m[0].length
    } else {
      if (!/[rbyRBYs$]/.test(c)) throw new Error(`Unknown pile letter "${c}" in "${col}"`)
      if (c === '$' && (t.key || t.chest || t.keg || t.gate)) throw new Error(`Gold is plain loot ("${col}")`)
      if (c === 's' && t.gate) throw new Error(`A stone cannot have a gate ("${col}")`)
      if (c === 's' && t.cavein) throw new Error(`A stone cannot cause a cave-in ("${col}")`)
      if ((t.key || t.chest || t.keg) && c !== c.toLowerCase()) throw new Error(`Keys, chests and kegs are ordinary loot, not houses ("${col}")`)
      if (t.chain && !/[rby]/.test(c)) throw new Error(`Only plain loot can be chained ("${col}")`)
      if (t.heavy && (!/[rby]/.test(c) || t.chain || t.key || t.chest || t.keg || t.gate || t.swap || col[i + 1] === '/')) throw new Error(`Heavy loot is plain loot ("${col}")`)
      if (col[i + 1] === '/') {
        // 0.7: a will-o'-wisp, `r/b`.
        const other = col[i + 2]
        if (!/[rby]/.test(c) || !other || !/[rby]/.test(other) || other === c) throw new Error(`"/" needs two different loot colours in "${col}"`)
        t.wisp = code[other]
        i += 2
      }
      out.push({ ch: c, ...t })
      t = fresh()
    }
  }
  return out
}

/**
 * Piles of loot: each string is one column listed back→front. Only the front item of a
 * pile is reachable; each item is blocked by the one directly in front of it.
 *
 * Letters: `r b y` loot · `R B Y` a house in that colour (two hits) · `s` a stone ·
 * `?` before a letter hides that item's colour until it is reachable.
 * 0.4: `!r` a red key · `#r` a red chest, locked until every key of the same colour is taken ·
 * `~3r` red loot frozen until move 3 starts. Prefixes combine, e.g. `?~2b`.
 * 0.5: `*r` a red powder keg (clears stones, ice and tarps within a row of it, in its own and the
 * neighbouring piles) · `&rb` a red cage with a blue prisoner · a pile starting with `≈` is a tide pile
 * (no blocking inside it: the tide decides which item is in front).
 * 0.6: `$` gold (any viking may take it) · `%3r` a red item behind Valhalla's gate, which opens when
 * three other red items have been taken anywhere on the island.
 * 0.7: `r/b` a will-o'-wisp, red now and blue after the next move, switching after every move ·
 * `-r` a red item in a chain: chained items pair up in reading order (first with second, third with
 * fourth, piles left to right and back→front) and are only taken together · `^r` an item Danny Dingus
 * swaps when he reaches the front three; pairs form in reading order like chains (at most two pairs).
 * 0.8: `+r` heavy red loot – it fills both carry slots of a normal viking.
 * 0.9: a pile starting with `=` rides the mine cart (only reachable while the cart is in; set the level's
 * `cart`) · `@r` a red item that causes a cave-in: taking it covers the front items of the neighbouring
 * piles with rock for the next move.
 * A stone crumbles when an item next to it (in a neighbouring pile, at about the same
 * depth) is plundered. What stands behind a stone also stays behind the item in front of
 * the stone, so a pile is always emptied front to back.
 */
export function stacks(columns: string[]): LevelLootPlaced[] {
  const n = columns.length
  const piles = columns.map(tokens)
  // 2–3 piles sit in the middle of the 4-wide island; 4 piles use every column.
  const xOf = (c: number) => (n === 1 ? 1.5 : n >= 4 ? (c * 3) / (n - 1) : 0.5 + (c * 2) / (n - 1))
  const yOf = (c: number, row: number) => (row * 3) / Math.max(1, piles[c].length - 1)
  const idOf = (c: number, row: number) => `c${c + 1}-${row + 1}`
  const keysOf = (color: LootColor) => piles.flatMap((p, c) => p.flatMap((t, row) => (t.key && code[t.ch] === color ? [idOf(c, row)] : [])))
  const tidal = columns.map(col => col.startsWith('≈'))
  const onCart = columns.map(col => col.startsWith('='))
  /** 0.9: a cave-in covers the fronts of the neighbouring piles, so it lists every loot item there. */
  const caveinOf = (c: number) => [c - 1, c + 1].filter(nc => nc >= 0 && nc < n).flatMap(nc => piles[nc].flatMap((t, r) => (t.ch === 's' ? [] : [idOf(nc, r)])))
  const tideIndex = (c: number) => tidal.slice(0, c).filter(Boolean).length
  /** Stones, ice and tarps a keg at (c, row) reaches: its own and the neighbouring piles, within one row. */
  const blastOf = (c: number, row: number) => {
    const reach = 3 / Math.max(1, piles[c].length - 1) + 0.01
    const out: string[] = []
    for (const nc of [c - 1, c, c + 1]) {
      if (nc < 0 || nc >= n) continue
      piles[nc].forEach((t, r) => {
        if ((nc === c && r === row) || Math.abs(yOf(nc, r) - yOf(c, row)) > reach) return
        if (t.ch === 's' || t.frozen || t.hidden) out.push(idOf(nc, r))
      })
    }
    return out
  }
  // 0.7: chained items pair up in reading order.
  const chained = piles.flatMap((p, c) => p.flatMap((t, row) => (t.chain ? [idOf(c, row)] : [])))
  if (chained.length % 2) throw new Error(`Chained items come in pairs (${chained.length} found)`)
  const partnerOf = (id: string) => { const k = chained.indexOf(id); return k < 0 ? undefined : chained[k ^ 1] }
  const swapped = piles.flatMap((p, c) => p.flatMap((t, row) => (t.swap ? [idOf(c, row)] : [])))
  if (swapped.length % 2) throw new Error(`Danny's swaps come in pairs (${swapped.length} found)`)
  const swapOf = (id: string) => { const k = swapped.indexOf(id); return k < 0 ? undefined : swapped[k ^ 1] }
  return piles.flatMap((pile, c) => pile.map(({ ch, hidden, frozen, key, chest, keg, cage, gate, wisp, heavy, cavein }, row) => {
    const id = idOf(c, row)
    const at: [number, number] = [xOf(c), yOf(c, row)]
    // Blocked by everything in front up to and including the first non-stone item (not in a tide pile).
    const blockedBy: string[] = []
    for (let k = row + 1; k < pile.length && !tidal[c]; k++) {
      blockedBy.push(idOf(c, k))
      if (pile[k].ch !== 's') break
    }
    if (tidal[c] && (ch === 's' || chest)) throw new Error(`No stones or locked chests in a tide pile ("${columns[c]}")`)
    if (onCart[c] && ch === 's') throw new Error(`No stones in the mine cart ("${columns[c]}")`)
    if (ch === 's') {
      // Cleared by the closest non-stone item(s) in each neighbouring pile.
      const clearedBy: string[] = []
      for (const nc of [c - 1, c + 1]) {
        if (nc < 0 || nc >= n) continue
        const cands = piles[nc].map((t, r) => ({ r, t, d: Math.abs(yOf(nc, r) - at[1]) })).filter(o => o.t.ch !== 's')
        const best = Math.min(...cands.map(o => o.d))
        cands.filter(o => o.d === best).forEach(o => clearedBy.push(idOf(nc, o.r)))
      }
      return stone(id, at, clearedBy, ...blockedBy)
    }
    if (ch === '$') {
      let g: LevelLootPlaced = { id, gold: true, at, blockedBy }
      if (hidden) g = { ...g, hidden: true }
      if (frozen) g = { ...g, frozen }
      if (tidal[c]) g = { ...g, tidePile: tideIndex(c) }
      if (onCart[c]) g = { ...g, cart: true }
      if (cavein) g = { ...g, cavein: caveinOf(c) }
      return g
    }
    const color = code[ch.toLowerCase()]
    let l = ch === ch.toUpperCase() ? house(id, color, at, ...blockedBy) : item(id, color, at, ...blockedBy)
    if (gate) l = { ...l, gate }
    if (hidden) l = { ...l, hidden: true }
    if (frozen) l = { ...l, frozen }
    if (key) l = { ...l, key: true, kind: 'key' }
    if (keg) l = { ...l, keg: true, blasts: blastOf(c, row), kind: 'keg' }
    if (cage) l = { ...l, cage, kind: 'cage' }
    if (wisp) l = { ...l, wisp, kind: 'wisp' }
    if (heavy) l = { ...l, heavy: true, kind: 'heavy' }
    const partner = partnerOf(id)
    if (partner) l = { ...l, chain: partner }
    const swapWith = swapOf(id)
    if (swapWith) l = { ...l, swap: swapWith }
    if (tidal[c]) l = { ...l, tidePile: tideIndex(c) }
    if (onCart[c]) l = { ...l, cart: true }
    if (cavein) l = { ...l, cavein: caveinOf(c) }
    if (chest) {
      const lockedBy = keysOf(color)
      if (!lockedBy.length) throw new Error(`Chest ${id} has no ${color} key in the level`)
      l = { ...l, lockedBy, kind: 'chest' }
    }
    return l
  }))
}

/** A full grid; each string is one row (back→front), one letter per column. */
function grid(rows: string[]): LevelLootPlaced[] {
  return rows.flatMap((row, r) => [...row].map((ch, c) => item(`r${r + 1}c${c + 1}`, code[ch], [c, r])))
}

// Progression (ui-settings.md §6): colours and the queue first, waiting slots from level 2,
// blocked loot from level 3, then real puzzles. Filling the third waiting slot loses.
export const levels: Level[] = [
  {
    name: 'Kustbyn',
    par: 0,
    hint: 'Välj en av de tre främsta vikingarna. Den plundrar två skatter i sin färg.',
    queue: [R, B, Y, B, R, Y, R, B],
    loot: grid(['rbyr', 'byrb', 'rbby', 'yrbr']),
  },
  {
    name: 'Bryggan',
    par: 0,
    hint: 'De blå skatterna står bakom tunnorna. En viking utan byte väntar på skeppet – men fyll aldrig alla tre platser!',
    queue: [B, Y, R],
    loot: [
      item('b1', B, [0.5, 1.5], 'r1'), item('b2', B, [2.5, 1.5], 'r2'),
      item('r1', R, [0.5, 2.5]), item('y1', Y, [1.5, 2]), item('r2', R, [2.5, 2.5]),
      item('y2', Y, [1.5, 3]),
    ],
  },
  {
    name: 'Handelsbyn',
    par: 0,
    hint: 'Låsta skatter kan bara plundras när skatten framför är borta. Börja framifrån.',
    queue: [Y, R, B, Y],
    loot: [
      item('y3', Y, [0.5, 0], 'b1'), item('y4', Y, [2.5, 0], 'b2'),
      item('b1', B, [0.5, 1], 'r1'), item('b2', B, [2.5, 1], 'r2'),
      item('r1', R, [0.5, 2], 'y1'), item('r2', R, [2.5, 2], 'y2'),
      item('y1', Y, [0.5, 3]), item('y2', Y, [2.5, 3]),
    ],
  },
  {
    name: 'Fiskeläget',
    par: 1,
    hint: 'Tre högar och sex vikingar. Fel ordning fyller skeppet – tänk ett drag framåt.',
    queue: [R, Y, B, Y, R, B],
    loot: stacks(['rryy', 'byry', 'bbbr']),
  },
  {
    name: 'Fästet',
    par: 1,
    hint: 'Bara två säkra väntplatser. Vem ska vänta på skeppet – och vem öppnar vägen?',
    queue: [B, B, R, Y, Y, R],
    loot: stacks(['ryyybb', 'rrbryb']),
  },
  {
    name: 'Stora räden',
    par: 2,
    hint: 'Två höga högar, åtta vikingar och bara två säkra väntplatser. Planera hela räden.',
    queue: [Y, B, Y, B, B, R, Y, R],
    loot: stacks(['ryrrbbyb', 'yyybyrbb']),
  },
  // 7–12 were found with `npm run generate-levels` (target win share per level, front-only play loses).
  {
    name: 'Klosterön',
    par: 1,
    hint: 'Tre högar igen – men nu måste du välja vem som får vänta. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [B, R, B, DANNY, Y, R],
    loot: stacks(['rr^b', 'bbyr', 'b^ry']),
  },
  {
    name: 'Bärnstensviken',
    par: 1,
    hint: 'Tre lika höga högar. Räkna färgerna innan du skickar ut någon.',
    queue: [R, R, Y, B, Y, R],
    loot: stacks(['yrrr', 'yrbr', 'yybr']),
  },
  {
    name: 'Vintermarknaden',
    par: 2,
    hint: 'Fyra högar fyller hela ön. Öppna vägen för vikingarna längre bak i kön.',
    queue: [Y, Y, Y, B, R, B, B, R],
    loot: stacks(['bbbr', 'yrbr', 'yybr', 'yyby']),
  },
  {
    name: 'Jarlens gård',
    par: 2,
    hint: 'Höga högar och sju vikingar. Spara väntplatserna tills de verkligen behövs. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [B, R, Y, Y, R, DANNY, Y, B],
    loot: stacks(['yb^bbr', '^yyyy', 'rrrby']),
  },
  {
    name: 'Runstensfältet',
    par: 1,
    hint: 'Fyra högar och åtta vikingar. Det säkra draget är sällan det första.',
    queue: [R, B, R, Y, B, R, R, Y],
    loot: stacks(['yyrr', 'brrr', 'bryr', 'bbyr']),
  },
  {
    name: 'Kungsgården',
    par: 2,
    hint: 'Den sista räden. Varje val räknas – planera hela vägen till sista skatten.',
    queue: [Y, R, R, B, Y, B, Y, Y],
    loot: stacks(['byybyy', 'byyr', 'rryrby']),
  },
  // ---------- Fjordarna (0.3) ----------
  // Found with `npm run generate-levels`: each mechanic first on a level that cannot be lost, then in a puzzle.
  {
    name: 'Fjordmynningen',
    par: 0,
    hint: 'Husen tål två hugg. En viking med två tomma platser tar ett helt hus.',
    queue: [Y, B, R, Y, Y],
    loot: stacks(['byY', 'yb', 'Yrr']),
  },
  {
    name: 'Båthusen',
    par: 1,
    hint: 'Ett halvt uppbrutet hus kan en annan viking i samma färg göra klart.',
    queue: [R, Y, B, R, Y, B, B],
    loot: stacks(['yrBb', 'brr', 'YryB']),
  },
  {
    name: 'Stenbrottet',
    par: 0,
    hint: 'Stenen rasar när du plundrar något bredvid den – och den kostar ingen bärplats.',
    queue: [B, Y, Y, R],
    loot: stacks(['yrr', 'yys', 'bby']),
  },
  {
    name: 'Klipporna',
    par: 1,
    hint: 'Vilken skatt bredvid stenarna ska bort först? Fel ordning lämnar vikingar väntande.',
    queue: [R, Y, R, Y, B],
    loot: stacks(['yrsr', 'ybrb', 'yysr']),
  },
  {
    name: 'Jarlens hall',
    par: 1,
    hint: 'Jarlen Harald bär tre skatter. Skicka honom när tre i hans färg går att nå.',
    queue: [jarl(Y), B, R, R],
    loot: stacks(['byb', 'rrr', 'yyr']),
  },
  {
    name: 'Mjödsalen',
    par: 2,
    hint: 'Jarlen står sist i kön. Se till att hans tre skatter ligger framme när han kommer.',
    queue: [B, R, B, R, B, R, R, jarl(Y)],
    loot: stacks(['ryrr', 'ybbr', 'rrbr', 'bByr']),
  },
  {
    name: 'Regnbågsbron',
    par: 0,
    hint: 'Ylva tar färgen från den första skatten hon når – räknat från högen längst till vänster.',
    queue: [B, WILD, Y, R],
    loot: stacks(['rrr', 'br', 'byy']),
  },
  {
    name: 'Regnbågsstranden',
    par: 1,
    hint: 'Ylva kan ta hand om en färg som annars blir över. Välj noga när hon går.',
    queue: [Y, B, Y, B, WILD, R, B],
    loot: stacks(['yBrr', 'bbby', 'byBy']),
  },
  {
    name: 'Dimmans vik',
    par: 0,
    hint: 'Skatterna under presenning visar sin färg först när vägen fram till dem är fri.',
    queue: [Y, R, R, B],
    loot: stacks(['?r?yr', '?by', '?r?br']),
  },
  {
    name: 'Dimfjorden',
    par: 2,
    hint: 'Fyra högar i dimma. Planera med det du ser – och håll en plats ledig på skeppet. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [B, Y, B, Y, DANNY, B, B, R, R],
    loot: stacks(['?r?b?b^b', '?b?y?rb', '?b?b?yr', '?y?b?y^r']),
  },
  {
    name: 'Stormnäset',
    par: 1,
    hint: 'Hus, sten, dimma och en jarl – allt du har lärt dig på en och samma ö. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [Y, R, R, R, Y, DANNY, B, jarl(R), B],
    loot: stacks(['?y?b?rr', '?b?R?r^r', '?y?Y?br', '?rs?r^b']),
  },
  {
    name: 'Valhalls port',
    par: 0,
    hint: 'Den sista räden: Ylva, Harald, hus och stenar. Tre stjärnor kräver en räd helt utan väntan.',
    queue: [Y, Y, B, R, B, WILD, R, Y, jarl(R)],
    loot: stacks(['?y?r?ysR', '?B?b?yy', '?ys?rr', '?B?r?r?by']),
  },
  // ---------- Isriket (0.4): keys, ice, colour ships and the scout – introduced one at a time, then mixed ----------
  {
    name: 'Nyckelviken',
    par: 0,
    hint: 'Den röda kistan har ett rött hänglås. Plundra den röda nyckeln, så flyger den dit och låser upp kistan.',
    queue: [Y, B, R, R],
    loot: stacks(['ryy', '#rb', 'br!r']),
  },
  {
    name: 'Skattkammaren',
    par: 2,
    hint: 'Två kistor, två nycklar. Vilken nyckel behöver du först?',
    queue: [R, B, B, Y, B, Y],
    loot: stacks(['yybb', '!brb!y', '#b#ybr']),
  },
  {
    name: 'Isbryggan',
    par: 0,
    hint: 'Isen smälter lite för varje viking du skickar. Siffran visar hur många drag som är kvar.',
    queue: [R, R, B, Y],
    loot: stacks(['yyb', 'rb', 'rr~2r']),
  },
  {
    name: 'Frusna fjärden',
    par: 2,
    hint: 'Skicka inte en viking till isen för tidigt – då får den sitta och vänta på skeppet.',
    queue: [Y, B, R, R, Y, B],
    loot: stacks(['brbr', 'yyb~4r', 'yyr~4b']),
  },
  {
    name: 'Snäckans hamn',
    par: 1,
    hint: 'Det lilla skeppet tar bara blå vikingar. Där kan de vänta tryggt.',
    queue: [B, Y, B, R],
    ships: [{ slots: 3 }, { slots: 2, color: B }],
    loot: stacks(['bby', 'rb', 'bry']),
  },
  {
    name: 'Seglarnas sund',
    par: 2,
    hint: 'Två trygga platser för gula vikingar – alla andra måste rymmas på det stora skeppet.',
    queue: [R, B, B, B, R, B, Y, Y],
    ships: [{ slots: 3 }, { slots: 2, color: Y }],
    loot: stacks(['bybr', 'bbyr', 'bbyr', 'bryb']),
  },
  {
    name: 'Spejarklippan',
    par: 0,
    hint: 'Sigrid bär ingenting, men när du skickar henne visar hon alla dolda skatter.',
    queue: [SCOUT, R, B, Y, B],
    loot: stacks(['?r?ry', '?by', '?b?bb']),
  },
  {
    name: 'Snöstormen',
    par: 1,
    hint: 'Allt är dolt i snön. Skicka Sigrid när du behöver se – men hon tar en plats i kön tills dess.',
    queue: [Y, Y, R, Y, SCOUT, B, B, Y, R, B],
    loot: stacks(['?r?y?by', '?b?b?by', '?r?y?bY', '?r?r?bY']),
  },
  {
    name: 'Glaciären',
    par: 2,
    hint: 'Nyckel, kista och is på samma ö. Tänk på i vilket drag isen släpper. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [Y, R, R, Y, Y, DANNY, R, B, B],
    loot: stacks(['rbyb', '^b!r^y~3y', '#r~2ryb', 'ryyr']),
  },
  {
    name: 'Norrskenet',
    par: 2,
    hint: 'Hus, sten och ett litet rött skepp med en enda plats. Vem behöver den mest?',
    queue: [R, R, B, R, B, Y, Y, Y],
    ships: [{ slots: 3 }, { slots: 1, color: R }],
    loot: stacks(['yyrb', 'yybs', 'rryb', 'Rrby']),
  },
  {
    name: 'Ishallen',
    par: 2,
    hint: 'Dold kista, frusen skatt och Harald i slutet av kön. Sigrid hjälper dig att planera. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [R, SCOUT, Y, R, R, DANNY, B, Y, Y, jarl(B)],
    ships: [{ slots: 3 }, { slots: 1, color: B }],
    loot: stacks(['?r?~2y?by', '?r?r?#r?b^b', '?!r?y?b^y', '?r?b?yy']),
  },
  {
    name: 'Ymers hjärta',
    par: 3,
    hint: 'Den sista räden i isen: allt du har lärt dig, på en och samma ö.',
    queue: [Y, Y, Y, Y, B, WILD, B, jarl(R), Y, SCOUT],
    ships: [{ slots: 3 }, { slots: 1, color: Y }],
    loot: stacks(['?y?#b?y?yr', '?~6y?Y?rb', '?~8B?y?rs', '?y?b?!b?yy']),
  },
  // ---------------------------------------------------------------- Muspelheim (0.5)
  {
    name: 'Krutkällaren',
    par: 0,
    hint: 'Krutfatet smäller när det plundras – stenen bredvid rasar med en gång.',
    queue: [R, Y, B, R],
    loot: stacks(['ryr', 'bys', 'br*r']),
  },
  {
    name: 'Svavelgruvan',
    par: 1,
    hint: 'Två krutfat. Vilken sten behöver bort först – och vilket fat ska smälla när?',
    queue: [R, Y, R, Y, R, B, B],
    loot: stacks(['bs*by', 'byry', '*rryb', 'rsrr']),
  },
  {
    name: 'Askstranden',
    par: 0,
    hint: 'Var tredje drag sköljer vågen den främsta skatten i våghögen längst bak.',
    queue: [B, Y, R, Y],
    loot: stacks(['yby', 'br', '≈yyr']),
  },
  {
    name: 'Glödvikarna',
    par: 2,
    hint: 'Två våghögar. Räkna dragen – vad står främst när du behöver det?',
    queue: [Y, B, B, B, B, R, Y, R, R],
    loot: stacks(['brbb', '≈rbrrb', '≈bybr', 'yyybr']),
  },
  {
    name: 'Fångvaktarens hydda',
    par: 0,
    hint: 'Plundra buren så kliver fången fram först i kön.',
    queue: [B, R, B],
    loot: stacks(['&ryrb', 'bb', 'yyb']),
  },
  {
    name: 'Bojhamnen',
    par: 2,
    hint: 'Två burar, två fångar. Vem ska släppas ut först?',
    queue: [B, B, Y, Y, R, R],
    loot: stacks(['y&ybby', 'brbb', 'r&yyyr', 'bryb']),
  },
  {
    name: 'Korpberget',
    par: 0,
    hint: 'Korpen kommer var tredje drag och tar den viking som väntat längst.',
    queue: [Y, B, R, Y, R],
    raven: 3,
    loot: stacks(['yrb', 'rb', 'rry']),
  },
  {
    name: 'Hugins klippa',
    par: 1,
    hint: 'Korpen kan rädda en plats – eller ta en viking du behöver. Tänk på när den kommer.',
    queue: [R, R, Y, B, Y, B, B, Y, R],
    raven: 3,
    loot: stacks(['bbbb', 'rrry', 'byry', 'rbry']),
  },
  {
    name: 'Lavafloden',
    par: 2,
    hint: 'Krutfat, tidvatten och ett hus. Låt vågen jobba åt dig. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [B, R, B, Y, Y, DANNY, B, R, R],
    loot: stacks(['brbr', '≈yBrr', 'y*ybr', '^y^rsb']),
  },
  {
    name: 'Rökslöjan',
    par: 2,
    hint: 'Allt är dolt i röken, en fånge väntar i sin bur och korpen kretsar.',
    queue: [B, R, B, R, Y, R, B, R],
    raven: 4,
    loot: stacks(['?b?b?rr', '?&by?r?by', '?r?b?ry', '?r?y?by']),
  },
  {
    name: 'Eldfjället',
    par: 1,
    hint: 'Is i elden, krutfat, en bur och tidvatten – allt på en och samma ö. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [B, Y, B, B, R, Y, Y, DANNY, Y],
    loot: stacks(['rY^yy', '*r~3bsb^b', 'b^y^br', '≈ryy&yrb']),
  },
  {
    name: 'Surts smedja',
    par: 1,
    hint: 'Den sista räden: allt du har lärt dig, i eldjättens smedja.',
    queue: [B, Y, Y, R, R, SCOUT, R, R, jarl(B)],
    raven: 4,
    loot: stacks(['?b?b?r?y&yb', '≈?b?*r?ry', '?y?b?Rs', '?r?rs?rb']),
  },
  // ---------------------------------------------------------------- Asgård (0.6)
  {
    name: 'Guldstranden',
    par: 0,
    hint: 'Guldet har ingen färg – vilken viking som helst kan ta det. Det kostar en bärplats som allt annat.',
    queue: [R, B, B, Y],
    loot: stacks(['$yb', 'bb', 'brr']),
  },
  {
    name: 'Skattkammaren',
    par: 1,
    hint: 'Två guldhögar. Vem ska ta guldet – och vem behöver platsen till sin egen färg?',
    queue: [B, Y, B, R, Y, R, Y, B],
    loot: stacks(['ybry', '$ybb', 'ybrb', 'rb$y']),
  },
  {
    name: 'Portvakten',
    par: 1,
    hint: 'Valhalls port öppnas när två andra röda skatter har plundrats – var som helst på ön.',
    queue: [B, Y, R, R],
    loot: stacks(['y%2rb', 'br', 'rry']),
  },
  {
    name: 'Einherjarnas gård',
    par: 2,
    hint: 'Två portar i olika färger. Plundra rätt färg i rätt ordning, så öppnas de i tid.',
    queue: [Y, B, B, R, B, R, Y, Y],
    loot: stacks(['%2yyby', 'brbb', 'y%3rby', 'rrby']),
  },
  {
    name: 'Valkyrieklippan',
    par: 1,
    hint: 'Valkyrian bär ingenting. Hon lyfter den som väntat längst tillbaka till kön – med lasten kvar.',
    queue: [Y, Y, R, VALK, B],
    loot: stacks(['ybr', 'yy', 'yrb']),
  },
  {
    name: 'Vingarnas fjord',
    par: 2,
    hint: 'Skicka valkyrian när skeppet börjar bli fullt – men vikingen hon lyfter kommer tillbaka.',
    queue: [R, Y, VALK, Y, R, Y, R, B, B, B],
    loot: stacks(['bbyr', 'ybrbr', 'ryry', 'yyrbb']),
  },
  {
    name: 'Gyllene porten',
    par: 0,
    hint: 'Guld, en port och ett hus. Guldet räknas inte när porten räknar sin färg.',
    queue: [R, R, Y, B, Y, Y, R, Y, B],
    loot: stacks(['byyr', 'b$Rb', 'rryy', 'by%3yry']),
  },
  {
    name: 'Vindarnas tinne',
    par: 2,
    hint: 'Korpen tar, valkyrian lyfter och isen smälter. Håll räkningen på dragen. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [R, VALK, R, Y, DANNY, B, B, B, B, Y, B],
    raven: 4,
    loot: stacks(['^rbb^b', '^yb^ry', 'brb~5y', 'rbby']),
  },
  {
    name: 'Dimmans port',
    par: 2,
    hint: 'Allt är dolt utom porten. Nyckeln, kistan och porten – i vilken ordning?',
    queue: [R, Y, Y, Y, R, R, R, B],
    loot: stacks(['?!y?y?rb', '?r?r%2r?rr', '?r?r?ys', '?b?y?#yy']),
  },
  {
    name: 'Regnbågsvågen',
    par: 0,
    hint: 'Tidvatten, en fånge, guld och en valkyria. Vågen bestämmer vad som står främst. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [B, R, R, B, R, VALK, B, DANNY, Y, Y],
    loot: stacks(['≈rbbr', 'brby&ry', 'yb^ry', 'r^yy$b']),
  },
  {
    name: 'Bifrosts fäste',
    par: 1,
    hint: 'Jarlen, ett krutfat, guld, en port och valkyrian – nästan allt på en gång.',
    queue: [B, Y, Y, VALK, jarl(B), R, B, B, R],
    loot: stacks(['bbrbb', '$*yyb', 'bsry', '%2ybbbr']),
  },
  {
    name: 'Valhalls portar',
    par: 2,
    hint: 'Den sista räden: två portar, guld, Ylva, Sigrid och valkyrian – och allt är dolt.',
    queue: [Y, VALK, B, R, Y, SCOUT, Y, B, B, R, WILD, Y],
    loot: stacks(['?b?y?b?br', '?y?r?b?$%2y', '?b?$?Y?y%3y', '?r?b?yb']),
  },
  // ---------------------------------------------------------------- Niflheim (0.7)
  {
    name: 'Dimmans strand',
    par: 0,
    hint: 'Irrblosset byter färg efter varje drag. Skicka vikingen i den färg det lyser i just nu.',
    queue: [Y, B, Y, R],
    loot: stacks(['byy', 'yy', 'rrb/y']),
  },
  {
    name: 'Irrblosskärret',
    par: 2,
    hint: 'Två irrbloss. Räkna dragen: vilken färg lyser de i när din viking kommer fram?',
    queue: [R, R, Y, Y, B, R, Y, B],
    loot: stacks(['rbr/yr', 'yybb', 'ybyy', 'rrr/yy']),
  },
  {
    name: 'Kedjebron',
    par: 1,
    hint: 'Två kedjade skatter tas alltid tillsammans – av en viking med två lediga platser.',
    queue: [R, Y, Y, B],
    loot: stacks(['yr-y', 'b-y', 'rby']),
  },
  {
    name: 'Smedens bojor',
    par: 2,
    hint: 'Två kedjor. En viking som redan bär något får inte plats med båda skatterna.',
    queue: [B, B, B, R, R, Y, R, Y],
    loot: stacks(['yr-yb', 'b-yyb', '-rbrb', '-rrrb']),
  },
  {
    name: 'Draugens hög',
    par: 0,
    hint: 'Draugen lägger tillbaka den senast plundrade skatten. Skicka honom när det gör minst skada.',
    queue: [R, Y, R, R, DRAUG, B, Y],
    loot: stacks(['bby', 'yr', 'rrr']),
  },
  {
    name: 'Gravfältet',
    par: 1,
    hint: 'Väntar en viking i rätt färg på skeppet när draugen kommer, tar den skatten igen direkt – och platsen blir fri.',
    queue: [Y, R, Y, Y, R, DRAUG, B, B, B, Y],
    loot: stacks(['yryr', 'bbry', 'yyyy', 'byrb']),
  },
  {
    name: 'Frostdimman',
    par: 2,
    hint: 'Ett irrbloss, en kedja och ett hus. Håll ordning på färgerna.',
    queue: [B, R, B, B, Y, B, B, Y, R],
    loot: stacks(['r-by/bB', 'byyb', '-bybr', 'rbbrb']),
  },
  {
    name: 'Isgraven',
    par: 2,
    hint: 'Is, ett irrbloss och en draug. Här är tajming allt. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [Y, Y, B, DRAUG, B, DANNY, B, Y, R, Y, R],
    loot: stacks(['bryb', 'y^r~5yy', 'yy^by', 'yr/yrb']),
  },
  {
    name: 'Gjallarbron',
    par: 2,
    hint: 'Allt är dolt utom porten. En kedja och guld väntar på andra sidan bron.',
    queue: [B, R, Y, R, B, R, B, Y, B],
    loot: stacks(['?b?y?rb', '%2b?b?b?rr', '?y?b-r$', '-r?r?y?by']),
  },
  {
    name: 'Nidhöggs rötter',
    par: 1,
    hint: 'Tidvatten, en kedja och en draug. Både vågen och draugen ändrar vad som står främst. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [B, R, B, Y, DANNY, Y, DRAUG, R, R, Y, R, B],
    loot: stacks(['≈rrbrr', 'r-yrr', 'y-yyb', 'bb^yy^r']),
  },
  {
    name: 'Hels grind',
    par: 3,
    hint: 'Två irrbloss, en nyckel, en sten och valkyrian. Låt valkyrian köpa dig tid.',
    queue: [R, VALK, R, Y, B, R, R, B, B, Y],
    loot: stacks(['rrbsy', 'byrr', 'yb#rbb', '!ry/brr/yb']),
  },
  {
    name: 'Nåstrand',
    par: 2,
    hint: 'Den sista räden: irrbloss, kedja, draug, port och jarlen – och allt är dolt.',
    queue: [R, B, R, B, jarl(Y), DRAUG, R, Y, R, Y, Y],
    loot: stacks(['?r?yr/b?yy', '?r?y-y?rr', '?r?b?b?rb', '?y?b-y%2r']),
  },
  // ---------------------------------------------------------------- Jotunheim (0.8)
  {
    name: 'Fjällfoten',
    par: 0,
    hint: 'Den tunga skatten fyller båda bärplatserna. Skicka en viking som inte bär något än.',
    queue: [Y, B, R, R],
    loot: stacks(['rby', 'y+r', 'rb']),
  },
  {
    name: 'Klippbranten',
    par: 2,
    hint: 'Två tunga skatter. En viking som redan tagit en vanlig skatt orkar inte lyfta dem.',
    queue: [R, Y, R, B, R, R, B, B, B],
    loot: stacks(['bbrr', 'br+rr', 'rybb', 'yrb+b']),
  },
  {
    name: 'Snöfältet',
    par: 1,
    hint: 'Var tredje drag rasar snön och täcker det som står främst. Under nästa drag går det inte att ta – sedan har den smält.',
    queue: [R, B, Y, B, B],
    avalanche: 3,
    loot: stacks(['rb', 'ryb', 'ybb']),
  },
  {
    name: 'Lavinbranten',
    par: 2,
    hint: 'Räkna dragen till nästa snöskred. Vem ska stå och vänta när snön ligger? 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [B, R, B, DANNY, R, B, R, B, Y],
    avalanche: 3,
    loot: stacks(['brbr', 'rbyb', 'r^rbb', '^bbry']),
  },
  {
    name: 'Jättestigen',
    par: 1,
    hint: 'Jätten bär ingenting. Han lyfter den främsta skatten i den högsta högen och ställer den framför den lägsta.',
    queue: [GIANT, Y, R, R, B],
    loot: stacks(['rrr', 'by', 'ybr']),
  },
  {
    name: 'Jättarnas lekplats',
    par: 2,
    hint: 'Jätten kan öppna en väg – eller stänga en. Skicka honom när högarna står rätt.',
    queue: [B, B, GIANT, Y, Y, B, R, Y, Y],
    loot: stacks(['yyyy', 'ybby', 'bybr', 'bbry']),
  },
  {
    name: 'Isfallet',
    par: 2,
    hint: 'En tung skatt, ett hus och snö vart femte drag.',
    queue: [B, R, Y, Y, B, R, R, R, B],
    avalanche: 5,
    loot: stacks(['bRrr', 'yrrb', '+bybr', 'yyrb']),
  },
  {
    name: 'Stenbrottet',
    par: 2,
    hint: 'Jätten, en tung skatt och is. Vad ställer jätten framför – och när?',
    queue: [Y, B, GIANT, Y, Y, B, Y, B, R, R],
    loot: stacks(['r~3yyb', 'yy+yr', 'bryb', 'ybbrb']),
  },
  {
    name: 'Utgård',
    par: 1,
    hint: 'Allt är dolt utom porten. Guld finns någonstans – och snön kommer vart femte drag.',
    queue: [Y, R, Y, B, Y, Y, R, Y, B],
    avalanche: 5,
    loot: stacks(['?b?r?by', '?$?y?r?yr', '?r?y%2yy', '?y?b?y?yy']),
  },
  {
    name: 'Bergakungens sal',
    par: 1,
    hint: 'Jätten, ett krutfat, en sten och ett irrbloss. Allt flyttar sig här inne.',
    queue: [Y, R, R, Y, GIANT, R, B, R, Y],
    loot: stacks(['yrryy', 'r*rsy', 'yrry', 'brb/rr']),
  },
  {
    name: 'Vinterpasset',
    par: 5,
    hint: 'Två tunga skatter, en nyckel, valkyrian och snö vart fjärde drag. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [Y, Y, R, VALK, Y, Y, B, DANNY, Y, B, Y, R],
    avalanche: 4,
    loot: stacks(['b#y^byy', 'ryry', '+yy!yrb', '+yy^rb']),
  },
  {
    name: 'Trymheim',
    par: 2,
    hint: 'Den sista räden: tung skatt, snöskred, jätten och jarlen – och allt är dolt.',
    queue: [Y, GIANT, R, R, R, R, Y, R, R, Y, jarl(B)],
    avalanche: 4,
    loot: stacks(['?y?r?r?rr', '?b?y?r?ry', '?y?y?y?b+r', '?r?r?r?rb']),
  },
  // ---------------------------------------------------------------- Svartalfheim (0.9)
  {
    name: 'Gruvporten',
    par: 0,
    hint: 'Dvärgen gräver sig in underifrån och tar skatten längst bak i högen – den som inget står bakom.',
    queue: [dwarf(B), R, Y, B],
    loot: stacks(['byb', 'bb', 'yrr']),
  },
  {
    name: 'Dvärgagången',
    par: 1,
    hint: 'Dvärgarna tar bakifrån, vikingarna framifrån. Vem ska ta vad – och i vilken ordning?',
    queue: [R, dwarf(B), B, dwarf(R), B, Y, Y, B],
    loot: stacks(['bbrb', 'rbbb', 'byry', 'yryb']),
  },
  {
    name: 'Rälsen',
    par: 1,
    hint: 'Gruvvagnen rullar ut efter tredje draget och kommer tillbaka efter tre till. Bara när den är inne går skatterna i den att ta.',
    queue: [Y, B, B, R],
    cart: 3,
    loot: stacks(['=bb', 'brb', 'yyr']),
  },
  {
    name: 'Malmbanan',
    par: 1,
    hint: 'Räkna dragen till nästa gång vagnen rullar. Vem ska stå och vänta när den är ute? 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [R, B, B, R, DANNY, B, R, Y, Y],
    cart: 3,
    loot: stacks(['rbbr', '^b^yrr', '=bbry', 'byyr']),
  },
  {
    name: 'Stöttorna',
    par: 0,
    hint: 'Skatten märkt 🧱 håller upp taket. Tar du den rasar sten över det som står främst i högarna bredvid – i ett drag.',
    queue: [R, B, Y, Y],
    loot: stacks(['byr', 'yy', 'by@r']),
  },
  {
    name: 'Rasgruvan',
    par: 1,
    hint: 'Två skatter håller upp taket. Ta dem när det inte gör något att högarna bredvid täcks en stund.',
    queue: [Y, B, Y, B, R, Y, Y, Y],
    loot: stacks(['byyy', '@yb@yy', 'ryyy', 'rybb']),
  },
  {
    name: 'Smedjegården',
    par: 1,
    hint: 'Ett hus, gruvvagnen som rullar var tredje drag och en dvärg längst bak i kön.',
    queue: [B, R, B, R, R, Y, R, Y, dwarf(R)],
    cart: 3,
    loot: stacks(['rbrr', 'Rybr', '=rbyy', 'bryrr']),
  },
  {
    name: 'Kristallgrottan',
    par: 2,
    hint: 'Is, ett ras och en dvärg som gräver bakifrån. Vad står kvar när isen smälter?',
    queue: [Y, Y, R, B, B, B, R, dwarf(B), Y],
    loot: stacks(['ybyy', 'bbby', 'rbby~7y', 'rb@rbr']),
  },
  {
    name: 'Guldådern',
    par: 1,
    hint: 'Allt är dolt utom porten. Guldet åker i gruvvagnen – och den rullar vart fjärde drag.',
    queue: [Y, R, B, R, Y, Y, B, B, R],
    cart: 4,
    loot: stacks(['?y?b?by', '?b?b?r?ry', '=?r?b?r$', '%2b?y?r?ry']),
  },
  {
    name: 'Krutkammaren',
    par: 1,
    hint: 'Två ras, ett krutfat, en sten och en tung skatt. Här inne kan allt rasa.',
    queue: [R, R, Y, B, Y, R, Y, Y, B],
    loot: stacks(['rry*yr', 'rrs+y', 'y@bbb', '@ybryy']),
  },
  {
    name: 'Nidavellir',
    par: 2,
    hint: 'Valkyrian, en nyckel, gruvvagnen som rullar var tredje drag och en dvärg mitt i kön. 🔀 Danny Dingus byter plats på de märkta skatterna när han kommer fram.',
    queue: [VALK, Y, B, DANNY, B, Y, dwarf(Y), B, Y, R, R],
    cart: 3,
    loot: stacks(['by^b#yr', '!yy^yy', 'yrrb', '=rbbby']),
  },
  {
    name: 'Djupet',
    par: 2,
    hint: 'Den sista räden: dvärgen, gruvvagnen, ett ras och jarlen – och allt är dolt.',
    queue: [Y, B, B, jarl(R), dwarf(Y), R, R, B, B],
    cart: 4,
    loot: stacks(['?r?r?r?rr', '?y?b?@b?yb', '?r?r?b?bb', '=?y?y?bb']),
  },
]

/** Worlds on the map. */
export const worlds = [
  { name: 'Kusten', first: 0, last: 11 },
  { name: 'Fjordarna', first: 12, last: 23 },
  { name: 'Isriket', first: 24, last: 35 },
  { name: 'Muspelheim', first: 36, last: 47 },
  { name: 'Asgård', first: 48, last: 59 },
  { name: 'Niflheim', first: 60, last: 71 },
  { name: 'Jotunheim', first: 72, last: 83 },
  { name: 'Svartalfheim', first: 84, last: 95 },
]
