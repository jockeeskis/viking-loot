# Viking Loot 0.9 – Svartalfheim, händelsebossar, en levande by och Play Store

> **Status (2026-12-14):** Planerad. Ingen fas är startad. Användaren startar varje fas själv.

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

- [ ] Banorna 1–84, bossarna och händelserna har samma siffror från lösaren som i 0.8, utom de nya händelsebossarna.
- [ ] Varje ny mekanik har tester och en introbana som inte går att förlora.
- [ ] Alla 96 banor, de åtta bossarna och de fyra händelsebossarna går att vinna, och par stämmer.
- [ ] Varje hjältebana i Svartalfheim går att vinna med sina regler.
- [ ] En export och en import ger samma sparning, och en trasig kod avvisas.
- [ ] Spelet går att spela med tangentbord, och skärmläsaren får veta vad som händer.
- [ ] Byn räknas rätt, inklusive Dvärgporten, pyntet och minnessakerna, och tål gamla sparningar.
- [ ] Årsringarna räknas ur befintliga resultat, också över årsskiftet.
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
