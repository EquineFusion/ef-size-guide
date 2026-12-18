// Tests for src/converter-analytics.js – the converter's GA4 event.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shoeConvertKey, createOncePerKey, shoeConvertEvent } from '../src/converter-analytics.js';
import { recommendFromShoe } from '../src/shoe-convert.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const shoeData = JSON.parse(fs.readFileSync(path.join(root, 'data', 'shoe-chart.json'), 'utf8'));
const sizeData = JSON.parse(fs.readFileSync(path.join(root, 'data', 'size-chart.json'), 'utf8'));

const shoe = (o = {}) => ({ brandId: 'kerckhaert', model: 'DF', position: 'front', sizeLabel: '0', freshlyTrimmed: false, ...o });

test('sizeguide_shoe_convert is sent only once per unique shoe + freshly trimmed per page view', () => {
  const firstTime = createOncePerKey();
  const sent = [];
  // A customer trying choices back and forth: 0 → 1 → 0 → 0 freshly trimmed → 0 again → 1 again.
  for (const input of [shoe(), shoe({ sizeLabel: '1' }), shoe(), shoe({ freshlyTrimmed: true }), shoe(), shoe({ sizeLabel: '1' })]) {
    if (firstTime(shoeConvertKey(input))) sent.push(`${input.sizeLabel}${input.freshlyTrimmed ? ' fresh' : ''}`);
  }
  assert.deepEqual(sent, ['0', '1', '0 fresh']);
});

test('the key separates every part of the choice', () => {
  const keys = new Set([
    shoe(), shoe({ brandId: 'mustad' }), shoe({ model: 'SX-7' }), shoe({ position: 'hind' }),
    shoe({ sizeLabel: '1' }), shoe({ freshlyTrimmed: true }),
  ].map(shoeConvertKey));
  assert.equal(keys.size, 6);
  assert.equal(shoeConvertKey(shoe({ freshlyTrimmed: undefined })), shoeConvertKey(shoe()));
});

test('each page view (new createOncePerKey) starts again', () => {
  const pageOne = createOncePerKey();
  const pageTwo = createOncePerKey();
  assert.equal(pageOne(shoeConvertKey(shoe())), true);
  assert.equal(pageOne(shoeConvertKey(shoe())), false);
  assert.equal(pageTwo(shoeConvertKey(shoe())), true);
});

test('event parameters: shoe, fresh_trim, result_type and source; no personal data', () => {
  const input = shoe();
  const params = shoeConvertEvent(input, recommendFromShoe(input, shoeData, sizeData));
  assert.deepEqual(params, {
    brand: 'kerckhaert', model: 'DF', position: 'front', size: '0', fresh_trim: 'no', result_type: 'outside_wide', source: 'converter',
  });
  const noMatch = shoe({ sizeLabel: '6', freshlyTrimmed: true });
  assert.equal(shoeConvertEvent(noMatch, recommendFromShoe(noMatch, shoeData, sizeData)).result_type, 'no_match');
  assert.equal(shoeConvertEvent(noMatch, recommendFromShoe(noMatch, shoeData, sizeData)).fresh_trim, 'yes');
});
