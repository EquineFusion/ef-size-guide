// shoe-convert.js
// Horseshoe → Equine Fusion: turns the horseshoe a horse wears today into an estimated hoof,
// and recommends a model and size with the same engine (and the same size data) as the calculator.
//
// Pure functions: no DOM, no network, no customer-facing text. Runs in the browser (converter)
// and in Node (step 2 / backend).
//
// Data:
//   shoeData = contents of data/shoe-chart.json (built from the sheets shoe_brands, shoe_sizes, shoe_settings)
//   sizeData = contents of data/size-chart.json (the calculator's data, unchanged)
//
// Rule (values come from shoe_settings – never from this file):
//   hoof width  = shoe width  + shoe_width_offset_mm
//   hoof length = shoe length + shoe_length_offset_front_mm | _hind_mm | _both_mm  (by position)
//   freshly trimmed (checkbox): + shoe_fresh_trim_add_mm on both
// The estimated hoof then goes through recommend() from engine.js unchanged, so the converter and the
// calculator always give the same answer for the same hoof (including the wide-hoof rule).
//
// Usage:
//   import { listShoeBrands, recommendFromShoe } from './shoe-convert.js';
//   const result = recommendFromShoe(
//     { brandId: 'kerckhaert', model: 'DF', position: 'front', sizeLabel: '0', freshlyTrimmed: false },
//     shoeData, sizeData
//   );

import { recommend } from './engine.js';

export const SHOE_POSITIONS = ['front', 'hind', 'both'];

// Which shoe_settings key holds the length offset for each position.
const LENGTH_OFFSET_KEY = {
  front: 'shoe_length_offset_front_mm',
  hind: 'shoe_length_offset_hind_mm',
  both: 'shoe_length_offset_both_mm',
};

// ---------------------------------------------------------------------------
// Lists for the four choices (brand → model → position → size)
// shoe-chart.json only contains active brands and sizes, so these lists are active only.
// ---------------------------------------------------------------------------

/**
 * Brands that have at least one size, in the order of the Excel sheet.
 * @param {object} shoeData
 * @param {string[]} [types]  only these brand types, e.g. ['horseshoe'] (default: all)
 * @returns {{ brandId: string, name: string, type: string }[]}
 */
export function listShoeBrands(shoeData, types) {
  return shoeData.brands
    .filter((b) => !types || types.includes(b.type))
    .filter((b) => shoeData.sizes.some((s) => s.brand_id === b.brand_id))
    .map((b) => ({ brandId: b.brand_id, name: b.name, type: b.type }));
}

/** Shoe models of one brand, in the order of the Excel sheet. */
export function listShoeModels(shoeData, brandId) {
  const models = [];
  for (const s of shoeData.sizes) {
    if (s.brand_id === brandId && !models.includes(s.model)) models.push(s.model);
  }
  return models;
}

/** Positions that exist for one shoe model: front, hind and/or both (in that order). */
export function listShoePositions(shoeData, brandId, model) {
  const found = new Set(shoeData.sizes.filter((s) => s.brand_id === brandId && s.model === model).map((s) => s.position));
  return SHOE_POSITIONS.filter((p) => found.has(p));
}

/**
 * Sizes of one shoe model and position, smallest first (by `sort`).
 * @returns {{ sizeLabel: string, sort: number, lengthMm: number, widthMm: number }[]}
 */
export function listShoeSizes(shoeData, brandId, model, position) {
  return shoeData.sizes
    .filter((s) => s.brand_id === brandId && s.model === model && s.position === position)
    .sort((a, b) => a.sort - b.sort)
    .map((s) => ({ sizeLabel: s.size_label, sort: s.sort, lengthMm: s.length_mm, widthMm: s.width_mm }));
}

// ---------------------------------------------------------------------------
// Shoe → estimated hoof
// ---------------------------------------------------------------------------

/**
 * Estimate the hoof from a horseshoe.
 * @param {{ brandId: string, model: string, position: string, sizeLabel: string, freshlyTrimmed?: boolean }} input
 * @param {object} shoeData  contents of shoe-chart.json
 * @returns {{ ok: true, lengthMm: number, widthMm: number, shoe: object }
 *         | { ok: false, code: 'unknown_brand' | 'unknown_model' | 'invalid_position' | 'unknown_position'
 *                            | 'unknown_size' | 'invalid_settings' }}
 *   shoe = { brandId, brandName, model, position, sizeLabel, lengthMm, widthMm } (the shoe's own measurements)
 */
export function shoeToHoof(input, shoeData) {
  const { brandId, model, position, sizeLabel, freshlyTrimmed = false } = input || {};

  const brand = shoeData.brands.find((b) => b.brand_id === brandId);
  if (!brand) return { ok: false, code: 'unknown_brand' };
  const brandSizes = shoeData.sizes.filter((s) => s.brand_id === brandId);
  if (!brandSizes.some((s) => s.model === model)) return { ok: false, code: 'unknown_model' };
  if (!SHOE_POSITIONS.includes(position)) return { ok: false, code: 'invalid_position' };
  const modelSizes = brandSizes.filter((s) => s.model === model && s.position === position);
  if (modelSizes.length === 0) return { ok: false, code: 'unknown_position' };
  const size = modelSizes.find((s) => s.size_label === String(sizeLabel));
  if (!size) return { ok: false, code: 'unknown_size' };

  const settings = shoeData.settings || {};
  const widthOffset = settings.shoe_width_offset_mm;
  const lengthOffset = settings[LENGTH_OFFSET_KEY[position]];
  const freshAdd = freshlyTrimmed ? settings.shoe_fresh_trim_add_mm : 0;
  if (![widthOffset, lengthOffset, freshAdd].every(Number.isFinite)) return { ok: false, code: 'invalid_settings' };

  return {
    ok: true,
    lengthMm: size.length_mm + lengthOffset + freshAdd,
    widthMm: size.width_mm + widthOffset + freshAdd,
    shoe: {
      brandId: brand.brand_id,
      brandName: brand.name,
      model: size.model,
      position: size.position,
      sizeLabel: size.size_label,
      lengthMm: size.length_mm,
      widthMm: size.width_mm,
    },
  };
}

// ---------------------------------------------------------------------------
// Shoe → recommendation
// ---------------------------------------------------------------------------

/**
 * Recommend Equine Fusion model(s) and size(s) from a horseshoe.
 * @param {object} input     as for shoeToHoof
 * @param {object} shoeData  contents of shoe-chart.json
 * @param {object} sizeData  contents of size-chart.json (the calculator's data)
 * @returns {object} the engine's result (see engine.js: status, errors, input, recommendations) plus
 *   shoe:          the chosen shoe (see shoeToHoof), or null
 *   estimatedHoof: { lengthMm, widthMm, freshlyTrimmed }, or null
 *   If the shoe is not found: status 'invalid_input' with errors [{ field: 'shoe', code }] (codes from shoeToHoof).
 */
export function recommendFromShoe(input, shoeData, sizeData) {
  const hoof = shoeToHoof(input, shoeData);
  if (!hoof.ok) {
    return {
      status: 'invalid_input',
      errors: [{ field: 'shoe', code: hoof.code }],
      input: { lengthMm: null, widthMm: null, unit: 'mm' },
      recommendations: [],
      shoe: null,
      estimatedHoof: null,
    };
  }
  const result = recommend({ length: hoof.lengthMm, width: hoof.widthMm, unit: 'mm' }, sizeData);
  return {
    ...result,
    shoe: hoof.shoe,
    estimatedHoof: { lengthMm: hoof.lengthMm, widthMm: hoof.widthMm, freshlyTrimmed: Boolean(input.freshlyTrimmed) },
  };
}
