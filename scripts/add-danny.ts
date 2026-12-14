// Puts Danny Dingus into existing levels: `node scripts/add-danny.ts [level ...]` (1-based numbers).
// For each level it tries seeded candidates – Danny's place in the queue (never among the front three)
// and one or two swap pairs of plain loot in different colours – and prints the ones that keep the
// level about as hard as before while Danny still matters (the win share or par moves, and always
// sending the front viking still loses). Paste the best into levels.ts with `swaps(...)` and DANNY.
import { levels, startGame, optionsOf, DANNY, type Level } from '../src/game/levels.ts'
import { validateLevelGraph, getSelectableVikings, selectViking, type LevelLoot } from '../src/game/engine.ts'
import { solve } from '../src/game/solver.ts'
import { rng, shuffle } from '../src/game/generator.ts'

const DEFAULT = [7, 10, 22, 23, 33, 35, 45, 47, 56, 58, 68, 70, 76, 83, 88, 95]
const wanted = process.argv.slice(2).map(Number).filter(Boolean)
const plain = (l: LevelLoot) => !!l.color && !l.stone && !l.gold && !l.key && !l.keg && !l.cage && !l.gate && !l.chain && !l.wisp &&
  (l.hits ?? 1) === 1 && !l.lockedBy?.length && !l.hidden && l.tidePile === undefined && !l.heavy && !l.cart && !l.cavein?.length

const rate = (l: Pick<Level, 'loot' | 'queue' | 'ships' | 'raven' | 'avalanche' | 'cart'>) => {
  const r = solve(startGame(l))
  return { r: r.winningLines / (r.winningLines + r.losingLines), par: r.minWaits, winnable: r.winnable }
}
const naiveLoses = (l: Pick<Level, 'loot' | 'queue' | 'ships' | 'raven' | 'avalanche' | 'cart'>) => {
  let s = startGame(l)
  while (s.status === 'playing') s = selectViking(s, getSelectableVikings(s)[0].id)
  return s.status === 'lost'
}

for (const n of wanted.length ? wanted : DEFAULT) {
  const base = levels[n - 1]
  const before = rate(base)
  const rand = rng(1000 + n)
  const items = base.loot.filter(plain)
  const found: { pairs: [string, string][]; at: number; r: number; par: number | null }[] = []
  for (let t = 0; t < 400 && found.length < 40; t++) {
    const count = 1 + Math.floor(rand() * 2)
    const pick = shuffle([...items], rand).slice(0, count * 2)
    if (pick.length < count * 2) continue
    const pairs: [string, string][] = []
    for (let k = 0; k < pick.length; k += 2) pairs.push([pick[k].id, pick[k + 1].id])
    if (pairs.some(([a, b]) => base.loot.find(l => l.id === a)!.color === base.loot.find(l => l.id === b)!.color)) continue
    const at = 3 + Math.floor(rand() * (base.queue.length - 2))
    const loot = base.loot.map(l => {
      const p = pairs.find(x => x.includes(l.id))
      return p ? { ...l, swap: p[0] === l.id ? p[1] : p[0] } : l
    })
    const queue = [...base.queue.slice(0, at), DANNY, ...base.queue.slice(at)]
    const level = { ...base, loot, queue }
    try { validateLevelGraph(loot, base.ships, queue, optionsOf(base)) } catch { continue }
    const after = rate(level)
    if (!after.winnable || !naiveLoses(level)) continue
    const moved = Math.abs(after.r - before.r) / before.r >= 0.1 || after.par !== before.par
    if (!moved || after.r < before.r * 0.7 || after.r > before.r * 1.35) continue
    if (found.some(f => f.at === at && JSON.stringify(f.pairs) === JSON.stringify(pairs))) continue
    found.push({ pairs, at, r: after.r, par: after.par })
  }
  console.log(`Level ${n}. ${base.name}: ${(before.r * 100).toFixed(1)} % win, par ${before.par}`)
  if (!found.length) console.log('  nothing found')
  // Closest to the old difficulty first.
  for (const f of found.sort((a, b) => Math.abs(a.r - before.r) - Math.abs(b.r - before.r)).slice(0, 3)) {
    console.log(`  DANNY at ${f.at}, swaps(${f.pairs.map(p => `['${p[0]}', '${p[1]}']`).join(', ')})  win ${(f.r * 100).toFixed(1)} %, par ${f.par}`)
  }
}
