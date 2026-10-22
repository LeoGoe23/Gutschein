const assert = require('node:assert/strict');
const { test } = require('node:test');
const { resolveCheckoutPurchase } = require('../lib/resolveCheckoutPurchase');

const shop = {
  Provision: 0.08,
  Checkout: {
    StripeAccountId: 'acct_test',
    Freibetrag: true,
    Gutscheinarten: {
      massage: {
        typ: 'dienstleistung',
        name: 'Massage',
        preis: '75',
        varianten: [{ name: '60 Minuten', preis: '75' }, { name: '90 Minuten', preis: '110' }],
      },
    },
    ExtraOffer: {
      enabled: true,
      slug: 'extra-test',
      voucherTitle: 'Workshop',
      voucherAmount: 45,
    },
  },
};

test('resolves an exact service price, shop commission, and connected account', () => {
  assert.deepEqual(resolveCheckoutPurchase(shop, {
    amountInCents: 7500,
    purchaseType: 'service',
    voucherTitle: 'Massage - 60 Minuten',
  }), {
    amountInCents: 7500,
    extraSlug: '',
    provision: 0.08,
    stripeAccountId: 'acct_test',
    purchaseType: 'service',
    voucherKind: 'service',
    voucherTitle: 'Massage - 60 Minuten',
    voucherDescription: 'Massage',
  });
});

test('allows a customer-selected amount only when the shop enables free-value vouchers', () => {
  const result = resolveCheckoutPurchase(shop, {
    amountInCents: 1234,
    purchaseType: 'custom',
    voucherTitle: 'Freier Betrag',
  });
  assert.equal(result.amountInCents, 1234);
  assert.throws(() => resolveCheckoutPurchase({ Checkout: { Freibetrag: false } }, {
    amountInCents: 1234,
    purchaseType: 'custom',
    voucherTitle: 'Freier Betrag',
  }), { statusCode: 400 });
});

test('rejects demo shops from normal purchase resolution unless explicitly allowed internally', () => {
  const demoShop = { ...shop, isDemo: true };
  const request = { amountInCents: 2500, purchaseType: 'custom', voucherTitle: 'Freier Betrag' };

  assert.throws(() => resolveCheckoutPurchase(demoShop, request), { statusCode: 403 });
  assert.equal(resolveCheckoutPurchase(demoShop, { ...request, allowDemo: true }).amountInCents, 2500);
});

test('resolves only the enabled extra offer belonging to the requested slug', () => {
  const result = resolveCheckoutPurchase(shop, {
    amountInCents: 4500,
    purchaseType: 'extra',
    extraSlug: 'extra-test',
  });
  assert.equal(result.voucherTitle, 'Workshop');
  assert.equal(result.voucherDescription, '');
  assert.equal(result.voucherKind, 'custom');
  assert.throws(() => resolveCheckoutPurchase(shop, {
    amountInCents: 100,
    purchaseType: 'extra',
    extraSlug: 'extra-test',
  }), { statusCode: 400 });
  assert.throws(() => resolveCheckoutPurchase(shop, {
    amountInCents: 4500,
    purchaseType: 'extra',
    extraSlug: 'other',
  }), { statusCode: 404 });
});

test('rejects browser-supplied service prices that differ from Firestore', () => {
  assert.throws(() => resolveCheckoutPurchase(shop, {
    amountInCents: 1,
    purchaseType: 'service',
    voucherTitle: 'Massage - 60 Minuten',
  }), { statusCode: 400 });
  assert.throws(() => resolveCheckoutPurchase(shop, {
    amountInCents: 7500,
    purchaseType: 'service',
    voucherTitle: 'Invented service',
  }), { statusCode: 400 });
});