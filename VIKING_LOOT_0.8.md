# Viking Loot 0.8 – Jotunheim, Hjältemod, Vikingabyn och en ny karta

> **Status (2026-12-14):** Version 0.8.0 – fas 1–7 är klara: flikar i stället för en lång sida, kartan en värld i taget, ett segel som sveper mellan banorna, delning av Dagens räd, hjälp att installera appen, Jotunheims mekaniker (tung skatt, snöskred, jätten), själva Jotunheim med bana 73–84 och Trym, Hjältemod och Vikingabyn. Fas 7: version 0.8.0, och en färdig 0.7-sparning öppnar Jotunheim, Hjältemod i de sex gamla världarna och en by som redan är byggd. Testad på Android.

## Syfte

0.7 gav spelet Niflheim och Hel, Danny Dingus, dagliga uppdrag med Skattkistan och musik per värld. 0.8 ska göra appen **lättare att hitta i, ge mer att göra för den som klarat allt och något eget att bygga upp**:

- **Ny struktur:** flikar i stället för en enda lång sida, en karta som visar en värld i taget och mjuka övergångar mellan banor.
- **Jotunheim:** en sjunde värld (bana 73–84) med tre nya mekaniker och en sjunde boss, Trym.
- **Hjältemod:** svårare versioner av banorna i varje värld där bossen är besegrad.
- **Vikingabyn:** en by som växer av sig själv när man når milstolpar.
- **Dela och installera:** dela resultatet från Dagens räd och få hjälp att installera appen på iPhone.

Samma gränser som tidigare gäller:
- ingen server och inga konton
- inga köp i appen och ingen valuta att spendera
- allt fungerar offline

Grundprinciperna gäller fortfarande:
- Regelmotorn är ren, testad och skickar ut händelser.
- Varje bana kontrolleras av lösaren.
- Scenen spelar bara upp regelmotorns händelser.
- Mindre rörelse och Spara batteri gäller allt nytt.

Varje fas avslutas med `npm test`, `npm run check-levels`, `npm run build`, kontroll i Chrome och sedan commit + push.

## 1. Ny struktur: flikar, karta per värld och övergångar

**Problemet i dag:** allt ligger på en enda lång sida, uppifrån och ner:
- spelet (cirka 580 px)
- läges­korten och Dagens uppdrag
- kartan (cirka 2300 px med sex världar)
- skeppsvarvet
- prestationerna och statistiken

Med Jotunheim blir sidan ännu längre.

### Flikrad längst ner

Raden ligger fast längst ner och lämnar plats för telefonens nederkant (`env(safe-area-inset-bottom)`).

| Flik | Innehåll |
|---|---|
| ⚔️ Räd | spelet och knappraden |
| 🗺️ Karta | överst ett "hamnkort" med Dagens räd, Oändliga räden, Dagens uppdrag, Veckans utmaning och pågående händelse; under det världskartan |
| 🏘️ Byn | Vikingabyn (fas 6), en platshållare fram till dess |
| ⛵ Varvet | skepp, segel och sköldar, albumet, krönikan, prestationerna och statistiken |

**Kartan:**
- Kartan visar **en värld i taget**: namnet, stjärnorna och ◀ ▶ för att byta värld. Man kan också svepa.
- Den öppnar på den värld där senaste banan ligger.
- Ormnätet, bossnoden och ⛵ från `LevelMap.vue` används som förut.

**Mellan flikarna:**
- När man väljer en bana eller ett läge byter appen till Räd.
- "Nästa bana" efter en vinst stannar i Räd.
- Appen öppnar alltid på Räd. Fliken sparas inte.
- Rutorna (`.overlay`) och notiserna fungerar i alla flikar.
- Tillbaka-knappen på Android går till föregående flik (`history`, utan router).

### Övergång mellan banor

- Ett segel eller en våg sveper över spelytan: först en fade-out, sedan `scene.play`, sist en fade-in.
- Det kopplas in i `show()` i `App.vue`, som alla lägen går igenom, och i `RaidScene.play()`.
- När man seglar till en ny värld seglar skeppet över skärmen.
- Med Mindre rörelse blir det bara en kort toning.

**Så blev det (fas 1):**

- **Flikarna:**
  - Flikraden ⚔️ Räd, 🗺️ Karta, 🏘️ Byn och ⛵ Varvet ligger fast längst ner och tar hänsyn till telefonens nederkant (`viewport-fit=cover`).
  - En röd prick på Karta visar att Dagens räd inte är spelad.
  - Tillbaka-knappen går till föregående flik (`history.pushState` och `popstate`). Rena hjälpfunktioner finns i `nav.ts`.
- **Räd:**
  - Spelytan anpassar sin storlek så att statusraden, tipset, spelet och knapparna får plats på skärmen, men är minst 300 px bred.
  - ⚙️ och 🔊 har flyttat upp till en smalare logga överst och finns kvar i alla flikar.
  - Resultatrutan går att scrolla om spelytan är låg.
- **Spelet i andra flikar:** spelet ligger kvar på sidan men döljs, och Phasers loop sover medan en annan flik visas (`loop.sleep`/`wake`). Det sparar batteri.
- **Karta:**
  - Fliken har lägeskorten överst och sedan kartan.
  - Kartan visar en värld i taget, med ◀ ▶, en prick per värld (blå där skeppet är) och svep åt sidan. Öarna glider in från rätt håll.
  - Kartan öppnar på världen man spelar, annars den längsta öppna.
  - En ny värld spelar sin öppning första gången den visas.
- **Varvet:** skeppen, seglen och sköldarna, knappar till Samlaralbumet och Krönikan, prestationerna och statistiken.
- **Byn:** en platshållare tills fas 6.
- **Rutor:** krönikan, albumet, kistan och inställningarna ligger i ett eget lager och fungerar i alla flikar. Notiserna ligger ovanför flikraden.
- **Seglet:**
  - När en bana visas täcker ett rött och vitt randigt segel med banans namn spelet en kort stund och sveper sedan bort åt vänster.
  - Vid en ny värld är seglet blått, visar världens namn och ett ⛵ som seglar över.
  - Med Mindre rörelse blir det bara en kort toning.
- **Tester:** `nav.test.ts`.
- **Kontroll i Chrome:**
  - flikarna och tillbaka-knappen
  - kartan per värld
  - seglet för bana och värld
  - en vinst på bana 24 som tar en till Isriket med öppningen
  - Mindre rörelse
  - inga fel i konsolen

## 2. Dela Dagens räd och installera appen

### Dela

Resultatrutan för Dagens räd får knappen **Dela**. Den ger en kort text i Wordle-stil, till exempel:

```
Viking Loot · Dagens räd 2027-01-14
⭐⭐⭐ · 9 drag · 0 väntan · 🔥 5 dagar i rad
```

- Den använder `navigator.share` om telefonen har det. Annars kopieras texten med `clipboard` och en notis visas.
- Texten avslöjar inget om lösningen.
- Samma resultat ger alltid samma text.

### Installera

- **iPhone och iPad:**
  - En ruta förklarar "Lägg till på hemskärmen" i tre steg med bilder (Dela-knappen → Lägg till på hemskärmen → Lägg till).
  - Den visas en gång i Safari när appen inte redan körs fristående (`navigator.standalone`), och kan öppnas igen från Inställningar.
- **Android:** en knapp "Installera" i Inställningar när webbläsaren erbjuder det (`beforeinstallprompt`).

**Så blev det (fas 2):**

- **Dela:**
  - En vunnen Dagens räd har "📤 Dela resultatet" som stor knapp, och "Spela igen" ligger liten under.
  - Texten byggs av `dailyShareText` i `share.ts`, till exempel `Viking Loot · Dagens räd 2026-12-07`, `⭐⭐⭐ · 7 drag · 2 väntan`, `🔥 1 dag i rad` och länken till spelet.
  - Telefonens delningsruta används om den finns. Annars kopieras texten och notisen "Kopierat!" visas. Avbryter man delningen händer ingenting.
- **iPhone och iPad:**
  - Rutan "Lägg spelet på hemskärmen" har tre numrerade steg med ritade ikoner: Dela-knappen, "Lägg till på hemskärmen" och appens ikon.
  - Den visas en gång av sig själv efter första vunna räden, när man lämnar Räd-fliken eller vid start, bara i webbläsaren och inte i den installerade appen. Att den har visats sparas under `viking-loot-0.8-install-seen`.
  - Under Inställningar kan den öppnas igen.
- **Android:** webbläsarens erbjudande om installation (`beforeinstallprompt`) sparas, och Inställningar får raden "Installera appen" så länge erbjudandet finns.
- **Tester:** `share.test.ts`.
- **Kontroll i Chrome:**
  - en vunnen Dagens räd delad via urklipp, med rätt text
  - iPhone-rutan
  - installationsraden med ett simulerat erbjudande
  - inga fel i konsolen

## 3. Regelmotorn för Jotunheims mekaniker

Tre mekaniker. De kan justeras när fasen startar.

- **Tung skatt** (`heavy`):
  - Den tar båda bärplatserna, så bara en viking med två lediga platser kan ta den. En jarl med tre platser kan ta en tung och en vanlig.
  - Den kan inte vara en del av en kedja.
- **Snöskred** (`Level.avalanche = N`):
  - Vart N:e drag täcks den översta skatten i varje hög av snö i två drag.
  - Det återanvänder isens `frozenLeft`.
- **Jätten** (kind `giant`):
  - Han bär ingenting.
  - När han väljs flyttar han den översta skatten i den högsta högen till den lägsta, så han kan både hjälpa och stjälpa.

**Som i fas 3 av 0.7 ingår också:**
- validering
- lösarens nyckel (memo)
- förklaringar när något inte går att ta (`feedback.ts`)
- introkort (`intros.ts`)
- stöd i generatorn (`generator.ts`)
- tier 6 för lägena (`modes.ts`, `WORLD_MECHANICS`)

**Tester:**
- `jotunheim.test.ts`, med en sökning utan memo som kontrollerar lösarens nyckel.
- Ett regressionstest: banorna 1–72, bossarna och händelserna ger samma siffror från lösaren som i 0.7.

**Så blev det (fas 3):**

- **Tung skatt (`+r`):**
  - Fyller båda bärplatserna. En viking som redan tagit något får lämna den kvar. En jarl tar en tung och en vanlig.
  - Ylva tar den tunga skattens färg. En väntande viking utan last tar den så fort den blir fri.
  - Får vara dold, frusen och ligga i tidvattnet, men aldrig kedjad, guld, hus, nyckel, kista, krutfat, bur, port, irrbloss eller Dannys bytesskatt.
  - Scenen visar en tillfällig bricka "🪨2" tills grafiken kommer i fas 4.
- **Snöskred (`avalanche: N`):**
  - Faller i **slutet** av vart N:e drag, så spelaren ser snön innan nästa val. Den främsta skatten i varje hög täcks (stenar lämnas i fred).
  - Snön ligger kvar under nästa drag och smälter när draget efter börjar (samma räknare som isen, `frozenLeft = 2`). Ett krutfat blåser bort den.
  - Ny händelse: `avalanche`. N måste vara ett heltal ≥ 2.
  - Scenen visar en nedräkning 🏔️ uppe till vänster och lägger snö (isens bild tills vidare) på skatterna.
- **Jätten (`GIANT`):**
  - Bär ingenting och tar ingen plats. Lyfter den främsta skatten i den högsta högen och ställer den framför den lägsta.
  - Vid lika vinner högen som kommer först i banan. Högar med en sten främst räknas inte. Finns färre än två högar gör han ingenting.
  - Det som stod bakom den lyfta skatten blir fritt, och en väntande viking tar det direkt.
  - Kan inte kombineras med tidvatten, kedjor, Dannys byten eller draugen.
  - Ny händelse: `giant`. Skatten minns var den står (`onto`), så Ångra och omritning hamnar rätt.
- **Lösaren:** nyckeln tar med snön och dragräkningen när banan har snöskred, och högarnas ordning efter att jätten flyttat något. Ett test jämför med en sökning utan minne.
- **En gammal bugg lagad:** om den sista vikingen hittade något först på andra försöket och sedan satte sig, fick de väntande ingen ny chans, och räden kunde fastna som pågående utan någon viking att skicka. Nu får de väntande en chans till. Banorna 1–72, bossarna, händelserna och Dagens räd ger ändå exakt samma siffror som i 0.7.
- **Övrigt:**
  - Generatorn har fälten `heavies`, `avalanche` och `giants`. Nivå 6 i lägena gäller när Jotunheim är klarat, och jätten blandas aldrig med tidvatten, kedjor eller draugar.
  - Introkort och förklaringar ("Tung – …", "Under snö – smälter om N drag") finns på svenska och engelska.
- **Kontroll i Chrome:** en testbana med alla tre mekanikerna spelades till vinst. Jätten flyttade, snöskredet föll och smälte, den tunga skatten togs, och konsolen visade inga fel.

## 4. Jotunheim (bana 73–84), bossen Trym, berättelse och grafik

- **Banorna:**
  - Tolv banor, med en introbana per mekanik som inte går att förlora, och sedan ett pussel med den.
  - Danny Dingus är med i två av banorna.
  - Kurvan från `check-levels` ska vara jämn.
- **Bossen Trym, jättekungen** ⛰️:
  - Tunga skatter, snöskred och två jättar i kön.
  - Han ger en relik.
- **Berättelsen:** korten `world-6`, `boss-6-before` och `boss-6-after`, och ett nytt slutkort.
- **Grafik:** renderas i Blender (`render-art`): bergsön, jätten, Trym och den tunga skatten.
- **Ljud:** ett musiktema för Jotunheim och ett eget ljud för snöskredet.
- **Mer:**
  - prestationerna *Jotunheim* och *Trym*
  - ett nytt skepp vid fler stjärnor
  - alla texter på svenska och engelska

**Så blev det (fas 4):**

- **Banorna 73–84** togs fram med generatorn och kontrolleras av lösaren. Varje mekanik introduceras på en bana som inte går att förlora:

  | Bana | Namn | Innehåll | Vinstandel |
  |---|---|---|---|
  | 73–74 | Fjällfoten, Klippbranten | tung skatt | 100 %, 33 % |
  | 75–76 | Snöfältet, Lavinbranten | snöskred | 100 %, 24 % |
  | 77–78 | Jättestigen, Jättarnas lekplats | jätten | 100 %, 35 % |
  | 79–83 | Isfallet … Vinterpasset | blandningar med äldre mekaniker | 21 → 13 % |
  | 84 | Trymheim | finalen: tung skatt, snöskred, jätten och jarlen, allt dolt | 9 % |

  - Kurvan är jämn enligt `check-levels`.
  - Snöskredets introbana (75) har en extra viking i kön, och snön faller på varje väg genom banan.
  - Med äldre mekaniker blev snö vart fjärde drag omöjligt på 79 och 81, så där kommer den vart femte.
  - Danny Dingus är med på 76 och 83 (inte där jätten finns).
- **Bossen Trym, jättarnas kung** (⛰️): två tunga skatter, två jättar i kön och snöskred vart tredje drag. Vinstandel 11 %, par 3. Han lämnar reliken *Tryms brudkrona*.
- **Berättelsen:** *Till Jotunheim*, *Trym, jättarnas kung* (han vill ha Freja till brud – hon säger nej), *Trym ger med sig* och slutet *Sju världar* (`finale-4`). *Ljuset återvänder* slutar nu med att marken skakar i öster.
- **Grafiken** är renderad i Blender: bergsön med granittoppar, snöiga granar och kullerstenar under snön; jätten med pälsluva, stenhorn och stenklubba; Trym med guldkrona och hammare på en snöig topp; den tunga skatten (en järnbeslagen kista på en släde, med en liten ⚖2-bricka); snöhögen över skatter; skeppet *Jotunbjörn* med tre bergstoppar på seglet.
- **Ljud:** ett eget tema för Jotunheim (tunga steg i g-moll med pukor) och egna ljud för snöskredet och jätten.
- **Följdändringar:**
  - Prestationerna *Jotunheims herre*, *Jättekungens fall* och *På toppen*. Bossjägare och Ragnarök kräver alla sju bossar.
  - *Jotunbjörn* låses upp vid 240 ★ (max är nu 273 ★).
  - Genererade räder med Jotunheims mekaniker spelas på bergsön.
- **Kontroll i Chrome:** bana 76 med snöskred och Danny, bana 77 med jätten och Trym spelades med lösarens tips. Ön, snön, jätten, de tunga kistorna, Trym och berättelsekorten visades utan fel i konsolen.

## 5. Hjältemod

- **När det öppnas:** en världs Hjältemod öppnas när världens boss är besegrad. På kartan växlar man mellan Vanlig och ⚔️ Hjälte.
- **Reglerna:** samma banor, men
  - 2 platser på skeppet (`ships[0].slots = 2`)
  - inget ångra och inga tips (samma spärr som för den oändliga räden)
  - banan måste vinnas med högst par i väntan
- **Banor som inte går med 2 platser:** lösaren kontrollerar varje hjältebana. En bana som inte går att vinna med 2 platser behåller 3 platser och kräver i stället att ingen väntar. `check-levels` visar också Hjältemodets kurva.
- **Belöningar:**
  - En 👑 hjältekrona per bana. Kronorna sparas för sig (`heroCrowns`), och gamla sparningar får en tom lista.
  - Alla kronor i en värld ger ett eget hjältesegel (`Source { kind: 'hero', world }`).
  - Prestationen *Hjälte i alla världar*.
- **Dagliga uppdrag:** typen "Vinn en bana i Hjältemod" tillkommer när spelaren har Hjältemod.

**Så blev det (fas 5):**
- **Reglerna** finns i `hero.ts` (ren). Lösaren gick igenom alla 84 banor med 2 platser:
  - 67 banor går att vinna inom par med 2 platser. Där kräver kronan högst par i väntan.
  - 4 banor (9, 42, 74, 78) går med 2 platser men behöver en väntan mer än par. Där är gränsen par + 1 (`HERO_EXTRA_WAIT`).
  - 13 banor (10, 12, 22, 26, 30, 35, 36, 52, 64, 71, 79, 80, 83) går inte alls med 2 platser. De behåller 3 platser (`HERO_KEEPS_THREE`).
  - **Avsteg från planen:** de 13 banorna kräver högst par i väntan utan ångra och tips, inte noll väntan. Alla 13 har par 1 eller högre, så noll väntan går inte att nå.
  - Gränsen är alltid exakt det minsta antal väntan som lösaren hittar. `hero.test.ts` och `check-levels` kontrollerar det, och `check-levels` skriver ut Hjältemodets kurva.
- **Spelet:** hjältebanan är banan med färre platser och gränsen som par, så tre stjärnor betyder kronan. Ångra och tips är spärrade, men Börja om fungerar. Statusraden visar 👑 väntan/gräns, och tipsraden förklarar reglerna. En vinst över gränsen räknas som vinst men ger ingen krona.
- **Kartan:** växeln Vanlig / ⚔️ Hjälte visas så fort någon världs Hjältemod är öppet. Hjältekartan har mörkröd botten, grå öar och en krona under varje ö. När ett Hjältemod öppnas efter en boss kommer en notis.
- **Belöningar:**
  - Kronorna sparas i `Progress.heroCrowns`, och gamla sparningar får en tom lista.
  - Sju hjältesegel, ett per värld (`sail-hjalte-0..6`): en gyllene krona på världens färg, renderade i Blender.
  - Prestationerna *Hjältemodig* (första kronan) och *Hjälte i alla världar* (alla 84).
  - Raden Hjältekronor i statistiken.
- **Dagliga uppdrag:** "Vinn en hjältekrona". Om Hjältemod var öppet sparas för dagen (`QuestProgress.hero`), så dagens uppdrag inte byts mitt på dagen. Spelare utan Hjältemod får exakt samma uppdrag som förut.
- **Rättat på vägen:** sparade uppdrag med nivå 6 (Jotunheim) föll tillbaka till nivå 0.
- **Kontroll i Chrome:** hjältekartan visades. Hjältebana 12 (3 platser) vanns med lösarens drag, och kronan, "Alla kronor i Kusten" och notisen om seglet visades. Hjältebana 5 visade 2 platser och spärrade knappar. Seglet syntes på varvet. Inga fel i konsolen.

## 6. Vikingabyn

- **Utseende:** fliken Byn visar en målad by. Bakgrunden och byggnaderna renderas i Blender, och byn växer.
- **Ingen valuta:** varje byggnad byggs av sig själv när dess milstolpe nås. Ingenting spenderas.
- **Byggnaderna:** förslag, med 1–3 nivåer var:

  | Byggnad | Milstolpe (första nivån) |
  |---|---|
  | Långhuset | 50 plundrade skatter (`stats.lootTaken`) |
  | Hamnen | Kusten klar |
  | Smedjan | Isriket klar |
  | Mjödhallen | 100 stjärnor |
  | Runstenen | 30 runor |
  | Templet | Asgård klar |
  | Skeppsbyggaren | 5 skepp |
  | Jarlens gård | Jotunheim klar |
  | Hjältestatyn | en hel värld i Hjältemod |

- **När något byggs:** rutan "Byn växer!" visas med byggnaden.
- **I byn:** trycker man på en byggnad visas en text och vad som krävs för nästa nivå, till exempel "120/200 skatter".
- **Byborna:** vikingarna från kön (Ragnar, Björn, Ylva, Sigrid och Danny) går omkring i byn, men inte med Mindre rörelse.
- **Ren meta:** byn påverkar inte reglerna.
  - Den räknas fram ur befintlig statistik med en ren funktion, `villageOf(ctx)` i `village.ts`.
  - Den enda nya sparningen är vilka byggnader som redan har visats.

**Så blev det (fas 6):**
- **Regelmotorn:** `village.ts` (ren). `villageOf(ctx)` räknar fram byn ur statistiken, stjärnorna, bossarna, hjältekronorna och runorna. Nivåerna nås i ordning, och varje byggnad visar sitt nästa mål med siffror, till exempel "120/300 plundrade skatter".
- **De nio byggnaderna,** med tre nivåer var (första nivån som i planen):

  | Byggnad | Nivå 1 | Nivå 2 | Nivå 3 |
  |---|---|---|---|
  | Långhuset | 50 skatter | 300 skatter | 1000 skatter |
  | Hamnen | Kusten klar | Fjordarna klar | 10 vunna Dagens räd |
  | Smedjan | Isriket klar | Muspelheim klar | 25 krutfat |
  | Mjödhallen | 100 stjärnor | 175 stjärnor | 250 stjärnor |
  | Runstenen | 30 runor | 60 runor | 100 runor |
  | Templet | Asgård klar | Niflheim klar | alla sju bossar |
  | Skeppsbyggaren | 5 skepp | 7 skepp | alla 8 skepp |
  | Jarlens gård | Jotunheim klar | Trym besegrad | tre stjärnor på alla 84 banor |
  | Hjältestatyn | en värld i Hjältemod | fyra världar | alla sju världar |

- **Grafiken:** i Blender (`npm run render-art -- village`) renderas marken (äng, stigar, tomter, skog och fjorden) och 27 bilder, en per byggnad och nivå. Allt renderas med samma kamera och beskärs, så att bilderna hamnar rätt ovanpå marken. Varje byggnad får mer för varje nivå, till exempel sköldar och guldiga drakhuvuden på långhuset, båtar i hamnen och ett helt skepp hos skeppsbyggaren. Statyn går från sten till brons till guld.
- **Fliken Byn** (`Village.vue`):
  - En obyggd tomt visar en skylt med byggnadens ikon.
  - Trycker man på en byggnad visas texten, nivån, nästa mål och en stapel.
  - Under bilden finns en lista med alla byggnader och deras nivåer.
- **Byborna:**
  - Ragnar finns med från början. Björn, Ylva, Sigrid och Danny flyttar in när byn har 1, 3, 5 och 7 byggnader.
  - Byborna går runt torget och stannar ibland.
  - Med Mindre rörelse står de stilla. Med Spara batteri uppdateras de 12 gånger i sekunden.
  - När fliken inte visas står animeringen helt stilla.
- **När byn växer:**
  - Efter en vinst som bygger något kommer notisen "Byn växer: …".
  - Fliken Byn får en prick.
  - Nästa gång fliken öppnas visas rutan "Byn växer!" med bilder på det som byggts.
  - En spelare med en gammal sparning får rutan med allt som redan finns, första gången fliken öppnas.
- **Sparningen:** bara vilka nivåer som har visats (`viking-loot-0.8-village`). Trasig data tolereras.
- **Mer:**
  - Prestationerna *Byn grundas* och *Jarlens by*.
  - Raden Nivåer i byn i statistiken.
  - Texter på svenska och engelska.
- **Tester:** `village.test.ts`, 8 tester:
  - milstolparna
  - ordningen på nivåerna
  - hela byn klar
  - gamla sparningar
  - det som har visats och sparningen
  - prestationerna
- **Kontroll i Chrome:**
  - Med en sparad spelare visades rutan "Byn växer!" med fem byggnader, och sedan försvann pricken.
  - Templets skylt visade "0/12 levels in Asgard".
  - Fler skatter gav notisen om långhusets nivå 3.
  - Fyra bybor gick omkring.
  - Inga fel i konsolen.

## 7. Faser

1. Ny struktur: flikar, karta per värld och övergångar
2. Dela Dagens räd och installera appen
3. Regelmotorn för Jotunheims mekaniker
4. Jotunheim (bana 73–84), Trym, berättelse och grafik
5. Hjältemod
6. Vikingabyn
7. Avslut: 0.8.0 och test på Android

**Så blev det (fas 7):**
- Versionen är 0.8.0.
- `save08.test.ts` laddar en färdig 0.7-sparning (alla fyra nycklarna):
  - bana 73 är öppen, kronorna är tomma och Trym väntar på bana 84
  - statistiken, skeppet och prestationerna finns kvar, och inget räknas två gånger
  - Hjältemod är öppet i de sex gamla världarna men inte i Jotunheim
  - byn är byggd direkt (bland annat långhuset nivå 3 och templet nivå 2), och allt visas i "Byn växer!" vid första besöket
- Mindre rörelse och Spara batteri är genomgångna för allt nytt: seglet och skeppet mellan banorna, världsbytet på kartan, snöskredet, jätten, Trym, rutorna för delning och installation, den nya byggnadens glöd och byborna.

## 8. Acceptanskriterier

- [x] Banorna 1–72, bossarna och händelserna har samma siffror från lösaren som i 0.7 (fas 3, `jotunheim.test.ts`).
- [x] Varje ny mekanik har tester och en introbana som inte går att förlora (`jotunheim.test.ts`, `progress.test.ts`).
- [x] Alla 84 banor och de sju bossarna är vinnbara, och `par` stämmer med lösaren (`check-levels`, `bosses.test.ts`).
- [x] Varje hjältebana är vinnbar med sina regler (`hero.test.ts`, `check-levels`).
- [x] Byn räknas rätt ur statistiken och tål gamla sparningar (`village.test.ts`).
- [x] Ingen flik kräver lång scroll, och kartan visar en värld i taget (fas 1, `nav.test.ts`).
- [x] Delningstexten är densamma för samma resultat och avslöjar ingen lösning (`share.test.ts`).
- [x] Gamla sparningar laddas och migreras (`save08.test.ts`).
- [x] Mindre rörelse och Spara batteri gäller allt nytt (fas 7).
- [x] Testat på Android (2026-12-14). Installationsrutan för iOS är ännu inte kontrollerad i Safari på en riktig iPhone.

## 9. Utanför scope för 0.8

- baneditor och delning av egna öar (struket tills vidare)
- server, konton och topplistor
- köp i appen och valuta som spenderas
- flerspelarläge
