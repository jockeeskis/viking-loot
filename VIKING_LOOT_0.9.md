# Viking Loot 0.9 – Svartalfheim, händelsebossar, en levande by och Play Store

> **Status (2026-12-14):** Fas 1–5 är klara: flytta sparningen, tillgänglighet, Svartalfheims mekaniker (dvärgen, gruvvagnen och raset), själva Svartalfheim med bana 85–96 och Brokk, händelsebossar med årsringar, och en levande by. Nästa: fas 6 (Android-app med Capacitor). Användaren startar varje fas själv.

## Syfte

0.8 gav spelet flikar och en karta per värld, Jotunheim och Trym, Hjältemod och Vikingabyn. 0.9 ska ge **mer att göra, en by som lever och en riktig app i Play Store**:

- **Svartalfheim:** en åttonde värld (bana 85–96) med tre nya mekaniker och en åttonde boss, dvärgsmeden Brokk.
- **Säsongshändelserna:** varje händelse får en boss som final, och den som klarar en händelse får en ny belöning varje år.
- **Mer liv i byn:** pynt under händelser, minnessaker, dag och natt, bybor som pratar och byfest.
- **Play Store:** en Android-app byggd med Capacitor, som fungerar helt offline.
- **Tillgänglighet**, och möjlighet att **flytta sparningen** till en annan telefon eller till appen.

**Grundprinciperna gäller som tidigare:**
- Regelmotorn är ren och skickar ut händelser, och lösaren kontrollerar varje bana.
- Ingen server, inga konton, inga köp och ingen valuta att spendera. Allt fungerar offline.
- Mindre rörelse och Spara batteri gäller allt nytt.
- Gamla sparningar ska fungera.

Allt under "Förslag" kan justeras när fasen startar.

## 1. Flytta sparningen och tillgänglighet

Den här fasen kommer först. Play Store-appen (fas 6) har en egen lagring, så den som byter från webben till appen, eller till en ny telefon, flyttar sparningen med den här funktionen.

### Spara och flytta

- Ny ren modul `src/game/backup.ts`:
  - `exportSave()` samlar alla `viking-loot*`-nycklar (progress 0.3, meta 0.4, modes 0.4, quests 0.7, village 0.8 och inställningarna) i en versionsmärkt JSON-sträng.
  - Det finns två format:
    - en fil, `viking-loot-<datum>.json`, som delas med `navigator.share` eller laddas ner
    - en kod att kopiera (base64 med kontrollsumma)
  - `parseBackup(text)` returnerar `{ ok, data, summary }`. Varje del valideras med de befintliga funktionerna (`parseProgress`, `parseMeta`, `parseModes`, `parseQuests` och `parseSeen`), så skräp tas bort precis som vid en vanlig laddning.
- Under Inställningar finns **Flytta sparning** med valen Exportera och Importera.
  - Före importen visas en sammanfattning (stjärnor, världar, skepp och byggnader) och spelaren får bekräfta att den nuvarande sparningen ersätts.
  - Sedan laddas appen om.
- Tester i `backup.test.ts`:
  - export följt av import ger samma sparning
  - en trasig eller ändrad kod avvisas
  - en kod från 0.8 går att importera

### Tillgänglighet

- **Skärmläsare:** spelet ritas i en canvas som skärmläsare inte kan läsa. Därför läggs en dold `aria-live`-region till, som läser upp det som händer: vem som är främst i kön, vad som plundrades, väntplatserna, vinst och förlust. Texterna byggs från engine-händelserna som `RaidScene` redan spelar upp.
- **Tangentbord:**
  - Siffrorna 1–3 väljer bland de tre främsta vikingarna.
  - Z ångrar och H visar ett tips.
  - Fokusringar finns på alla knappar.
- **Större text:** en ny inställning skalar gränssnittets text, men inte spelytan.
- **Kontrast och storlek:** kontrasten kontrolleras för knappar och kort (minst 4.5:1), och tryckytorna ska vara minst 44 px.
- **Färgmärken:** `colorMarks` finns redan och ska fortsätta gälla allt nytt, även Svartalfheim.

**Så blev det (fas 1):**
- **Flytta sparning** finns under Inställningar. Rutan har två flikar, Exportera och Importera.
  - Exportera:
    - **Spara fil** delar filen `viking-loot-<datum>.json` med telefonens delning, eller laddar ner den.
    - **Kopiera kod** kopierar koden `VL1.…` med en kontrollsumma.
  - Importera:
    - Spelaren klistrar in koden eller väljer en fil. Mellanslag och radbrytningar från kopieringen gör inget.
    - Före bytet visas en sammanfattning: stjärnor, banor, världar, bossar, hjältekronor, skepp och byggnader.
    - Spelaren ser en varning, och först efter **Ersätt min sparning** skrivs sparningen över och appen laddas om.
  - En ändrad, trasig eller främmande kod avvisas, och spelaren får veta varför.
- `backup.ts` tar med framsteg, meta, lägen, uppdrag, byn, inställningar och ljud.
  - Allt rensas av samma funktioner som vid en vanlig start, så en handändrad fil kan inte förstöra spelet.
  - Den gamla 0.2-nyckeln tas bort vid import.
  - Modulerna exporterar nu sina lagringsnycklar (`PROGRESS_KEY` med flera), så backupen och spelet använder samma nycklar.
- **Skärmläsare** (`a11y.ts`): en dold `aria-live`-region läser upp:
  - banans namn
  - skatter kvar och färger som går att nå
  - skeppets platser och de tre vikingarna som kan väljas
  - varje drag (vem som skickades, vad den tog, om den satte sig och vad de väntande tog)
  - vinst och förlust med förklaring
  - ångra och tips ("Tips: välj 3, en röd viking.")
- **Tangentbord:** 1–3 väljer viking, Z ångrar och H ger ett tips. Tangenterna gäller bara på fliken Räd och inte när en ruta är öppen eller man skriver i ett textfält. Alla knappar har en tydlig fokusring.
- **Textstorlek** (A, A+ och A++) under Inställningar: menyer, kort och rutor växer 15 eller 30 %. Spelplanen, ikonerna och kartans öar påverkas inte.
- **Kontrast:**
  - Belöningsraden i varvet gick från 2,6:1 till cirka 8:1.
  - Lägeskorten och varvets kort fick en mörkare övre ton.
  - Kartans bannummer fick en tydligare kontur.
- **Tryckytor på minst 44 px:**
  - kartans pilar och världsprickar (en liten prick i en stor tryckyta)
  - knapparna Vanlig och Hjälte
  - varvets flikar
  - byns skyltar
  - språk- och textknapparna
- **Tester:**
  - `backup.test.ts` (6 tester): export och import, sammanfattningen, kod med radbrytningar, avvisade koder, skräp som rensas, en tom telefon och en sparning från 0.2.
  - `a11y.test.ts` (5 tester): starten, varje drag i fyra vunna banor, förlust, ångra och tips, engelska och guld.
  - `i18n.test.ts`: textstorleken.
- **Kontroll i Chrome:**
  - Uppläsningen följde starten, tangenten 1, Z och H.
  - En export, en tömd sparning och en import gav tillbaka samma framsteg, kronor, statistik och by. En ändrad kod avvisades.
  - Största textstorleken ändrade inte formen på kartan.
  - Inga fel i konsolen.

## 2. Regelmotorn för Svartalfheims mekaniker

**Förslag:**
- **Dvärgen** (kind `dwarf`): plundrar från **botten** av en hög i stället för toppen, men bara i sin egen färg.
- **Gruvvagnen** (`Level.cart`): en hög på räls som rullar in och ut. Den går att plundra bara under vartannat block om N drag. En räknare visar när vagnen kommer.
- **Raset** (`cavein`): en märkt skatt som, när den plundras, täcker högen bredvid med sten i två drag. Det återanvänder isens `frozenLeft`, som snöskredet gör.

**Det som följer med, som i fas 3 av 0.8:**
- validering
- lösarnyckeln (memo)
- blockeringsskäl (`feedback.ts`)
- introkort (`intros.ts`)
- generatorstöd (`generator.ts`)
- läges-nivå 7 (`modes.ts`, `WORLD_MECHANICS`)
- Hjältemodets regler (`hero.ts`)

**Tester** i `svartalfheim.test.ts`:
- brute-force-kontroll av lösarnyckeln
- regressionstest: banorna 1–84, bossarna och händelserna har samma siffror från lösaren som i 0.8

**Så blev det (fas 2):**
- **Dvärgen** (`dwarf(R)`, kind `dwarf`):
  - Tar skatten **längst bak** i en hög, alltså den som inget står bakom, i sin egen färg. Han bär två, som en vanlig viking.
  - En ensam skatt är både främst och bakerst, och han fortsätter gräva efter varje skatt han tar.
  - Han gräver underifrån, så en sten framför stoppar honom inte. Dolda, frusna, låsta, kedjade skatter och skatter i tidvattnet lämnar han i fred.
  - En väntande dvärg tar nästa bakre skatt i sin färg så fort den dyker upp.
  - Scenen visar en mindre viking med ⛏️ och texten "BAKIFRÅN" på kortet.
- **Gruvvagnen** (en hög som börjar med `=`, och banan får `cart: N`):
  - Rullar ut i **slutet** av vart N:e drag och in igen efter N drag till. Den börjar inne.
  - När den är ute går skatterna i den inte att nå. När den rullar in får de väntande vikingarna en chans direkt.
  - Valideringen kräver både perioden och skatter i vagnen, ett heltal ≥ 2, inga stenar, kedjor eller tidvatten i vagnen, och ingen jätte på banan.
  - Ny händelse: `cart`.
  - Scenen har räls under högen som svänger av mot kanten. Högen bleknar när vagnen är ute, och nedräkningen "🛤️→ N" (ut) eller "🛤️← N" (in) står uppe till höger.
- **Raset** (`@r`):
  - Den märkta skatten täcker de **främsta** skatterna i högarna bredvid med sten när den plundras. Det som står bakom täcks inte.
  - Stenen ligger kvar under nästa drag och är borta när draget efter börjar. Det är samma räknare som isen och snön, med flaggan `rubble`, och ett krutfat blåser bort den.
  - Ny händelse: `cavein`.
  - Scenen visar 🧱 på skatten och en stenhög med "🧱N" på det som täcks, med skakning och stenflisor.
- **Lösaren:** nyckeln tar med rasmassorna (de beror på när skatten togs) och vagnens läge och nedräkning. Ett test jämför med en sökning utan minne.
- **Regression:** banorna 1–84, de sju bossarna, händelsernas finaler och Dagens räd för nivå 0–6 ger exakt samma siffror som i 0.8.
- **Övrigt:**
  - Generatorn har fälten `dwarfs`, `cart` och `caveins`. I ett pussel måste dvärgen göra skillnad jämfört med en vanlig viking.
  - Nivå 7 i lägena gäller när Svartalfheim är klarat, och vagnen blandas aldrig med jätten.
  - Introkort och förklaringar ("Står bakom – men en gul dvärg gräver fram den underifrån", "Gruvvagnen är ute …", "Under rasmassor …") finns på svenska och engelska.
  - Uppläsningen nämner dvärgar, vagnens läge och ras.
  - Två tillfälliga ljud: vagnen och raset.
  - Hjältemodets regler gäller per bana, så de kommer med banorna i fas 3.
- **Tester:** `svartalfheim.test.ts` (15 tester).
- **Kontroll i Chrome:** en testbana med alla tre mekanikerna spelades till vinst. Dvärgen tog skatten bakifrån, vagnen rullade ut och in, raset täckte två skatter och försvann, och konsolen visade inga fel.

## 3. Svartalfheim (bana 85–96), bossen Brokk, berättelse och grafik

- **Banorna:** tolv banor med en lugn introbana per mekanik som inte går att förlora. Kurvan i `generate-levels` och `check-levels` ska vara jämn.
- **Bossen Brokk, dvärgsmeden** ⚒️: dvärgar, gruvvagnen och raset. Han ger en relik.
  - Han läggs i `bosses.ts`, och `BossId` utökas med `brokk`.
  - Hjältemod öppnas automatiskt för världen via `heroOpen`.
- **Berättelsen:** `world-7`, `boss-7-before/after` och ett nytt slutkort.
- **Grafik och ljud:**
  - Blender (`render-art`): gruvö, dvärg, gruvvagn och sten.
  - Ett musiktema och ljud för vagnen och raset.
- **Mer:**
  - Prestationerna Svartalfheim och Brokk.
  - Ett nytt skepp vid fler stjärnor (`SHIPS`). Village-testet kontrollerar att skeppsmålet 8 fortfarande stämmer, och målet justeras vid behov.
  - Texter på svenska och engelska.

**Så blev det (fas 3):**
- **Banorna 85–96** kommer från generatorn:
  - Introbanor som inte går att förlora för dvärgen (85), gruvvagnen (87) och raset (89), var och en följd av ett pussel med mekaniken.
  - Bana 91–95 blandar med äldre mekaniker, och bana 96, Djupet, är finalen där allt är dolt.
  - Kurvan går från 39 % ner till 7 %, och `check-levels` säger att den är jämn.
  - Danny Dingus är med på bana 88 och 95.
  - Namnen är bland annat Gruvporten, Rälsen, Stöttorna, Kristallgrottan, Guldådern, Nidavellir och Djupet.
- **Bossen Brokk, dvärgsmeden** ⚒️:
  - Två blå dvärgar, en hög på gruvvagnen som rullar var tredje drag, och två rasskatter.
  - 13,5 % av raderna vinner, och par är 1.
  - Han ger reliken Draupnir 💍.
- **Hjältemod:** alla nya banor går att vinna med två platser utom bana 96, som behåller tre (`HERO_KEEPS_THREE`). Svartalfheim har ett eget hjältesegel, Djuphjältens segel.
- **Berättelsen:**
  - Nya kort: Till Svartalfheim, Brokk dvärgsmeden, Brokk bugar och ett nytt slut, Åtta världar.
  - Sju världar slutar nu med ett dunkande av hammare långt nere i berget.
- **Blender:**
  - dvärgar i tre färger, med gruvhjälm och lampa, flätat skägg, läderförkläde och hacka
  - Brokk vid sitt städ med glöd och gnistor
  - gruvön med kristaller, lyktstolpar och glödande gropar
  - gruvvagnens front framför skatterna i vagnen, stenmassorna och trästöttorna över rasskatterna
  - skeppet Skidbladner med ett glödande städ på seglet
- **Musik:** ett tema för Svartalfheim i E harmonisk moll med klockor som städslag.
- **Prestationer:** Djupets herre, Mästersmedens bugning och Ädel malm. Bossjägare och Ragnarök räknar nu åtta bossar, och de som redan har dem behåller dem.
- **Skeppet Skidbladner** öppnas vid 280 stjärnor, av 312 möjliga.
- **Byn:** målen behåller 0.8:s siffror, så en ny boss eller nya banor tar aldrig bort en byggd nivå:
  - templet: 7 bossar
  - jarlens gård: 84 banor med guld
  - skeppsbyggaren: 8 skepp

  Svartalfheim får sin byggnad, Dvärgporten, i fas 5.
- **Scenen:** på bossbanor står vagnens nedräkning till vänster, så att den inte hamnar över bossen.
- **Kontroll i Chrome:** följande visades rätt, och konsolen visade inga fel:
  - berättelsekortet och introkortet
  - gruvön med vagnar på räls och stöttor över rasskatterna
  - dvärgens kort
  - Brokk med sin bana

## 4. Händelsebossar och en ny belöning varje år

### Händelsebossar

Varje händelse (Midvinterblot, Vårblot, Midsommar och Alvablot i `events.ts`) får en boss i stället för den handgjorda finalbanan.

**Förslag på bossar:**
- Julbocken 🐐 (is och nyckel)
- Vårfrosten 🌿 (hus och dolda skatter)
- Näcken 🌸 (vildkort och sten)
- Alvkungen 🏮 (dimma och korpar)

Bossen ligger på samma plats i resultatraden (`modes.events[key]`, sista ön), så gamla resultat gäller. Den visas med bossbild och introkort, precis som världsbossarna.

### Ny belöning varje år

- Varje år en händelse klaras ger det en **årsring**, ett märke på händelsens segel med årtalet ("Midvinterblot 2026, 2027 …"), och en minnessak i byn (fas 5).
- Årsringarna räknas fram ur de befintliga nycklarna `<id>-<år>` i `modes.events`, så ingen ny sparning behövs.
- Varvet visar alla årsringar.
- En ny prestation, **Trogen blotare**, ges när samma händelse klaras två år.

### Tester

I `events.test.ts`:
- bossarna går att vinna och par stämmer (`check-levels`)
- årsringarna räknas rätt över ett årsskifte (Midvinterblot går från 12-01 till 01-06)
- gamla resultat finns kvar

**Så blev det (fas 4):**
- **Fyra händelsebossar** på händelsernas sista ö, i stället för de handgjorda finalerna. De hittades med `npm run generate-levels -- --events`:

  | Händelse | Boss | Mekaniker | Vinst | Par |
  |---|---|---|---|---|
  | Midvinterblot | Julbocken 🐐 | is, nyckel och kista, snöskred var tredje drag | 15 % | 3 |
  | Vårblot | Vårfrosten ❄️ | hus, dolda skatter och is under löven | 17 % | 2 |
  | Midsommar | Näcken 🎻 | Ylva, hus, sten och tidvatten | 15 % | 2 |
  | Alvablot | Alvkungen 👑 | dimma, Sigrid, korpen var fjärde drag och irrbloss | 13 % | 2 |

- Bossen ligger på samma plats i resultatraden (ö 6), så gamla resultat och belöningar gäller. Regressionstesten för 0.6–0.8 jämför nu banorna och världsbossarna; de gamla finalernas siffror ligger kvar i testen men jämförs inte.
- Bossen står i havet uppe till höger med sin mätare, gör entré efter ett eget berättelsekort med porträtt (`evboss-<händelse>`) och spelas till bossmusiken. På kartan visar sista knappen bossens ikon.
- **Blender:** Julbocken (Frejas halmbock som vaknat, på ett isflak i snöfall), Vårfrosten (isgubbe med istapp-krona och frusen björkkvist), Näcken (spelar fiol på en sten bland näckrosor) och Alvkungen (silverkrona, lykta på stav, irrbloss i dimman).
- **Årsringar:** `eventRings` räknar fram åren ur nycklarna `<händelse>-<år>` i `modes.events` när alla sex öar är klara. Ingen ny sparning behövs, och januari räknas till förra decemberns Midvinterblot.
  - En notis ("Årsring: Midvinterblot 2026") när en händelse blir klar.
  - Varvet visar ringarna på händelsens segelkort och har en egen panel, Årsringar, med alla händelser.
  - Ringen visas inte på seglet ute på havet, bara i Varvet.
- **Prestation:** Trogen blotare 🎗️ – klara samma händelse två olika år.
- `check-levels` tar med händelsebossarna och kontrollerar par för alla banor och bossar.
- Minnessakerna i byn kommer i fas 5.

## 5. Mer liv i byn

- **Ny byggnad, Dvärgporten:**
  - Nivå 1 kräver att Svartalfheim är klar, nivå 2 att Brokk är besegrad och nivå 3 att Svartalfheim är klar i Hjältemod.
  - Prestationen `village-all` får målet 30 nivåer. Den som redan har prestationen behåller den, eftersom tagna prestationer ligger kvar i `meta.unlocked`.
- **Pynt under händelser:** under en pågående händelse pyntas byn med händelsens `DecorId` (julbock, björkris, majstång och lyktor). Pyntet renderas i Blender och får en egen plats på torget.
- **Minnessaker:** varje klarad händelse (årsringarna från fas 4) och vissa prestationer lämnar en sak i byn, till exempel en sköld på långhuset eller en sten vid runstenen.
- **Dag och natt:** byn följer telefonens klocka. På kvällen och natten visas en mörkare ton med tända fönster och facklor, som är ett eget lager från Blender. Med Mindre rörelse sker bytet utan övergång.
- **Bybor som går att trycka på:** byborna säger en kort replik som beror på hur långt spelaren har kommit ("Långhuset behöver bara 80 skatter till!", "Har du sett Trym?"). Replikerna är rena funktioner i `village.ts` och finns på svenska och engelska.
- **Byfest:** när en byggnad når nivå 3, eller när hela byn är klar, blir det fest i byn en dag, med vimplar, eld och dansande bybor. Den syns inte med Mindre rörelse.

**Grund att bygga på:**
- `src/game/village.ts`
- `src/components/Village.vue`
- avsnittet om byn i `art-source/blender/render_assets.py`
- `EVENTS` och `activeEvent` i `events.ts`

**Tester:** `village.test.ts` utökas med Dvärgporten, repliker, minnessaker, gamla sparningar och vad som syns dag och natt.

**Så blev det (fas 5):**
- **Dvärgporten** ⛏️, byggnad nummer tio, står i en klippkulle till vänster om torget:
  - nivå 1: Svartalfheim klar (en stenport med räls)
  - nivå 2: Brokk besegrad (järndörrar med guldrunor och lyktor)
  - nivå 3: alla hjältekronor i Svartalfheim (gruvvagn med guld, kristaller och ett dvärgbaner)
  - Det nya måltypen `heroWorld` räknar kronorna. Byn har nu 30 nivåer, och den som redan har Jarlens by behåller den.
  - Dvärgen Dvalin flyttar in när porten är byggd.
- **Minnessaker** (`keepsakesOf`, räknas ur sparade resultat):
  - en sköld per händelse som klarats minst en gång, i händelsens färger, framför långhuset
  - Bautastenen vid runstenen, för samma händelse två år
  - Brokks städ vid smedjan
  - Drakbaneret när alla åtta bossar är besegrade
  - Minnessakerna går att trycka på och listas under byn.
- **Pynt:** under en pågående händelse står händelsens pynt (julbock, björkris, majstång eller lyktor) på torget till vänster om statyn.
- **Dag och natt** följer telefonens klocka (`dayTime`): kväll från 18, natt 21–06.
  - Byn mörknar och ett nattlager från Blender tänder fönster, lyktor, glöd och fyra facklor runt torget.
  - Varje del som lyser i Blender (`emission`) hamnar i nattlagret, och facklornas lågor syns bara där.
  - Med Mindre rörelse sker bytet utan övergång.
- **Bybor som pratar:** tryck på en bybo så visas en pratbubbla (`villagerLines`). Nästa tryck ger nästa replik.
  - Ragnar säger vad nästa byggnad behöver.
  - Björn nämner nästa boss.
  - Ylva pratar om pågående eller nästa händelse och om årsringarna.
  - Sigrid tipsar om Hjältemodet och stjärnorna.
  - Danny Dingus hittar på hyss.
  - Dvalin pratar om guld.
- **Byfest:** den dag en byggnad når nivå 3 (eller hela byn blir klar) blir det fest. Det kommer en notis, och vimplar och en brasa står på torget. Byborna dansar, utom med Mindre rörelse, men pyntet syns ändå. Festdagen sparas i byns nyckel (`feast`).
- Hela byn är omrenderad: marken har kullen och en stig till porten, och en gran fick flytta.
- **Årstider** (tillägg efter fas 5, på önskemål): byn följer årstiden enligt telefonens datum (`seasonOf`, `SEASON_LOOK`):

  | Årstid | Datum | Mark | I byn | Faller |
  |---|---|---|---|---|
  | jul | 1 dec–6 jan | snö | julgran med kulor, paket, ljusslinga och stjärna (lyser på natten) | snö |
  | vinter | 7 jan–feb | snö | snögubbe med vikingahjälm och halsduk | snö |
  | vår | mar–maj | grön | rabatter med vitsippor och blåsippor | – |
  | sommar | jun–aug | grön | blomsterängar och en höstack | – |
  | höst | sep–nov | gulnad, björkar i höstfärger | lövhögar och en äppelkorg | löv |

  - Snön och löven faller inte med Mindre rörelse eller Spara batteri.
  - Händelsernas pynt (julbocken med flera) visas som förut ovanpå årstiden.
  - En rad över byn visar årstiden, och i förekommande fall kväll eller natt och fest.

## 6. Android-app i Play Store med Capacitor

### Uppsättning
- `@capacitor/core`, `@capacitor/cli` och `@capacitor/android`.
- `capacitor.config.ts` med `webDir: 'dist'`. Vites `base: './'` fungerar redan.
- Mappen `android/` checkas in.

### Skillnader i appen (`Capacitor.isNativePlatform()`)
- Service workern och rutan "Ny version finns" stängs av.
- Knappen Installera och iOS-rutan döljs.
- Dela använder `@capacitor/share` och vibration `@capacitor/haptics`.
- Androids tillbaka-knapp (`@capacitor/app`) kopplas till samma flikhistorik som i webben (`nav.ts`).
- Status- och navigeringsfältet får spelets färger, och skärmen är låst i stående läge.

### Ikoner och startbild
De skapas från de befintliga ikonerna med `@capacitor/assets`.

### Butiken
- Butikstext på svenska och engelska.
- En integritetspolicy i `public/privacy.html`: ingen data samlas in och ingenting lämnar telefonen.
- Skärmdumpar tas med Chrome.
- `versionCode` och `versionName` hämtas från `package.json`.

### Bygge
- `npm run android` bygger och kör `cap sync`.
- En signerad AAB byggs med Gradle och den JDK som följer med Android Studio, eftersom Java inte finns i PATH.
- Nyckeln och lösenorden checkas aldrig in, och nyckelfilen läggs i `.gitignore`.

### Det användaren gör själv
- konto i Play Console
- att skapa uppladdningsnyckeln (lösenordet)
- uppladdning och intern testning

Sparningen flyttas från webben till appen med funktionen från fas 1.

## 7. Avslut: 0.9.0 och test på Android

- Versionen blir 0.9.0, och appens `versionName` och `versionCode` följer med.
- `save09.test.ts`: en färdig 0.8-sparning öppnar Svartalfheim, byn får Dvärgporten och gamla händelseresultat ger årsringar.
- Mindre rörelse, Spara batteri och tillgängligheten gås igenom för allt nytt.
- Spelet testas både i Android-appen (intern testning i Play) och på webben.

## 8. Faser

1. Flytta sparningen och tillgänglighet
2. Regelmotorn för Svartalfheims mekaniker
3. Svartalfheim (bana 85–96), Brokk, berättelse och grafik
4. Händelsebossar och en ny belöning varje år
5. Mer liv i byn
6. Android-app i Play Store med Capacitor
7. Avslut: 0.9.0 och test på Android

## 9. Acceptanskriterier

- [x] Banorna 1–84, bossarna och händelserna har samma siffror från lösaren som i 0.8, utom de nya händelsebossarna (`svartalfheim.test.ts`).
- [x] Varje ny mekanik har tester och en introbana som inte går att förlora (`svartalfheim.test.ts`, `progress.test.ts`).
- [x] Alla 96 banor, de åtta bossarna och de fyra händelsebossarna går att vinna, och par stämmer (`check-levels`, `events.test.ts`).
- [x] Varje hjältebana i Svartalfheim går att vinna med sina regler (`check-levels`, fas 3).
- [x] En export och en import ger samma sparning, och en trasig kod avvisas (`backup.test.ts`, fas 1).
- [x] Spelet går att spela med tangentbord, och skärmläsaren får veta vad som händer (`a11y.test.ts`, fas 1).
- [x] Byn räknas rätt, inklusive Dvärgporten, pyntet och minnessakerna, och tål gamla sparningar (`village.test.ts`, fas 5).
- [x] Årsringarna räknas ur befintliga resultat, också över årsskiftet (`events.test.ts`, fas 4).
- [ ] Android-appen fungerar helt offline, och tillbaka-knappen, delningen och vibrationen fungerar.
- [ ] Gamla sparningar laddas, och Mindre rörelse och Spara batteri gäller allt nytt.
- [ ] Testat i Android-appen och på webben.

## 10. Utanför scope för 0.9

- baneditor och delning av egna öar
- fler språk
- iOS-app i App Store (webben och installationsrutan finns)
- server, konton, topplistor och molnsparning
- köp i appen och valuta som spenderas
- flerspelarläge
