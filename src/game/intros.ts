// Short introductions shown the first time a level uses a new mechanic.
import type { Level } from './levels.ts'

export type Mechanic = 'house' | 'stone' | 'jarl' | 'wild' | 'hidden' | 'key' | 'ice' | 'ships' | 'scout' | 'keg' | 'tide' | 'cage' | 'raven' | 'gold' | 'gate' | 'valkyrie' | 'wisp' | 'chain' | 'draug' | 'danny' | 'heavy' | 'avalanche' | 'giant' | 'dwarf' | 'cart' | 'cavein'

export const INTROS: Record<Mechanic, { icon: string; title: string; text: string }> = {
  house: { icon: '🏠', title: 'Nytt: Hus', text: 'Ett hus tål två hugg. Varje hugg kostar vikingen en bärplats – två vikingar i samma färg kan dela på det.' },
  stone: { icon: '🪨', title: 'Nytt: Stenhinder', text: 'Stenen går inte att plundra. Den rasar av sig själv när någon skatt bredvid plundras.' },
  jarl: { icon: '👑', title: 'Nytt: Jarlen', text: 'Jarlen är starkare än andra vikingar och bär tre skatter i stället för två.' },
  wild: { icon: '🌈', title: 'Nytt: Ylva', text: 'Ylva har ingen färg. Den första skatten hon når – räknat från högen längst till vänster – bestämmer hennes färg för resten av räden.' },
  hidden: { icon: '❓', title: 'Nytt: Dolda skatter', text: 'Skatter under presenning visar sin färg först när vägen fram till dem är fri.' },
  key: { icon: '🗝️', title: 'Nytt: Nycklar och kistor', text: 'Hänglåset har samma färg som nyckeln som öppnar det. Plundra nyckeln – var den än ligger på ön – så flyger den till låset och kistan går att ta.' },
  ice: { icon: '🧊', title: 'Nytt: Is', text: 'Isen smälter lite för varje viking du skickar. Siffran visar hur många drag som är kvar innan skatten går att ta.' },
  ships: { icon: '⛵', title: 'Nytt: Färgskepp', text: 'Det lilla skeppet tar bara vikingar i sin färg. Där kan de vänta tryggt – bara det stora skeppet kan bli fullt.' },
  scout: { icon: '🔭', title: 'Nytt: Spejaren Sigrid', text: 'Sigrid bär ingenting, men när du skickar henne visar hon alla dolda skatter på ön.' },
  keg: { icon: '💥', title: 'Nytt: Krutfat', text: 'När ett krutfat plundras smäller det. Stenar, is och presenningar alldeles intill försvinner – skatterna klarar sig.' },
  tide: { icon: '🌊', title: 'Nytt: Tidvatten', text: 'Var tredje drag sköljer tidvattnet den främsta skatten i en våghög längst bak. Planera för vad som kommer fram.' },
  cage: { icon: '⛓️', title: 'Nytt: Fången i buren', text: 'Plundra buren så kliver fången fram först i kön – en extra viking som kan skickas direkt.' },
  raven: { icon: '🐦‍⬛', title: 'Nytt: Korpen', text: 'Korpen kommer var N:e drag och lyfter bort den viking som väntat längst. Det ger en plats tillbaka – men vikingens bärplatser försvinner.' },
  gold: { icon: '🪙', title: 'Nytt: Gyllene skatten', text: 'Guldet har ingen färg – vilken viking som helst kan ta det, och det kostar en bärplats. Välj vem som ska ta det.' },
  gate: { icon: '🚪', title: 'Nytt: Valhalls port', text: 'Porten öppnas först när tillräckligt många andra skatter i dess färg har plundrats, var som helst på ön. Siffran visar hur många som är kvar.' },
  valkyrie: { icon: '🪽', title: 'Nytt: Valkyrian', text: 'Valkyrian bär ingenting. Hon lyfter den viking som väntat längst på skeppet och ställer den sist i kön – med lasten kvar. Platsen blir fri, men vikingen kommer tillbaka.' },
  wisp: { icon: '✨', title: 'Nytt: Irrbloss', text: 'Irrblosset byter mellan sina två färger efter varje drag. Skicka rätt viking medan det lyser i rätt färg.' },
  chain: { icon: '🔗', title: 'Nytt: Kedjan', text: 'Två kedjade skatter tas alltid tillsammans, av samma viking. Båda måste gå att nå, och vikingen behöver två lediga bärplatser.' },
  danny: { icon: '🔀', title: 'Nytt: Danny Dingus', text: 'Danny Dingus spelar sig själv. Så fort han kommer fram bland de tre första byter han plats på skatterna som är märkta med 🔀 – och sedan är han borta. Planera för hur ön ser ut efter hans byte.' },
  heavy: { icon: '🪨', title: 'Nytt: Tung skatt', text: 'En tung skatt fyller båda bärplatserna. Bara en viking med två lediga platser kan bära den – har vikingen redan tagit något får den lämna den kvar. En jarl orkar en tung och en vanlig.' },
  avalanche: { icon: '🏔️', title: 'Nytt: Snöskred', text: 'Efter vart N:e drag rasar snön ner och täcker den främsta skatten i varje hög. Under nästa drag går de inte att ta – sedan har snön smält. Räkna dragen och spara en viking som inte behöver något.' },
  giant: { icon: '🧌', title: 'Nytt: Jätten', text: 'Jätten bär ingenting. När du skickar honom lyfter han den främsta skatten i den högsta högen och ställer den framför den lägsta högen. Det kan öppna en väg – eller stänga en.' },
  dwarf: { icon: '⛏️', title: 'Nytt: Dvärgen', text: 'Dvärgen gräver sig in underifrån. Han tar skatten längst bak i en hög – den som inget står bakom – i sin egen färg. Han bär två, som en vanlig viking.' },
  cart: { icon: '🛤️', title: 'Nytt: Gruvvagnen', text: 'Gruvvagnen rullar ut och in på rälsen. Bara när den är inne går skatterna i den att nå. Siffran visar hur många drag det är tills den rullar nästa gång.' },
  cavein: { icon: '🧱', title: 'Nytt: Raset', text: 'Skatten märkt 🧱 håller upp taket. Plundras den rasar sten ner över den främsta skatten i högarna bredvid – under nästa drag går de inte att ta.' },
  draug: { icon: '💀', title: 'Nytt: Draugen', text: 'Draugen är en odöd viking som inte bär något. När du skickar honom lägger han tillbaka den senast plundrade skatten på sin plats. Välj när han gör minst skada.' },
}

/** Mechanics used by a level, in the order they are introduced in Fjordarna. */
export function mechanicsOf(level: Level): Mechanic[] {
  const found: Mechanic[] = []
  if (level.loot.some(l => (l.hits ?? 1) > 1)) found.push('house')
  if (level.loot.some(l => l.stone)) found.push('stone')
  if (level.queue.some(q => typeof q !== 'string' && q.kind === 'jarl')) found.push('jarl')
  if (level.queue.some(q => typeof q !== 'string' && q.kind === 'wild')) found.push('wild')
  if (level.loot.some(l => l.hidden)) found.push('hidden')
  if (level.loot.some(l => l.lockedBy?.length)) found.push('key')
  if (level.loot.some(l => l.frozen)) found.push('ice')
  if ((level.ships?.length ?? 1) > 1) found.push('ships')
  if (level.queue.some(q => typeof q !== 'string' && q.kind === 'scout')) found.push('scout')
  if (level.loot.some(l => l.keg)) found.push('keg')
  if (level.loot.some(l => l.tidePile !== undefined)) found.push('tide')
  if (level.loot.some(l => l.cage)) found.push('cage')
  if (level.raven) found.push('raven')
  if (level.loot.some(l => l.gold)) found.push('gold')
  if (level.loot.some(l => l.gate)) found.push('gate')
  if (level.queue.some(q => typeof q !== 'string' && q.kind === 'valkyrie')) found.push('valkyrie')
  if (level.loot.some(l => l.wisp)) found.push('wisp')
  if (level.loot.some(l => l.chain)) found.push('chain')
  if (level.queue.some(q => typeof q !== 'string' && q.kind === 'draug')) found.push('draug')
  if (level.queue.some(q => typeof q !== 'string' && q.kind === 'danny')) found.push('danny')
  if (level.loot.some(l => l.heavy)) found.push('heavy')
  if (level.avalanche) found.push('avalanche')
  if (level.queue.some(q => typeof q !== 'string' && q.kind === 'giant')) found.push('giant')
  if (level.queue.some(q => typeof q !== 'string' && q.kind === 'dwarf')) found.push('dwarf')
  if (level.cart) found.push('cart')
  if (level.loot.some(l => l.cavein?.length)) found.push('cavein')
  return found
}
