// converter-analytics.js
// Analytics helpers for the horseshoe converter (converter.js). Pure functions, no DOM – tested in Node.
// Sending itself uses sendEvent() from analytics.js (only if the page has GA4 / gtag).

import { resultType } from './analytics.js';

/** One key per unique choice: the shoe + "freshly trimmed". */
export function shoeConvertKey(input) {
  return [input.brandId, input.model, input.position, input.sizeLabel, input.freshlyTrimmed ? 'fresh' : 'plain'].join('|');
}

/**
 * Returns a function that answers "send this one?": true the first time a key is seen, false after that.
 * Used so sizeguide_shoe_convert is sent only once per unique combination (shoe + freshly trimmed)
 * per page view, and the numbers are not inflated when a customer tries several choices back and forth.
 */
export function createOncePerKey() {
  const seen = new Set();
  return (key) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
}

/** Parameters for sizeguide_shoe_convert. No personal data. */
export function shoeConvertEvent(input, result) {
  return {
    brand: input.brandId,
    model: input.model,
    position: input.position,
    size: input.sizeLabel,
    fresh_trim: input.freshlyTrimmed ? 'yes' : 'no',
    result_type: resultType(result),
    source: 'converter',
  };
}
