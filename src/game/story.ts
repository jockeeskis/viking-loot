// The story (0.5): short cards told by Ragnar, shown once each and kept in Krönikan (📜 on the map).
// Each card has a few pages of two or three sentences, in Swedish and English.
export type StoryId =
  | 'start' | 'world-1' | 'world-2' | 'world-3'
  | 'boss-0-before' | 'boss-0-after' | 'boss-1-before' | 'boss-1-after'
  | 'boss-2-before' | 'boss-2-after' | 'boss-3-before' | 'boss-3-after' | 'finale'
  // 0.6: Asgård and Loke. 'finale' is now the end of the first four worlds; 'finale-2' ends the game.
  | 'world-4' | 'boss-4-before' | 'boss-4-after' | 'finale-2'
  // 0.7: Niflheim and Hel; 'finale-3' ends the game.
  | 'world-5' | 'boss-5-before' | 'boss-5-after' | 'finale-3'
  // 0.8: Jotunheim and Trym; 'finale-4' is now the end of seven worlds.
  | 'world-6' | 'boss-6-before' | 'boss-6-after' | 'finale-4'
  // 0.9: Svartalfheim and Brokk; 'finale-5' ends the game.
  | 'world-7' | 'boss-7-before' | 'boss-7-after' | 'finale-5'
  // 0.6 fas 5: the events
  | 'event-midvinterblot' | 'event-varblot' | 'event-midsommar' | 'event-alvablot'
  // 0.9: the event bosses, told before the first raid against each
  | 'evboss-midvinterblot' | 'evboss-varblot' | 'evboss-midsommar' | 'evboss-alvablot'

export type StoryCard = { id: StoryId; icon: string; title: { sv: string; en: string }; pages: { sv: string; en: string }[] }

/** In reading order – Krönikan lists the seen cards in this order. */
export const STORY: StoryCard[] = [
  {
    id: 'start', icon: '⛵', title: { sv: 'Ragnar Rödskägg', en: 'Ragnar Redbeard' },
    pages: [
      {
        sv: 'Hej, främling! Jag är Ragnar Rödskägg, hövding på Ormen – det snabbaste skeppet norr om… ja, norr om det mesta.',
        en: 'Greetings, stranger! I am Ragnar Redbeard, chief of the Serpent – the fastest ship north of… well, north of most things.',
      },
      {
        sv: 'Björn bär det blå, Freja det gula och jag det röda. Var och en tar bara skatter i sin egen färg. Det är tradition. Och bråk annars.',
        en: 'Björn carries blue, Freja yellow and I carry red. Each of us only takes loot of our own colour. It is tradition. And it saves a lot of fighting.',
      },
      {
        sv: 'Skeppet har bara tre platser att vänta på, och fylls den sista sjunker räden. Skicka rätt viking i rätt ordning, så seglar vi hem rika!',
        en: 'The ship has only three seats to wait on, and filling the last one sinks the raid. Send the right viking in the right order, and we sail home rich!',
      },
    ],
  },
  {
    id: 'boss-0-before', icon: '🐍', title: { sv: 'Något i vattnet', en: 'Something in the water' },
    pages: [
      {
        sv: 'Kusten är vår! Men vad är det som ringlar under kölen? Fiskarna säger att Havsormen vaktar den sista ön.',
        en: 'The coast is ours! But what is that coiling under the keel? The fishermen say the Sea Serpent guards the last island.',
      },
      {
        sv: 'Den har redan krossat en av våra platser. Två kvar – och den andra sänker oss. Var försiktig nu.',
        en: 'It has already crushed one of our seats. Two left – and the second one sinks us. Careful now.',
      },
    ],
  },
  {
    id: 'boss-0-after', icon: '🐍', title: { sv: 'Ormen flyr', en: 'The serpent flees' },
    pages: [
      {
        sv: 'Ha! Ormen dök ner i djupet med svansen mellan… ja, den är ju bara svans. Björn påstår att han slog den på nosen. Det gjorde han inte.',
        en: 'Ha! The serpent dove into the deep with its tail between its… well, it is all tail. Björn claims he hit it on the nose. He did not.',
      },
    ],
  },
  {
    id: 'world-1', icon: '🌊', title: { sv: 'Till Fjordarna', en: 'To the Fjords' },
    pages: [
      {
        sv: 'I Fjordarna härskar jarlarna. De bär tre skatter åt gången och tycker att det gör dem förmer. Det gör det kanske.',
        en: 'In the Fjords the jarls rule. They carry three treasures at a time and think it makes them better. Maybe it does.',
      },
      {
        sv: 'Och så har vi Ylva, den vilda. Hon tar vilken färg som helst. Ingen vet varför – ingen vågar fråga.',
        en: 'And then there is Ylva the Wild. She takes any colour at all. Nobody knows why – nobody dares to ask.',
      },
    ],
  },
  {
    id: 'boss-1-before', icon: '🐺', title: { sv: 'Jarl Ulvhild', en: 'Jarl Ulvhild' },
    pages: [
      {
        sv: 'Jarl Ulvhild, Vargdrottningen, har lockat över alla våra vanliga roddare till sin sida med löften om silver.',
        en: 'Jarl Ulvhild, the Wolf Queen, has lured all our ordinary oarsmen to her side with promises of silver.',
      },
      {
        sv: 'Kvar är bara jarlarna och Ylva. Och skatten har hon gömt under presenningar. Vi får ta det vi ser – och gissa resten.',
        en: 'Only the jarls and Ylva are left. And she has hidden the loot under tarps. We take what we can see – and guess the rest.',
      },
    ],
  },
  {
    id: 'boss-1-after', icon: '🐺', title: { sv: 'Vargen tämjd', en: 'The wolf tamed' },
    pages: [
      {
        sv: 'Ulvhild gav sig och lämnade tillbaka våra roddare – lite skamsna, men hela. Hon sa att vi kan komma tillbaka när vi vill. Jag tror hon menade det som ett hot.',
        en: 'Ulvhild yielded and gave us back our oarsmen – a little ashamed, but whole. She said we may come back any time. I think she meant it as a threat.',
      },
    ],
  },
  {
    id: 'world-2', icon: '❄️', title: { sv: 'Isriket', en: 'The Ice Realm' },
    pages: [
      {
        sv: 'Brr! Här i norr fryser skatterna fast och kistorna är låsta. Nycklarna ligger förstås alltid på fel ö.',
        en: 'Brr! Up north the loot freezes solid and the chests are locked. The keys are of course always on the wrong island.',
      },
      {
        sv: 'Sigrid Spejaren följer med. Hon kikar under presenningarna så att vi vet vad som väntar. Och vi har lånat färgskepp med extra platser.',
        en: 'Sigrid the Scout comes along. She peeks under the tarps so we know what is waiting. And we have borrowed colour ships for extra seats.',
      },
    ],
  },
  {
    id: 'boss-2-before', icon: '🧊', title: { sv: 'Frostjätten', en: 'The Frost Giant' },
    pages: [
      {
        sv: 'Marken skakar. Frostjätten Ymer har vaknat och andats is över hela sin ö. Nästan allt är fruset.',
        en: 'The ground shakes. Ymer the Frost Giant has woken and breathed ice over his whole island. Almost everything is frozen.',
      },
      {
        sv: 'Isen släpper i vågor. Räkna dragen, låt det röda skeppet ta emot de röda, och skynda inte – jätten väntar ändå.',
        en: 'The ice breaks in waves. Count the moves, let the red ship take the reds, and do not hurry – the giant is waiting anyway.',
      },
    ],
  },
  {
    id: 'boss-2-after', icon: '🧊', title: { sv: 'Tö', en: 'Thaw' },
    pages: [
      {
        sv: 'Ymer gäspade, smälte ihop till en liten isbit och föll i sömn igen. Freja tog den med hem till mjödet. Det var gott.',
        en: 'Ymer yawned, melted down into a little ice cube and fell asleep again. Freja took him home for the mead. It was delicious.',
      },
    ],
  },
  {
    id: 'world-3', icon: '🌋', title: { sv: 'Muspelheim', en: 'Muspelheim' },
    pages: [
      {
        sv: 'Söderut brinner havet. I Muspelheim ligger krutfat bredvid stenarna – och de smäller! Bra för stenar, sämre för skägg.',
        en: 'Down south the sea burns. In Muspelheim powder kegs lie next to the stones – and they go bang! Good for stones, bad for beards.',
      },
      {
        sv: 'Tidvattnet vänder högarna, fångar sitter i burar och väntar på oss, och korpen… akta dig för korpen. Den tar den som väntat längst.',
        en: 'The tide turns the piles, prisoners sit in cages waiting for us, and the raven… beware the raven. It takes whoever has waited longest.',
      },
    ],
  },
  {
    id: 'boss-3-before', icon: '🔥', title: { sv: 'Eldjätten Surt', en: 'Surtr the Fire Giant' },
    pages: [
      {
        sv: 'Här är den, Surts egen ö. Eldjätten själv står i lavan med sitt flammande svärd och skrattar åt oss.',
        en: 'Here it is, Surtr\'s own island. The fire giant himself stands in the lava with his flaming sword, laughing at us.',
      },
      {
        sv: 'Krutfat, tidvatten, en fånge – och korpen var fjärde drag. Allt vi lärt oss, på en gång. Nu, vikingar!',
        en: 'Powder kegs, tide, a prisoner – and the raven every fourth move. Everything we have learned, all at once. Now, vikings!',
      },
    ],
  },
  {
    id: 'boss-3-after', icon: '🔥', title: { sv: 'Elden slocknar', en: 'The fire goes out' },
    pages: [
      {
        sv: 'Surt vacklade, svärdet fräste i havet och elden slocknade. Han sjönk ner i lavan och lovade att komma tillbaka vid Ragnarök. Vi får se.',
        en: 'Surtr staggered, his sword hissed into the sea and the fire went out. He sank into the lava, promising to return at Ragnarök. We shall see.',
      },
    ],
  },
  {
    id: 'finale', icon: '🌋', title: { sv: 'Muspelheim är fritt', en: 'Muspelheim is free' },
    pages: [
      {
        sv: 'Ormen, Ulvhild, Ymer och Surt – alla besegrade. Skeppet är så fullt av skatter att Björn får sitta på en kista.',
        en: 'The Serpent, Ulvhild, Ymer and Surtr – all defeated. The ship is so full of treasure that Björn has to sit on a chest.',
      },
      {
        sv: 'Men vad är det som lyser i norr? En regnbåge – rakt ner i havet. Björn säger att det är en bro. Björn säger mycket.',
        en: 'But what is that shining in the north? A rainbow – straight down into the sea. Björn says it is a bridge. Björn says a lot of things.',
      },
    ],
  },
  {
    id: 'world-4', icon: '🌈', title: { sv: 'Till Asgård', en: 'To Asgard' },
    pages: [
      {
        sv: 'Bifrost! Regnbågsbron lyser över havet, och på andra sidan ligger Asgård – gudarnas egen ö. Guldet ligger i öppna högar. Vem som helst får ta det.',
        en: 'Bifrost! The rainbow bridge shines over the sea, and on the other side lies Asgard – the gods\' own island. Gold lies about in open heaps. Anyone may take it.',
      },
      {
        sv: 'Men Valhalls portar öppnas bara för den som redan plundrat nog i deras färg. Och valkyrian lyfter den som väntat för länge tillbaka till kön. Hon menar väl. Tror jag.',
        en: 'But Valhalla\'s gates only open for those who have already plundered enough of their colour. And the valkyrie lifts whoever has waited too long back into the queue. She means well. I think.',
      },
    ],
  },
  {
    id: 'boss-4-before', icon: '🎭', title: { sv: 'Lokes lögner', en: 'Loke\'s lies' },
    pages: [
      {
        sv: 'Där! På klippan står Loke och flinar. Han har lagt en presenning över nästan varje skatt och svär att allt under den är guld. Det är det inte.',
        en: 'There! On the rock stands Loke, grinning. He has thrown a tarp over almost every treasure and swears it is all gold underneath. It is not.',
      },
      {
        sv: 'Guld, portar och en valkyria – och ingen vet vad som ligger var. Lita inte på något han säger. Lita på det du ser.',
        en: 'Gold, gates and a valkyrie – and nobody knows what lies where. Trust nothing he says. Trust what you see.',
      },
    ],
  },
  {
    id: 'boss-4-after', icon: '🎭', title: { sv: 'Masken faller', en: 'The mask falls' },
    pages: [
      {
        sv: 'Loke skrattade, kastade sin gyllene mask i havet och försvann i en grön blixt. Freja fiskade upp masken. Den var av målat trä. Förstås.',
        en: 'Loke laughed, threw his golden mask into the sea and vanished in a green flash. Freja fished the mask out. It was painted wood. Of course.',
      },
    ],
  },
  {
    id: 'finale-2', icon: '🏆', title: { sv: 'Hem till hallen', en: 'Home to the hall' },
    pages: [
      {
        sv: 'Ormen, Ulvhild, Ymer, Surt och till och med Loke – alla besegrade. Skeppet är så fullt av guld att Björn får sitta på en kista. En gyllene.',
        en: 'The Serpent, Ulvhild, Ymer, Surtr and even Loke – all defeated. The ship is so full of gold that Björn has to sit on a chest. A golden one.',
      },
      {
        sv: 'Tack, vän. Utan dig hade vi fortfarande stått på stranden och grälat om vem som skulle gå först. Skål!',
        en: 'Thank you, friend. Without you we would still be standing on the beach arguing about who goes first. Skål!',
      },
      {
        sv: 'Fast … vad är det för dimma som drar in från norr? Freja säger att den kommer från Niflheim. Björn säger att han inte är rädd. Han är rädd.',
        en: 'Although … what is that mist rolling in from the north? Freja says it comes from Niflheim. Björn says he is not afraid. He is afraid.',
      },
    ],
  },
  // 0.7: Niflheim and Hel
  {
    id: 'world-5', icon: '🌙', title: { sv: 'Till Niflheim', en: 'To Niflheim' },
    pages: [
      {
        sv: 'Niflheim. Dimman är så tät att jag inte ser fören härifrån. Det är kallt, det är tyst och det luktar … gammalt.',
        en: 'Niflheim. The mist is so thick I cannot see the prow from here. It is cold, it is quiet and it smells … old.',
      },
      {
        sv: 'Irrbloss dansar över skatterna och byter färg så fort man blinkar. Vissa skatter är kedjade två och två – de måste tas tillsammans.',
        en: 'Will-o\'-wisps dance over the loot and change colour the moment you blink. Some treasures are chained in pairs – they must be taken together.',
      },
      {
        sv: 'Och draugarna … döda vikingar som lägger tillbaka det vi just tagit. Skicka dem när det kostar minst. Och titta inte dem i ögonen.',
        en: 'And the draugar … dead vikings who put back what we just took. Send them when it costs the least. And do not look them in the eye.',
      },
    ],
  },
  {
    id: 'boss-5-before', icon: '🌗', title: { sv: 'Hels hall', en: 'Hel\'s hall' },
    pages: [
      {
        sv: 'Där, i dimman: Hel själv, Lokes dotter och de dödas drottning. Ena halvan av henne är blek som snö, den andra mörk som natten.',
        en: 'There, in the mist: Hel herself, Loke\'s daughter and queen of the dead. One half of her is pale as snow, the other dark as night.',
      },
      {
        sv: 'Hon har skickat två draugar till vår kö, och hennes kalla vind har frusit fast en av platserna på skeppet. Två platser kvar – och den andra sänker oss.',
        en: 'She has sent two draugar into our queue, and her cold wind has frozen one of the seats on the ship. Two seats left – and the second one sinks us.',
      },
    ],
  },
  {
    id: 'boss-5-after', icon: '🌗', title: { sv: 'Hel släpper taget', en: 'Hel lets go' },
    pages: [
      {
        sv: 'Hel såg på oss länge. Sedan log hon – med den ljusa halvan – och drog sig tillbaka in i dimman. Draugarna följde efter henne.',
        en: 'Hel looked at us for a long time. Then she smiled – with the pale half – and withdrew into the mist. The draugar followed her.',
      },
    ],
  },
  {
    id: 'finale-3', icon: '🏆', title: { sv: 'Ljuset återvänder', en: 'The light returns' },
    pages: [
      {
        sv: 'Dimman lättar. Solen bryter igenom, för första gången sedan vi seglade norrut. Alla sex är besegrade – från Havsormen till Hel.',
        en: 'The mist lifts. The sun breaks through, for the first time since we sailed north. All six are defeated – from the Sea Serpent to Hel.',
      },
      {
        sv: 'Björn säger att han aldrig var rädd. Freja skrattar så att hon nästan ramlar överbord. Jag säger ingenting. Jag är bara glad att du var med.',
        en: 'Björn says he was never afraid. Freja laughs so hard she nearly falls overboard. I say nothing. I am just glad you were with us.',
      },
      {
        sv: 'Fast … marken skakar. Från bergen i öster hörs ett dån, som när en hel fjällsida ger sig av. Freja säger att det är jättarna i Jotunheim. Björn säger ingenting alls.',
        en: 'Although … the ground is shaking. From the mountains in the east comes a roar, like a whole mountainside letting go. Freja says it is the giants of Jotunheim. Björn says nothing at all.',
      },
    ],
  },
  // 0.8: Jotunheim and Trym
  {
    id: 'world-6', icon: '⛰️', title: { sv: 'Till Jotunheim', en: 'To Jotunheim' },
    pages: [
      {
        sv: 'Jotunheim, jättarnas land. Bergen är så höga att molnen får gå runt dem, och allt här är större än hemma. Även skatterna.',
        en: 'Jotunheim, the land of the giants. The mountains are so tall the clouds have to go around them, and everything here is bigger than at home. Even the treasure.',
      },
      {
        sv: 'Somliga skatter är så tunga att en viking måste ha båda händerna fria för att lyfta dem. Och då och då rasar snön ner från fjällen och begraver det som står främst.',
        en: 'Some treasures are so heavy that a viking needs both hands free to lift them. And now and then the snow comes down from the peaks and buries whatever stands in front.',
      },
      {
        sv: 'Sen har vi jättarna själva. De bär ingenting – de flyttar bara saker, från den högsta högen till den lägsta. Ibland hjälper det. Ibland inte alls.',
        en: 'Then there are the giants themselves. They carry nothing – they just move things, from the tallest pile to the shortest. Sometimes that helps. Sometimes not at all.',
      },
    ],
  },
  {
    id: 'boss-6-before', icon: '⛰️', title: { sv: 'Trym, jättarnas kung', en: 'Thrym, king of the giants' },
    pages: [
      {
        sv: 'På det högsta berget sitter Trym, jättarnas kung, med en guldkrona och en hammare stor som en båt. Han säger att han vill ha Freja till brud.',
        en: 'On the tallest mountain sits Thrym, king of the giants, with a gold crown and a hammer as big as a boat. He says he wants Freja for his bride.',
      },
      {
        sv: 'Freja säger nej. Trym blir sur och skickar två jättar till vår kö, gömmer sina skatter i tunga kistor och låter snön rasa var tredje drag. Nu kör vi.',
        en: 'Freja says no. Thrym sulks, sends two giants into our queue, hides his treasure in heavy chests and lets the snow come down every third move. Here we go.',
      },
    ],
  },
  {
    id: 'boss-6-after', icon: '⛰️', title: { sv: 'Trym ger med sig', en: 'Thrym gives in' },
    pages: [
      {
        sv: 'Trym kliade sig i skägget och skrattade så att snön föll från topparna. Sedan gav han oss brudkronan han köpt till Freja. Hon tackade nej till den också, men Björn tog den.',
        en: 'Thrym scratched his beard and laughed so hard the snow fell from the peaks. Then he gave us the bridal crown he had bought for Freja. She said no to that too, but Björn took it.',
      },
    ],
  },
  {
    id: 'finale-4', icon: '🏆', title: { sv: 'Sju världar', en: 'Seven worlds' },
    pages: [
      {
        sv: 'Sju världar, sju bossar – från Havsormen vid kusten till Trym på jättarnas berg. Ormen har seglat längre än något skepp i sagorna.',
        en: 'Seven worlds, seven bosses – from the Sea Serpent by the coast to Thrym on the giants’ mountain. The Serpent has sailed further than any ship in the sagas.',
      },
      {
        sv: 'Hemma i byn väntar mjöd, en eld och alla som vill höra hur det gick till. Björn kommer att berätta att han bar Trym på ryggen. Låt honom.',
        en: 'At home in the village there is mead, a fire and everyone who wants to hear how it all happened. Björn will tell them he carried Thrym on his back. Let him.',
      },
      {
        sv: 'Fast … när det blir tyst hörs något under fötterna. Ett dunkande, långt nere i berget. Som hammare mot städ. Freja lägger örat mot marken och ler.',
        en: 'Although … when it goes quiet, there is something beneath our feet. A pounding, deep down in the mountain. Like hammers on anvils. Freja puts her ear to the ground and smiles.',
      },
    ],
  },
  // 0.9: Svartalfheim and Brokk
  {
    id: 'world-7', icon: '⚒️', title: { sv: 'Till Svartalfheim', en: 'To Svartalfheim' },
    pages: [
      {
        sv: 'Under bergen ligger Svartalfheim, dvärgarnas rike. Här lyser inga stjärnor – bara ässjornas glöd och lyktorna längs gruvgångarna.',
        en: 'Beneath the mountains lies Svartalfheim, the realm of the dwarves. No stars shine here – only the glow of the forges and the lanterns along the mine shafts.',
      },
      {
        sv: 'Dvärgarna gräver sig in underifrån. De tar skatten längst bak i en hög, den som ingen annan når. Björn tycker att det är fusk. Dvärgarna tycker att Björn är lång.',
        en: 'The dwarves dig their way in from below. They take the treasure at the very back of a pile, the one nobody else can reach. Björn thinks it is cheating. The dwarves think Björn is tall.',
      },
      {
        sv: 'Gruvvagnar rullar in och ut på rälsen – bara när vagnen är inne går det att plundra den. Och rör du fel skatt rasar taket över högarna bredvid. Gå försiktigt.',
        en: 'Mine carts roll in and out on their rails – only while a cart is in can you plunder it. And if you touch the wrong treasure, the roof comes down on the piles next to it. Tread carefully.',
      },
    ],
  },
  {
    id: 'boss-7-before', icon: '⚒️', title: { sv: 'Brokk, dvärgsmeden', en: 'Brokk the dwarf smith' },
    pages: [
      {
        sv: 'I den djupaste smedjan står Brokk, mästersmeden som smidde Tors hammare. Han har sot i skägget och en blick som kan böja järn.',
        en: 'In the deepest forge stands Brokk, the master smith who forged Thor’s hammer. He has soot in his beard and a look that could bend iron.',
      },
      {
        sv: 'Han säger att ingen tar något ur hans smedja utan att förtjäna det. Två av hans dvärgar ställer sig i vår kö, vagnen rullar och taket knakar. Nu kör vi.',
        en: 'He says nobody takes anything from his forge without earning it. Two of his dwarves join our queue, the cart rolls and the roof creaks. Here we go.',
      },
    ],
  },
  {
    id: 'boss-7-after', icon: '⚒️', title: { sv: 'Brokk bugar', en: 'Brokk bows' },
    pages: [
      {
        sv: 'Brokk torkade sotet ur ögonen och bugade, något som dvärgar nästan aldrig gör. Sedan gav han oss en guldring. Var nionde natt droppar den åtta nya, sa han. Björn sitter uppe och räknar.',
        en: 'Brokk wiped the soot from his eyes and bowed, which dwarves almost never do. Then he gave us a gold ring. Every ninth night it drips eight new ones, he said. Björn stays up counting.',
      },
    ],
  },
  {
    id: 'finale-5', icon: '🏆', title: { sv: 'Åtta världar', en: 'Eight worlds' },
    pages: [
      {
        sv: 'Åtta världar, åtta bossar – från Havsormen vid kusten till Brokk i bergets djup. Ingen skald kommer att tro på hälften. Vi berättar ändå.',
        en: 'Eight worlds, eight bosses – from the Sea Serpent by the coast to Brokk deep in the mountain. No skald will believe half of it. We will tell it anyway.',
      },
      {
        sv: 'Ormen ligger tryggt i hamnen. Freja har lärt sig smida. Björn har fortfarande inte räknat klart. Och jag? Jag är glad att du följde med hela vägen.',
        en: 'The Serpent lies safe in the harbour. Freja has learned to forge. Björn still has not finished counting. And me? I am glad you came with us all the way.',
      },
    ],
  },
  // 0.6 fas 5: the events, told the first time each one is opened
  {
    id: 'event-midvinterblot', icon: '🐐', title: { sv: 'Midvinterblot', en: 'Midwinter Blot' },
    pages: [
      {
        sv: 'Det är midvinter, den mörkaste tiden på året. Freja har flätat en bock av halm, och Björn har redan ätit upp hälften av julmaten.',
        en: 'It is midwinter, the darkest time of the year. Freja has woven a goat of straw, and Björn has already eaten half of the Yule feast.',
      },
      {
        sv: 'Sex frusna öar väntar till trettondagen. Klarar vi alla får vi hem julbocken – och ett segel som glittrar som snö.',
        en: 'Six frozen islands wait until Twelfth Night. Clear them all and we bring the Yule goat home – and a sail that sparkles like snow.',
      },
    ],
  },
  {
    id: 'event-varblot', icon: '🌿', title: { sv: 'Vårblot', en: 'Spring Blot' },
    pages: [
      {
        sv: 'Isen har gått upp och björkarna slår ut. Vid vårblotet ber vi om en god sommar – och om rika öar att plundra.',
        en: 'The ice has broken and the birches are in leaf. At the spring blot we pray for a good summer – and for rich islands to plunder.',
      },
      {
        sv: 'Sex öar till april månads slut. Löven döljer mycket, så titta noga!',
        en: 'Six islands until the end of April. The leaves hide a lot, so look carefully!',
      },
    ],
  },
  {
    id: 'event-midsommar', icon: '🌸', title: { sv: 'Midsommar', en: 'Midsummer' },
    pages: [
      {
        sv: 'Solen går knappt ner. Freja har klätt stången, Björn dansar som en björn och jag … jag håller utkik. Någon måste.',
        en: 'The sun barely sets. Freja has dressed the pole, Björn dances like a bear and I … I keep watch. Someone has to.',
      },
      {
        sv: 'Sex öar hela juni. Den som klarar alla får en krans att hänga i masten.',
        en: 'Six islands all through June. Clear them all and we get a wreath to hang on the mast.',
      },
    ],
  },
  {
    id: 'event-alvablot', icon: '🏮', title: { sv: 'Alvablot', en: 'Elf Blot' },
    pages: [
      {
        sv: 'Hösten är här och dimman ligger tät. Vid alvablotet tänder vi lyktor åt alverna, så att de inte går vilse – och inte vi heller.',
        en: 'Autumn is here and the mist lies thick. At the elf blot we light lanterns for the elves, so that they do not get lost – nor do we.',
      },
      {
        sv: 'Sex öar i dimman till november månads slut. Sigrid ser längst, så låt henne gå först.',
        en: 'Six islands in the mist until the end of November. Sigrid sees furthest, so let her go first.',
      },
    ],
  },
  // 0.9: the event bosses
  {
    id: 'evboss-midvinterblot', icon: '🐐', title: { sv: 'Julbocken vaknar', en: 'The Yule goat wakes' },
    pages: [
      {
        sv: 'Freja flätade bocken lite för bra. I natt reste den sig, skakade snön av hornen och sprang ut på isen med hela julskatten.',
        en: 'Freja wove the goat a little too well. Tonight it got up, shook the snow off its horns and ran out onto the ice with the whole Yule hoard.',
      },
      {
        sv: 'Där den springer fryser allt, och var tredje drag river den ner snö från taken. Vi tar tillbaka skatten – försiktigt. Den är ju ändå Frejas.',
        en: 'Everything freezes where it runs, and every third move it brings the snow down from the roofs. We take the hoard back – gently. It is Freja\'s, after all.',
      },
    ],
  },
  {
    id: 'evboss-varblot', icon: '❄️', title: { sv: 'Vårfrosten', en: 'The spring frost' },
    pages: [
      {
        sv: 'Vintern vill inte släppa taget. Vårfrosten har smugit sig tillbaka och lagt is över de första knopparna – och över halva skatten.',
        en: 'Winter will not let go. The spring frost has crept back and laid ice over the first buds – and over half the hoard.',
      },
      {
        sv: 'Löven döljer resten och husen är stängda. Vänta in tövädret, Björn. Det är inte varje dag jag säger åt dig att vänta.',
        en: 'The leaves hide the rest and the houses are shut. Wait for the thaw, Björn. It is not every day I tell you to wait.',
      },
    ],
  },
  {
    id: 'evboss-midsommar', icon: '🎻', title: { sv: 'Näcken spelar', en: 'The Neck plays' },
    pages: [
      {
        sv: 'Vid bäcken sitter Näcken och spelar fiol. Ylva har redan börjat dansa, och vattnet stiger och sjunker i takt med låten.',
        en: 'By the stream the Neck sits playing his fiddle. Ylva has already started dancing, and the water rises and falls to the tune.',
      },
      {
        sv: 'Den som lyssnar för länge dansar tills solen går upp. Så vi lyssnar lagom länge – och tar hans skatt medan han stämmer om.',
        en: 'Whoever listens too long dances until the sun comes up. So we listen just long enough – and take his hoard while he tunes.',
      },
    ],
  },
  {
    id: 'evboss-alvablot', icon: '👑', title: { sv: 'Alvkungen', en: 'The Elf King' },
    pages: [
      {
        sv: 'Lyktorna lockade fram fler alver än vi tänkt. Längst in i dimman står Alvkungen själv, med en krona av rimfrost.',
        en: 'The lanterns drew out more elves than we meant to. Deep in the mist stands the Elf King himself, with a crown of hoarfrost.',
      },
      {
        sv: 'Hans irrbloss skiftar färg för att lura oss, och korpen flyger åt honom. Sigrid, du ser längst. Visa vägen.',
        en: 'His will-o\'-wisps change colour to fool us, and the raven flies for him. Sigrid, you see furthest. Show us the way.',
      },
    ],
  },
]

export const storyCard = (id: string) => STORY.find(c => c.id === id)
/** The arrival card of a world (none for Kusten – the start card covers it). */
export const worldStory = (world: number): StoryId | null => (world >= 1 && world <= 7 ? (`world-${world}` as StoryId) : null)
export const bossStory = (world: number, when: 'before' | 'after') => `boss-${world}-${when}` as StoryId
/** 0.9: the card before an event's boss. */
export const eventBossStory = (event: string) => `evboss-${event}` as StoryId
