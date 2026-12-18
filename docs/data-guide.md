# Slik vedlikeholder du størrelsestabellen

For deg som skal endre mål, legge til en størrelse eller en ny modell.
Du trenger ikke kunne programmering for å redigere – bare for å publisere (se steg 3).

> **Hvor ligger filen?** I den felles mappen på SharePoint/OneDrive:
> *Hovedmappe - Dokumenter › Sales & Marketing › Markedsføring › Markedsføring admin › Nettsiden › Size chart master chart* → `size-chart.xlsx`
>
> Alle med tilgang kan åpne og redigere den direkte i Excel (PC eller nettleser).
> Det finnes ingen annen kopi du skal redigere.

---

## Kort fortalt

```
1. Rediger Excel  →  2. Kjør npm run build-data  →  3. Test  →  4. Publiser ny versjon
   (hvem som helst)     (sjekker at alt er gyldig)     (testsiden)   (Sven Erik / Claude)
```

**Nettsiden endres ikke automatisk når Excel endres.** Det er med vilje: byggescriptet
sjekker dataene først, så en skrivefeil aldri når kunden.

---

## Slik endrer du mål (hele rutinen)

Kalkulatoren **og** size chart-tabellen på produktsidene bruker de samme målene. Én endring i Excel
oppdaterer begge. Det står ingen mål i Webflow eller i koden.

| # | Hva | Hvem | Hvordan |
|---|---|---|---|
| 1 | **Endre Excel** | Den som har målene | Åpne `size-chart.xlsx`, endre tallene i arket `sizes`, skriv kilde i `source`, og sett `data_version` i `settings` til dagens dato. Vent på grønn hake i OneDrive. |
| 2 | **Bygg** | Sven Erik / Claude | `npm run build-data`. Står det `FEIL`, rett i Excel og kjør igjen (se steg 2 under). |
| 3 | **Test** | Sven Erik / Claude | `npm test` skal være grønn. Åpne testsiden (`npm run dev`) og sjekk tabellen og noen mål i kalkulatoren. |
| 4 | **Ny versjon** | Sven Erik / Claude | Commit, ny versjons-tag (f.eks. `v1.2.2`) og push til GitHub. Sjekk at filen finnes på jsDelivr. |
| 5 | **Bytt versjon i Webflow** | Den som har Webflow | Bytt f.eks. `@v1.2.1` til `@v1.2.2` i **alle tre** Embed-kodene (kalkulatoren og tabellen i produktmalen, og koden på «How to measure»-siden). Publiser på testadressen, sjekk, så eqfusion.com. |

**Angre:** bytt tilbake til forrige versjon i Webflow og publiser. Detaljer: `docs/webflow-embed.md`
og `docs/webflow-size-chart.md`.

Be gjerne Claude om å gjøre steg 2–4: «Jeg har endret mål i Excel, lag ny versjon.»

---

## 1. Rediger Excel-filen

Åpne `size-chart.xlsx` i Excel (PC eller nettleser). **Rediger kun arkene `models`, `sizes` og `settings`**
(kalkulatoren og size chart-tabellen) og **`shoe_brands`, `shoe_sizes` og `shoe_settings`** (jernsko-konverteren,
se «Jernsko-konverteren» under). Ikke endre kolonnenavnene i rad 1.

### Regler for tallene
- **Alle mål i hele millimeter.** 12,5 cm skrives `125`. Ingen desimaler.
- **Alle størrelser må ha både min og maks** for lengde og bredde.
- **Slim og Regular i samme størrelse har samme lengde**, men bredden må ikke overlappe.
  Regular min = Slim maks + 1. Eksempel: Slim 101–110, Regular 111–120.
- **Slim min = Regular min − 10** (vedtatt 23.09.26). Eksempel: Regular 111–120 → Slim 101–110.
- **Størrelsene følger hverandre med 1 mm steg i lengde.** Eksempel: str 12 = 116–125, str 13 = 126–135.
- **`active`** = `TRUE` eller `FALSE`. `FALSE` skjuler raden uten å slette den – nyttig for utgåtte størrelser.
- **`source`**: skriv hvor tallet kommer fra (katalog og side, eller «Navn dato»). Da vet neste person hvorfor.

### Arkene

**`models`** – én rad per modell

| Kolonne | Eksempel | Forklaring |
|---|---|---|
| `model_id` | `active` | Kort ID, små bokstaver, ingen mellomrom. Brukes også som bildefilnavn. Endres aldri etter lansering (brukes i Google Analytics). |
| `name` | `Active` | Navnet kunden ser |
| `use_case` | `Transition • Trail riding` | «Recommended for»-teksten |
| `sold_as` | `pair` | `single` eller `pair` |
| `product_url` | `https://www.eqfusion.com/products/…` | Produktsiden |
| `image_url` | `assets/images/active.jpg` | Produktbilde (se «Ny modell») |
| `active` | `TRUE` | Vises i kalkulatoren? |
| `sort_order` | `2` | Rekkefølge i resultatet |

**`sizes`** – én rad per størrelse og variant (`model_id`, `size_label`, `size`, `variant`, `length_min_mm`, `length_max_mm`, `width_min_mm`, `width_max_mm`, `active`, `source`)

- `size_label`: det kunden ser, f.eks. `12 Slim` eller `12` (Regular).
- `size`: bare tallet, f.eks. `12` eller `14.5`. Slim og Regular i samme størrelse har samme `size`.
- `variant`: `slim` eller `regular`.

**`settings`** – regler for anbefalingene (endres sjelden, snakk med Sven Erik først)

| Nøkkel | Verdi i dag | Betyr |
|---|---|---|
| `tolerance_mm` | 2 | Innenfor 2 mm fra maks → vis størrelsen over som alternativ |
| `wide_hoof_model` | ultra | Modell som foreslås for hover bredere enn tabellen |
| `wide_hoof_max_extra_length_mm` | 10 | …men bare hvis den blir maks 10 mm lengre enn hoven |
| `narrow_hoof_model` | ultra | Modell som foreslås for hover smalere enn tabellen |
| `narrow_hoof_max_below_mm` | 20 | …men bare hvis hoven er maks 20 mm smalere enn Slim min |
| `fresh_trim_add_mm` | 4 | Katalogens råd for nylig raspet hov (til informasjon). Skal normalt være lik `shoe_fresh_trim_add_mm` i `shoe_settings` – endres den ene, endre begge. |
| `measure_guide_url` | eqfusion.com/how-to-measure… | Lenke «How to measure» |
| `dealer_finder_url` | eqfusion.com/dealers | Lenke «Find a dealer» |
| `data_version` | 2026-09-23 | **Oppdater til dagens dato når du endrer data** |

**`avvik`** – noter spørsmål/uenigheter i kildedata her. Leses ikke av kalkulatoren.

### Ny modell
1. Legg til en rad i `models` med ny `model_id`.
2. Legg til alle størrelser i `sizes` med samme `model_id`.
3. Produktbilde: kjør `npm run fetch-images` (henter bildet fra produktsiden), eller legg et bilde
   i `assets/images/` med navnet `<model_id>.jpg`. Skriv stien i `image_url`. Hold bildet under ca. 300 kB.
4. Sett `active` = `TRUE`.

### Jernsko-konverteren (arkene `shoe_brands`, `shoe_sizes`, `shoe_settings`)

Konverteren lar kunden velge jernskoen hesten har i dag (produsent → skomodell → front/bak → størrelse)
og anbefaler en Equine Fusion-modell og størrelse. Skoens mål regnes om til et anslått hovmål, og deretter
brukes **samme anbefalingsmotor og samme størrelser som kalkulatoren** (arkene over). Konverteren og
kalkulatoren gir derfor alltid samme svar for samme hov.

Disse tre arkene påvirker **ikke** kalkulatoren. De bygges til en egen fil, `data/shoe-chart.json`.

**`shoe_brands`** – én rad per produsent

| Kolonne | Eksempel | Forklaring |
|---|---|---|
| `brand_id` | `kerckhaert` | Kort ID, små bokstaver, ingen mellomrom. Endres aldri etter lansering (brukes i Google Analytics). |
| `name` | `Kerckhaert` | Navnet kunden ser |
| `type` | `horseshoe` | `horseshoe` (jernsko) eller `boot` (konkurrentenes hoof boots – senere) |
| `group`, `market` | `Mustad-gruppen`, `USA` | Til informasjon |
| `website` | `https://kerckhaert.com` | Produsentens nettside |
| `active` | `TRUE` | Vises i konverteren? |

**`shoe_sizes`** – én rad per produsent / skomodell / front-bak / størrelse

| Kolonne | Eksempel | Forklaring |
|---|---|---|
| `brand_id` | `kerckhaert` | Må finnes i `shoe_brands` |
| `model` | `DF` | Skomodellen, slik kunden kjenner den |
| `position` | `front` | `front`, `hind` (bak) eller `both` (samme sko foran og bak) |
| `size_label` | `2x0` | Størrelsen slik produsenten skriver den. Skriv den som tekst. |
| `sort` | `-2` | Rekkefølge i listen (minst først). F.eks. 4x0 = −4, 3x0 = −3, 2x0 = −2, 0 = 0, 1 = 1 … |
| `width_mm` | `127` | **Skoens** bredde i hele mm (bredeste punkt) |
| `length_mm` | `121` | **Skoens** lengde i hele mm (fra tå til hælender) |
| `source_type` | `Forhandler (…)` | Hva slags kilde: katalog, produsent, forhandler … |
| `source_url` | `https://…` | **Påkrevd.** Lenke til kilden. Ingen mål uten kilde. |
| `date_collected` | `15.12.2026` | Når målene ble hentet |
| `active` | `TRUE` | Vises i konverteren? |
| `note` | | Interne merknader. Kommer **ikke** med på nettsiden. |
| `unit_source`, `width_src`, `length_src` | `in`, `5`, `4.75` | Tallene slik kilden oppgir dem (f.eks. tommer). Til sporing – byggingen leser dem ikke. |

Mål skrives alltid som **skoens** mål i mm. Omregningen til hovmål skjer automatisk (se under).

#### Slik legger du til en ny produsent eller skomodell
1. **Finn publiserte mål** (lengde og bredde) fra produsentens katalog eller en forhandler. Ingen kilde = ingen rad.
2. **Ny produsent:** legg til en rad i `shoe_brands` med ny `brand_id`, `type` = `horseshoe` og `active` = `TRUE`.
3. **Én rad per størrelse** i `shoe_sizes`, med samme `brand_id`. Har modellen ulike mål foran og bak,
   lag egne rader med `position` = `front` og `hind`. Er skoen lik foran og bak, bruk `both`.
4. Regn tommer om til mm (tommer × 25,4, rundet til nærmeste hele mm) og skriv dem i `width_mm` og `length_mm`.
   Skriv gjerne kildens egne tall i `unit_source`, `width_src` og `length_src`.
5. Gi hver størrelse et `sort`-tall, så de kommer i riktig rekkefølge (minst først).
6. Fyll ut `source_type`, `source_url` og `date_collected`. Sett `active` = `TRUE`.
7. Kjør byggingen (steg 2) og les advarslene. Byggingen advarer hvis en størrelse er **mindre**
   (i lengde eller bredde) enn størrelsen før, eller **like stor** i begge mål. Sjekk da mål og `sort`.

Å skjule en produsent eller størrelse uten å slette den: sett `active` = `FALSE`.

#### Slik justerer du omregningsregelen (`shoe_settings`)
Skoen er litt større enn hoven, så skomålet justeres før det sendes til anbefalingsmotoren:

- **Hovbredde** = skoens bredde + `shoe_width_offset_mm`
- **Hovlengde** = skoens lengde + `shoe_length_offset_front_mm` (framsko) / `shoe_length_offset_hind_mm` (baksko) /
  `shoe_length_offset_both_mm` (sko som brukes både foran og bak)
- Krysser kunden av for **nylig raspet hov**, legges `shoe_fresh_trim_add_mm` til på **både** lengde og bredde.

| Nøkkel | Verdi i dag | Betyr |
|---|---|---|
| `shoe_width_offset_mm` | 0 | Hovbredde = skobredde |
| `shoe_length_offset_front_mm` | −3 | Framsko: hoven er 3 mm kortere enn skoen |
| `shoe_length_offset_hind_mm` | −5 | Baksko: hoven er 5 mm kortere enn skoen |
| `shoe_length_offset_both_mm` | −4 | «Begge»-sko: midt imellom |
| `shoe_fresh_trim_add_mm` | 4 | Påslag ved nylig raspet hov |
| `shoe_disclaimer` | «This is a guide only …» | Ansvarsfraskrivelsen under resultatet (engelsk, ordrett) |

- Tallene er hele millimeter. **Minus betyr kortere.** Alle verdiene kan endres i Excel uten kodeendring.
- **`shoe_fresh_trim_add_mm` skal normalt være lik `fresh_trim_add_mm` i arket `settings`** (kalkulatorens råd om
  nylig raspet hov). Endrer du den ene, endre den andre også, så kalkulator og konverter gir samme råd.
- Regelen ble vedtatt 18.12.2026 (regel v1). Endringer bør bygge på erfaring (tilbakemeldinger om feil størrelse)
  og avtales med Sven Erik. Snakk med Claude før du endrer: en liten endring kan flytte mange sko til en annen
  størrelse, og testene må da oppdateres.

---

## 2. Kjør byggescriptet

Åpne terminal i prosjektmappen (`C:\Prosjekter\ef-size-guide`) og kjør:

```
npm run build-data
```

Scriptet leser Excel-filen direkte fra den felles OneDrive-mappen (stien står i `local.config.json`).
Første linje viser hvilken fil som leses: `Leser: C:\Eqfu\Equine Fusion AS\…\size-chart.xlsx`.

- Vent til OneDrive har synkronisert siste endring (grønn hake på filen) før du kjører.
- Står det «Fant ikke Excel-filen»: sjekk at mappen er synkronisert på denne PC-en, og at stien i
  `local.config.json` er riktig (mal: `local.config.example.json`).

### Når det går bra
```
OK: data/size-chart.json skrevet (dataversjon 2026-09-23).
4 modeller, 72 størrelser: …
0 advarsel(er).

OK: data/shoe-chart.json skrevet.
4 produsenter, 113 skostørrelser: …
0 advarsel(er).
```

### Når det er feil
Scriptet forteller nøyaktig hvor, og **filen med feil blir ikke endret** før feilen er rettet:
```
FEIL: Ark «sizes», rad 23: «width_min_mm» mangler.
FEIL: Ark «sizes», rad 30 og 31: «active 12 Slim» og «active 12» overlapper i bredde. …
Størrelsestabellen: 2 feil. size-chart.json er IKKE oppdatert.
```
Rett i Excel, lagre, kjør på nytt.

De to filene bygges hver for seg: en feil i jernsko-arkene stopper bare `shoe-chart.json`
(«Jernsko: … feil. shoe-chart.json er IKKE oppdatert.»), og en feil i størrelsesarkene stopper bare
`size-chart.json`. Kommandoen melder likevel feil til feilene er rettet.

### Advarsler
`ADVARSEL: …` stopper ikke byggingen, men les dem – f.eks. hull i lengde mellom to størrelser
betyr at noen hover får «ingen treff».

---

## 3. Test

```
npm test          # alle automatiske tester skal være grønne
npm run dev       # åpne http://localhost:5173/demo/ og prøv noen mål
```

Noen tester sjekker konkrete anbefalinger med dagens tall. Endrer du mål med vilje, kan en test
feile fordi forventningen er utdatert – be Claude oppdatere testen (og se at den nye
anbefalingen faktisk er riktig).

Oppdatere den delbare testsiden for kollegaer: `npm run build-share` og be Claude publisere på nytt.

---

## 4. Publiser

Når dataene er testet, publiseres en ny versjon til nettsiden (commit, versjons-tag på GitHub
og oppdatering i Webflow). Se «Slik endrer du mål» øverst, `docs/webflow-embed.md` (kalkulatoren)
og `docs/webflow-size-chart.md` (tabellen på produktsidene). Dette gjør Sven Erik sammen med Claude.

Endrer du bare jernsko-arkene (`shoe_*`), er det bare jernsko-konverteren som trenger ny versjon –
se `docs/webflow-shoe-converter.md`. Endrer du størrelsene (`sizes`), bør kalkulatoren og konverteren
flyttes til samme nye versjon samtidig, så de gir samme svar.
