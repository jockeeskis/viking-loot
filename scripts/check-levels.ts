// Solvability report for every level: `npm run check-levels`.
// Viking labels: colour letter, `+` jarl, `*` wild, `@` scout, `^` valkyrie, `†` draug, `%` Danny Dingus (plays himself), `Ω` giant, `⛏` dwarf (after its colour), `p-…` a prisoner freed from a cage.
import { levels, worlds, startGame, optionsOf } from '../src/game/levels.ts'
import { bosses } from '../src/game/bosses.ts'
import { EVENTS } from '../src/game/events.ts'
import { validateLevelGraph } from '../src/game/engine.ts'
import { solve } from '../src/game/solver.ts'
import { heroRule, heroLevel, HERO_KEEPS_THREE, HERO_EXTRA_WAIT } from '../src/game/hero.ts'

const rates: number[] = []
const all = [...levels.map((l, i) => ({ l, tag: `${i + 1}` })), ...bosses.map(b => ({ l: b.level, tag: `Boss ${b.world + 1}` })),
  ...EVENTS.map(e => ({ l: e.boss.level, tag: `Event boss ${e.id}` }))] // 0.9
for (const { l, tag } of all) {
  validateLevelGraph(l.loot, l.ships, l.queue, optionsOf(l))
  const g = startGame(l)
  const label = (id: string) => {
    const v = g.queue.find(x => x.id === id)
    if (!v) {
      const cage = l.loot.find(x => `p-${x.id}` === id)?.cage
      return id + (cage ? cage[0].toUpperCase() : '?')
    }
    return id + (v.kind === 'wild' ? '*' : v.kind === 'scout' ? '@' : v.kind === 'valkyrie' ? '^' : v.kind === 'draug' ? '†' : v.kind === 'danny' ? '%' : v.kind === 'giant' ? 'Ω' : v.color![0].toUpperCase() + (v.kind === 'jarl' ? '+' : v.kind === 'dwarf' ? '⛏' : ''))
  }
  const r = solve(g)
  const raven = (l.raven ? `, raven every ${l.raven}` : '') + (l.avalanche ? `, avalanche every ${l.avalanche}` : '') + (l.cart ? `, cart every ${l.cart}` : '')
  rates.push((100 * r.winningLines) / (r.winningLines + r.losingLines))
  console.log(`${tag}. ${l.name}: winnable=${r.winnable} wins=${r.winningLines} losses=${r.losingLines} (${Math.round((100 * r.winningLines) / (r.winningLines + r.losingLines))} % win, par ${r.minWaits} waits${raven})`)
  console.log(`   win:  ${r.winPath?.map(label).join(' ') ?? '-'}`)
  console.log(`   loss: ${r.lossPath?.map(label).join(' ') ?? '-'}`)
}

// 0.6: the difficulty curve. Within a world the win share should fall. A level is flagged when it is
// much harder than the two after it (a spike) or much easier than the two before it (a dip).
console.log('\nDifficulty curve (% of all lines that win):')
let flagged = 0
worlds.forEach((w, wi) => {
  const r = rates.slice(w.first, w.last + 1)
  console.log(`  ${w.name.padEnd(11)} ${r.map(x => String(Math.round(x)).padStart(3)).join(' ')}   boss ${Math.round(rates[levels.length + wi] ?? NaN)}`)
  r.forEach((x, i) => {
    const after = r.slice(i + 1, i + 3), before = r.slice(Math.max(0, i - 2), i)
    const spike = after.length === 2 && x < 0.5 * Math.min(...after) && x < 25
    const dip = before.length === 2 && x > 2 * Math.max(...before) && x > 30
    if (spike || dip) { flagged++; console.log(`    ⚠ level ${w.first + i + 1}: ${Math.round(x)} % – ${spike ? 'much harder than the next two' : 'much easier than the two before'}`) }
  })
})
console.log(flagged ? `${flagged} level(s) stand out.` : 'The curve is smooth.')
// 0.9: the event bosses – par must match, and they should sit around 10–30 % (a little easier than the late world bosses).
const evRates = rates.slice(levels.length + bosses.length)
console.log(`  Event bosses ${EVENTS.map((e, i) => `${e.boss.icon} ${Math.round(evRates[i])}`).join('  ')}`)
let parBroken = 0
for (const { l, tag } of all) { const r = solve(startGame(l)); if (r.minWaits !== l.par) { parBroken++; console.log(`    ⚠ ${tag} ${l.name}: par ${l.par}, fewest waits ${r.minWaits}`) } }
console.log(parBroken ? `${parBroken} par value(s) are wrong.` : 'Every par is right.')

// 0.8: Hjältemod. Two seats (three where two cannot win), no undo or hints, and the crown at the hero limit.
console.log('\nHjältemod (% of all lines that win; · = three seats kept, + = one wait over par):')
let heroBroken = 0
worlds.forEach(w => {
  const row: string[] = []
  for (let i = w.first; i <= Math.min(w.last, levels.length - 1); i++) {
    const rule = heroRule(i)
    const r = solve(startGame(heroLevel(i)))
    if (!r.winnable || r.minWaits !== rule.waits) { heroBroken++; console.log(`    ⚠ hero level ${i + 1}: winnable=${r.winnable}, fewest waits ${r.minWaits}, limit ${rule.waits}`) }
    const mark = HERO_KEEPS_THREE.includes(i) ? '·' : HERO_EXTRA_WAIT.includes(i) ? '+' : ' '
    row.push(`${String(Math.round((100 * r.winningLines) / (r.winningLines + r.losingLines))).padStart(3)}${mark}`)
  }
  console.log(`  ${w.name.padEnd(11)} ${row.join('')}`)
})
console.log(heroBroken ? `${heroBroken} hero level(s) are broken.` : 'Every hero level can be won within its limit.')
