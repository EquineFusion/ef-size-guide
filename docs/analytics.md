# Google Analytics (GA4) – size guide

Kalkulatoren (`widget.js`), size chart-tabellen på produktsidene (`chart.js`) og jernsko-konverteren
(`converter.js`) sender hendelser til GA4 **automatisk** når de ligger på en side som har GA4 (`gtag`),
slik eqfusion.com har. De har ingen egen GA-kode eller målings-ID. Ligger konverteren på en landingsside
på et annet domene, må den siden ha samme GA4-eiendom (målings-ID) for at tallene havner samme sted.
Uten GA4 på siden sendes ingenting, og alt virker som vanlig (testsiden viser hendelsene i Debug-panelet i stedet).

Ingen personopplysninger sendes. Mål sendes avrundet til hele millimeter.

## Hendelser

| Hendelse | Når | Parametere |
|---|---|---|
| `sizeguide_calculate` | Kunden trykker «Find my size», eller åpner en delt lenke | `result_type`, `unit`, `model_count`, `trigger`, `length_mm`, `width_mm`, `error` (kun ved ugyldig input) |
| `sizeguide_result` | Én per anbefalt modell | `model`, `size`, `variant`, `alternative_size`, `outside_chart`, `position`, `result_count` |
| `sizeguide_click_product` | «View product» | `model`, `size`, `outside_chart` |
| `sizeguide_click_dealer` | «Find a dealer» | `source`, `context` (`result` / `no_match`), `model`, `size`, `outside_chart` |
| `sizeguide_click_measure_guide` | «How to measure» / «Full measuring guide» | `source`, `context` (`form` / `no_match`) |
| `sizeguide_share` | «Copy link» | `method` (`clipboard` / `manual`) |
| `sizeguide_open_shared` | Siden åpnes fra en delt lenke (`&src=share`) | `unit` |
| `sizeguide_chart_unit` | Kunden bytter cm/inches **i size chart-tabellen** | `model`, `unit` |
| `sizeguide_chart_model` | Kunden velger en annen modell med modellknappene (kun på «How to measure»-siden, fra v1.2.0) | `model` |

Fra size chart-tabellen sendes `sizeguide_click_dealer` og `sizeguide_click_measure_guide` med
`source: 'chart'` og `model` (modellen på produktsiden). Tabellen har ikke `context`, `size` eller `outside_chart`.

### Verdier
- `source`: `calculator` (kalkulatoren) · `chart` (size chart-tabellen) · `converter` (jernsko-konverteren). Fra v1.1.0.
  Klikk fra før v1.1.0 har ingen `source` – de kom alle fra kalkulatoren.
- `result_type`: `match` · `between` (mellom to størrelser) · `outside_wide` · `outside_narrow` · `no_match` · `invalid_input`
- `trigger`: `form` (kunden trykket) · `shared_link` (åpnet delt lenke)
- `outside_chart`: `no` · `wide` · `narrow`
- `alternative_size`: størrelsen i «Near the upper limit»-rådet, eller `none`
- `unit`: `cm` · `in`

`sizeguide_chart_model` viser hvilke size charts kundene ser på. Modellen som vises først (Trailblazer)
telles ikke – bare aktive valg. `model` er allerede registrert som custom dimension, så ingen nytt oppsett trengs.

### Jernsko-konverteren (`converter.js`)

| Hendelse | Når | Parametere |
|---|---|---|
| `sizeguide_shoe_convert` | Kunden har valgt en komplett sko (produsent, modell, front/bak, størrelse), endrer avkrysningen «nylig raspet», eller åpner en delt lenke. **Sendes bare én gang per unik kombinasjon (sko + nylig raspet) per sidevisning.** | `brand`, `model`, `position`, `size`, `fresh_trim` (`yes`/`no`), `result_type`, `source: 'converter'` |
| `sizeguide_click_product` | «View product» i konverteren | `source: 'converter'`, `model`, `size`, `outside_chart` |
| `sizeguide_click_dealer` | «Find a dealer» i konverteren | `source: 'converter'`, `context` (`result` / `no_match`), `model`, `size`, `outside_chart` |
| `sizeguide_click_measure_guide` | «How to measure» i konverteren | `source: 'converter'`, `context` (`disclaimer` / `no_match`) |

- `brand` er `brand_id` fra Excel (f.eks. `kerckhaert`), `model` er skomodellen (f.eks. `DF`), `position` er `front`/`hind`/`both`.
- `result_type` har samme verdier som i kalkulatoren (`match`, `outside_wide`, `no_match` …).
- **Én gang per kombinasjon:** prøver kunden størrelse 0 → 1 → 0, sendes 2 hendelser (0 og 1), ikke 3.
  Krysser kunden av for «nylig raspet», er det en ny kombinasjon og sendes én gang til. Ny sidevisning
  (last siden på nytt, ny side) teller på nytt. Slik blir ikke tallene blåst opp når kunden prøver seg frem.
  Tallet betyr altså «antall ulike sko kunden har sett på» per besøk på siden. Logikken ligger i
  `src/converter-analytics.js` (testet i `tests/converter-analytics.test.js`).
- En delt lenke til en sko som ikke finnes lenger, gir ingen hendelse (kunden ser bare en melding).
- Bytte cm/inches i konverteren telles ikke.
- **Obs:** `model` i `sizeguide_shoe_convert` er **jernskoens** modell, mens `model` i klikk-hendelsene er
  **Equine Fusion-modellen**. Filtrer på `source = converter` og hendelsesnavn når du ser på tallene.
- Registrer gjerne `brand`, `position`, `fresh_trim` som custom dimensions (Event) på samme måte som `source`
  (se under), hvis dere vil se hvilke jernsko kundene kommer fra.

### Hva telles ikke
- Omregning ved bytte cm ↔ inches i kalkulatoren.
- At tabellen følger med når kunden bytter enhet i kalkulatoren (bare bytte *i tabellen* telles).
- Oppdatering av siden / tilbake-knappen (målene ligger i adressen, men det er ikke en ny beregning).

## Oppsett i GA4 (én gang, ca. 5 minutter)

Hendelsene telles i GA4 uten oppsett. For å se **parameterne** (modell, størrelse, resultattype …)
i vanlige rapporter må de registreres som *custom dimensions*:

1. GA4 → **Admin** (tannhjul) → **Data display** → **Custom definitions** → **Create custom dimension**.
2. Lag én per rad under. *Scope* = **Event**. *Event parameter* = nøyaktig navnet i venstre kolonne.

| Event parameter | Dimension name (forslag) |
|---|---|
| `result_type` | Size guide – result type |
| `model` | Size guide – model |
| `size` | Size guide – size |
| `variant` | Size guide – variant |
| `alternative_size` | Size guide – alternative size |
| `outside_chart` | Size guide – outside chart |
| `trigger` | Size guide – trigger |
| `context` | Size guide – context |
| `unit` | Size guide – unit |
| `source` | Size guide – source (ny i v1.1.0, se under) |

`length_mm` og `width_mm` kan registreres som **custom metrics** (Unit: Standard) hvis dere vil
se gjennomsnittsmål; ellers er de synlige i Explorations/BigQuery.

3. Marker gjerne `sizeguide_click_product` og `sizeguide_click_dealer` som **Key events**
   (Admin → Data display → Events) – det er konverteringene fra size guiden.

### Registrere `source` (ny i v1.1.0) – steg for steg

`source` forteller om klikket på «Find a dealer» eller målguiden kom fra **kalkulatoren**
(`calculator`) eller fra **size chart-tabellen** (`chart`). Uten dette kan du ikke skille dem i rapportene.
Gjøres én gang, helst samme dag som v1.1.0 publiseres (GA4 viser ikke data bakover i tid for nye dimensjoner).

1. Gå til [analytics.google.com](https://analytics.google.com) og velg eiendommen (property) for eqfusion.com.
2. Klikk **Admin** (tannhjulet nederst til venstre).
3. Under *Data display*: klikk **Custom definitions**.
4. Fanen **Custom dimensions** → blå knapp **Create custom dimension**.
5. Fyll ut:
   - **Dimension name:** `Size guide – source`
   - **Scope:** `Event`
   - **Description:** `Calculator or size chart table`
   - **Event parameter:** `source` (skriv nøyaktig slik, små bokstaver)
6. Klikk **Save**.
7. Vent 24–48 timer. Deretter kan du velge «Size guide – source» som dimensjon i rapporter og Explorations,
   f.eks. hendelsen `sizeguide_click_dealer` fordelt på `calculator` og `chart`.

Står `model` og `unit` ikke allerede i listen over custom dimensions, lag dem også (samme fremgangsmåte) –
de brukes av `sizeguide_chart_unit`.

## Teste at det virker (når widgeten ligger i Webflow)
1. Installer Chrome-utvidelsen **Google Analytics Debugger**, slå den på og åpne siden med widgeten.
2. GA4 → **Admin** → **DebugView**.
3. Beregn en størrelse og klikk «View product» – hendelsene skal dukke opp i DebugView innen noen sekunder.
4. På en produktside: bytt cm/inches i size chart-tabellen (`sizeguide_chart_unit`) og klikk
   «Find a dealer» under tabellen – `sizeguide_click_dealer` skal ha `source` = `chart`.

Nye custom dimensions vises i rapporter først etter 24–48 timer.
