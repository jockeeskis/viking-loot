// The boss raids (0.5; Loke 0.6, Hel 0.7, Trym 0.8, Brokk 0.9): one after each world, unlocked when the world's last level is won.
// They use only mechanics the player already knows, plus one twist each. Found with
// `npm run generate-levels -- --bosses` and checked by the solver (`npm run check-levels`, bosses.test.ts).
// Stars are saved apart from the levels (`Progress.bossStars`), so level indices never move.
import { stacks, jarl, dwarf, WILD, VALK, DRAUG, GIANT, type Level } from './levels.ts'
import type { LootColor } from './engine.ts'

export type BossId = 'serpent' | 'ulvhild' | 'ymer' | 'surt' | 'loke' | 'hel' | 'trym' | 'brokk'
export type Boss = { id: BossId; world: number; icon: string; level: Level }

const R: LootColor = 'red', B: LootColor = 'blue', Y: LootColor = 'yellow'

export const bosses: Boss[] = [
  {
    id: 'serpent', world: 0, icon: '🐍',
    level: {
      name: 'Havsormen',
      par: 1,
      hint: 'Ormen har krossat en av skeppets platser – bara två finns kvar, och den andra sänker räden.',
      queue: [Y, B, R, B, R, B, Y, R],
      ships: [{ slots: 2 }],
      loot: stacks(['ybsy', 'yrrb', 'bBrr', 'rybr']),
    },
  },
  {
    id: 'ulvhild', world: 1, icon: '🐺',
    level: {
      name: 'Jarl Ulvhild',
      par: 2,
      hint: 'Ulvhild har lockat bort alla vanliga vikingar. Bara jarlar och Ylva följer med – och skatten är dold.',
      queue: [jarl(B), jarl(Y), WILD, jarl(R), WILD, jarl(Y)],
      loot: stacks(['?ys?br', '?y?y?yy', '?y?b?r?yy', '?b?b?rb']),
    },
  },
  {
    id: 'ymer', world: 2, icon: '🧊',
    level: {
      name: 'Frostjätten Ymer',
      par: 5,
      hint: 'Jätten har frusit nästan allt. Isen släpper i vågor – räkna dragen och använd det röda skeppet.',
      queue: [Y, B, R, Y, R, Y, B, R, B],
      ships: [{ slots: 3 }, { slots: 2, color: R }],
      loot: stacks(['~2rb~7yy', 'b~2y~3yy~7!r', '~5r~2bbb', 'bry~3#r~3r']),
    },
  },
  {
    id: 'surt', world: 3, icon: '🔥',
    level: {
      name: 'Eldjätten Surt',
      par: 1,
      hint: 'Krutfat, tidvatten, en fånge och korpen var fjärde drag – Surts sista prov.',
      queue: [B, R, Y, Y, R, B, R, R],
      raven: 4,
      loot: stacks(['≈rbrbr', 'rr*br', 'ybss', 'yry*y&rr']),
    },
  },
  {
    id: 'loke', world: 4, icon: '🎭',
    level: {
      name: 'Loke Lögnaren',
      par: 1,
      hint: 'Lokes lögner: nästan allt är dolt, och guldet och portarna ligger där du minst anar.',
      queue: [B, R, Y, B, R, VALK, B, B, R, B],
      loot: stacks(['?r?b?y?br', '?y?$?$%2r', '?b?b?b%3bb', '?r?r?rb']),
    },
  },
  {
    id: 'hel', world: 5, icon: '🌗',
    level: {
      name: 'Hel, de dödas drottning',
      par: 1,
      hint: 'Hel ger de döda tillbaka: två draugar i kön, irrbloss och en kedja – och bara två platser på skeppet.',
      queue: [R, R, Y, Y, DRAUG, Y, B, B, Y, R, DRAUG, Y, R],
      ships: [{ slots: 2 }],
      loot: stacks(['ryy/byr', '-bryr', 'y/byyr-b', 'brby']),
    },
  },
  {
    id: 'trym', world: 6, icon: '⛰️',
    level: {
      name: 'Trym, jättarnas kung',
      par: 3,
      hint: 'Trym har gömt skatterna i tunga kistor, skickat två jättar till kön och låter snön rasa var tredje drag.',
      queue: [Y, B, GIANT, GIANT, R, R, B, R, Y, Y, Y, Y],
      avalanche: 3,
      loot: stacks(['ybyrb', 'ry+yr', 'rr+yyy', 'rbyb']),
    },
  },
  {
    id: 'brokk', world: 7, icon: '⚒️',
    level: {
      name: 'Brokk, dvärgsmeden',
      par: 1,
      hint: 'Brokk har skickat två dvärgar till kön, ställt en hög på gruvvagnen och låter taket rasa när fel skatt tas.',
      queue: [Y, B, dwarf(B), R, B, Y, R, dwarf(B), R],
      cart: 3,
      loot: stacks(['rbyrb', 'b@bby', '=rryrb', 'br@yb']),
    },
  },
]

export const bossOf = (world: number) => bosses.find(b => b.world === world)
