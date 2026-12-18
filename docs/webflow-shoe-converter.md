# Slik legges jernsko-konverteren inn på en side

For deg som skal legge konverteren inn på en egen side – en testside på eqfusion.com eller en
landingsside – også hvis du aldri har brukt Webflow Designer før. Regn med ca. 20 minutter, pluss testing.

> **Kort fortalt:** Konverteren er en egen boks som legges inn med **ett** Embed-element på en egen side.
> Kunden velger jernskoen hesten har i dag (produsent → modell → front/bak → størrelse) og får
> Equine Fusion-modell og størrelse. Test alltid på testadressen (`….webflow.io`) først.
>
> **Kalkulatoren og size chart-tabellen skal ikke endres.** Embed-kodene i produktmalen og på
> «How to measure»-siden står på sin nåværende versjon til vi bestemmer noe annet.
> En egen inngang i kalkulatoren («I know my horseshoe size») er utsatt til konverteren er testet over tid.

---

## Koden som skal limes inn

Kopier nøyaktig dette (alle linjene):

```html
<div id="ef-shoe-converter"></div>
<script type="module">
  import { mountConverter }
    from 'https://cdn.jsdelivr.net/gh/EquineFusion/ef-size-guide@v1.3.0/src/converter.js';
  mountConverter(document.getElementById('ef-shoe-converter'));
</script>
```

Hva koden gjør: den første linjen lager en tom boks. Scriptet henter konverteren fra GitHub
(via jsDelivr, låst til versjon `v1.3.0`), leser jernsko-målene (`shoe-chart.json`) og størrelsene
(`size-chart.json`) fra **samme versjon**, og fyller boksen. Det står ingen mål i Webflow – alt kommer
fra Excel-filen. Konverteren henter selv sin egen stil (`converter.css`) og bruker sidens font.

---

## A. På eqfusion.com (Webflow)

### 1. Lag en ny side
1. Logg inn på [webflow.com](https://webflow.com) og åpne prosjektet for eqfusion.com → **Open Designer**.
2. Klikk **Pages** (arket i venstre kant) → **+** (Create new page).
3. Gi siden et navn, f.eks. **Horseshoe converter**, og en adresse (slug), f.eks. `horseshoe-converter`.
   Mens den testes: **ikke** legg den inn i menyen.
4. Klikk **Create**.

### 2. Legg inn konverteren
1. Klikk på pluss-ikonet (+) øverst i venstre kant → **Layout** → dra inn en **Section**, og inni den en **Container**
   (da får konverteren samme bredde og marger som resten av nettsiden).
2. Pluss-ikonet → **Advanced** → dra **Code Embed** inn i containeren.
3. Lim inn koden over, nøyaktig slik den står. Klikk **Save & Close**.
4. I Designer ser du bare en grå boks – det er normalt. Konverteren vises først på den publiserte siden.

Vil du ha overskrift og tekst rundt, legg dem i vanlige Webflow-elementer over og under Embed-boksen.
Konverteren har sin egen overskrift («Switching from steel shoes?»).

### 3. Publiser til testadressen og test
1. **Publish** → huk av **kun** for adressen som slutter på **.webflow.io** → **Publish to selected domains**.
2. Åpne siden på testadressen og gå gjennom sjekklisten under, på PC, mobil og nettbrett.

### 4. Publiser på eqfusion.com (når dere er klare)
**Publish** → huk av for alle adressene → **Publish to selected domains**. Ta sjekklisten én gang til.
Legg siden i menyen eller lenk til den når dere vil at kundene skal finne den.

---

## B. På en annen nettside (landingsside på eget domene)

Konverteren virker på hvilken som helst nettside, ikke bare Webflow:
- Lim inn den samme koden der siden skal ha konverteren (i et «HTML»/«Embed»/«Custom code»-felt i
  sidebyggeren, eller rett i HTML-en).
- Alle lenker (produkt, forhandler, målguide) går til eqfusion.com og er fulle adresser.
- Bildene og dataene hentes fra jsDelivr. Siden trenger ingenting fra Webflow.
- **Google Analytics:** for at tallene skal havne sammen med eqfusion.com, må landingssiden ha GA4 med
  **samme målings-ID** som eqfusion.com. Se `docs/analytics.md`.

---

## Sjekkliste

Bruk lenkene under (bytt ut starten med adressen til siden). De velger skoen direkte, slik en delt lenke gjør.

| # | Lenke / gjør dette | Dette skal skje |
|---|---|---|
| 1 | Åpne siden uten noe bak adressen | «Switching from steel shoes?», fire nedtrekkslister. Bare «Brand» kan velges. |
| 2 | `…?shoe=mustad\|LiBero\|hind\|0` | «Based on Mustad LiBero, hind, size 0 → estimated hoof 12.6 × 12.7 cm». Trailblazer 13, Active 13, Trekking 13 med bilder. |
| 3 | `…?shoe=kerckhaert\|DF\|front\|0` | Ultra 14 med gul boks om at målene er utenfor størrelsestabellen. |
| 4 | `…?shoe=kerckhaert\|DF\|front\|6` | «We do not currently have any models that fit your size.» + How to measure og Find a dealer. |
| 5 | `…?shoe=acme\|Unknown\|front\|0` | «We couldn't find that horseshoe. Please select it again.» Valgene er tomme. |
| 6 | Velg St. Croix → Plain / Lite Plain | «Front or hind» forsvinner (skoen er lik foran og bak). Velg størrelse 0 → fire modeller. |
| 7 | Kryss av «The hoof was trimmed or rasped …» | Målene øker med 4 mm, teksten sier «including 4 mm for a freshly trimmed hoof». |
| 8 | Trykk **inches** | Det anslåtte hovmålet vises i tommer. |
| 9 | Under hvert resultat | Ansvarsfraskrivelsen («This is a guide only …») + lenken How to measure. |
| 10 | Klikk View product, Find a dealer, How to measure | Riktige sider på eqfusion.com åpnes. |
| 11 | Mobil og nettbrett | Ryddig, ingenting kuttet, ingen sidelengs rulling, knappene lette å treffe. |
| 12 | Resten av siden | Meny, font og andre deler ser ut som før. |

`|` i lenkene kan også skrives `%7C` – begge deler virker.

**Vises ingenting?** Sjekk at du ser på den publiserte siden (ikke Designer), at hele koden er limt inn,
og last siden på nytt. Høyreklikk → **Inspiser** → **Console** viser eventuelle feil – send en skjermdump til Sven Erik.

---

## Angre

- Slett Code Embed-boksen (marker den i **Navigator** → **Delete**), eller slett hele siden, og publiser.
- Feil i en ny versjon: bytt versjonsnummeret i koden tilbake til forrige og publiser. Gamle versjoner ligger alltid på jsDelivr.

## Ny versjon senere

Når Sven Erik sier at det finnes en ny versjon (f.eks. etter nye skomål i Excel), bytter du `@v1.3.0`
i koden til det nye nummeret. Skriv aldri `@main`.

**Obs om versjoner:** konverteren og kalkulatoren leser hver sin kopi av størrelsesdataene, fra den
versjonen de selv står på. Så lenge størrelsene i Excel er like, gir de samme svar. **Endres størrelsene
(arket `sizes`), bør konverteren og kalkulatoren flyttes til samme versjon samtidig**, ellers kan de gi
ulike svar for samme hov.

## For utviklere: innstillinger

`mountConverter(element, options)` – alle valgfrie:

| Option | Standard | Bruk |
|---|---|---|
| `title`, `intro` | «Switching from steel shoes?» / «Select the horseshoe …» | Egen overskrift og tekst |
| `types` | `['horseshoe']` | Hvilke typer produsenter som vises. `'boot'` når konkurrentenes hoof boots kommer |
| `updateUrl` | `true` | Den valgte skoen i adressen (`?shoe=…&fresh=1`), så lenken kan deles |
| `loadCss` | `true` | `false` hvis `converter.css` legges inn på annen måte |
| `dataUrl`, `shoeDataUrl` | `../data/size-chart.json`, `../data/shoe-chart.json` (samme versjon) | Andre datafiler |
| `imageBaseUrl` | mappen over `/data/` | Bilder fra et annet sted |
| `onResult`, `onAnalytics` | – | Feilsøking |

Delt lenke: `?shoe=<brand_id>|<model>|<position>|<size>&fresh=1` (f.eks. `?shoe=kerckhaert|DF|front|0&fresh=1`).
