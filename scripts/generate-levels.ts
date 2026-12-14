// Searches for pile levels with a target difficulty: `npm run generate-levels [-- <label> ...]`.
// Difficulty = share of all complete pick sequences that win (from the exhaustive solver).
// Seeded, so the same specs always print the same candidates. Paste the results into levels.ts.
// The generator itself lives in src/game/generator.ts (the browser uses it for Dagens räd and the endless raid).
// (Levels 7–12 were found with the 0.2 version of this script and 13–24 with the 0.3 version; see git history.)

import { candidate, evaluate, rng, type Found, type Spec as BaseSpec } from '../src/game/generator.ts'
import type { QueueEntry } from '../src/game/engine.ts'

type Spec = BaseSpec & { label: string; seed: number; tries?: number }

// Svartalfheim (0.9): each mechanic is introduced on a level that cannot be lost, then used in a puzzle;
// 91–95 mix them with older mechanics and 96 is the finale. Puzzles go from about 35 down to 8 %.
// (Jotunheim, levels 73–84, was found with the 0.8 version of these specs; see git history.)
const SPECS: Spec[] = [
  { label: '85', heights: [3, 2, 3], dwarfs: 1, min: 1, max: 1, seed: 85, tries: 40000 },
  { label: '86', heights: [4, 4, 4, 4], dwarfs: 2, min: 0.28, max: 0.42, seed: 86, tries: 40000 },
  { label: '87', heights: [2, 3, 3], cart: 3, min: 1, max: 1, seed: 87, tries: 40000 },
  { label: '88', heights: [4, 4, 4, 4], cart: 3, min: 0.22, max: 0.38, seed: 88, tries: 40000 },
  { label: '89', heights: [3, 2, 3], caveins: 1, min: 1, max: 1, seed: 89, tries: 40000 },
  { label: '90', heights: [4, 4, 4, 4], caveins: 2, min: 0.2, max: 0.36, seed: 90, tries: 60000 },
  { label: '91', heights: [4, 4, 4, 5], dwarfs: 1, cart: 3, houses: 1, min: 0.16, max: 0.3, seed: 91, tries: 60000 },
  { label: '92', heights: [4, 4, 5, 5], caveins: 1, dwarfs: 1, ice: 1, min: 0.14, max: 0.26, seed: 92, tries: 60000 },
  { label: '93', heights: [4, 5, 4, 5], cart: 4, gold: 1, gates: 1, hidden: true, min: 0.12, max: 0.22, seed: 93, tries: 60000 },
  { label: '94', heights: [5, 4, 4, 5], caveins: 2, kegs: 1, stones: 1, heavies: 1, min: 0.1, max: 0.18, seed: 94, tries: 80000 },
  { label: '95', heights: [5, 4, 5, 4], dwarfs: 1, cart: 3, valkyries: 1, keys: 1, min: 0.08, max: 0.15, seed: 95, tries: 80000 },
  { label: '96', heights: [5, 5, 5, 4], dwarfs: 1, cart: 4, caveins: 1, jarls: 1, hidden: true, min: 0.05, max: 0.11, seed: 96, tries: 100000 },
]
// The boss raids, one per world, using only that world's mechanics plus a twist (Loke: 0.6, Hel: 0.7).
// Run with `npm run generate-levels -- --bosses [label ...]`.
const BOSS_SPECS: Spec[] = [
  // Brokk (0.9): two dwarves, the mine cart and two cave-ins.
  { label: 'brokk', heights: [5, 4, 5, 4], dwarfs: 2, cart: 3, caveins: 2, min: 0.04, max: 0.2, seed: 108, tries: 100000 },
  // Trym (0.8): heavy loot, the avalanche and two giants.
  { label: 'trym', heights: [5, 4, 5, 4], heavies: 2, avalanche: 3, giants: 2, min: 0.04, max: 0.2, seed: 107, tries: 100000 },
  { label: 'serpent', heights: [4, 4, 4, 4], mainSlots: 2, houses: 1, stones: 1, min: 0.15, max: 0.35, seed: 101, tries: 40000 },
  { label: 'ulvhild', heights: [4, 4, 5, 4], onlySpecial: true, hidden: true, stones: 1, min: 0.1, max: 0.3, seed: 102, tries: 40000 },
  { label: 'ymer', heights: [4, 5, 4, 5], ice: 9, keys: 1, colourShip: 2, min: 0.08, max: 0.25, seed: 103, tries: 60000 },
  { label: 'surt', heights: [5, 4, 4, 5], kegs: 2, stones: 2, tides: 1, cages: 1, raven: 4, min: 0.05, max: 0.2, seed: 104, tries: 80000 },
  // Loke's lies: gold, gates and a valkyrie, and nearly everything hidden (gates show their colour).
  { label: 'loke', heights: [5, 4, 5, 4], gold: 2, gates: 2, valkyries: 1, hidden: true, min: 0.05, max: 0.2, seed: 105, tries: 80000 },
  // Hel (0.7): two draugar who give the dead back, will-o'-wisps and a chain, and only two seats on the ship.
  { label: 'hel', heights: [5, 4, 5, 4], draugs: 2, wisps: 2, chains: 1, mainSlots: 2, min: 0.04, max: 0.2, seed: 106, tries: 100000 },
]
// The event bosses (0.9), one per event: the event's theme plus a twist, a little easier than the late world bosses.
// They replaced the handmade finales of 0.6 (see git history). Run with `npm run generate-levels -- --events [label ...]`.
const EVENT_SPECS: Spec[] = [
  // Julbocken: ice and a key, and the snow comes down every third move.
  { label: 'midvinterblot', heights: [4, 4, 5, 5], ice: 3, keys: 1, avalanche: 3, min: 0.08, max: 0.3, seed: 313, tries: 60000 },
  // Vårfrosten: houses and hidden loot, and the last frost locks two piles.
  { label: 'varblot', heights: [4, 5, 4, 5], houses: 2, hidden: true, ice: 2, min: 0.1, max: 0.25, seed: 302, tries: 60000 },
  // Näcken: Ylva, houses and a stone, and the water rises and falls.
  { label: 'midsommar', heights: [5, 4, 5, 4], wilds: 1, houses: 1, stones: 1, tides: 1, min: 0.1, max: 0.25, seed: 303, tries: 60000 },
  // Alvkungen: mist, the raven and Sigrid, and will-o'-wisps that lead astray.
  { label: 'alvablot', heights: [5, 4, 5, 4], hidden: true, scouts: 1, raven: 4, wisps: 2, min: 0.1, max: 0.25, seed: 304, tries: 60000 },
]
const DEFAULT_TRIES = 20000
const KEEP = 6 // candidates collected per spec
const fmtQueue = (q: QueueEntry[]) => q.map(e =>
  typeof e === 'string' ? e[0].toUpperCase()
    : e.kind === 'jarl' ? `jarl(${e.color[0].toUpperCase()})` : e.kind === 'wild' ? 'WILD' : e.kind === 'valkyrie' ? 'VALK' : e.kind === 'draug' ? 'DRAUG' : e.kind === 'giant' ? 'GIANT' : e.kind === 'danny' ? 'DANNY' : e.kind === 'dwarf' ? `dwarf(${e.color[0].toUpperCase()})` : 'SCOUT').join(', ')

const args = process.argv.slice(2)
const bosses = args.includes('--bosses')
const events = args.includes('--events')
const wanted = args.filter(a => a !== '--bosses' && a !== '--events')
for (const spec of (bosses ? BOSS_SPECS : events ? EVENT_SPECS : SPECS).filter(s => !wanted.length || wanted.includes(s.label))) {
  const rand = rng(spec.seed)
  const found: Found[] = []
  const tries = spec.tries ?? DEFAULT_TRIES
  const why: Record<string, number> = {} // rejection counts, printed when nothing is found
  const no = (reason: string) => { why[reason] = (why[reason] ?? 0) + 1 }
  for (let t = 0; t < tries && found.length < KEEP; t++) {
    const cand = candidate(spec, rand)
    if (!cand) { no('no queue'); continue }
    const f = evaluate(spec, cand)
    if (typeof f === 'string') no(f); else found.push(f)
  }
  const target = spec.min === 1 ? 'cannot be lost' : `target ${Math.round(spec.min * 100)}–${Math.round(spec.max * 100)} %`
  console.log(`Level ${spec.label} (${spec.heights.join('/')}, ${target}):`)
  if (!found.length) console.log(`  nothing found – widen the range or add tries (rejected: ${JSON.stringify(why)})`)
  // Intro levels prefer few lines (simple); puzzles prefer many (more to think about).
  const sorted = found.sort((a, b) => (spec.min === 1 ? a.lines - b.lines : b.lines - a.lines)).slice(0, 3)
  for (const f of sorted) {
    const ships = (f.ships ? `, ships ${JSON.stringify(f.ships).replaceAll('"', '')}` : '') + (f.raven ? `, raven ${f.raven}` : '') + (f.avalanche ? `, avalanche ${f.avalanche}` : '') + (f.cart ? `, cart ${f.cart}` : '')
    console.log(`  stacks(${JSON.stringify(f.columns).replaceAll('"', "'").replaceAll(',', ', ')}), queue [${fmtQueue(f.queue)}]${ships}  ` +
      `win ${(f.rate * 100).toFixed(1)} % of ${f.lines} lines, par ${f.par}`)
  }
}
