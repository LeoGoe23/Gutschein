const assert = require('node:assert/strict');
const { test } = require('node:test');
const { resolveCheckoutDiscount, EARLYBIRD } = require('../lib/resolveCheckoutDiscount');

const validTime = new Date('2026-11-16T12:00:00+01:00');

test('applies EARLYBIRD to qualifying custom and service vouchers for the configured shop', () => {
  for (const purchaseType of ['custom', 'service']) {
    assert.deepEqual(resolveCheckoutDiscount({
      code: ' earlybird ',
      slug: EARLYBIRD.slug,
      purchaseType,
      amountInCents: 10000,
      now: validTime,
    }), {
      code: 'EARLYBIRD',
      discountAmountInCents: 1000,
      paymentAmountInCents: 9000,
    });
  }
});

test('leaves purchases without a discount code unchanged', () => {
  assert.deepEqual(resolveCheckoutDiscount({
    slug: EARLYBIRD.slug,
    purchaseType: 'custom',
    amountInCents: 10000,
    now: validTime,
  }), { code: '', discountAmountInCents: 0, paymentAmountInCents: 10000 });
});

test('rejects unknown, ineligible, under-threshold, and expired codes', () => {
  const request = { code: 'EARLYBIRD', slug: EARLYBIRD.slug, purchaseType: 'custom', amountInCents: 10000, now: validTime };
  assert.throws(() => resolveCheckoutDiscount({ ...request, code: 'UNKNOWN' }), { statusCode: 400 });
  assert.throws(() => resolveCheckoutDiscount({ ...request, slug: 'another-shop' }), { statusCode: 400 });
  assert.throws(() => resolveCheckoutDiscount({ ...request, purchaseType: 'extra' }), { statusCode: 400 });
  assert.throws(() => resolveCheckoutDiscount({ ...request, amountInCents: 9999 }), { statusCode: 400 });
  assert.throws(() => resolveCheckoutDiscount({ ...request, now: new Date(EARLYBIRD.expiresAt + 1) }), { statusCode: 400 });
});

test('is valid through the end of December 10, 2026 in Germany', () => {
  assert.equal(resolveCheckoutDiscount({
    code: 'EARLYBIRD',
    slug: EARLYBIRD.slug,
    purchaseType: 'custom',
    amountInCents: 10000,
    now: new Date(EARLYBIRD.expiresAt),
  }).paymentAmountInCents, 9000);
});
