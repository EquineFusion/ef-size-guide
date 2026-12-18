// Guard: the calculator's results must not change because of the horseshoe converter.
// recommend() (engine.js) with data/size-chart.json is run for every whole millimetre from 40 to 250 mm
// in both length and width (44 521 hooves), and the results are compared with a fingerprint taken
// on 18.12.2026 (engine and size data as in v1.2.1, data version 2026-09-23).
//
// If this test fails after an INTENDED change to engine.js or the size chart (Excel → build-data),
// check that the new recommendations are right, then update EXPECTED below with the new value
// printed in the failure message. If nobody meant to change the calculator: find out why it changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { recommend } from '../src/engine.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED = 'f8e69a6deada9ebdfb30137fbf93016d888d0251fe36aac17d7d53e41fe2b0a2';

test('calculator results are unchanged for every hoof from 40 to 250 mm', () => {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data', 'size-chart.json'), 'utf8'));
  const hash = crypto.createHash('sha256');
  for (let length = 40; length <= 250; length++) {
    for (let width = 40; width <= 250; width++) {
      hash.update(JSON.stringify(recommend({ length, width, unit: 'mm' }, data)));
    }
  }
  assert.equal(hash.digest('hex'), EXPECTED, 'The calculator gives different results than on 18.12.2026 (see the comment at the top).');
});
