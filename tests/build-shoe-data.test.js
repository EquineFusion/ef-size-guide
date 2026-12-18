// Tests for the horseshoe part of scripts/build-data.mjs (buildShoeData → data/shoe-chart.json).
// Uses small in-memory workbooks, plus a few checks of the generated data/shoe-chart.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { buildData, buildShoeData } from '../scripts/build-data.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// Test workbook builder
// ---------------------------------------------------------------------------

const BRAND_HEADER = ['brand_id', 'name', 'type', 'group', 'market', 'website', 'active'];
// Includes the extra source columns that the build must ignore.
const SIZE_HEADER = [
  'brand_id', 'model', 'position', 'size_label', 'sort', 'width_mm', 'length_mm',
  'source_type', 'source_url', 'date_collected', 'active', 'note', 'unit_source', 'width_src', 'length_src',
];

function brand(overrides = {}) {
  return {
    brand_id: 'acme', name: 'Acme', type: 'horseshoe', group: 'Acme group', market: 'EU',
    website: 'https://example.com', active: true, ...overrides,
  };
}

function shoe(overrides = {}) {
  return {
    brand_id: 'acme', model: 'Classic', position: 'front', size_label: '0', sort: 0,
    width_mm: 130, length_mm: 125, source_type: 'Catalogue', source_url: 'https://example.com/sizes',
    date_collected: '15.12.2026', active: true, note: 'Internal remark', unit_source: 'in', width_src: 5.125, length_src: 4.875,
    ...overrides,
  };
}

function baseShoes() {
  return [
    shoe(),
    shoe({ size_label: '1', sort: 1, width_mm: 135, length_mm: 130 }),
    shoe({ position: 'hind', size_label: '0', width_mm: 125, length_mm: 127 }),
  ];
}

function baseShoeSettings() {
  return {
    shoe_width_offset_mm: 0,
    shoe_length_offset_front_mm: -3,
    shoe_length_offset_hind_mm: -5,
    shoe_length_offset_both_mm: -4,
    shoe_fresh_trim_add_mm: 4,
    shoe_disclaimer: 'This is a guide only.',
  };
}

function makeWorkbook({ brands = [brand()], sizes = baseShoes(), settings = baseShoeSettings(), omit = [] } = {}) {
  const wb = XLSX.utils.book_new();
  const toRows = (header, objs) => [header, ...objs.map((o) => header.map((h) => o[h] ?? null))];
  if (!omit.includes('shoe_brands')) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(toRows(BRAND_HEADER, brands)), 'shoe_brands');
  if (!omit.includes('shoe_sizes')) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(toRows(SIZE_HEADER, sizes)), 'shoe_sizes');
  if (!omit.includes('shoe_settings')) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['key', 'value'], ...Object.entries(settings)]), 'shoe_settings');
  }
  return wb;
}

function expectError(options, text) {
  const { data, errors } = buildShoeData(makeWorkbook(options));
  assert.equal(data, null, 'data should be null when there are errors');
  assert.ok(errors.some((e) => e.includes(text)), `expected an error containing «${text}», got:\n${errors.join('\n')}`);
}

function warningsFor(sizes) {
  const { data, errors, warnings } = buildShoeData(makeWorkbook({ sizes }));
  assert.deepEqual(errors, []);
  assert.ok(data);
  return warnings;
}

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------

test('valid shoe workbook builds without errors or warnings', () => {
  const { data, errors, warnings } = buildShoeData(makeWorkbook(), { generatedAt: 'T' });
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.equal(data.generatedAt, 'T');
  assert.deepEqual(data.settings, baseShoeSettings());
  assert.deepEqual(data.brands, [
    { brand_id: 'acme', name: 'Acme', type: 'horseshoe', group: 'Acme group', market: 'EU', website: 'https://example.com' },
  ]);
  assert.equal(data.sizes.length, 3);
  // Sorted by position (front before hind), then sort.
  assert.deepEqual(data.sizes.map((s) => `${s.position} ${s.size_label}`), ['front 0', 'front 1', 'hind 0']);
});

test('output has only the fields the converter needs (no note, no source inch columns, no active)', () => {
  const { data } = buildShoeData(makeWorkbook());
  assert.deepEqual(Object.keys(data.sizes[0]), [
    'brand_id', 'model', 'position', 'size_label', 'sort', 'width_mm', 'length_mm',
    'source_type', 'source_url', 'date_collected',
  ]);
});

test('size_label typed as a number in Excel becomes text', () => {
  const { data } = buildShoeData(makeWorkbook({ sizes: [shoe({ size_label: 0 })] }));
  assert.equal(data.sizes[0].size_label, '0');
});

test('inactive sizes and sizes of inactive brands are left out', () => {
  const brands = [brand(), brand({ brand_id: 'old', name: 'Old', active: false })];
  const sizes = [...baseShoes(), shoe({ size_label: '2', sort: 2, width_mm: 140, length_mm: 135, active: false }), shoe({ brand_id: 'old' })];
  const { data, errors } = buildShoeData(makeWorkbook({ brands, sizes }));
  assert.deepEqual(errors, []);
  assert.deepEqual(data.brands.map((b) => b.brand_id), ['acme']);
  assert.equal(data.sizes.length, 3);
});

// ---------------------------------------------------------------------------
// Errors (build stops)
// ---------------------------------------------------------------------------

test('error: a shoe sheet is missing', () => {
  expectError({ omit: ['shoe_settings'] }, 'Arket «shoe_settings» mangler');
});

test('error: a required column is missing', () => {
  const wb = makeWorkbook();
  wb.Sheets.shoe_sizes = XLSX.utils.aoa_to_sheet([['brand_id', 'model'], ['acme', 'Classic']]);
  const { data, errors } = buildShoeData(wb);
  assert.equal(data, null);
  assert.ok(errors.some((e) => e.includes('kolonnen «width_mm» mangler')));
});

test('error: missing field', () => {
  expectError({ sizes: [shoe({ width_mm: null })] }, '«width_mm» mangler');
  expectError({ sizes: [shoe({ model: null })] }, '«model» mangler');
  expectError({ brands: [brand({ name: null })] }, '«name» mangler');
});

test('error: missing source_url (no measurement without a source)', () => {
  expectError({ sizes: [shoe({ source_url: null })] }, '«source_url» mangler');
});

test('error: unknown brand_id', () => {
  expectError({ sizes: [shoe({ brand_id: 'nobody' })] }, 'ukjent brand_id «nobody»');
});

test('error: invalid position', () => {
  expectError({ sizes: [shoe({ position: 'back' })] }, '«position» må være');
});

test('error: duplicate brand_id + model + position + size_label', () => {
  expectError({ sizes: [shoe(), shoe({ sort: 1 })] }, 'finnes flere ganger');
});

test('error: duplicate brand_id', () => {
  expectError({ brands: [brand(), brand()] }, 'brand_id «acme» finnes flere ganger');
});

test('error: invalid type and active', () => {
  expectError({ brands: [brand({ type: 'clog' })] }, '«type» må være');
  expectError({ sizes: [shoe({ active: 'yes' })] }, '«active» må være TRUE eller FALSE');
});

test('error: measurements outside 80–220 mm, or not whole millimetres', () => {
  expectError({ sizes: [shoe({ width_mm: 79 })] }, 'utenfor realistiske verdier (80–220 mm)');
  expectError({ sizes: [shoe({ length_mm: 221 })] }, 'utenfor realistiske verdier (80–220 mm)');
  expectError({ sizes: [shoe({ width_mm: 130.5 })] }, 'helt antall millimeter');
});

test('boundaries 80 and 220 mm are accepted', () => {
  const { errors } = buildShoeData(makeWorkbook({ sizes: [shoe({ width_mm: 80, length_mm: 220 })] }));
  assert.deepEqual(errors, []);
});

test('error: shoe settings missing or invalid', () => {
  const without = baseShoeSettings();
  delete without.shoe_length_offset_hind_mm;
  expectError({ settings: without }, 'innstillingen «shoe_length_offset_hind_mm» mangler');
  expectError({ settings: { ...baseShoeSettings(), shoe_length_offset_front_mm: -3.5 } }, '«shoe_length_offset_front_mm» må være et helt antall');
  expectError({ settings: { ...baseShoeSettings(), shoe_width_offset_mm: 31 } }, '«shoe_width_offset_mm» må være et helt antall');
  expectError({ settings: { ...baseShoeSettings(), shoe_fresh_trim_add_mm: -1 } }, '«shoe_fresh_trim_add_mm» må være');
  const noDisclaimer = baseShoeSettings();
  delete noDisclaimer.shoe_disclaimer;
  expectError({ settings: noDisclaimer }, 'innstillingen «shoe_disclaimer» mangler');
});

// ---------------------------------------------------------------------------
// Warnings (build continues): sizes must get larger with `sort`
// ---------------------------------------------------------------------------

test('warning: width or length gets smaller from one size to the next', () => {
  const narrower = warningsFor([shoe(), shoe({ size_label: '1', sort: 1, width_mm: 129, length_mm: 130 })]);
  assert.equal(narrower.length, 1);
  assert.match(narrower[0], /har mindre lengde eller bredde enn størrelsen før/);
  const shorter = warningsFor([shoe(), shoe({ size_label: '1', sort: 1, width_mm: 135, length_mm: 124 })]);
  assert.equal(shorter.length, 1);
});

test('warning: both width and length are the same as the size before', () => {
  const same = warningsFor([shoe(), shoe({ size_label: '1', sort: 1 })]);
  assert.equal(same.length, 1);
  assert.match(same[0], /er like stor som størrelsen før/);
});

test('no warning when one measurement stays the same and the other grows (e.g. Kerckhaert SX front 3 → 4)', () => {
  assert.deepEqual(warningsFor([shoe({ width_mm: 152, length_mm: 156 }), shoe({ size_label: '1', sort: 1, width_mm: 156, length_mm: 156 })]), []);
});

test('sizes are compared within the same model and position only, in `sort` order', () => {
  // Hind is smaller than front: fine (different position). Rows out of order: sorted first.
  const sizes = [shoe({ size_label: '1', sort: 1, width_mm: 135, length_mm: 130 }), shoe(), shoe({ position: 'hind', width_mm: 100, length_mm: 100 })];
  assert.deepEqual(warningsFor(sizes), []);
});

// ---------------------------------------------------------------------------
// The calculator's data is not affected by the shoe sheets
// ---------------------------------------------------------------------------

test('buildData (size-chart.json) gives exactly the same result with or without the shoe sheets', () => {
  const sizeWb = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['model_id', 'name', 'use_case', 'sold_as', 'product_url', 'image_url', 'active', 'sort_order', 'source'],
      ['alpha', 'Alpha', 'Trail', 'pair', 'https://example.com/a', 'a.jpg', true, 1, 't'],
    ]), 'models');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['model_id', 'size_label', 'size', 'variant', 'length_min_mm', 'length_max_mm', 'width_min_mm', 'width_max_mm', 'active', 'source'],
      ['alpha', '7', '7', 'regular', 66, 75, 61, 70, true, 't'],
    ]), 'sizes');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['key', 'value'], ['tolerance_mm', 2], ['wide_hoof_model', 'alpha'], ['wide_hoof_max_extra_length_mm', 10],
      ['narrow_hoof_model', 'alpha'], ['narrow_hoof_max_below_mm', 20], ['fresh_trim_add_mm', 4],
      ['measure_guide_url', 'https://example.com/m'], ['dealer_finder_url', 'https://example.com/d'], ['data_version', 'v'],
    ]), 'settings');
    return wb;
  };
  const without = buildData(sizeWb(), { generatedAt: 'T' });
  const withShoes = sizeWb();
  // Shoe sheets with an error: must not change or block the size chart.
  const shoeWb = makeWorkbook({ sizes: [shoe({ source_url: null })] });
  for (const name of shoeWb.SheetNames) XLSX.utils.book_append_sheet(withShoes, shoeWb.Sheets[name], name);
  assert.deepEqual(buildData(withShoes, { generatedAt: 'T' }), without);
  assert.ok(buildShoeData(withShoes).errors.length > 0);
});

// ---------------------------------------------------------------------------
// The generated data/shoe-chart.json (from the Excel master)
// ---------------------------------------------------------------------------

test('data/shoe-chart.json: four brands, 113 sizes, rule v1 settings, every size with a source', () => {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data', 'shoe-chart.json'), 'utf8'));
  assert.deepEqual(data.brands.map((b) => b.brand_id), ['kerckhaert', 'mustad', 'werkman', 'stcroix']);
  assert.equal(data.sizes.length, 113);
  assert.deepEqual(
    { ...data.settings, shoe_disclaimer: undefined },
    {
      shoe_width_offset_mm: 0, shoe_length_offset_front_mm: -3, shoe_length_offset_hind_mm: -5,
      shoe_length_offset_both_mm: -4, shoe_fresh_trim_add_mm: 4, shoe_disclaimer: undefined,
    }
  );
  assert.equal(
    data.settings.shoe_disclaimer,
    "This is a guide only and not an exact fit. Your farrier may have shaped or modified the shoe, which changes its measurements. For the best fit, measure your horse's hooves."
  );
  for (const s of data.sizes) {
    assert.ok(s.source_url.startsWith('https://'), `${s.brand_id} ${s.model} ${s.size_label} has no source`);
    assert.ok(Number.isInteger(s.width_mm) && Number.isInteger(s.length_mm));
  }
});
