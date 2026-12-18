// converter.js
// Equine Fusion horseshoe converter: the customer picks the horseshoe the horse wears today
// (brand → shoe model → front/hind → size) and gets an Equine Fusion model and size.
//
// Stand-alone: it can be embedded on any page, also on another domain (e.g. a landing page).
// It does not use or change the calculator's UI (widget.js) – it only reuses the unchanged modules
// shoe-convert.js (→ engine.js), units.js, unit-pref.js, analytics.js and chart-format.js.
//
// Usage:
//   <div id="ef-shoe-converter"></div>
//   <script type="module">
//     import { mountConverter } from 'https://…/src/converter.js';
//     mountConverter(document.getElementById('ef-shoe-converter'));
//   </script>
// The converter also registers itself as window.EFSizeGuide.mountConverter(element, options).
//
// Options (all optional):
//   dataUrl       URL of size-chart.json  (default: ../data/size-chart.json next to this file = same version)
//   shoeDataUrl   URL of shoe-chart.json  (default: ../data/shoe-chart.json next to this file = same version)
//   data, shoeData  the data objects themselves (skip loading – used by the shareable test page)
//   imageBaseUrl  base URL for image_url (default: the folder above /data/)
//   loadCss       inject converter.css (default: true)
//   updateUrl     keep the chosen shoe in the address bar (?shoe=…&fresh=1) (default: true)
//   title, intro  override the heading and the intro text
//   types         brand types to offer (default: ['horseshoe']; 'boot' for competitors' boots later)
//   onResult      function(result) – called with the raw result (debug panel)
//   onAnalytics   function(name, params) – called with every analytics event (debug panel).
//                 Events go to GA4 via window.gtag automatically if the page has it (see analytics.js).
//
// Shareable link: ?shoe=<brand_id>|<model>|<position>|<size>&fresh=1
//   e.g. ?shoe=kerckhaert|DF|front|0&fresh=1   (fresh is left out when not ticked)
//   A link to a shoe that no longer exists shows a friendly message and resets the choices.
//
// Rules for this file:
//   - No dependencies. All customer-facing text is in `strings` below.
//   - All classes are prefixed `efcv-`; all CSS is scoped under `.efcv-root` (converter.css).
//   - All links are absolute (product_url, measure_guide_url, dealer_finder_url from the data; images
//     resolved against the data file's location), so the converter works on any domain.

import { listShoeBrands, listShoeModels, listShoePositions, listShoeSizes, shoeToHoof, recommendFromShoe } from './shoe-convert.js';
import { formatMeasurement } from './units.js';
import { UNITS, readStoredUnit, saveUnit, onUnitChange } from './unit-pref.js';
import { sendEvent } from './analytics.js';
import { isSamePath } from './chart-format.js';
import { shoeConvertKey, createOncePerKey, shoeConvertEvent } from './converter-analytics.js';

// ---------------------------------------------------------------------------
// Customer-facing text (English). Add other languages later by swapping this object.
// ---------------------------------------------------------------------------

export const strings = {
  // DRAFT – to be approved by Sven Erik. Can be overridden with the options `title` and `intro`.
  title: 'Switching from steel shoes?',
  intro: "Select the horseshoe your horse wears today and we'll suggest the Equine Fusion hoof boot and size.",

  brandLabel: 'Brand',
  modelLabel: 'Shoe model',
  positionLabel: 'Front or hind',
  sizeLabel: 'Size',
  choose: 'Select…',
  positions: { front: 'Front', hind: 'Hind', both: 'Front and hind' },
  freshLabel: 'The hoof was trimmed or rasped in the last few days',
  unitLegend: 'Unit',
  unitNames: { cm: 'cm', in: 'inches' },
  unitShort: { cm: 'cm', in: 'in' },
  loading: 'Loading…',
  loadError: 'The converter could not be loaded. Please try again later.',
  notFound: "We couldn't find that horseshoe. Please select it again.",

  // "Based on Kerckhaert DF, front, size 0 → estimated hoof 12.4 × 13.3 cm (length × width)"
  basedOn: ({ brand, model, position, size, length, width, unit, freshMm }) =>
    `Based on ${brand} ${model}, ${position}, size ${size} → estimated hoof ${length} × ${width} ${unit} (length × width)` +
    (freshMm ? `, including ${freshMm} mm for a freshly trimmed hoof.` : '.'),
  positionInSentence: { front: 'front', hind: 'hind', both: 'front and hind' },

  // The texts below are the same as in the calculator (widget.js, approved 24.09.26).
  resultOne: 'Recommended size',
  resultMany: (n) => `${n} models fit this hoof`,
  resultManyHint: 'Choose the model that best suits how the horse is used.',
  sizeName: (label, variant) => (variant === 'regular' ? `${label} Regular` : label),
  size: (name) => `Size ${name}`,
  useCaseLabel: 'Recommended for:',
  soldAs: { single: 'Sold individually', pair: 'Sold in pairs' },
  nearLimit: (size) => `Near the upper limit – consider size ${size} if the hoof is freshly trimmed.`,
  outsideChart: {
    wide: (model) =>
      `Your measurements are outside our size chart. Based on the width, we suggest the ${model}, ` +
      'which has the most adaptable upper. Please contact a dealer for advice before ordering.',
    narrow: (model) =>
      `The hoof is narrower than our size chart. Based on the length, the ${model} may work, ` +
      'as it has the most adaptable upper. Please contact a dealer for advice before ordering.',
  },
  viewProduct: 'View product',
  findDealer: 'Find a dealer',
  howToMeasure: 'How to measure',
  noMatch: 'We do not currently have any models that fit your size.',
  noMatchHelp: 'Please check how the hoof was measured, or contact a dealer for advice.',
};

let instanceCount = 0;

// sizeguide_shoe_convert is sent once per unique combination (shoe + freshly trimmed) per page view –
// shared by all converters on the page – so trying choices back and forth does not inflate the numbers.
const firstTimeOnThisPage = createOncePerKey();

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Mount the horseshoe converter into `element`.
 * @returns {Promise<{ select: Function } | null>} resolves when the data is loaded (null if it could not be loaded)
 */
export async function mountConverter(element, options = {}) {
  const id = `efcv-${++instanceCount}`;
  const sizeDataUrl = resolveUrl(options.dataUrl || '../data/size-chart.json', import.meta.url);
  const shoeDataUrl = resolveUrl(options.shoeDataUrl || '../data/shoe-chart.json', import.meta.url);
  const imageBaseUrl = resolveUrl(options.imageBaseUrl || '../', sizeDataUrl);
  const updateUrl = options.updateUrl !== false;
  const types = Array.isArray(options.types) ? options.types : ['horseshoe'];
  const onResult = typeof options.onResult === 'function' ? options.onResult : () => {};
  const track = (name, params) => sendEvent(name, params, options.onAnalytics);

  if (options.loadCss !== false) loadCss();

  // --- Build the form -------------------------------------------------------
  const root = el('div', { class: 'efcv-root' });
  const status = el('p', { class: 'efcv-status' }, strings.loading);
  const notice = el('p', { class: 'efcv-notice', role: 'status', hidden: true });

  const fields = {
    brand: makeSelect(id, 'brand', strings.brandLabel),
    model: makeSelect(id, 'model', strings.modelLabel),
    position: makeSelect(id, 'position', strings.positionLabel),
    size: makeSelect(id, 'size', strings.sizeLabel),
  };
  const fresh = el('input', { type: 'checkbox', id: `${id}-fresh`, class: 'efcv-checkbox' });
  const freshField = el('div', { class: 'efcv-check' }, [fresh, el('label', { for: `${id}-fresh` }, strings.freshLabel)]);

  const unitButtons = UNITS.map((u) =>
    el('button', { type: 'button', class: 'efcv-unit', 'data-unit': u }, strings.unitNames[u])
  );
  const unitGroup = el('div', { class: 'efcv-units', role: 'group', 'aria-label': strings.unitLegend }, unitButtons);

  const form = el('form', { class: 'efcv-form', novalidate: true }, [
    el('div', { class: 'efcv-fields' }, [fields.brand.wrapper, fields.model.wrapper, fields.position.wrapper, fields.size.wrapper]),
    freshField,
    unitGroup,
  ]);
  const results = el('div', { class: 'efcv-results', 'aria-live': 'polite' });

  root.append(
    el('h2', { class: 'efcv-title' }, options.title || strings.title),
    el('p', { class: 'efcv-intro' }, options.intro || strings.intro),
    notice,
    form,
    status,
    results
  );
  element.replaceChildren(root);

  // --- Load data --------------------------------------------------------------
  let sizeData;
  let shoeData;
  try {
    [sizeData, shoeData] = await Promise.all([
      options.data || fetchJson(sizeDataUrl),
      options.shoeData || fetchJson(shoeDataUrl),
    ]);
  } catch (err) {
    status.textContent = strings.loadError;
    status.classList.add('efcv-status-error');
    console.error('[EF shoe converter] Could not load data:', err);
    return null;
  }
  status.remove();

  // --- Choices ------------------------------------------------------------------
  let unit = readStoredUnit() || 'cm';

  function setOptions(field, items, { autoSelectSingle = false } = {}) {
    const select = field.select;
    select.replaceChildren(
      el('option', { value: '' }, strings.choose),
      ...items.map((item) => el('option', { value: item.value }, item.label))
    );
    select.disabled = items.length === 0;
    select.value = autoSelectSingle && items.length === 1 ? items[0].value : '';
  }

  // Fill the lists below `level` from the current choices. Earlier choices are kept.
  function refresh(level) {
    const brandId = fields.brand.select.value;
    if (level === 'brand') {
      setOptions(fields.model, brandId ? listShoeModels(shoeData, brandId).map((m) => ({ value: m, label: m })) : [], { autoSelectSingle: true });
      level = 'model';
    }
    const model = fields.model.select.value;
    if (level === 'model') {
      const positions = brandId && model ? listShoePositions(shoeData, brandId, model) : [];
      setOptions(fields.position, positions.map((p) => ({ value: p, label: strings.positions[p] })), { autoSelectSingle: true });
      // A model that only has "both" (same shoe front and hind): no need to ask.
      fields.position.wrapper.hidden = positions.length === 1 && positions[0] === 'both';
      level = 'position';
    }
    const position = fields.position.select.value;
    if (level === 'position') {
      const sizes = brandId && model && position ? listShoeSizes(shoeData, brandId, model, position) : [];
      setOptions(fields.size, sizes.map((s) => ({ value: s.sizeLabel, label: s.sizeLabel })));
    }
  }

  function selection() {
    return {
      brandId: fields.brand.select.value,
      model: fields.model.select.value,
      position: fields.position.select.value,
      sizeLabel: fields.size.select.value,
      freshlyTrimmed: fresh.checked,
    };
  }

  function resetChoices() {
    fields.brand.select.value = '';
    fresh.checked = false;
    refresh('brand');
  }

  setOptions(
    fields.brand,
    listShoeBrands(shoeData, types).map((b) => ({ value: b.brandId, label: b.name }))
  );
  refresh('brand');

  // --- Unit -----------------------------------------------------------------------
  function setUnit(newUnit) {
    unit = newUnit;
    for (const button of unitButtons) button.setAttribute('aria-pressed', String(button.dataset.unit === unit));
    if (lastResult) render(lastResult);
  }
  for (const button of unitButtons) {
    button.addEventListener('click', () => {
      if (button.dataset.unit === unit) return;
      setUnit(button.dataset.unit);
      saveUnit(unit, root); // remember it, and let a calculator on the same page follow
    });
  }
  onUnitChange(root, (newUnit) => {
    if (newUnit !== unit) setUnit(newUnit);
  });

  // --- Calculate ------------------------------------------------------------------
  let lastResult = null;

  // `trigger` = 'form' or 'shared_link' is tracked in analytics; null (restoring) is not.
  function calculate({ trigger = null } = {}) {
    const input = selection();
    const complete = input.brandId && input.model && input.position && input.sizeLabel;
    if (!complete) {
      lastResult = null;
      results.replaceChildren();
      if (updateUrl) writeUrlParams(null);
      return null;
    }
    const result = recommendFromShoe(input, shoeData, sizeData);
    lastResult = result;
    onResult(result);
    if (trigger && firstTimeOnThisPage(shoeConvertKey(input))) {
      track('sizeguide_shoe_convert', shoeConvertEvent(input, result));
    }
    render(result);
    if (updateUrl) writeUrlParams(input);
    return result;
  }

  fields.brand.select.addEventListener('change', () => { hideNotice(); refresh('brand'); calculate({ trigger: 'form' }); });
  fields.model.select.addEventListener('change', () => { hideNotice(); refresh('model'); calculate({ trigger: 'form' }); });
  fields.position.select.addEventListener('change', () => { hideNotice(); refresh('position'); calculate({ trigger: 'form' }); });
  fields.size.select.addEventListener('change', () => { hideNotice(); calculate({ trigger: 'form' }); });
  fresh.addEventListener('change', () => calculate({ trigger: 'form' }));
  form.addEventListener('submit', (event) => event.preventDefault());

  function hideNotice() {
    notice.hidden = true;
    notice.textContent = '';
  }

  // --- Results --------------------------------------------------------------------
  const measureUrl = sizeData.settings.measure_guide_url;
  const dealerUrl = sizeData.settings.dealer_finder_url;
  const onMeasurePage = isSamePath(measureUrl, window.location.pathname);

  function trackedLink(className, href, text, eventName, params) {
    const link = el('a', { class: `efcv-button ${className}`, href }, text);
    link.addEventListener('click', () => track(eventName, { source: 'converter', ...params }));
    return link;
  }

  function render(result) {
    const { shoe, estimatedHoof } = result;
    const summary = el(
      'p',
      { class: 'efcv-summary' },
      strings.basedOn({
        brand: shoe.brandName,
        model: shoe.model,
        position: strings.positionInSentence[shoe.position],
        size: shoe.sizeLabel,
        length: formatMeasurement(estimatedHoof.lengthMm, unit),
        width: formatMeasurement(estimatedHoof.widthMm, unit),
        unit: strings.unitShort[unit],
        freshMm: estimatedHoof.freshlyTrimmed ? shoeData.settings.shoe_fresh_trim_add_mm : 0,
      })
    );

    const disclaimer = el('div', { class: 'efcv-disclaimer', role: 'note' }, [
      el('p', {}, shoeData.settings.shoe_disclaimer),
      !onMeasurePage &&
        trackedLink('efcv-link', measureUrl, strings.howToMeasure, 'sizeguide_click_measure_guide', { context: 'disclaimer' }),
    ]);

    if (result.status !== 'ok') {
      results.replaceChildren(
        summary,
        el('div', { class: 'efcv-no-match' }, [
          el('p', { class: 'efcv-no-match-title' }, strings.noMatch),
          el('p', {}, strings.noMatchHelp),
          el('div', { class: 'efcv-actions' }, [
            !onMeasurePage &&
              trackedLink('efcv-button-secondary', measureUrl, strings.howToMeasure, 'sizeguide_click_measure_guide', { context: 'no_match' }),
            trackedLink('efcv-button-secondary', dealerUrl, strings.findDealer, 'sizeguide_click_dealer', {
              context: 'no_match', model: 'none', size: 'none',
            }),
          ]),
        ]),
        disclaimer
      );
      return;
    }

    const recs = result.recommendations;
    const nodes = [summary, el('h3', { class: 'efcv-results-title' }, recs.length > 1 ? strings.resultMany(recs.length) : strings.resultOne)];
    if (recs.length > 1) nodes.push(el('p', { class: 'efcv-results-hint' }, strings.resultManyHint));
    nodes.push(...recs.map(renderCard), disclaimer);
    results.replaceChildren(...nodes);
  }

  function renderCard(rec) {
    const model = sizeData.models.find((m) => m.model_id === rec.modelId);
    const body = [
      el('h4', { class: 'efcv-model' }, model.name),
      el('p', { class: 'efcv-size' }, strings.size(strings.sizeName(rec.sizeLabel, rec.variant))),
    ];
    if (rec.warning === 'outside_size_chart') {
      const text = strings.outsideChart[rec.outsideReason] || strings.outsideChart.wide;
      body.push(el('div', { class: 'efcv-warning', role: 'note' }, text(model.name)));
    }
    if (rec.alternative) {
      body.push(el('p', { class: 'efcv-alternative' }, strings.nearLimit(strings.sizeName(rec.alternative.sizeLabel, rec.alternative.variant))));
    }
    const clickParams = { model: rec.modelId, size: rec.sizeLabel, outside_chart: rec.outsideReason || 'no' };
    body.push(
      el('p', { class: 'efcv-use-case' }, [el('span', { class: 'efcv-strong' }, strings.useCaseLabel + ' '), model.use_case]),
      el('p', { class: 'efcv-sold-as' }, strings.soldAs[model.sold_as] || ''),
      el('div', { class: 'efcv-actions' }, [
        model.product_url && trackedLink('efcv-button-primary', model.product_url, strings.viewProduct, 'sizeguide_click_product', clickParams),
        trackedLink('efcv-button-secondary', dealerUrl, strings.findDealer, 'sizeguide_click_dealer', { context: 'result', ...clickParams }),
      ])
    );
    return el('article', { class: rec.warning ? 'efcv-card efcv-card-warning' : 'efcv-card' }, [
      renderImage(model),
      el('div', { class: 'efcv-card-body' }, body),
    ]);
  }

  // Product image, or a neutral placeholder if it is missing or fails to load.
  function renderImage(model) {
    const frame = el('div', { class: 'efcv-image' });
    const src = model.image_url && (resolveUrl(model.image_url, imageBaseUrl) || model.image_url);
    if (!src) {
      frame.append(placeholder());
      return frame;
    }
    const img = el('img', { src, alt: model.name, loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => img.replaceWith(placeholder()));
    frame.append(img);
    return frame;
  }

  // --- Programmatic selection (shared link, test page) ------------------------------
  // Returns true if the shoe exists. Otherwise shows the friendly message and resets the choices.
  function select(input, { trigger = null } = {}) {
    hideNotice();
    if (!shoeToHoof(input, shoeData).ok || !listShoeBrands(shoeData, types).some((b) => b.brandId === input.brandId)) {
      resetChoices();
      calculate();
      notice.textContent = strings.notFound;
      notice.hidden = false;
      return false;
    }
    fields.brand.select.value = input.brandId;
    refresh('brand');
    fields.model.select.value = input.model;
    refresh('model');
    fields.position.select.value = input.position;
    refresh('position');
    fields.size.select.value = String(input.sizeLabel);
    fresh.checked = Boolean(input.freshlyTrimmed);
    calculate({ trigger });
    return true;
  }

  setUnit(unit);

  // --- Shoe in the URL on page load (?shoe=…&fresh=1) -----------------------------------
  const fromUrl = readUrlParams();
  if (fromUrl) select(fromUrl, { trigger: 'shared_link' });

  return { select };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

// Resolve a (relative) URL against a base. Returns null instead of throwing
// when the base cannot be used (e.g. the converter is inlined in an about:srcdoc page).
function resolveUrl(url, base) {
  try {
    return new URL(url, base || undefined).href;
  } catch {
    return null;
  }
}

// Create an element: el('a', { href: '…', class: '…' }, ['text', childNode]).
// Text is always set as text (never HTML), so data can never inject markup.
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function makeSelect(id, name, labelText) {
  const selectId = `${id}-${name}`;
  const select = el('select', { id: selectId, name, class: 'efcv-select', disabled: true });
  const wrapper = el('div', { class: 'efcv-field' }, [el('label', { class: 'efcv-label', for: selectId }, labelText), select]);
  return { wrapper, select };
}

function placeholder() {
  // Simple neutral hoof-boot outline, no external file needed.
  const wrap = el('div', { class: 'efcv-placeholder', 'aria-hidden': 'true' });
  wrap.innerHTML =
    '<svg viewBox="0 0 64 64" width="48" height="48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">' +
    '<path d="M18 14h22l6 22 8 6v8H10v-8l4-6z"/><path d="M10 50h44"/></svg>';
  return wrap;
}

// --- URL parameters: ?shoe=<brand_id>|<model>|<position>|<size>&fresh=1 -------------------
function readUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const value = params.get('shoe');
  if (!value) return null;
  const [brandId = '', model = '', position = '', sizeLabel = ''] = value.split('|');
  return { brandId, model, position, sizeLabel, freshlyTrimmed: params.get('fresh') === '1' };
}

// Keep the chosen shoe in the address bar (null = remove), so the page can be reloaded or shared.
// Readable link: "|" and "/" are left as they are (?shoe=stcroix|Plain%20/%20Lite%20Plain|both|0);
// URLSearchParams reads it back either way.
function writeUrlParams(input) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('shoe');
    url.searchParams.delete('fresh');
    const others = url.searchParams.toString();
    let search = others;
    if (input) {
      const shoe = [input.brandId, input.model, input.position, input.sizeLabel]
        .map((part) => encodeURIComponent(part).replace(/%2F/gi, '/'))
        .join('|');
      search = [others, `shoe=${shoe}`, input.freshlyTrimmed ? 'fresh=1' : ''].filter(Boolean).join('&');
    }
    url.search = search ? `?${search}` : '';
    window.history.replaceState(window.history.state, '', url.href);
  } catch {
    /* ignore (e.g. sandboxed iframe) */
  }
}

// Inject converter.css once (next to this file), unless the page already has it.
function loadCss() {
  const href = resolveUrl('./converter.css', import.meta.url);
  if (!href || document.querySelector(`link[data-efcv-css], link[href="${href}"]`)) return;
  document.head.append(el('link', { rel: 'stylesheet', href, 'data-efcv-css': '' }));
}

// Make the converter available to classic (non-module) scripts, e.g. Webflow embeds.
if (typeof window !== 'undefined') {
  window.EFSizeGuide = Object.assign(window.EFSizeGuide || {}, { mountConverter });
}
