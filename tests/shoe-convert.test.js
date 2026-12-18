// Tests for src/shoe-convert.js – horseshoe → estimated hoof → recommendation.
// Rule tests use small fake data; regression tests use the real data/shoe-chart.json and data/size-chart.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recommend } from '../src/engine.js';
import {
  listShoeBrands, listShoeModels, listShoePositions, listShoeSizes, shoeToHoof, recommendFromShoe,
} from '../src/shoe-convert.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const shoeData = JSON.parse(fs.readFileSync(path.join(root, 'data', 'shoe-chart.json'), 'utf8'));
const sizeData = JSON.parse(fs.readFileSync(path.join(root, 'data', 'size-chart.json'), 'utf8'));

// ---------------------------------------------------------------------------
// Small fake data (rule tests: values are chosen to be easy to follow)
// ---------------------------------------------------------------------------

function fakeData(settings = {}) {
  const size = (o) => ({
    brand_id: 'acme', model: 'Classic', position: 'front', size_label: '0', sort: 0,
    width_mm: 130, length_mm: 125, source_type: 't', source_url: 'https://example.com', date_collected: 'd', ...o,
  });
  return {
    settings: {
      shoe_width_offset_mm: 0, shoe_length_offset_front_mm: -3, shoe_length_offset_hind_mm: -5,
      shoe_length_offset_both_mm: -4, shoe_fresh_trim_add_mm: 4, shoe_disclaimer: 'Guide only.', ...settings,
    },
    brands: [
      { brand_id: 'acme', name: 'Acme', type: 'horseshoe' },
      { brand_id: 'bootco', name: 'BootCo', type: 'boot' },
      { brand_id: 'empty', name: 'Empty', type: 'horseshoe' },
    ],
    sizes: [
      // Deliberately out of order: lists must sort by `sort`.
      size({ size_label: '1', sort: 1, width_mm: 135, length_mm: 130 }),
      size(),
      size({ size_label: '2x0', sort: -2, width_mm: 125, length_mm: 120 }),
      size({ position: 'hind', width_mm: 126, length_mm: 128 }),
      size({ model: 'Keg', position: 'both', width_mm: 120, length_mm: 124 }),
      size({ brand_id: 'bootco', model: 'Boot', size_label: 'M', width_mm: 120, length_mm: 120 }),
    ],
  };
}

const pick = (input) => ({ brandId: 'acme', model: 'Classic', position: 'front', sizeLabel: '0', ...input });

// ---------------------------------------------------------------------------
// The rule
// ---------------------------------------------------------------------------

test('rule v1: front −3 mm length, width unchanged', () => {
  const r = shoeToHoof(pick(), fakeData());
  assert.equal(r.ok, true);
  assert.equal(r.lengthMm, 125 - 3);
  assert.equal(r.widthMm, 130);
});

test('rule v1: hind −5 mm and both −4 mm length, width unchanged', () => {
  const hind = shoeToHoof(pick({ position: 'hind' }), fakeData());
  assert.deepEqual([hind.lengthMm, hind.widthMm], [128 - 5, 126]);
  const both = shoeToHoof(pick({ model: 'Keg', position: 'both' }), fakeData());
  assert.deepEqual([both.lengthMm, both.widthMm], [124 - 4, 120]);
});

test('freshly trimmed adds 4 mm to both length and width (not ticked by default)', () => {
  const plain = shoeToHoof(pick(), fakeData());
  const fresh = shoeToHoof(pick({ freshlyTrimmed: true }), fakeData());
  assert.deepEqual([fresh.lengthMm, fresh.widthMm], [plain.lengthMm + 4, plain.widthMm + 4]);
  assert.deepEqual([plain.lengthMm, plain.widthMm], [122, 130]);
});

test('all rule values come from shoe_settings (nothing hard-coded)', () => {
  const data = fakeData({ shoe_width_offset_mm: 2, shoe_length_offset_front_mm: -7, shoe_fresh_trim_add_mm: 1 });
  const r = shoeToHoof(pick({ freshlyTrimmed: true }), data);
  assert.deepEqual([r.lengthMm, r.widthMm], [125 - 7 + 1, 130 + 2 + 1]);
});

test('shoeToHoof returns the shoe that was used', () => {
  const r = shoeToHoof(pick(), fakeData());
  assert.deepEqual(r.shoe, { brandId: 'acme', brandName: 'Acme', model: 'Classic', position: 'front', sizeLabel: '0', lengthMm: 125, widthMm: 130 });
});

// ---------------------------------------------------------------------------
// Unknown choices give an error code, never a crash
// ---------------------------------------------------------------------------

test('unknown brand, model, position or size → error code', () => {
  const data = fakeData();
  assert.deepEqual(shoeToHoof(pick({ brandId: 'nobody' }), data), { ok: false, code: 'unknown_brand' });
  assert.deepEqual(shoeToHoof(pick({ model: 'Nope' }), data), { ok: false, code: 'unknown_model' });
  assert.deepEqual(shoeToHoof(pick({ position: 'back' }), data), { ok: false, code: 'invalid_position' });
  assert.deepEqual(shoeToHoof(pick({ model: 'Keg', position: 'front' }), data), { ok: false, code: 'unknown_position' });
  assert.deepEqual(shoeToHoof(pick({ sizeLabel: '9' }), data), { ok: false, code: 'unknown_size' });
  assert.deepEqual(shoeToHoof(undefined, data), { ok: false, code: 'unknown_brand' });
  assert.deepEqual(shoeToHoof({}, data), { ok: false, code: 'unknown_brand' });
});

test('missing rule setting → invalid_settings (no guessing)', () => {
  const data = fakeData();
  delete data.settings.shoe_length_offset_hind_mm;
  assert.deepEqual(shoeToHoof(pick({ position: 'hind' }), data), { ok: false, code: 'invalid_settings' });
});

test('size label given as a number still matches ("0")', () => {
  assert.equal(shoeToHoof(pick({ sizeLabel: 0 }), fakeData()).ok, true);
});

test('recommendFromShoe with an unknown shoe → invalid_input with field "shoe", no crash', () => {
  const r = recommendFromShoe(pick({ sizeLabel: '9' }), fakeData(), sizeData);
  assert.equal(r.status, 'invalid_input');
  assert.deepEqual(r.errors, [{ field: 'shoe', code: 'unknown_size' }]);
  assert.deepEqual(r.recommendations, []);
  assert.equal(r.shoe, null);
  assert.equal(r.estimatedHoof, null);
});

// ---------------------------------------------------------------------------
// Lists for the four choices
// ---------------------------------------------------------------------------

test('listShoeBrands: only brands with sizes, in sheet order, optional type filter', () => {
  const data = fakeData();
  assert.deepEqual(listShoeBrands(data).map((b) => b.brandId), ['acme', 'bootco']);
  assert.deepEqual(listShoeBrands(data, ['horseshoe']), [{ brandId: 'acme', name: 'Acme', type: 'horseshoe' }]);
  assert.deepEqual(listShoeBrands(data, ['boot']).map((b) => b.brandId), ['bootco']);
});

test('listShoeModels / listShoePositions / listShoeSizes', () => {
  const data = fakeData();
  assert.deepEqual(listShoeModels(data, 'acme'), ['Classic', 'Keg']);
  assert.deepEqual(listShoeModels(data, 'nobody'), []);
  assert.deepEqual(listShoePositions(data, 'acme', 'Classic'), ['front', 'hind']);
  assert.deepEqual(listShoePositions(data, 'acme', 'Keg'), ['both']);
  assert.deepEqual(listShoeSizes(data, 'acme', 'Classic', 'front').map((s) => s.sizeLabel), ['2x0', '0', '1']);
  assert.deepEqual(listShoeSizes(data, 'acme', 'Classic', 'front')[0], { sizeLabel: '2x0', sort: -2, lengthMm: 120, widthMm: 125 });
  assert.deepEqual(listShoeSizes(data, 'acme', 'Classic', 'both'), []);
});

test('real data: brands, models and positions as in the approved draft', () => {
  assert.deepEqual(listShoeBrands(shoeData, ['horseshoe']).map((b) => b.name), ['Kerckhaert', 'Mustad', 'Werkman', 'St. Croix']);
  assert.deepEqual(listShoeModels(shoeData, 'kerckhaert'), ['DF', 'SX-7', 'SX-8']);
  assert.deepEqual(listShoeModels(shoeData, 'stcroix'), ['Eventer / EZ', 'Plain / Lite Plain']);
  assert.deepEqual(listShoePositions(shoeData, 'stcroix', 'Plain / Lite Plain'), ['both']);
  assert.deepEqual(listShoePositions(shoeData, 'mustad', 'LiBero'), ['front', 'hind']);
  assert.deepEqual(
    listShoeSizes(shoeData, 'mustad', 'LiBero', 'front').map((s) => s.sizeLabel),
    ['4x0', '3x0', '2x0', '0', '1', '2', '3', '4', '5', '6']
  );
});

// ---------------------------------------------------------------------------
// Regression against "Fase 3 - resultat konvertering.xlsx" (rule v1, data version 2026-09-23).
// Phase 0 (18.12.2026): all 113 shoes gave exactly the same result with today's engine and data.
// ---------------------------------------------------------------------------

const modelName = Object.fromEntries(sizeData.models.map((m) => [m.model_id, m.name]));

// Same notation as the result file: "Trailblazer 13 Slim · Active 12 (alt. 13 Slim)".
function describe(result) {
  if (result.status !== 'ok') return '–';
  return result.recommendations
    .map((r) => `${modelName[r.modelId]} ${r.sizeLabel}${r.alternative ? ` (alt. ${r.alternative.sizeLabel})` : ''}`)
    .join(' · ');
}

function category(result) {
  if (result.status !== 'ok') return 'no_match';
  const outside = result.recommendations.find((r) => r.warning === 'outside_size_chart');
  if (outside) return outside.outsideReason === 'narrow' ? 'outside_narrow' : 'outside_wide';
  return 'match';
}

const shoeInput = (brandId, model, position, sizeLabel, freshlyTrimmed = false) => ({ brandId, model, position, sizeLabel, freshlyTrimmed });

test('regression: Kerckhaert DF front 0 → hoof 124 × 133 (length × width) → Ultra 14 (wide hoof)', () => {
  const r = recommendFromShoe(shoeInput('kerckhaert', 'DF', 'front', '0'), shoeData, sizeData);
  assert.deepEqual(r.estimatedHoof, { lengthMm: 124, widthMm: 133, freshlyTrimmed: false });
  assert.equal(describe(r), 'Ultra 14');
  assert.equal(category(r), 'outside_wide');
});

test('regression: Mustad LiBero hind 0 → hoof 126 × 127 → Trailblazer 13 · Active 13 · Trekking 13', () => {
  const r = recommendFromShoe(shoeInput('mustad', 'LiBero', 'hind', '0'), shoeData, sizeData);
  assert.deepEqual([r.estimatedHoof.lengthMm, r.estimatedHoof.widthMm], [126, 127]);
  assert.equal(describe(r), 'Trailblazer 13 · Active 13 · Trekking 13');
  assert.equal(category(r), 'match');
});

test('regression: St. Croix Plain / Lite Plain 0 → hoof 123 × 117 → Trailblazer 13 Slim · Active 12 · Ultra 13 · Trekking 12', () => {
  const r = recommendFromShoe(shoeInput('stcroix', 'Plain / Lite Plain', 'both', '0'), shoeData, sizeData);
  assert.deepEqual([r.estimatedHoof.lengthMm, r.estimatedHoof.widthMm], [123, 117]);
  assert.equal(describe(r), 'Trailblazer 13 Slim · Active 12 (alt. 13 Slim) · Ultra 13 · Trekking 12 (alt. 13 Slim)');
  assert.equal(category(r), 'match');
});

test('regression: St. Croix Eventer / EZ front 2 → hoof 137 × 140 → Active 14 · Trekking 14', () => {
  const r = recommendFromShoe(shoeInput('stcroix', 'Eventer / EZ', 'front', '2'), shoeData, sizeData);
  assert.deepEqual([r.estimatedHoof.lengthMm, r.estimatedHoof.widthMm], [137, 140]);
  assert.equal(describe(r), 'Active 14 · Trekking 14');
});

test('regression: Kerckhaert DF front 6 → no match', () => {
  const r = recommendFromShoe(shoeInput('kerckhaert', 'DF', 'front', '6'), shoeData, sizeData);
  assert.equal(r.status, 'no_match');
  assert.deepEqual(r.recommendations, []);
  assert.equal(r.shoe.sizeLabel, '6');
});

// Every active shoe, every position and size.
function allShoes() {
  return shoeData.sizes.map((s) => shoeInput(s.brand_id, s.model, s.position, s.size_label));
}

test('distribution over all 113 shoes matches phase 0: 74 match, 25 Ultra (wide hoof), 14 no match', () => {
  const count = { match: 0, outside_wide: 0, outside_narrow: 0, no_match: 0 };
  for (const input of allShoes()) count[category(recommendFromShoe(input, shoeData, sizeData))]++;
  assert.deepEqual(count, { match: 74, outside_wide: 25, outside_narrow: 0, no_match: 14 });
});

test('distribution with "freshly trimmed" matches phase 0: 73 match, 19 Ultra (wide hoof), 21 no match', () => {
  const count = { match: 0, outside_wide: 0, outside_narrow: 0, no_match: 0 };
  for (const input of allShoes()) count[category(recommendFromShoe({ ...input, freshlyTrimmed: true }, shoeData, sizeData))]++;
  assert.deepEqual(count, { match: 73, outside_wide: 19, outside_narrow: 0, no_match: 21 });
});

test('converter = calculator: for every shoe, the result equals recommend() for the estimated hoof', () => {
  for (const input of allShoes()) {
    for (const freshlyTrimmed of [false, true]) {
      const r = recommendFromShoe({ ...input, freshlyTrimmed }, shoeData, sizeData);
      const { shoe, estimatedHoof, ...engineResult } = r;
      const direct = recommend({ length: estimatedHoof.lengthMm, width: estimatedHoof.widthMm, unit: 'mm' }, sizeData);
      assert.deepEqual(engineResult, direct, `${input.brandId} ${input.model} ${input.position} ${input.sizeLabel}`);
    }
  }
});
