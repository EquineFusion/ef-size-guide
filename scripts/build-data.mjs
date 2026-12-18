// build-data.mjs
// Converts the master size chart (Excel) into data/size-chart.json (calculator + size chart table)
// and data/shoe-chart.json (horseshoe converter). The two are built and validated separately.
//
// Where is the Excel file? (first match wins)
//   1. Environment variable SIZE_CHART_XLSX
//   2. "excelPath" in local.config.json in the project folder (not in git – each PC has
//      its own path to the shared OneDrive folder; see local.config.example.json)
//   3. data/size-chart.xlsx in the project folder
//
// - Reads the sheets `models`, `sizes` and `settings` → size-chart.json,
//   and `shoe_brands`, `shoe_sizes` and `shoe_settings` → shoe-chart.json.
//   `README` and `avvik` are ignored.
// - Validates everything. Any ERROR stops the build and no JSON is written,
//   so invalid data can never reach the customer.
// - WARNINGS are printed, but the build continues.
// - Only rows with active = TRUE end up in the JSON.
//
// Messages are in Norwegian because they are read by the person editing the Excel file.
//
// Usage: npm run build-data
//
// The validation logic is exported as `buildData(workbook)` and `buildShoeData(workbook)` so it
// can be tested with small in-memory workbooks (see tests/build-data.test.js, tests/build-shoe-data.test.js).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

// Sanity limits for all millimetre values (a hoof outside this range is not realistic).
export const MM_MIN = 40;
export const MM_MAX = 250;

const MODEL_COLUMNS = ['model_id', 'name', 'use_case', 'sold_as', 'product_url', 'image_url', 'active', 'sort_order', 'source'];
const SIZE_COLUMNS = ['model_id', 'size_label', 'size', 'variant', 'length_min_mm', 'length_max_mm', 'width_min_mm', 'width_max_mm', 'active', 'source'];
const SETTINGS_COLUMNS = ['key', 'value'];
const REQUIRED_SETTINGS = [
  'tolerance_mm', 'wide_hoof_model', 'wide_hoof_max_extra_length_mm',
  'narrow_hoof_model', 'narrow_hoof_max_below_mm',
  'fresh_trim_add_mm', 'measure_guide_url', 'dealer_finder_url', 'data_version',
];
// Settings that must be a whole number of millimetres between 0 and 50.
const MM_SETTINGS = ['tolerance_mm', 'wide_hoof_max_extra_length_mm', 'narrow_hoof_max_below_mm', 'fresh_trim_add_mm'];
// Settings that must name an active model.
const MODEL_SETTINGS = ['wide_hoof_model', 'narrow_hoof_model'];

// ---------------------------------------------------------------------------
// Helpers for reading cells
// ---------------------------------------------------------------------------

// Normalise a cell value: trim strings, turn empty strings into null.
function clean(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value;
}

// Read a sheet as a list of { row, values } where `row` is the Excel row number
// (so error messages can point to the exact row) and `values` is keyed by column name.
function readSheet(workbook, sheetName, requiredColumns, errors) {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    errors.push(`Arket «${sheetName}» mangler i Excel-filen.`);
    return [];
  }

  const header = (XLSX.utils.sheet_to_json(sheet, { header: 1 })[0] || []).map((h) => clean(h));
  for (const column of requiredColumns) {
    if (!header.includes(column)) {
      errors.push(`Ark «${sheetName}»: kolonnen «${column}» mangler i rad 1.`);
    }
  }

  // sheet_to_json skips blank rows; __rowNum__ (0-based) keeps the real Excel row number.
  return XLSX.utils.sheet_to_json(sheet, { defval: null }).map((raw) => {
    const values = {};
    for (const [key, value] of Object.entries(raw)) values[clean(key)] = clean(value);
    return { row: raw.__rowNum__ + 1, values };
  });
}

// Parse TRUE/FALSE (Excel boolean or text). Returns null if not a valid boolean.
function parseBoolean(value) {
  if (value === true || value === false) return value;
  if (typeof value === 'string') {
    const upper = value.toUpperCase();
    if (upper === 'TRUE') return true;
    if (upper === 'FALSE') return false;
  }
  return null;
}

// Validate a whole-millimetre field. Returns the number, or null (and records an error).
// min/max default to the hoof limits; the shoe sheets use their own limits.
function parseMm(value, where, column, errors, { required = true, min = MM_MIN, max = MM_MAX } = {}) {
  if (value === null) {
    if (required) errors.push(`${where}: «${column}» mangler.`);
    return null;
  }
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(number)) {
    errors.push(`${where}: «${column}» må være et helt antall millimeter (fant «${value}»).`);
    return null;
  }
  if (number < min || number > max) {
    errors.push(`${where}: «${column}» = ${number} mm er utenfor realistiske verdier (${min}–${max} mm).`);
    return null;
  }
  return number;
}

// ---------------------------------------------------------------------------
// Sheet parsers
// ---------------------------------------------------------------------------

function parseModels(rows, errors, warnings) {
  const models = [];
  const seen = new Set();

  for (const { row, values: v } of rows) {
    const where = `Ark «models», rad ${row}`;
    const before = errors.length;

    for (const column of ['model_id', 'name', 'use_case', 'sold_as', 'active', 'sort_order']) {
      if (v[column] === null || v[column] === undefined) errors.push(`${where}: «${column}» mangler.`);
    }

    const id = v.model_id === null ? null : String(v.model_id);
    if (id !== null) {
      if (seen.has(id)) errors.push(`${where}: model_id «${id}» finnes flere ganger.`);
      seen.add(id);
    }

    if (v.sold_as !== null && v.sold_as !== 'single' && v.sold_as !== 'pair') {
      errors.push(`${where}: «sold_as» må være «single» eller «pair» (fant «${v.sold_as}»).`);
    }

    const active = parseBoolean(v.active);
    if (v.active !== null && active === null) {
      errors.push(`${where}: «active» må være TRUE eller FALSE (fant «${v.active}»).`);
    }

    const sortOrder = Number(v.sort_order);
    if (v.sort_order !== null && !Number.isFinite(sortOrder)) {
      errors.push(`${where}: «sort_order» må være et tall (fant «${v.sort_order}»).`);
    }

    if (errors.length > before) continue;

    if (active) {
      if (v.product_url === null) warnings.push(`${where}: «${id}» mangler product_url.`);
      if (v.image_url === null) warnings.push(`${where}: «${id}» mangler image_url (widgeten viser plassholder).`);
    }

    models.push({
      model_id: id,
      name: String(v.name),
      use_case: String(v.use_case),
      sold_as: v.sold_as,
      product_url: v.product_url,
      image_url: v.image_url,
      sort_order: sortOrder,
      active,
    });
  }
  return models;
}

function parseSizes(rows, modelIds, errors) {
  const sizes = [];
  const seen = new Set();

  for (const { row, values: v } of rows) {
    const where = `Ark «sizes», rad ${row}`;
    const before = errors.length;

    for (const column of ['model_id', 'size_label', 'size', 'variant', 'active']) {
      if (v[column] === null || v[column] === undefined) errors.push(`${where}: «${column}» mangler.`);
    }

    const modelId = v.model_id === null ? null : String(v.model_id);
    if (modelId !== null && !modelIds.has(modelId)) {
      errors.push(`${where}: ukjent model_id «${modelId}» (finnes ikke i arket «models»).`);
    }

    const sizeLabel = v.size_label === null ? null : String(v.size_label);
    if (modelId !== null && sizeLabel !== null) {
      const key = `${modelId}|${sizeLabel}`;
      if (seen.has(key)) errors.push(`${where}: «${modelId} ${sizeLabel}» finnes flere ganger.`);
      seen.add(key);
    }

    if (v.variant !== null && v.variant !== 'slim' && v.variant !== 'regular') {
      errors.push(`${where}: «variant» må være «slim» eller «regular» (fant «${v.variant}»).`);
    }

    const active = parseBoolean(v.active);
    if (v.active !== null && active === null) {
      errors.push(`${where}: «active» må være TRUE eller FALSE (fant «${v.active}»).`);
    }

    const lengthMin = parseMm(v.length_min_mm, where, 'length_min_mm', errors);
    const lengthMax = parseMm(v.length_max_mm, where, 'length_max_mm', errors);
    // Required for every size (decision 23.09.26): without a minimum a narrow hoof
    // would get a boot that is too wide.
    const widthMin = parseMm(v.width_min_mm, where, 'width_min_mm', errors);
    const widthMax = parseMm(v.width_max_mm, where, 'width_max_mm', errors);

    if (lengthMin !== null && lengthMax !== null && lengthMin > lengthMax) {
      errors.push(`${where}: length_min_mm (${lengthMin}) er større enn length_max_mm (${lengthMax}).`);
    }
    if (widthMin !== null && widthMax !== null && widthMin > widthMax) {
      errors.push(`${where}: width_min_mm (${widthMin}) er større enn width_max_mm (${widthMax}).`);
    }

    if (errors.length > before) continue;

    sizes.push({
      row,
      model_id: modelId,
      size_label: sizeLabel,
      size: String(v.size), // "14.5" may come from Excel as the number 14.5
      variant: v.variant,
      length_min_mm: lengthMin,
      length_max_mm: lengthMax,
      width_min_mm: widthMin,
      width_max_mm: widthMax,
      active,
    });
  }
  return sizes;
}

function parseSettings(rows, errors) {
  const settings = {};
  for (const { values: v } of rows) {
    if (v.key !== null) settings[String(v.key)] = v.value;
  }

  for (const key of REQUIRED_SETTINGS) {
    if (settings[key] === null || settings[key] === undefined) {
      errors.push(`Ark «settings»: innstillingen «${key}» mangler.`);
    }
  }
  for (const key of MM_SETTINGS) {
    if (settings[key] === null || settings[key] === undefined) continue;
    const number = Number(settings[key]);
    if (!Number.isInteger(number) || number < 0 || number > 50) {
      errors.push(`Ark «settings»: «${key}» må være et helt antall millimeter mellom 0 og 50 (fant «${settings[key]}»).`);
    } else {
      settings[key] = number;
    }
  }
  if (settings.data_version !== undefined && settings.data_version !== null) {
    settings.data_version = String(settings.data_version);
  }
  return settings;
}

// ---------------------------------------------------------------------------
// Cross-row checks (only on active rows – that is what the customer sees)
// ---------------------------------------------------------------------------

// Slim and Regular in the same size must never overlap in width,
// so there is always exactly one variant that fits within a size.
function checkSlimRegularOverlap(sizes, errors) {
  const groups = groupBy(sizes, (s) => `${s.model_id}|${s.size}`);
  for (const group of groups.values()) {
    const slims = group.filter((s) => s.variant === 'slim');
    const regulars = group.filter((s) => s.variant === 'regular');
    for (const slim of slims) {
      for (const regular of regulars) {
        const slimMin = slim.width_min_mm ?? -Infinity;
        const regularMin = regular.width_min_mm ?? -Infinity;
        const overlaps = slimMin <= regular.width_max_mm && regularMin <= slim.width_max_mm;
        if (overlaps) {
          errors.push(
            `Ark «sizes», rad ${slim.row} og ${regular.row}: «${slim.model_id} ${slim.size_label}» og ` +
              `«${regular.model_id} ${regular.size_label}» overlapper i bredde. ` +
              `Regular width_min_mm må være større enn Slim width_max_mm (${slim.width_max_mm}).`
          );
        }
      }
    }
  }
}

// Consecutive sizes in the same model should follow each other with exactly 1 mm step
// in length (e.g. 66–75, 76–85). A bigger gap or an overlap is a warning.
function checkLengthSteps(sizes, warnings) {
  const byModel = groupBy(sizes, (s) => s.model_id);
  for (const [modelId, modelSizes] of byModel) {
    // One length range per size (Slim and Regular share the length range).
    const ranges = [];
    for (const group of groupBy(modelSizes, (s) => s.size).values()) {
      ranges.push({ size: group[0].size, min: group[0].length_min_mm, max: group[0].length_max_mm });
      for (const s of group) {
        if (s.length_min_mm !== group[0].length_min_mm || s.length_max_mm !== group[0].length_max_mm) {
          warnings.push(`Ark «sizes», rad ${s.row}: «${modelId} ${s.size_label}» har annen lengde enn andre varianter i størrelse ${s.size}.`);
        }
      }
    }
    ranges.sort((a, b) => a.min - b.min);
    for (let i = 1; i < ranges.length; i++) {
      const prev = ranges[i - 1];
      const next = ranges[i];
      const step = next.min - prev.max;
      if (step > 1) {
        warnings.push(`Modell «${modelId}»: hull i lengde mellom størrelse ${prev.size} (maks ${prev.max} mm) og ${next.size} (min ${next.min} mm).`);
      } else if (step < 1) {
        warnings.push(`Modell «${modelId}»: størrelse ${prev.size} (maks ${prev.max} mm) og ${next.size} (min ${next.min} mm) overlapper i lengde.`);
      }
    }
  }
}

function groupBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

// ---------------------------------------------------------------------------
// Main build function (pure: workbook in, result out)
// ---------------------------------------------------------------------------

/**
 * Validate a workbook and build the JSON data.
 * @param {object} workbook  SheetJS workbook
 * @param {object} [options]
 * @param {string} [options.generatedAt]  ISO timestamp (injectable for tests)
 * @returns {{ data: object|null, errors: string[], warnings: string[] }}
 *          `data` is null if there are any errors.
 */
export function buildData(workbook, { generatedAt = new Date().toISOString() } = {}) {
  const errors = [];
  const warnings = [];

  const modelRows = readSheet(workbook, 'models', MODEL_COLUMNS, errors);
  const sizeRows = readSheet(workbook, 'sizes', SIZE_COLUMNS, errors);
  const settingRows = readSheet(workbook, 'settings', SETTINGS_COLUMNS, errors);
  if (errors.length) return { data: null, errors, warnings };

  const allModels = parseModels(modelRows, errors, warnings);
  const allModelIds = new Set(modelRows.map((r) => r.values.model_id).filter((id) => id !== null).map(String));
  const allSizes = parseSizes(sizeRows, allModelIds, errors);
  const settings = parseSettings(settingRows, errors);

  // Only active rows go to the customer. A size is only shown if its model is active too.
  const models = allModels.filter((m) => m.active).sort((a, b) => a.sort_order - b.sort_order);
  const activeModelIds = new Set(models.map((m) => m.model_id));
  const sizes = allSizes.filter((s) => s.active && activeModelIds.has(s.model_id));

  for (const key of MODEL_SETTINGS) {
    if (settings[key] && !activeModelIds.has(String(settings[key]))) {
      errors.push(`Ark «settings»: ${key} «${settings[key]}» finnes ikke som aktiv modell i arket «models».`);
    }
  }
  for (const model of models) {
    if (!sizes.some((s) => s.model_id === model.model_id)) {
      warnings.push(`Modell «${model.model_id}» er aktiv, men har ingen aktive størrelser.`);
    }
  }

  checkSlimRegularOverlap(sizes, errors);
  checkLengthSteps(sizes, warnings);

  if (errors.length) return { data: null, errors, warnings };

  // Sort sizes: by model order, then length, then Slim before Regular.
  const modelOrder = new Map(models.map((m, i) => [m.model_id, i]));
  sizes.sort(
    (a, b) =>
      modelOrder.get(a.model_id) - modelOrder.get(b.model_id) ||
      a.length_min_mm - b.length_min_mm ||
      (a.variant === 'slim' ? 0 : 1) - (b.variant === 'slim' ? 0 : 1)
  );

  const data = {
    generatedAt,
    dataVersion: settings.data_version,
    settings: {
      tolerance_mm: settings.tolerance_mm,
      wide_hoof_model: String(settings.wide_hoof_model),
      wide_hoof_max_extra_length_mm: settings.wide_hoof_max_extra_length_mm,
      narrow_hoof_model: String(settings.narrow_hoof_model),
      narrow_hoof_max_below_mm: settings.narrow_hoof_max_below_mm,
      fresh_trim_add_mm: settings.fresh_trim_add_mm,
      measure_guide_url: settings.measure_guide_url,
      dealer_finder_url: settings.dealer_finder_url,
    },
    models: models.map(({ active, ...m }) => m),
    sizes: sizes.map(({ row, active, ...s }) => s),
  };
  return { data, errors, warnings };
}

// ---------------------------------------------------------------------------
// Horseshoe data for the shoe converter → data/shoe-chart.json
// ---------------------------------------------------------------------------
// Sheets `shoe_brands`, `shoe_sizes` and `shoe_settings`. Built separately from the size chart:
// errors here never change size-chart.json, and size-chart.json never contains shoe data.
// Shoe measurements are the shoe's own length and width (not the hoof's); the converter
// turns them into an estimated hoof with the offsets in `shoe_settings` (src/shoe-convert.js).

// Sanity limits for shoe measurements.
export const SHOE_MM_MIN = 80;
export const SHOE_MM_MAX = 220;

const SHOE_BRAND_COLUMNS = ['brand_id', 'name', 'type', 'group', 'market', 'website', 'active'];
// The sheet may have more columns (e.g. the source's own inch values); they are ignored.
const SHOE_SIZE_COLUMNS = [
  'brand_id', 'model', 'position', 'size_label', 'sort', 'width_mm', 'length_mm',
  'source_type', 'source_url', 'date_collected', 'active', 'note',
];
const SHOE_TYPES = ['horseshoe', 'boot'];
const SHOE_POSITIONS = ['front', 'hind', 'both'];
// Offsets (whole mm, may be negative) and the fresh-trim addition (whole mm, 0 or more).
const SHOE_OFFSET_SETTINGS = [
  'shoe_width_offset_mm', 'shoe_length_offset_front_mm', 'shoe_length_offset_hind_mm', 'shoe_length_offset_both_mm',
];
const SHOE_OFFSET_LIMIT = 30; // an offset beyond ±30 mm is a typo, not a rule
const REQUIRED_SHOE_SETTINGS = [...SHOE_OFFSET_SETTINGS, 'shoe_fresh_trim_add_mm', 'shoe_disclaimer'];

function parseShoeBrands(rows, errors, warnings) {
  const brands = [];
  const seen = new Set();
  for (const { row, values: v } of rows) {
    const where = `Ark «shoe_brands», rad ${row}`;
    const before = errors.length;
    for (const column of ['brand_id', 'name', 'type', 'active']) {
      if (v[column] === null || v[column] === undefined) errors.push(`${where}: «${column}» mangler.`);
    }
    const id = v.brand_id === null ? null : String(v.brand_id);
    if (id !== null) {
      if (seen.has(id)) errors.push(`${where}: brand_id «${id}» finnes flere ganger.`);
      seen.add(id);
    }
    if (v.type !== null && !SHOE_TYPES.includes(v.type)) {
      errors.push(`${where}: «type» må være «horseshoe» eller «boot» (fant «${v.type}»).`);
    }
    const active = parseBoolean(v.active);
    if (v.active !== null && active === null) {
      errors.push(`${where}: «active» må være TRUE eller FALSE (fant «${v.active}»).`);
    }
    if (errors.length > before) continue;
    if (active && v.website === null) warnings.push(`${where}: «${id}» mangler website.`);
    brands.push({
      brand_id: id,
      name: String(v.name),
      type: v.type,
      group: v.group === null ? null : String(v.group),
      market: v.market === null ? null : String(v.market),
      website: v.website,
      active,
    });
  }
  return brands;
}

function parseShoeSizes(rows, brandIds, errors) {
  const sizes = [];
  const seen = new Set();
  for (const { row, values: v } of rows) {
    const where = `Ark «shoe_sizes», rad ${row}`;
    const before = errors.length;
    for (const column of ['brand_id', 'model', 'position', 'size_label', 'sort', 'source_type', 'date_collected', 'active']) {
      if (v[column] === null || v[column] === undefined) errors.push(`${where}: «${column}» mangler.`);
    }
    // Rule: no measurement without a source.
    if (v.source_url === null || v.source_url === undefined) {
      errors.push(`${where}: «source_url» mangler. Ingen mål uten kilde.`);
    }

    const brandId = v.brand_id === null ? null : String(v.brand_id);
    if (brandId !== null && !brandIds.has(brandId)) {
      errors.push(`${where}: ukjent brand_id «${brandId}» (finnes ikke i arket «shoe_brands»).`);
    }
    if (v.position !== null && !SHOE_POSITIONS.includes(v.position)) {
      errors.push(`${where}: «position» må være «front», «hind» eller «both» (fant «${v.position}»).`);
    }

    const model = v.model === null ? null : String(v.model);
    const sizeLabel = v.size_label === null ? null : String(v.size_label); // "0" may come from Excel as a number
    if (brandId !== null && model !== null && v.position !== null && sizeLabel !== null) {
      const key = `${brandId}|${model}|${v.position}|${sizeLabel}`;
      if (seen.has(key)) {
        errors.push(`${where}: «${brandId} ${model} ${v.position} ${sizeLabel}» finnes flere ganger.`);
      }
      seen.add(key);
    }

    const sort = Number(v.sort);
    if (v.sort !== null && !Number.isFinite(sort)) {
      errors.push(`${where}: «sort» må være et tall (fant «${v.sort}»).`);
    }
    const active = parseBoolean(v.active);
    if (v.active !== null && active === null) {
      errors.push(`${where}: «active» må være TRUE eller FALSE (fant «${v.active}»).`);
    }
    const limits = { min: SHOE_MM_MIN, max: SHOE_MM_MAX };
    const widthMm = parseMm(v.width_mm, where, 'width_mm', errors, limits);
    const lengthMm = parseMm(v.length_mm, where, 'length_mm', errors, limits);

    if (errors.length > before) continue;
    sizes.push({
      row,
      brand_id: brandId,
      model,
      position: v.position,
      size_label: sizeLabel,
      sort,
      width_mm: widthMm,
      length_mm: lengthMm,
      source_type: String(v.source_type),
      source_url: String(v.source_url),
      date_collected: String(v.date_collected),
      note: v.note === null || v.note === undefined ? null : String(v.note),
      active,
    });
  }
  return sizes;
}

function parseShoeSettings(rows, errors) {
  const raw = {};
  for (const { values: v } of rows) {
    if (v.key !== null) raw[String(v.key)] = v.value;
  }
  const settings = {};
  for (const key of REQUIRED_SHOE_SETTINGS) {
    if (raw[key] === null || raw[key] === undefined) {
      errors.push(`Ark «shoe_settings»: innstillingen «${key}» mangler.`);
    }
  }
  for (const key of SHOE_OFFSET_SETTINGS) {
    if (raw[key] === null || raw[key] === undefined) continue;
    const number = Number(raw[key]);
    if (!Number.isInteger(number) || Math.abs(number) > SHOE_OFFSET_LIMIT) {
      errors.push(
        `Ark «shoe_settings»: «${key}» må være et helt antall millimeter mellom −${SHOE_OFFSET_LIMIT} og ${SHOE_OFFSET_LIMIT} (fant «${raw[key]}»).`
      );
    } else {
      settings[key] = number;
    }
  }
  if (raw.shoe_fresh_trim_add_mm !== null && raw.shoe_fresh_trim_add_mm !== undefined) {
    const number = Number(raw.shoe_fresh_trim_add_mm);
    if (!Number.isInteger(number) || number < 0 || number > 50) {
      errors.push(`Ark «shoe_settings»: «shoe_fresh_trim_add_mm» må være et helt antall millimeter mellom 0 og 50 (fant «${raw.shoe_fresh_trim_add_mm}»).`);
    } else {
      settings.shoe_fresh_trim_add_mm = number;
    }
  }
  if (raw.shoe_disclaimer !== null && raw.shoe_disclaimer !== undefined) {
    settings.shoe_disclaimer = String(raw.shoe_disclaimer);
  }
  return settings;
}

// Within one shoe model and position, the next size (by `sort`) should be larger.
// Warning (not error) if the width or the length gets smaller, or if both stay the same.
// One measurement staying the same is fine (e.g. Kerckhaert SX front 3 → 4: same length, wider).
function checkShoeSizeSteps(sizes, warnings) {
  for (const group of groupBy(sizes, (s) => `${s.brand_id}|${s.model}|${s.position}`).values()) {
    const sorted = [...group].sort((a, b) => a.sort - b.sort);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1];
      const b = sorted[i];
      const name = `${b.brand_id} ${b.model} ${b.position}`;
      const smaller = b.width_mm < a.width_mm || b.length_mm < a.length_mm;
      const same = b.width_mm === a.width_mm && b.length_mm === a.length_mm;
      if (smaller || same) {
        warnings.push(
          `Ark «shoe_sizes», rad ${b.row}: «${name}» størrelse ${b.size_label} (${b.length_mm} × ${b.width_mm} mm) ` +
            `${smaller ? 'har mindre lengde eller bredde enn' : 'er like stor som'} størrelsen før, ` +
            `${a.size_label} (${a.length_mm} × ${a.width_mm} mm). ` +
            'Sjekk mål og «sort».'
        );
      }
    }
  }
}

/**
 * Validate the shoe sheets of a workbook and build the shoe converter data.
 * @param {object} workbook  SheetJS workbook
 * @param {object} [options]
 * @param {string} [options.generatedAt]  ISO timestamp (injectable for tests)
 * @returns {{ data: object|null, errors: string[], warnings: string[] }}  `data` is null if there are any errors.
 */
export function buildShoeData(workbook, { generatedAt = new Date().toISOString() } = {}) {
  const errors = [];
  const warnings = [];

  const brandRows = readSheet(workbook, 'shoe_brands', SHOE_BRAND_COLUMNS, errors);
  const sizeRows = readSheet(workbook, 'shoe_sizes', SHOE_SIZE_COLUMNS, errors);
  const settingRows = readSheet(workbook, 'shoe_settings', SETTINGS_COLUMNS, errors);
  if (errors.length) return { data: null, errors, warnings };

  const allBrands = parseShoeBrands(brandRows, errors, warnings);
  const allBrandIds = new Set(brandRows.map((r) => r.values.brand_id).filter((id) => id !== null).map(String));
  const allSizes = parseShoeSizes(sizeRows, allBrandIds, errors);
  const settings = parseShoeSettings(settingRows, errors);

  // Only active rows go to the customer. A size is only shown if its brand is active too.
  const brands = allBrands.filter((b) => b.active);
  const activeBrandIds = new Set(brands.map((b) => b.brand_id));
  const sizes = allSizes.filter((s) => s.active && activeBrandIds.has(s.brand_id));

  for (const brand of brands) {
    if (!sizes.some((s) => s.brand_id === brand.brand_id)) {
      warnings.push(`Produsent «${brand.brand_id}» er aktiv, men har ingen aktive størrelser.`);
    }
  }
  checkShoeSizeSteps(sizes, warnings);

  if (errors.length) return { data: null, errors, warnings };

  // Order: brands as in the sheet; sizes by brand, then model (first appearance), position, sort.
  const brandOrder = new Map(brands.map((b, i) => [b.brand_id, i]));
  const modelOrder = new Map();
  for (const s of sizes) {
    const key = `${s.brand_id}|${s.model}`;
    if (!modelOrder.has(key)) modelOrder.set(key, modelOrder.size);
  }
  sizes.sort(
    (a, b) =>
      brandOrder.get(a.brand_id) - brandOrder.get(b.brand_id) ||
      modelOrder.get(`${a.brand_id}|${a.model}`) - modelOrder.get(`${b.brand_id}|${b.model}`) ||
      SHOE_POSITIONS.indexOf(a.position) - SHOE_POSITIONS.indexOf(b.position) ||
      a.sort - b.sort
  );

  const data = {
    generatedAt,
    settings,
    brands: brands.map(({ active, ...b }) => b),
    // `note` stays in Excel: internal remarks do not go into the public repository.
    sizes: sizes.map(({ row, active, note, ...s }) => s),
  };
  return { data, errors, warnings };
}

// ---------------------------------------------------------------------------
// Command line entry point
// ---------------------------------------------------------------------------

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Find the master Excel file (see top of this file).
 * @returns {{ path: string, source: string }}  source explains where the path came from
 */
export function resolveExcelPath(root = projectRoot, env = process.env) {
  if (env.SIZE_CHART_XLSX) return { path: env.SIZE_CHART_XLSX, source: 'SIZE_CHART_XLSX' };
  const configFile = path.join(root, 'local.config.json');
  if (fs.existsSync(configFile)) {
    const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
    if (config.excelPath) return { path: config.excelPath, source: 'local.config.json' };
  }
  return { path: path.join(root, 'data', 'size-chart.xlsx'), source: 'standard' };
}

function main() {
  const outputPath = path.join(projectRoot, 'data', 'size-chart.json');

  let excel;
  try {
    excel = resolveExcelPath();
  } catch (err) {
    console.error(`FEIL: local.config.json kan ikke leses (ugyldig JSON?).\n${err.message}`);
    process.exit(1);
  }

  if (!fs.existsSync(excel.path)) {
    console.error(`FEIL: Fant ikke Excel-filen:\n  ${excel.path}\n(stien kommer fra ${excel.source})`);
    console.error('Sjekk at OneDrive-mappen er synkronisert på denne PC-en, og at stien i local.config.json er riktig.');
    console.error('Mal: local.config.example.json');
    process.exit(1);
  }

  let workbook;
  try {
    workbook = XLSX.read(fs.readFileSync(excel.path));
  } catch (err) {
    console.error(`FEIL: Kunne ikke lese ${excel.path}. Er filen låst av OneDrive, eller ikke lastet ned ennå?\n${err.message}`);
    process.exit(1);
  }
  console.log(`Leser: ${excel.path}`);

  // Two independent outputs from the same Excel file. Each is only written if its own data is
  // valid, so an error in the horseshoe sheets never blocks (or changes) the size chart, and vice versa.
  let failed = false;

  // 1. Size chart (calculator and size chart table).
  const { data, errors, warnings } = buildData(workbook);
  for (const w of warnings) console.warn(`ADVARSEL: ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`FEIL: ${e}`);
    console.error(`\nStørrelsestabellen: ${errors.length} feil. size-chart.json er IKKE oppdatert.`);
    failed = true;
  } else {
    fs.writeFileSync(outputPath, JSON.stringify(data, null, 2) + '\n');
    console.log(`\nOK: data/size-chart.json skrevet (dataversjon ${data.dataVersion}).`);
    console.log(`${data.models.length} modeller, ${data.sizes.length} størrelser:`);
    for (const model of data.models) {
      const count = data.sizes.filter((s) => s.model_id === model.model_id).length;
      console.log(`  - ${model.name}: ${count} størrelser`);
    }
    console.log(`${warnings.length} advarsel(er).`);
  }

  // 2. Horseshoe data (shoe converter).
  const shoeOutputPath = path.join(projectRoot, 'data', 'shoe-chart.json');
  const shoe = buildShoeData(workbook);
  for (const w of shoe.warnings) console.warn(`ADVARSEL: ${w}`);
  if (shoe.errors.length) {
    for (const e of shoe.errors) console.error(`FEIL: ${e}`);
    console.error(`\nJernsko: ${shoe.errors.length} feil. shoe-chart.json er IKKE oppdatert.`);
    failed = true;
  } else {
    fs.writeFileSync(shoeOutputPath, JSON.stringify(shoe.data, null, 2) + '\n');
    console.log('\nOK: data/shoe-chart.json skrevet.');
    console.log(`${shoe.data.brands.length} produsenter, ${shoe.data.sizes.length} skostørrelser:`);
    for (const brand of shoe.data.brands) {
      const models = [...new Set(shoe.data.sizes.filter((s) => s.brand_id === brand.brand_id).map((s) => s.model))];
      const count = shoe.data.sizes.filter((s) => s.brand_id === brand.brand_id).length;
      console.log(`  - ${brand.name}: ${count} størrelser (${models.join(', ')})`);
    }
    console.log(`${shoe.warnings.length} advarsel(er).`);
  }

  if (failed) process.exit(1);
}

// Only run main() when started from the command line, not when imported by tests.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
