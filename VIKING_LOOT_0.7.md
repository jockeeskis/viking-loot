# Viking Loot 0.7 – Niflheim, dagliga uppdrag och mer liv i ljud och bild

> **Status (2026-12-07):** Version 0.7.0 – fas 1–6 och mellanfasen med Danny Dingus är klara: finputs och testarnas feedback, musik per värld och nya ljud, regelmotorn för Niflheims tre mekaniker, Niflheim (bana 61–72) med bossen Hel, Danny Dingus i två banor per värld, och dagliga uppdrag med Skattkistan. Fas 6: version 0.7.0, och en spelare som klarat bana 60 i 0.6 kommer direkt till Niflheim. Testet på Android återstår.

## Syfte

0.6 gav spelet en bättre start, Asgård med Loke, kosmetika, veckans utmaning och händelser under året. 0.7 ska göra spelet **större, roligare att återvända till varje dag och mer levande**:

- en sjätte värld, *Niflheim* (bana 61–72), med tre nya mekaniker och en sjätte boss, Hel,
- dagliga uppdrag som ger runor till Skattkistan,
- musik per värld, nya ljud och mer firande,
- rättningar utifrån testarnas feedback.

Samma gränser som tidigare gäller: ingen server, inga konton, inga köp i appen, och allt fungerar offline.

Grundprinciperna gäller fortfarande:
- Regelmotorn är ren, testad och skickar ut händelser.
- Varje bana kontrolleras av lösaren.
- Scenen spelar bara upp regelmotorns händelser.

Varje fas avslutas med `npm test`, `npm run check-levels`, `npm run build`, kontroll i Chrome och sedan commit + push.

## 1. Finputs och testarnas feedback

- **Resultatrutan i slutet av en värld:**
  - I dag är både "Möt {boss}" och "Nästa bana" stora knappar.
  - "Nästa bana", som tar en till nästa värld, blir den enda stora knappen.
  - "Möt {boss}" får en egen tydlig stil: guld med bossens ikon.
- **Mer firande vid vinst:**
  - ett myntregn och fler stjärnor
  - En klarad värld får en egen ruta, "Världen erövrad".
- **Mjukare övergångar:**
  - mellan banor
  - När en ny värld låses upp på kartan glider skeppet dit.
- Mindre rörelse och Spara batteri gäller allt nytt.

**Så blev det (fas 1):**

- **I slutet av en värld** är "Segla till {värld} →" den enda stora knappen. "Möt {boss}" ligger under, i bossens mörkröda stil med ikonen i en rund bricka. "Spela igen" är liten och ligger sist.
- **Världen erövrad:** första gången en världs sista bana vinns blir rubriken "🏆 Du har erövrat {värld}!" och rutan får en guldkant.
- **Myntregn:** vid vinst regnar guldmynt över ön tillsammans med konfettin, och fler mynt ju fler stjärnor (`coinRain` i `fx.ts`). Tre stjärnor glimmar på resultatrutan.
- **Övergångar:** resultatrutan och andra rutor tonar in och studsar fram, och scenen tonar in mellan banor (`cameras.main.fadeIn`).
- **Kartan:** ett ⛵ markerar den längsta ön man nått och glider dit efter varje vinst. När en ny värld öppnas seglar skeppet in, och världen lyser upp första gången den syns på kartan (`IntersectionObserver` i `LevelMap.vue`).
- **Notiser:** högst tre visas samtidigt, och resten väntar på sin tur. Tidigare kunde en hel stapel täcka resultatrutan.
- **Mindre rörelse:** inställningen i spelet sätter klassen `less-motion` på sidan, och då stängs de nya animationerna av, liksom med systemets "minska rörelse". Myntregnet hoppas över.

## 2. Ljud

- **Musik per värld.** Den syntetiseras fortfarande i `sfx.ts`, utan ljudfiler.
  - Det blir ett eget tema för var och en av de sex världarna, plus ett bosstema och ett händelsetema.
  - Musiken byter tema med en mjuk övergång.
  - Melodierna läggs som data (`THEMES`). Dagens slinga blir Kustens tema.
- **Nya ljudeffekter:**
  - för mekaniker som saknar eget ljud: is, tidvatten, bur, korp, guld, port och valkyria
  - för en vunnen värld

**Så blev det (fas 2):**

- **Åtta teman** i `THEMES` (`sfx.ts`), alla egna slingor på 8 takter:
  - Kusten: den gamla shantyn i d-moll
  - Fjordarna: en lugn flöjt i a-moll
  - Isriket: höga klockor i e-moll
  - Muspelheim: d-frygiskt med trumma
  - Asgård: D-dur med andrastämma och puka
  - Niflheim: långsam h-moll, klar till fas 4
  - Bossarna: snabb c-moll med trumma
  - Händelserna: en glad dans i G-dur
- **Musiken följer räden.** Den byter med en mjuk övergång på 1,6 sekunder när en bana öppnas (`setMusicTheme`). En kampanjbana får sin världs tema, en boss bosstemat och en händelse händelsetemat. Dagens räd, veckans utmaning och den oändliga räden får temat för världen man har nått.
- **Nya ljud:**
  - gyllene skatten (en rikare myntklang)
  - ett hus som bryts upp (en tung duns)
  - Ylva som tar färg (ett glittrande svep)
  - tre stjärnor (en klockslinga)
  - en erövrad värld (en hornstöt och ett stort ackord)
  - skeppet som seglar in i en ny värld på kartan (vind och horn)

  Is, tidvatten, bur, korp, port och valkyria hade redan egna ljud.
- **Versionen under logotypen** läses nu från `package.json`. Den visade "0.5" sedan förra versionen.
- **Test:** `music.test.ts` kontrollerar att varje tema är 8 takter med rimliga toner och tempo, och att varje värld har ett eget tema.

## 3. Niflheims mekaniker

Alla nya fält är valfria. Ett regressionstest kontrollerar att banorna 1–60, bossarna och händelserna ger samma siffror från lösaren som i 0.6.

| Mekanik | I `stacks()` | Regel |
|---|---|---|
| **Irrbloss** | `r/b` | Skatten byter mellan två färger efter varje drag. Pusslet blir att välja rätt tidpunkt. |
| **Kedjan** | `-r` | Skatten är kedjad till toppen av högen bredvid. Den kan bara plundras när båda kan tas i samma drag, och det kostar två bärplatser. |
| **Draugen** | `DRAUG` i kön | En odöd viking som inte tar någon skatt. Han lägger tillbaka den senast plundrade skatten överst i sin hög. |

Varje mekanik får:
- regler och händelser i regelmotorn
- kontroll av banan i `validateLevelGraph`
- stöd i lösaren och generatorn
- ett introkort och förklaringar på svenska och engelska
- tester i `niflheim.test.ts`

**Så blev det (fas 3):**

- **Irrbloss (`r/b`):**
  - Skatten byter färg i **slutet** av varje drag, så den viking man skickar möter färgen som syns.
  - Efter bytet får de väntande vikingarna en chans. En blå viking som sitter och väntar tar irrblosset så fort det blir blått.
  - En tagen skatt behåller färgen den hade, och det gäller också för Valhalls port.
  - Ylva tar den färg irrblosset har just då.
  - Ny händelse: `flicker`.
- **Kedjan (`-r`):**
  - Kedjade skatter bildar par i läsordning: den första med den andra, den tredje med den fjärde.
  - Ett par har samma färg och ligger i två olika högar.
  - Paret tas alltid tillsammans av en viking med två lediga bärplatser, och båda skatterna måste gå att nå.
  - Ny händelse: `chain`, följd av två `collect`.
  - En viking med bara en ledig plats kan inte ta paret. Om ingen annan finns kvar att skicka är räden förlorad.
  - Kontrollen av banan stoppar par där den ena skatten ligger bakom den andra, eller där paret låser sig via andra skatter.
- **Draugen (`DRAUG`):**
  - Bär ingenting och tar ingen plats på skeppet.
  - Lägger tillbaka den senast plundrade skatten där den låg. Var det ett par i en kedja kommer båda tillbaka. En skatt i tidvattnet hamnar längst fram i sin hög.
  - En väntande viking i rätt färg tar skatten igen direkt. Rätt tajmat kan draugen alltså frigöra en plats på skeppet.
  - Skickas han innan något har tagits gör han ingenting.
  - Kan inte kombineras med burar, eftersom en fånge annars skulle kunna befrias två gånger.
  - Ny händelse: `draug`. Motorn sparar i vilken ordning skatterna tagits (`taken`).
- **Lösaren:**
  - Nyckeln tar med irrblossens färger och, så länge det finns draugar kvar i kön, de sista tagna skatterna.
  - Ett test jämför lösarens siffror med en sökning utan minne.
- **Inget gammalt ändras:**
  - Banorna 1–60, alla fem bossarna och händelsernas finaler ger exakt samma siffror från lösaren som i 0.6.
  - Dagens räd för nivå 0–4 blir samma bana som förut.
- **Övrigt:**
  - Generatorn har fälten `wisps`, `chains` och `draugs`. Varje draug kommer med en extra viking och läggs aldrig bland de tre första i kön.
  - Nivå 5 i de genererade lägena gäller när Niflheim är klarat.
  - Introkort och förklaringar finns på svenska och engelska.
- **Scenen:** den spelar redan upp de nya händelserna utan fel.
  - Irrblosset byter färg.
  - Skatter som draugen lägger tillbaka dyker upp igen.
  - Kontrollerat i Chrome på en testbana med alla tre mekanikerna.
  - Riktig grafik för irrbloss, kedja och draug kommer i fas 4.

## 4. Niflheim (bana 61–72) och bossen Hel

- **Ön:** dimmig, frostblå och benvit, renderad i Blender. Världen får ett sjätte skepp och grafik för de tre mekanikerna.

| Banor | Innehåll |
|---|---|
| 61–62 | irrbloss |
| 63–64 | kedjan |
| 65–66 | draugen |
| 67–71 | blandningar med äldre mekaniker |
| 72 | finalen |

- **Bossen Hel**, Lokes dotter, med figur, porträtt, mätare och berättelsekort.
- **Prestationer:** till exempel "Helfärd" (besegra Hel) och tre stjärnor på hela Niflheim.
- **Genererade lägen:** nivå 5 med Niflheims mekaniker när Asgård är klarad.

**Så blev det (fas 4):**

- **Banorna 61–72** togs fram med generatorn (`npm run generate-levels`) och kontrolleras av lösaren. Varje mekanik introduceras på en bana som inte går att förlora och används sedan i ett pussel:

  | Bana | Namn | Innehåll | Vinstandel |
  |---|---|---|---|
  | 61–62 | Dimmans strand, Irrblosskärret | irrbloss | 100 %, 33 % |
  | 63–64 | Kedjebron, Smedens bojor | kedjan | 100 %, 27 % |
  | 65–66 | Draugens hög, Gravfältet | draugen | 100 %, 22 % |
  | 67–71 | Frostdimman … Hels grind | blandningar med äldre mekaniker | 19 → 11 % |
  | 72 | Nåstrand | finalen: irrbloss, kedja, draug, port och jarlen, allt dolt | 6 % |

  - Svårighetskurvan är jämn enligt `check-levels`.
  - Draugens introbana (65) har en extra viking i kön, så att den inte kan förloras.
- **Bossen Hel, de dödas drottning** (🌗, efter Niflheim):
  - Två draugar i kön, två irrbloss och en kedja.
  - Bara två platser på skeppet, som hos Havsormen.
  - Vinstandelen är 17 % och par är 1.
- **Berättelsen:**
  - Nya kort: *Till Niflheim*, *Hels hall*, *Hel släpper taget* och slutet *Ljuset återvänder* (`finale-3`), som visas när alla sex bossar är besegrade.
  - *Hem till hallen* visas nu efter de fem första bossarna och har fått en tredje sida där dimman drar in från norr.
- **Grafiken** är renderad i Blender (`render_assets.py`):
  - Niflheim-ön: frostblå mark, döda träd, runstenar, mörka dimpölar, svävande andeljus och ben.
  - Irrblosset: en lysande låga i sin färg över en blek sten.
  - Kedjans boja: en järnring med länkar, som läggs ovanpå skatten.
  - Draugen: en blek gröngrå viking med lysande ögon, vitt skägg, rostig hjälm med ett avbrutet horn och trasig mantel.
  - Hel: ansiktet till hälften snövitt och till hälften mörkt, en järnkrona och en stav med en blek andelåga, på en klippa i dimman.
  - Skeppet *Naglfar*: ett dimgrått segel med en halvmåne och en drake vit som ben.
- **Scenen:**
  - Niflheim spelas på den nya ön med en drivande dimma (inte med Mindre rörelse).
  - Irrblosset glöder och svävar. En liten bricka visar färgen efter nästa drag, och när färgen byts gnistrar det.
  - En järnkedja hänger mellan skatterna i ett par. När paret tas slås kedjan upp med ett klang.
  - Draugen har ett eget kort med 💀 och texten ÅNGRAR. Han går fram till platsen där skatten låg, och skatten dyker upp igen i ett kallt moln.
  - Genererade räder med Niflheims mekaniker spelas också på Niflheim-ön.
- **Följdändringar:**
  - Nya prestationer: *Niflheims herre*, *Helfärd* (besegra Hel) och *Ljus i dimman* (tre stjärnor på hela Niflheim).
  - Bossjägare och Ragnarök kräver alla sex bossar. Den som redan har dem behåller dem.
  - *Naglfar* låses upp vid 200 ★, och max är nu 234 ★.
  - "Hela Norden i guld" räknar alla 72 banor.
  - Hel lämnar reliken *Hels halvmåne* till samlaralbumet.
  - Niflheim finns på svenska och engelska.

## Mellanfas: Danny Dingus

Önskemål från användaren: en specialviking som finns i några banor i varje värld. Han står i kön som alla andra, men spelar sig själv så fort han kommer fram bland de tre första. Där byter han plats på 1–2 skatter.

**Så blev det:**

- **Regeln** (`engine.ts`):
  - Danny (`DANNY`, `kind: 'danny'`) kan aldrig väljas och bär ingenting.
  - I slutet av draget som tar fram honom bland de tre första byter han färg på varje 🔀-par där ingen av skatterna har tagits (händelsen `danny`).
  - Sedan försvinner han, och väntande vikingar får direkt en chans på det som flyttats.
  - Bytet räknas inte som ett drag, så is, tidvatten, korp och irrbloss påverkas inte.
  - Har draget redan vunnit räden gör han ingenting.
- **Banan bestämmer paren:**
  - `^r` i `stacks()` märker en bytesskatt, och paren bildas i läsordning som kedjan. Det blir högst två par.
  - Paren är vanliga färgade skatter med olika färg: inga hus, irrbloss, dolda eller låsta skatter.
  - Det finns högst en Danny per bana, och han står aldrig bland de tre första från start.
- **Lösaren** tar med bytesskatternas färger i nyckeln. Banor utan Danny ger samma siffror som förut.
- **Banorna:**
  - Två pusselbanor per värld har byggts om med Danny: 7, 10, 22, 23, 33, 35, 45, 47, 56, 58, 68 och 70.
  - `scripts/add-danny.ts` sökte fram Dannys plats i kön och paren. Svårigheten ligger nära den gamla, men Danny ska göra skillnad: vinstandelen eller par ska ändras.
  - Kurvan är fortfarande jämn. Par ändrades på 45, 47, 56, 58, 68 och 70.
  - Ledtrådarna har fått en mening om Danny.
- **Regressionstesterna** jämför banorna utan Danny (`withoutDanny`) med det gamla facit, så resten av banan är bevisat orörd.
- **Grafiken:** Danny är renderad i Blender. Han har en rutig tunika i lila och turkos, ett hängande horn, en lockig mustasch, rött hår och ett stort flin.
- **Scenen:**
  - Varje bytesskatt har en 🔀-bricka i parets färg (lila, turkos), med en prickad båge mellan paret.
  - Danny har ett eget kort (🔀 BYTER) och en lila ring i kön.
  - När han kommer fram hoppar han ut, springer till ön och jublar. Skatterna flyger i en båge till varandras platser med ett visslande ljud och landar med varandras utseende.
  - Med Mindre rörelse blir det ett direkt byte.
- **Övrigt:**
  - Ett introkort och en förklaring när man trycker på en 🔀-skatt, på svenska och engelska.
  - De genererade lägena är orörda, eftersom Dagens räd annars skulle ändras för alla.
- **Test:** `danny.test.ts` testar regeln, paren som hoppas över, väntande vikingar, kontrollen av banan, lösaren mot en sökning utan minne och att Danny gör skillnad på sina tolv banor.

## 5. Dagliga uppdrag och Skattkistan

- **Tre uppdrag per dag.** Alla får samma uppdrag samma dag: de seedas på datumet, som Dagens räd, och styrs av telefonens datum. Exempel:
  - "Vinn 3 banor"
  - "Vinn en bana utan att vänta"
  - "Låt Sigrid spana"
  - "Ta 5 guld"
- **Uppföljning:** uppdragen räknas från räder som redan rapporteras (`RaidResult` i `achievements.ts`) och från motorns händelser.
- **Runor och Skattkistan:**
  - Varje klarat uppdrag ger en **runa**.
  - Tio runor öppnar **Skattkistan**, som ger nästa föremål i en egen pool (via `grant()`).
  - Poolen innehåller nya segel, sköldar och reliker.
  - Det finns ingen butik och ingen valuta att spendera.
- **Kartan:** ett uppdragskort bredvid Dagens räd.
- **Fler prestationer:** till exempel uppdrag 7 dagar i rad och 100 runor.

**Så blev det (fas 5):**

- **Uppdragen** (`quests.ts`, ren modul) är tre om dagen, av olika slag:
  - vinn N räder
  - tre stjärnor
  - vinn utan att någon väntar
  - plundra N skatter
  - Dagens räd
  - utan att ångra eller ta tips
  - N rundor i den oändliga räden
  - vinn en räd med en viss mekanik
  - ta N guld
- **Vilka uppdrag som kommer:**
  - De seedas på datum och nivå, så alla på samma nivå får samma uppdrag samma dag.
  - Bara det spelaren redan kan kommer med: mekaniker efter Kusten och guld efter Asgård.
  - Dagens nivå sparas, så uppdragen inte byts mitt på dagen.
- **Räkningen:**
  - Varje vinst räknas, i alla lägen.
  - Ett klart uppdrag ger en runa, en enda gång.
  - En ny dag börjar från noll men behåller runorna. Har appen varit öppen över midnatt byts uppdragen när den visas igen.
- **Skattkistan:**
  - Kistan öppnas vid var tionde runa och ger nästa föremål i poolen via `grant()`.
  - Poolen har åtta föremål: *Runsegel*, *Solstenen*, *Runsköldar*, *Silverbägaren*, *Nattsolsegel*, *Runringen*, *Eksköldar* och *Kistnyckeln*.
  - När poolen är slut är kistan tom, men runorna räknas vidare.
  - Seglen och sköldarna är renderade i Blender som nya mönster: guldrunor på mörkrött, midnattssol över nattblått hav, en runring och ekens årsringar.
- **Gränssnittet:**
  - Kortet *Dagens uppdrag* ligger under Dagens räd. Det visar uppdragen med mätare och bockar, och runorna mot kistan med en ritad runsten. Kistan glöder när den är nära.
  - Ett klart uppdrag ger notisen "Uppdrag klart! +1 runa".
  - När kistan öppnas visas en egen ruta med föremålet, en animation (inte med Mindre rörelse) och ett eget ljud.
- **Prestationer:** *Runristare* (alla tre uppdrag sju dagar i rad), *Hundra runor* och *Kistan öppnad*.
- **Sparning:** egen nyckel `viking-loot-0.7-quests`, som tål trasig data. Gamla sparningar börjar från noll.
- **Test:** `quests.test.ts` kontrollerar:
  - samma uppdrag samma dag
  - att uppdragen följer nivån
  - räkningen för varje slag
  - en runa per uppdrag
  - en ny dag
  - kistan och poolen
  - strecket av hela dagar
  - sparningen
  - prestationerna

## 6. Faser

1. Finputs och testarnas feedback
2. Ljud: musik per värld och nya effekter
3. Regelmotorn för Niflheims mekaniker
4. Niflheim (bana 61–72), Hel, berättelse och grafik
5. Dagliga uppdrag och Skattkistan
6. Avslut: 0.7.0 och test på Android (klar, Android-testet återstår)

## Så blev det (fas 6)

- Versionen är 0.7.0.
- **Gamla sparningar:** 0.6 stoppade "unlocked" vid sista banan även när den var vunnen, så en spelare som klarat bana 60 hade annars fått spela om den för att nå Niflheim. `parseProgress` låser nu upp banan efter den sista vunna. Ett test täcker en färdig 0.6-sparning.
- **Inställningar:** Musik av, Mindre rörelse och Spara batteri (30 bilder/s) kontrollerade i Chrome med en 0.6-sparning, utan fel i konsolen.

## 7. Acceptanskriterier

- [x] Banorna 1–60, bossarna och händelserna har samma siffror från lösaren som i 0.6.
- [x] Varje ny mekanik har tester och en introbana som inte går att förlora (`niflheim.test.ts`, `progress.test.ts`).
- [x] Alla 72 banor och de sex bossarna är vinnbara, och `par` stämmer med lösaren (`engine.test.ts`, `bosses.test.ts`, `check-levels`).
- [x] Uppdragen är desamma under samma dag, och belöningar delas bara ut en gång (`quests.test.ts`).
- [x] Gamla sparningar laddas och migreras (`progress.test.ts`, `quests.test.ts` m.fl.). En klar 0.6-sparning öppnar bana 61 direkt.
- [x] Musiken går att stänga av, och Mindre rörelse och Spara batteri respekteras (irrbloss, dimma, Dannys byte och kistan står still; kontrollerat i Chrome).
- [ ] Testat på Android.

## 8. Utanför scope för 0.7

- baneditor och delning av egna öar (senare version)
- server, konton och topplistor
- köp i appen
- flerspelarläge
