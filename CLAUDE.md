# CLAUDE.md – Equine Fusion Size Guide

## Om prosjektet
Online size guide / kalkulator for Equine Fusion AS (hoof boots for hester). Kunden legger inn **lengde og bredde** på hoven, og kalkulatoren anbefaler **modell + størrelse** basert på size chart.

- **Steg 1 (nå):** Kalkulator som embed-widget i Webflow. **Bygges og testes først som egen testside (`/demo/`)** – implementeres i eksisterende nettside først etter godkjenning.
- **Steg 2 (senere):** Separat app der kunden laster opp bilder av hoven → bildeanalyse estimerer lengde/bredde → samme anbefalingsmotor som steg 1. Metode (AI-vision vs. egen modell) er ikke bestemt.
- **Alt i steg 1 skal bygges for gjenbruk i steg 2.** Anbefalingslogikken er en ren funksjon uten DOM-avhengigheter.

## Eier og arbeidsform
- Eier: Sven Erik Revheim (CEO). Ikke utvikler – bygger med Claude.
- **Koden må være enkel, lesbar og kommentert.** Ingen rammeverk eller byggesteg uten klar grunn.
- Forklar endringer kort på norsk. Kode, kommentarer, commit-meldinger og UI-tekst på **engelsk**.
- Spør før du endrer size chart-data, anbefalingslogikk eller noe som er live på nettsiden.
- Si ifra hvis en forespørsel gir dårlig kundeopplevelse eller feil anbefaling – ikke bare gjør det.

## Suksesskriterier (steg 1)
1. Høyere konvertering – kunden går videre til forhandler/kjøp.
2. Færre supporthenvendelser om størrelse.
3. Brukbar som salgsverktøy for distributører (i butikk, på mobil/nettbrett, delbar lenke).

## Arkitektur

```
Excel (master)  ──►  scripts/build-data.mjs  ──►  data/size-chart.json  ─┬─►  widget.js (kalkulator, Webflow)
                     (validerer + konverterer)                           ├─►  chart.js  (size chart-tabell på produktsidene)
                                                                         │      └─ chart-format.js (rene funksjoner)
                                                                         ├─►  converter.js (jernsko-konverter, frittstående)
                                                                         └─►  app (steg 2)
                                              data/shoe-chart.json  ───►  converter.js
                                              (arkene shoe_*)               └─ shoe-convert.js (ren funksjon) → engine.js
```

- **Excel er eneste kilde til sannhet** for size chart. JSON genereres – **redigeres aldri for hånd**.
- Build-scriptet stopper med tydelig feilmelding hvis data er ugyldig. Ugyldig data skal aldri nå kunden.
- Hosting: kode + JSON i GitHub-repo, servert via **jsDelivr med versjons-tag** (f.eks. `@v1.2.0`) – aldri `@main` i produksjon. Webflow laster widgeten via custom code embed. Se `docs/webflow-embed.md`.
### Plassering (flyttet 23.09.26)
- **Kode:** `C:\Prosjekter\ef-size-guide` (utenfor OneDrive – git og OneDrive-synk i samme mappe gir konfliktrisiko). Skal ut som **offentlig** repo i Equine Fusions GitHub-organisasjon (jsDelivr krever offentlig repo).
- **Excel (master):** felles SharePoint/OneDrive-mappe, redigeres av flere direkte i Excel:
  `C:\Eqfu\Equine Fusion AS\Hovedmappe - Dokumenter\Sales & Marketing\Markedsføring\Markedsføring admin\Nettsiden\Size chart master chart\size-chart.xlsx`
  `build-data` finner den via `local.config.json` (`excelPath`, ikke i git – hver PC har sin sti; mal i `local.config.example.json`). Alternativt miljøvariabel `SIZE_CHART_XLSX`.
- **Ikke i git/GitHub:** Excel-filer (interne notater i `avvik`) og kildemateriale (katalog-PDF, `Size chart TB.xlsx`). Fjernet fra hele git-historikken ved flyttingen.
- **Kopier i den felles Excel-mappen (24.09.26):** `Kildemateriale/` (katalog-PDF, `Size chart TB.xlsx`) og `Kildekode/ef-size-guide` (øyeblikksbilde av koden, commit 3c04eef – oppdateres ikke automatisk; GitHub er originalen). Begge har en «LES MEG.txt».
- **Kildemateriale og gammel prosjektmappe (arkiv):** `C:\Eqfu\OneDrive - Equine Fusion AS\Claude\Size guide og verktøy` – inneholder `source-material/`, `legacy/`, byggeoppdraget (`STEG1-BUILD-PROMPT.md`), `Prosjektinstruksjoner.md` og full, uredigert historikk. Ikke jobb videre der.
- **Jernsko-konverteren – plan og beslutninger (kun lesing):** `C:\Eqfu\OneDrive - Equine Fusion AS\Claude\03_Produkt & R&D\Konvertering jernsko\`
  (`Plan - konvertering jernsko til EF.md`, `Fase 3 - koblingsregel.md`, `Utkast - jernsko maal.xlsx`, `Fase 3 - resultat konvertering.xlsx`).
  Ikke skriv der – det er plan- og dokumentasjonsmappe.
- **GitHub:** `EquineFusion/ef-size-guide` (offentlig). Kun det som trengs for å kjøre, teste og vedlikeholde widgeten – interne filer over er fjernet fra hele historikken.

## Mappestruktur
```
(Excel-master ligger i felles OneDrive-mappe – se «Plassering»)
/local.config.json           Sti til Excel på denne PC-en (ikke i git; mal: local.config.example.json)
/data/size-chart.json        Generert – ikke rediger
/data/shoe-chart.json        Generert – ikke rediger (jernsko-konverteren, arkene shoe_*)
/scripts/build-data.mjs      Excel → begge JSON-filene + validering (bygges hver for seg)
/src/engine.js               Anbefalingsmotor (ren funksjon, delt med steg 2)
/src/units.js                Enhetskonvertering og input-parsing
/src/widget.js               UI + Webflow-embed
/src/widget.css              Stil (prefikset, lekker ikke til Webflow)
/src/chart.js                Size chart-tabell for produktsidene (v1.1.0)
/src/chart.css               Stil for tabellen (prefikset .efsc-)
/src/chart-format.js         Rene funksjoner for tabellen: formatering, rader, modell fra adresse
/src/unit-pref.js            Felles enhetsvalg (localStorage + synk mellom kalkulator og tabell)
/src/analytics.js            GA4-events (brukes av widget.js, chart.js og converter.js)
/src/shoe-convert.js         Jernsko → anslått hov → recommend() (ren funksjon, delt med steg 2) (v1.3.0)
/src/converter.js            Frittstående jernsko-konverter (UI) (v1.3.0)
/src/converter.css           Stil for konverteren (prefikset .efcv-)
/src/converter-analytics.js  Rene analytics-hjelpere for konverteren (én hendelse per unik sko)
/scripts/build-share.mjs     Lager selvstendige HTML-filer av testsidene for deling (dist/share/, dist/share-converter/)
/assets/images/              Produktbilder per modell (<model_id>.jpg/.png/.webp)
/demo/index.html             Frittstående testside for widgeten
/demo/converter.html         Frittstående testside for jernsko-konverteren (eksempel-lenker + Debug)
/scripts/dev-server.mjs      Lokal server uten avhengigheter (også tilgjengelig på lokalt nett for test på mobil/nettbrett)
/tests/                      Tester (node:test)
/docs/webflow-embed.md       Hvordan widgeten legges inn i Webflow
/docs/webflow-size-chart.md  Hvordan size chart-tabellen legges inn i produktmalen i Webflow
/docs/webflow-shoe-converter.md  Hvordan jernsko-konverteren legges inn på en egen side / landingsside
/docs/data-guide.md          Hvordan Excel-filen vedlikeholdes
/docs/analytics.md           GA4-events og oppsett i GA4
(Ikke i repoet – ligger i arkivmappen i OneDrive, se «Plassering»: source-material/ med katalog-PDF og
 Size chart TB.xlsx, legacy/ med gammel kalkulator, STEG1-BUILD-PROMPT.md og Prosjektinstruksjoner.md.)
```

## Datamodell (Excel)
Alle mål lagres i **millimeter som heltall** internt (unngår avrundingsfeil). Visning i cm eller tommer.

**Ark `models`:** `model_id`, `name`, `use_case` (fra katalogens «Recommended for»), `sold_as` (`single`/`pair`), `product_url`, `image_url`, `active`, `sort_order`, `source`

**Ark `sizes`:** `model_id`, `size_label` (f.eks. «12 Slim»), `size` (tekst: «12», «14.5»), `variant` (`slim`/`regular`), `length_min_mm`, `length_max_mm`, `width_min_mm` (**påkrevd for alle rader** – vedtatt 23.09.26), `width_max_mm`, `active`, `source`

Slim/Regular er **varianter innen samme modell**, ikke egne modeller.

**Ark `settings`:** `tolerance_mm` (2 mm – kun øvre ende av intervallet, se anbefalingslogikk), `wide_hoof_model` (`ultra` – modell for brede hover), `wide_hoof_max_extra_length_mm` (10 mm – se regel 5b), `narrow_hoof_model` (`ultra`), `narrow_hoof_max_below_mm` (20 mm – se regel 5c), `fresh_trim_add_mm` (4 mm iflg. katalog), `measure_guide_url`, `dealer_finder_url`, `data_version`

**Ark `avvik`:** Funn i kildedata som må avklares. Build-scriptet ignorerer arket, men data går ikke live før kritiske avvik er lukket.

**Ark `README`:** Instruksjoner for den som redigerer.

**Jernsko-konverteren (arkene lagt til 18.12.26 – bygges til `data/shoe-chart.json`, påvirker IKKE `size-chart.json`):**
- **`shoe_brands`:** `brand_id`, `name`, `type` (`horseshoe`/`boot` – boot = konkurrentenes hoof boots senere), `group`, `market`, `website`, `active`
- **`shoe_sizes`:** `brand_id`, `model`, `position` (`front`/`hind`/`both`), `size_label` (tekst: «0», «2x0»), `sort` (rekkefølge, 2x0 = −2),
  `width_mm`, `length_mm` (**skoens** mål, hele mm), `source_type`, `source_url` (påkrevd – ingen mål uten kilde), `date_collected`,
  `active`, `note` (interne merknader – **kommer ikke med i JSON**, repoet er offentlig), + `unit_source`, `width_src`,
  `length_src` (kildens egne tall, til sporing – byggingen ignorerer dem)
- **`shoe_settings`** (key/value/unit/description/source, som `settings`): `shoe_width_offset_mm` (0), `shoe_length_offset_front_mm` (−3),
  `shoe_length_offset_hind_mm` (−5), `shoe_length_offset_both_mm` (−4), `shoe_fresh_trim_add_mm` (4 – skal normalt være lik
  `fresh_trim_add_mm` i `settings`; endres den ene, endre begge), `shoe_disclaimer` (ordrett engelsk tekst)
- Kilde for v1: `Utkast - jernsko maal.xlsx` i plan-mappen (se «Plassering»), godkjent 16.12.26. 4 produsenter aktive
  (Kerckhaert, Mustad, Werkman, St. Croix), 113 størrelser; Anvil Brand og Diamond `active = FALSE`.
- Sikkerhetskopi av masteren før jernsko-arkene: `…\Size chart master chart\backup\`.

### Datakilder
- Trailblazer: `source-material/Size chart TB.xlsx` – **bekreftet riktig**, katalogen er feil (Regular finnes i 9–16 inkl. 14.5). Slim maks bredde = Regular min − 1 (ingen hull i bredde).
- Active, Ultra, Trekking: `source-material/EquineFusion_katalog_08.09.26_v2_web.pdf` s.37, 39, 40. Katalogen oppgir kun maks bredde («Up to X»). Regular min bredde = Slim maks + 1 (vedtatt). **Slim min bredde = Regular min − 10** (vedtatt 23.09.26, samme oppbygging som Trailblazer – f.eks. Active 14 Slim 121–130 mm).
- **Prinsipp for alle modeller:** Slim og Regular overlapper aldri i bredde – det finnes alltid kun én variant som passer innen en størrelse.

Nye modeller legges til **kun i Excel** – aldri i koden.

### Validering i build-script
- Feil (stopper build, norsk melding med ark + rad): manglende ark/kolonne/felt (inkl. `width_min_mm`), ikke-heltall i mm-felt, min > max, verdier utenfor 40–250 mm, ukjent `model_id`, duplikat `model_id` eller `model_id + size_label`, `variant` ≠ slim/regular, `sold_as` ≠ single/pair, `active` ≠ TRUE/FALSE, Slim og Regular overlapper i bredde, manglende/ugyldig innstilling, `wide_hoof_model`/`narrow_hoof_model` er ikke en aktiv modell.
- Advarsel (build fortsetter): hull > 1 mm eller overlapp i lengde mellom størrelser, ulik lengde på Slim/Regular i samme størrelse, aktiv modell uten størrelser, manglende `image_url`/`product_url`.
- Kun rader med `active = TRUE` (og aktiv modell) kommer med i JSON.
- **Jernsko (`buildShoeData`, egen fil `shoe-chart.json`):** Feil: manglende ark/kolonne/felt, manglende `source_url`,
  ukjent `brand_id`, ugyldig `position`/`type`/`active`, duplikat `brand_id` eller `brand_id + model + position + size_label`,
  mål utenfor 80–220 mm eller ikke hele mm, manglende/ugyldig innstilling (offset hele mm ±30, fresh trim 0–50, disclaimer).
  Advarsel (vedtatt 18.12.26): innen samme modell/posisjon, sortert på `sort`, **minker bredde eller lengde**, eller er
  **begge like** (én lik og den andre større er OK – f.eks. Kerckhaert SX front 3→4, samme lengde ifølge kilden).
- De to JSON-filene bygges **hver for seg**: feil i shoe-arkene stopper bare `shoe-chart.json`, og omvendt. `npm run build-data`
  avslutter med feil hvis én av dem feiler.

## Anbefalingslogikk (`engine.js`)
Input: `{ length, width, unit }`. Output: strukturert objekt – **ingen tekst/HTML i motoren**.

1. Normaliser input: godta komma og punktum som desimal (`12,5`), cm og tommer (desimal `5.25` og brøk `5 1/4`). Konverter til mm.
2. Valider: tomt, ikke-tall, negativt eller urealistisk (utenfor 40–250 mm) → feilkode (ikke `alert()`). Gyldig input utenfor alle størrelser er **ikke** en feil, men `no_match`.
3. For hver aktiv modell: finn størrelser der `length_min ≤ L ≤ length_max` **og** `width_min ≤ W ≤ width_max`.
   - Slim og Regular overlapper ikke (se datakilder). Build-scriptet skal gi feil hvis de gjør det.
   - Intervallene har 1 mm hull (75 → 76 mm). Mål mellom to **lengde**-intervaller (f.eks. 75,5 mm) skal håndteres som «mellom størrelser», ikke «ingen treff».
   - **Bredde** mellom Slim maks og Regular min (f.eks. 110,5 mm) er større enn Slim maks → **Regular**, uten råd (vedtatt 23.09.26).
4. **Flere modeller passer** → returner alle, med `use_case` så kunden kan velge etter bruk.
5. **Nær øvre grense:** Er lengde eller bredde innenfor `tolerance_mm` (2 mm) fra **maks** i treffet → returner primær + **alternativ** + råd-kode `near_upper_limit`.
   - Nær maks **lengde** → alternativ = neste størrelse opp i samme modell, med den varianten der bredden passer.
   - Nær maks **bredde** på **Slim** → alternativ = Regular i samme størrelse.
   - Nær maks **bredde** på **Regular** → **ingen alternativ, ingen råd** – kun størrelsen målene passer til (vedtatt 23.09.26: Slim i neste størrelse er ikke bredere, så det hjelper ikke).
   - Finnes ingen alternativ (f.eks. største størrelse) → **ingen råd**, kun størrelsen som passer (vedtatt 23.09.26). `near_upper_limit` gis altså kun sammen med et alternativ. **Kun øvre ende** – nedre ende gir aldri alternativ. Formål: målefeil og hovvekst (jf. katalogens råd om +4 mm ved nylig raspet hov).
   - Lengde som havner i et 1 mm-hull mellom to størrelser (f.eks. 75,5 mm) → behandles som nær øvre grense av størrelsen under.
5b. **Bred hov:** Lengden treffer en størrelse, men bredden er større enn Regular maks for den størrelsen (og ingen annen modell passer) → anbefal `wide_hoof_model` (Ultra) i **minste størrelse der bredden passer** (sjekk størrelse for størrelse, Slim før Regular), med `warning: outside_size_chart`. Ingen «nær grensen»-alternativ i dette tilfellet.
   - **Maks lengdeoverskudd:** Størrelsens `length_min_mm` kan være maks `wide_hoof_max_extra_length_mm` (10 mm) større enn hovens lengde. Ellers → `no_match` (vedtatt 23.09.26 – hindrer at en liten, bred hov får en altfor lang boot, f.eks. 70 × 80 mm → Ultra 10). Widgeten viser tydelig advarsel om at målene er utenfor størrelsestabellen, med lenke til forhandler for rådgivning. Modellen hentes fra `settings` – aldri hardkodet.
5c. **Smal hov** (vedtatt 23.09.26): Ingen vanlig treff, og hoven er smalere enn Slim min → anbefal `narrow_hoof_model` (Ultra) i størrelsen der **lengden** passer, Slim-varianten, med `warning: outside_size_chart` og `outsideReason: 'narrow'`. Kun hvis hoven er maks `narrow_hoof_max_below_mm` (20 mm) smalere enn Ultra-størrelsens Slim min. Mer enn det, eller lengden passer ingen Ultra-størrelse → `no_match`. Widgeten viser egen advarsel («narrower than our size chart … may work … contact a dealer»).
6. **Ingen modell passer** (heller ikke via regel 5b/5c) → returner `no_match`. Widgeten viser: **«We do not currently have any models that fit your size.»** + lenke til målguide og forhandler. Ingen «nærmeste størrelse» vises.

Motoren skal være deterministisk og 100 % testdekket på grensetilfeller (nøyaktig på min/maks, rett utenfor, tommer-brøk, komma-desimal).

### Output-format (`recommend(input, data)`)
```js
{
  status: 'ok' | 'no_match' | 'invalid_input',
  errors: [{ field: 'length' | 'width' | 'unit', code }],  // kun invalid_input
          // code: 'empty' | 'not_a_number' | 'not_positive' | 'out_of_range' | 'invalid_unit'
  input: { lengthMm, widthMm, unit },                       // mm avrundet til 0,1; null ved feil
  recommendations: [{                                       // sortert etter sort_order
    modelId, sizeLabel, size, variant,                      // 'active', '12 Slim', '12', 'slim'
    advice: [] | ['near_upper_limit'],                      // kun sammen med alternative
    warning: null | 'outside_size_chart',
    outsideReason: null | 'wide' | 'narrow',
    betweenSizes: boolean,                                  // lengde i 1 mm-hull mellom størrelser
    alternative: null | { sizeLabel, size, variant, reason: 'length' | 'width' }
  }]
}
```
`units.js` eksporterer i tillegg `parseMeasurement`, `normaliseUnit` og `formatMeasurement` (visning).

## Widget (`widget.js`)
- **Vanilla JS**, ingen jQuery eller andre avhengigheter.
- Mobil-først. Må fungere godt på nettbrett i butikk (distributør-bruk).
- All CSS prefikset (`.efsg-`) – skal ikke påvirke eller påvirkes av Webflow-stiler.
- Enhetsvalg cm/tommer uten sidereload. Husk valgt enhet (localStorage, i try/catch).
- **Delbar URL:** mål og enhet i query-params (`?l=125&w=130&u=cm`) så distributører kan sende lenke med ferdig resultat.
- Resultat viser: modell, størrelse, `use_case`, produktlenke, lenke til **forhandlerfinner** (egen Webflow-side), lenke til **målguide** (egen Webflow-side).
- Ingen `alert()` – feilmeldinger inline ved feltet.
- Tilgjengelighet: labels, tastaturnavigasjon, `aria-live` på resultat.
- Språk: kun engelsk nå, men all UI-tekst samlet i ett `strings`-objekt så flere språk kan legges til senere.
- Vis «sold as single/pair» i resultatet.
- **Produktbilde ved siden av hver anbefaling** (fra `image_url`). Desktop: bilde til venstre, tekst til høyre. Mobil: bilde over tekst. Mangler bilde → nøytral plassholder, aldri ødelagt bilde. `alt`-tekst = modellnavn. `loading="lazy"`.

### Slik er widgeten bygd (fase 4)
- `mount(element, options)` (også `window.EFSizeGuide.mount`). Alle options valgfrie: `data`, `dataUrl` (standard `../data/size-chart.json` relativt til `widget.js`), `imageBaseUrl`, `loadCss` (injiserer `widget.css` selv), `updateUrl` (målene i adresselinjen etter beregning), `share` («Copy link»), `onResult`, `onAnalytics` (debug-hooks).
- Layout tilpasser seg widgetens egen bredde (container queries), ikke skjermen.
- **Farge:** aksent = EF-knappeblå `#062a56` (Webflow `--eqfu--blue-950`), hover `#00359e`. Fonten arves fra siden.
- Lenker åpnes i samme fane. Mål vises i valgt enhet («Hoof: 11.8 × 11.0 cm»); Regular vises som «12 Regular».
- Delt lenke: `?l=11.8&w=11.0&u=cm&src=share` (`u` = cm/in/mm; mm vises i cm).
- **Delbar testside:** `npm run build-share` → `dist/share/index.html` (alt inlinet) publiseres som claude.ai-artifact https://claude.ai/artifact/J8bxWRthd8RxjNaKurZody («Anyone with the link» – delt med kollegaer). **Publiser alltid med denne `url`** så lenken kollegaene har blir oppdatert (ikke ny artifact). Der er «Copy link» og adresselinje skrudd av (fungerer ikke i claude.ai-rammen).
- **UI-tekstene er godkjent** av Sven Erik (24.09.26). Endringer i `strings` skal godkjennes på nytt.
- **Enhet felles med tabellen** (v1.1.0): `unit-pref.js` lagrer på samme nøkkel som før (`efsg-unit`) og sender
  `efsg:unitchange` på `window`. Kalkulator og tabell følger hverandre live (kalkulatoren regner om feltene).

## Size chart-tabell (`chart.js`, v1.1.0)
Erstatter den gamle «Size & Width»-tabellen på produktsidene (Webflow CMS-mal, samme Embed på alle). Står under kalkulatoren.
Oppdraget og designet er vedtatt av Sven Erik 28.09.26 – endringer i beslutningene under krever godkjenning.
- **Data** fra samme `size-chart.json` som kalkulatoren. Ingen mål i koden eller Webflow. Ingen vekt, ingen break-over.
- **Modell:** automatisk ved å sammenligne `location.pathname` med stien i `product_url` (uten domene, query,
  avsluttende `/`, uavhengig av store/små bokstaver). Overstyring: `data-model="active"` eller `mountChart(el, { model })`.
  **Ingen treff → ingenting vises** + én `console.warn` med tips om `data-model`. Tabellen viser aldri feil modell.
  Ny modell i Excel med `product_url` virker uten kodeendring.
- **Kolonnerekkefølge: Length alltid før Width** (vedtatt 02.11.26) – i Regular og Slim, på desktop og mobil,
  og i all tekst som nevner begge (introen: «…where both your hoof length and width fit.»). Rekkefølgen styres
  ett sted, `MEASURE_COLUMNS` i `chart-format.js` (testet). Bytt aldri rekkefølgen lokalt i `chart.js`.
- **Visning:** Regular og Slim som adskilte blokker, hver med lengde og bredde. cm med én desimal (`6.6`), tommer som
  brøk til nærmeste 1/16, forkortet (`3 3/8`). Intervaller `6.6 – 7.5` (tankestrek). 1 mm < 1/16", så nabogrenser
  kan vise samme tommeverdi – akseptert.
- **Layout** (container queries): ≥ 640 px én tabell (Size | Regular | Slim); smalere to tabeller under hverandre
  (på mobil hoppes en størrelse over i tabellen for en variant den mangler; desktop viser «–»).
- **Tips-kort** (fast tekst fra katalogen s. 31, ikke skriv om) og knapper til `measure_guide_url` / `dealer_finder_url`.
  «Add 4 mm (1/8 in)» er fast tekst – endres `fresh_trim_add_mm` i Excel, må teksten endres i `chart.js`.
- `mountChart(element, options)` (også `window.EFSizeGuide.mountChart`). Options: `model`, `data`, `dataUrl`
  (standard samme versjon som `chart.js`), `loadCss`, `onAnalytics`, `picker`, `tips`.
- **Modellknapper (v1.2.0, vedtatt 01.10.26):** `picker: true` viser én knapp per modell (rekkefølge som i data,
  første modell vises ved start – Trailblazer). Brukes på «How to measure»-siden, som ikke er en produktside.
  Der også `tips: false` (siden forklarer måling selv). Lenker til målguiden skjules **automatisk** i både
  kalkulator og tabell når `measure_guide_url` peker til siden man er på (`isSamePath` i `chart-format.js`).
  Produktsidene er uendret (ingen knapper, adressen styrer). Event: `sizeguide_chart_model` `{ model }`.
- Farger som kalkulatoren; Slim-rader `#eef2fa` (`--efsc-slim-surface`), Slim-overskrift `#00359e`.
- Embed-kode og Webflow-fremgangsmåte: `docs/webflow-size-chart.md`. Kalkulator og tabell skal alltid ha **samme versjons-tag**.

## Jernsko-konverter (`converter.js` + `shoe-convert.js`, v1.3.0)
Kunden velger jernskoen hesten har i dag (produsent → skomodell → front/bak → størrelse) og får EF-modell og størrelse.
Plan og beslutninger: plan-mappen (se «Plassering»), `Plan - konvertering jernsko til EF.md` og `Fase 3 - koblingsregel.md`.
Bygget 18.12.26 (fase 0–4). Endringer i beslutningene under krever godkjenning.
- **Helt frittstående** (beslutning 18.12.26): egen Embed (`mountConverter`), kan ligge på hvilken som helst side, også en
  landingsside på et annet domene. Alle lenker absolutte, data og bilder fra samme jsDelivr-versjon. Egen UI-kode og CSS
  (`.efcv-`). **Kalkulatoren røres ikke**: ingen endring i `widget.js`, `widget.css`, `chart.js`, `engine.js` eller innholdet i
  `size-chart.json`. Konverteren importerer bare uendrede moduler (`shoe-convert.js` → `engine.js`, `units.js`, `unit-pref.js`,
  `analytics.js`, `chart-format.js`).
- **Inngangen i kalkulatoren («I know my horseshoe size») er UTSATT** til konverteren er testet over tid. Ikke bygg den, og
  ikke refaktorer kalkulatoren for å dele kode med konverteren før det er bestemt.
- **Kobling via hovmål (beslutning 1):** skomål → anslått hovmål → `recommend()` i `engine.js` **uendret**, med samme
  størrelsesdata som kalkulatoren. Konverter og kalkulator gir alltid samme svar for samme hov (testet for alle 113 sko).
- **Brede hover = motorens logikk** (beslutning 6, 17.12.26): Ultra bare når hoven er bredere enn alle modeller som passer
  lengden, og maks `wide_hoof_max_extra_length_mm` (10 mm) for lang. Ingen egen «bredere enn lang = Ultra»-regel.
- **Omregningsregel v1** (beslutning 7, 18.12.26), alle tall fra `shoe_settings` – **aldri i koden**:
  hovbredde = skobredde + `shoe_width_offset_mm` (0); hovlengde = skolengde + `shoe_length_offset_front_mm` (−3) /
  `_hind_mm` (−5) / `_both_mm` (−4); avkrysning «nylig raspet» (ikke krysset av som standard): + `shoe_fresh_trim_add_mm` (4)
  på begge. Fordeling over 113 sko: 74 vanlig treff / 25 Ultra bred hov / 14 ingen treff (med avkrysning 73 / 19 / 21) –
  testet i `tests/shoe-convert.test.js`. Ny regel eller nye skomål → oppdater forventningene i testen etter godkjenning.
- **`shoe-convert.js`** (ren funksjon, ingen DOM): `listShoeBrands(data, types)`, `listShoeModels`, `listShoePositions`,
  `listShoeSizes`, `shoeToHoof(input, shoeData)` → `{ ok, lengthMm, widthMm, shoe }` / `{ ok: false, code }`
  (`unknown_brand`/`unknown_model`/`invalid_position`/`unknown_position`/`unknown_size`/`invalid_settings`),
  `recommendFromShoe(input, shoeData, sizeData)` = motorens resultat + `{ shoe, estimatedHoof }`; ukjent sko gir
  `status: 'invalid_input'` med `errors: [{ field: 'shoe', code }]`.
- **UI:** fire ekte `<select>` med label; Front/Hind skjules når modellen bare har `both`; én modell velges automatisk.
  Ingen «Find my size»-knapp – resultatet vises når størrelsen er valgt. Resultat som kalkulatoren (bilde, produkt,
  forhandler) + linjen «Based on Kerckhaert DF, front, size 0 → estimated hoof 12.4 × 13.3 cm (length × width)» (cm/in-bryter,
  enhet felles med kalkulatoren via `unit-pref.js`). **Ansvarsfraskrivelsen (`shoe_disclaimer`) vises alltid rett under resultatet**,
  med lenke til målguiden. Ingen treff = samme melding som kalkulatoren.
- **Delt lenke:** `?shoe=<brand_id>|<model>|<position>|<size>&fresh=1` (lesbar, `|` og `/` kodes ikke). Lenke til en sko som ikke
  finnes (fjernet/inaktiv) → «We couldn't find that horseshoe. Please select it again.», valgene nullstilles, ingen analytics.
- **UI-tekster godkjent 18.12.26** (`strings` i `converter.js`, inkl. overskrift/intro). Endringer krever ny godkjenning.
- **Resultattekstene finnes to steder:** `strings` i `widget.js` **og** i `converter.js` (resultOne/Many, sizeName, size,
  useCaseLabel, soldAs, nearLimit, outsideChart, viewProduct, findDealer, howToMeasure, noMatch, noMatchHelp). **De må holdes
  like** – endres en tekst i kalkulatoren, endre den i konverteren også (og omvendt). Samles når konverteren eventuelt bygges inn.
- Options: `dataUrl`, `shoeDataUrl`, `data`, `shoeData`, `imageBaseUrl`, `loadCss`, `updateUrl`, `title`, `intro`, `types`
  (standard `['horseshoe']`), `onResult`, `onAnalytics`. `mountConverter` returnerer `{ select(input) }`.
- **Versjon:** konverteren kan stå på en annen tag enn kalkulatoren, men leser da sin egen kopi av `size-chart.json`.
  Endres størrelsene, flytt begge til samme versjon samtidig, ellers kan de gi ulike svar.
- Embed-kode og fremgangsmåte: `docs/webflow-shoe-converter.md`. Delbar testside: `npm run build-share` →
  `dist/share-converter/index.html` → claude.ai-artifact https://claude.ai/artifact/KicWKAzs6T93oanVaPCsvo (privat til den deles).

## Analytics
Equine Fusion bruker **Google Analytics (GA4)**. Widgeten sender events via `gtag('event', …)` hvis `gtag` finnes på siden (bygd i fase 5 – full liste med parametere og GA4-oppsett i `docs/analytics.md`):
- `sizeguide_calculate` – lengde, bredde (hele mm), enhet, `result_type` (`match`/`between`/`outside_wide`/`outside_narrow`/`no_match`/`invalid_input`), `trigger` (`form`/`shared_link`)
- `sizeguide_result` – én per anbefalt modell (modell, størrelse, alternativ, utenfor tabell)
- `sizeguide_click_dealer`, `sizeguide_click_product`, `sizeguide_click_measure_guide`
  – dealer/målguide har `source: 'calculator' | 'chart'` (v1.1.0; `context` beholdes i kalkulatoren)
- `sizeguide_share` – delbar lenke kopiert («Copy link» legger til `&src=share`)
- `sizeguide_open_shared` – åpnet via delt lenke (distributør-bruk)
- `sizeguide_chart_unit` – `{ model, unit }` når kunden bytter enhet **i tabellen** (v1.1.0)
- `sizeguide_chart_model` – `{ model }` når kunden velger modell med modellknappene (v1.2.0)
- `sizeguide_shoe_convert` – `{ brand, model, position, size, fresh_trim, result_type, source: 'converter' }` (v1.3.0).
  **Sendes bare én gang per unik kombinasjon (sko + nylig raspet) per sidevisning** (vedtatt 18.12.26, `converter-analytics.js`,
  testet). Klikk til produkt/forhandler/målguide fra konverteren har `source: 'converter'`.

Enhetsbytte i kalkulatoren, synk mellom kalkulator og tabell, og reload/tilbake-knapp telles ikke (unngår dobbelttelling).
`source` må registreres som custom dimension (event-scoped) i GA4 – fremgangsmåte i `docs/analytics.md`.
Analytics-logikk ligger i `src/analytics.js` (rene funksjoner, testet) og kalles fra widget-/chart-laget, **aldri fra `engine.js`**. Widgeten må fungere selv om analytics mangler/blokkeres. Ingen personopplysninger i events.

## Kjente feil i gammel kalkulator (koden ligger i arkivmappen, `legacy/`) – skal ikke gjentas
- Sjekket kun maks bredde, ikke min → smal hov kunne få for vid boot.
- `location.reload()` ved bytte tilbake til cm.
- Leste data fra Webflow-DOM → knakk ved designendringer.
- Ingen håndtering av mellomstørrelser; `alert()` som feilmelding.

## Kommandoer
```
npm run build-data    # Excel → JSON (med validering)
npm test              # Kjør alle tester
npm run dev           # Lokal testside: http://localhost:5173/demo/ (+ adresse på lokalt nett)
npm run build-share   # Delbare HTML-filer: dist/share/index.html (kalkulator) + dist/share-converter/index.html (konverter)
npm run fetch-images  # Henter produktbilder fra product_url (hopper over eksisterende; --force for å overskrive)
```

### Redigere Excel fra Claude
Excel-filen åpnes via SharePoint (OneDrive) med **AutoSave** – endringer via Excel COM lagres i skyen før lokal fil synkes, og en feil midt i et script kan etterlate halvferdige endringer. Derfor: skriv endringsscript som tåler å kjøres på nytt, cast tekst til `[string]` før `Value2 =` (ellers `InvalidCastException`), og kontroller alltid resultatet mot forrige commit med SheetJS etterpå. SheetJS skal **ikke** brukes til å skrive Excel (mister formatering).

## Regler for Claude
- Kjør `npm test` etter hver endring i `engine.js`, `units.js` eller data. Ikke si at noe fungerer uten at testene er grønne.
- Endre aldri `size-chart.json` direkte – endre Excel og kjør build.
- Legg aldri inn mål/størrelser du ikke har kilde på. Mangler data → spør.
- Nye funksjoner som ikke er i denne filen → foreslå først, bygg etter godkjenning.
- Hold `engine.js` fri for DOM, nettverk og UI-tekst – den skal kunne kjøres i Node (steg 2 backend). Det samme gjelder `shoe-convert.js`.
- `tests/calculator-unchanged.test.js` har et fingeravtrykk av kalkulatorens svar for alle hovmål 40–250 mm. Feiler den uten at
  noen mente å endre kalkulatoren: finn årsaken. Ved **ønsket** endring i `engine.js` eller størrelsesdata: kontroller de nye
  anbefalingene, og oppdater fingeravtrykket i testen.
- Jernsko-mål: bare fra kilde (`source_url` påkrevd). Ikke legg inn produsenter, modeller eller mål som ikke har kilde.
- Oppdater denne filen når arkitektur eller beslutninger endres.

## Åpne punkter
- [x] Samle size chart i `size-chart.xlsx` (versjon 1 bygd 23.09.26).
- [x] Trailblazer-avvik lukket (Regular 9–16 bekreftet, bredde-hull fjernet, str 16 bekreftet).
- [x] Min bredde Regular for Active/Ultra/Trekking = Slim maks + 1.
- [x] `tolerance_mm` = 2, kun øvre ende. Brede hover = Ultra + advarsel. Ingen treff = fast melding.
- [x] Produkt-URL-er lagt inn.
- [ ] Bekreft `use_case`-tekster.
- [x] URL til forhandlerfinner og målguide lagt inn.
- [x] Utkast til råd-tekster for «nær grensen» og advarsler for brede/smale hover (i `strings` i `widget.js`).
- [x] **UI-tekster godkjent** (24.09.26, `strings` i `widget.js`).
- [x] Slim min bredde for Active/Trekking/Ultra = Regular min − 10 + regel for smale hover (23.09.26).
- [x] Produktbilder i `/assets/images/` og `image_url` i Excel (Trailblazer beskåret uten prismerke, 29 kB).
- [x] Knappefarge = EF-blå fra eqfusion.com.
- [x] Koble GA4-events på widgeten (fase 5). Gjenstår: registrere custom dimensions i GA4 og teste i DebugView når widgeten er i Webflow (`docs/analytics.md`).
- [x] Bygg steg 1 i Claude Code etter byggeoppdraget `STEG1-BUILD-PROMPT.md` (i arkivmappen; fase 0–6 ferdig 23.09.26).
- [x] GitHub-organisasjon opprettet av Sven Erik.
- [x] Flytt kode ut av OneDrive + Excel til felles OneDrive-mappe (23.09.26, se «Plassering»).
- [ ] Slett/arkiver gammel prosjektmappe i OneDrive når Sven Erik har bekreftet at alt virker (inkl. den gamle kopien av Excel-filen, så ingen redigerer feil fil).
- [x] Offentlig GitHub-repo `EquineFusion/ef-size-guide` opprettet og pushet (24.09.26). Commits bruker anonym adresse `309724780+SvenErik1987@users.noreply.github.com` (satt i repoets git-config). jsDelivr serverer filene.
- [x] Første versjons-tag `v1.0.0` (24.09.26). Webflow-embed: `https://cdn.jsdelivr.net/gh/EquineFusion/ef-size-guide@v1.0.0/src/widget.js`
- [x] Kalkulatoren v1.0.0 er live på eqfusion.com i produktmalen (Code Embed rett i Main Wrapper), gammel kalkulator skjult – sett 29.09.26. (GA4-delen av Guide 2 er ikke bekreftet.)
  Utført av en kollega etter tre Word-guider (norsk, for ikke-tekniske) i den felles Excel-mappen: «Guide 1 – Webflow testadressen», «Guide 2 – Google Analytics», «Guide 3 – Publiser på eqfusion.com», pluss `Webflow-kode.txt` (embed-koden). **Oppdater guidene og `Webflow-kode.txt` hvis embed-kode, versjon eller fremgangsmåte endres.**
- [x] Size chart-tabell for produktsidene (`chart.js`, fase 0–3 ferdig 29.09.26).
- [x] v1.1.0 tagget og pushet (29.09.26), filene verifisert på jsDelivr. Delbar testside oppdatert.
      Word-guidene 1 og 3 + `Webflow-kode.txt` oppdatert til v1.1.0; ny «Guide 4 - Fjerne gammel size chart - Webflow.docx».
- [x] Webflow (kollega, Guide 4): produktsidene kjører v1.1.0 med ny tabell i Section Table10, gammel tabell borte –
      sett live 01.10.26. (Registrering av `source` i GA4 er ikke bekreftet.)
- [ ] «How to measure»-siden (`/how-to-measure-for-equine-fusion-jogging-shoes`, én Code Embed med håndskrevet HTML):
      bytt blokken `ef-size-section` («Compare Your Measurements») med kalkulator + tabell med modellknapper,
      og løft produktmalen. v1.2.0 tagget 01.10.26; **v1.2.1** (Length før Width) tagget og pushet 02.11.26.
      Status 02.11.26: siden er bygget om (flerspråklig); `ef-size-tools` ligger i sidens kode, men det ble lagt inn
      to ekstra Embeds med **produktsidekoden** (v1.1.0) → tabellen vises ikke. Produktmalen står på v1.1.0.
      Gjenstår: Webflow (kollega, «Guide 6» i den felles mappen – slett de to boksene, én script-boks med
      `picker: true, tips: false`, produktmalen → v1.2.1). Guide 5 er utdatert. `Webflow-kode.txt` har alle tre kodene.
      Kode i `docs/webflow-size-chart.md`. Ny versjon senere = bytt versjon **tre steder** (to i produktmalen + denne siden).
- [x] Jernsko-konverter fase 0–3 (18.12.26): regresjon 113 sko = 0 avvik; arkene shoe_* i Excel-masteren (README oppdatert);
      `shoe-chart.json`; `shoe-convert.js`; frittstående `converter.js` med demoside; tekster godkjent.
- [x] Jernsko-konverter v1.3.0 tagget og pushet (18.12.26), filene verifisert på jsDelivr, Embed-koden testet på en fremmed
      side (sidens stiler lekker ikke inn, lenker/bilder absolutte).
- [ ] Jernsko-konverter: legg Embed på testside/landingsside (`docs/webflow-shoe-converter.md`).
      **Kalkulatoren på eqfusion.com blir stående på v1.2.1** (vedtatt 18.12.26) til noe annet er bestemt.
- [ ] Jernsko: hvor skal landingssiden ligge (eqfusion.com-underside eller eget domene)? Eget domene trenger samme GA4-målings-ID.
- [ ] Jernsko: stikkprøver på hester med kjent skostørrelse (plan fase 4) → juster `shoe_settings` ved behov.
- [ ] Jernsko: inngang i kalkulatoren («I know my horseshoe size») – **utsatt** til konverteren er testet over tid.
- [ ] Jernsko: konkurrentenes hoof boots (`type = boot`) i samme konverter (plan fase 9).
- [ ] Slett den gamle tabellen og CMS-samlingen `#cms-product-size-guide` når Sven Erik sier fra.
- [ ] Steg 2: egen, trolig større toleranse for bildemålinger (fastsettes når metoden er valgt).
- [ ] Steg 2: velg metode for bildeanalyse.
