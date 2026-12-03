const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MAX_CART_ITEMS, resolveCartCheckout } = require('../lib/cartCheckout');

const shopData = {
  slug: 'VIQ3KQ',
  Provision: 0.08,
  Checkout: {
    Freibetrag: true,
    StripeAccountId: 'acct_test123',
    Gutscheinarten: {},
    ExtraOffer: {
      enabled: true,
      slug: 'extra-spa',
      voucherTitle: 'Spa Extra',
      voucherDescription: 'Extra',
      voucherAmount: 50,
      voucherType: 'dienstleistung',
    },
  },
};

const now = new Date('2026-06-01T10:00:00Z');
const customItem = (amountInCents) => ({ amountInCents, purchaseType: 'custom', voucherTitle: 'Freier Betrag' });

test('rejects an empty cart', () => {
  assert.throws(() => resolveCartCheckout(shopData, { items: [], slug: shopData.slug }), /Der Warenkorb ist leer/);
  assert.throws(() => resolveCartCheckout(shopData, { items: undefined, slug: shopData.slug }), /Der Warenkorb ist leer/);
});

test('allows up to the maximum number of cart items and rejects one more', () => {
  const maxItems = Array.from({ length: MAX_CART_ITEMS }, () => customItem(2500));
  const cart = resolveCartCheckout(shopData, { items: maxItems, slug: shopData.slug });
  assert.equal(cart.lines.length, MAX_CART_ITEMS);

  assert.throws(
    () => resolveCartCheckout(shopData, { items: [...maxItems, customItem(2500)], slug: shopData.slug }),
    /maximal 10 Gutscheine/
  );
});

test('splits the discount across lines so the shares add up to the Stripe amount', () => {
  const cart = resolveCartCheckout(shopData, {
    items: [customItem(10000), customItem(10000), customItem(10001)],
    discountCode: 'earlybird',
    slug: shopData.slug,
    now,
  });

  assert.equal(cart.totalInCents, 30001);
  assert.equal(cart.discountAmountInCents, 3000);
  assert.equal(cart.paymentAmountInCents, 27001);
  assert.equal(cart.lines.reduce((sum, line) => sum + line.discountAmountInCents, 0), 3000);
  assert.equal(cart.lines.reduce((sum, line) => sum + line.paymentAmountInCents, 0), cart.paymentAmountInCents);
  cart.lines.forEach((line) => {
    assert.equal(line.amountInCents - line.discountAmountInCents, line.paymentAmountInCents);
    assert.equal(line.discountCode, 'EARLYBIRD');
  });
  assert.equal(cart.lines[0].amountInCents, 10000, 'Gutscheinwert bleibt voll erhalten');
});

test('keeps every line at full value and without discount when no code is given', () => {
  const cart = resolveCartCheckout(shopData, { items: [customItem(2500), customItem(3000)], slug: shopData.slug, now });

  assert.equal(cart.discountAmountInCents, 0);
  assert.equal(cart.paymentAmountInCents, 5500);
  cart.lines.forEach((line) => {
    assert.equal(line.discountCode, '');
    assert.equal(line.discountAmountInCents, 0);
    assert.equal(line.paymentAmountInCents, line.amountInCents);
  });
});

test('rejects the discount code when the cart contains an extra offer', () => {
  assert.throws(
    () => resolveCartCheckout(shopData, {
      items: [
        customItem(10000),
        { amountInCents: 5000, purchaseType: 'extra', extraSlug: 'extra-spa' },
      ],
      discountCode: 'EARLYBIRD',
      slug: shopData.slug,
      now,
    }),
    /gilt nicht für diesen Gutschein/
  );
});

test('rejects the discount code below the minimum cart total', () => {
  assert.throws(
    () => resolveCartCheckout(shopData, {
      items: [customItem(2500), customItem(2500)],
      discountCode: 'EARLYBIRD',
      slug: shopData.slug,
      now,
    }),
    /ab einem Gutscheinwert von 100 €/
  );
});
