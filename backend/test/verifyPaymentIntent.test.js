const assert = require('node:assert/strict');
const { test } = require('node:test');
const { verifyPaymentIntent } = require('../lib/verifyPaymentIntent');

const expected = {
  paymentIntentId: 'pi_sandbox123',
  amountInCents: 2500,
  slug: 'shop123',
  stripeAccountId: 'acct_sandbox123',
  purchaseType: 'service',
  voucherKind: 'service',
  voucherTitle: 'Massage 60 Minuten',
  extraSlug: '',
};

function createStripe(paymentIntent) {
  const calls = [];
  return {
    calls,
    paymentIntents: {
      async retrieve(...args) {
        calls.push(args);
        return { ...paymentIntent };
      },
    },
  };
}

function succeededIntent(overrides = {}) {
  return {
    id: expected.paymentIntentId,
    status: 'succeeded',
    currency: 'eur',
    amount: expected.amountInCents,
    amount_received: expected.amountInCents,
    metadata: {
      slug: expected.slug,
      purchaseType: expected.purchaseType,
      voucherKind: expected.voucherKind,
      voucherTitle: expected.voucherTitle,
      extraSlug: expected.extraSlug,
    },
    ...overrides,
  };
}

test('accepts only a succeeded, matching EUR payment and retrieves it in the connected account', async () => {
  const stripe = createStripe(succeededIntent());
  const result = await verifyPaymentIntent({ ...expected, stripe });

  assert.equal(result.status, 'succeeded');
  assert.deepEqual(stripe.calls, [[expected.paymentIntentId, {}, { stripeAccount: expected.stripeAccountId }]]);
});

test('rejects processing payments', async () => {
  const stripe = createStripe(succeededIntent({ status: 'processing' }));
  await assert.rejects(verifyPaymentIntent({ ...expected, stripe }), { statusCode: 409 });
});

test('rejects mismatched amount, currency, shop, title, and offer', async () => {
  for (const changes of [
    { amount_received: 100 },
    { currency: 'usd' },
    { metadata: { ...succeededIntent().metadata, slug: 'another-shop' } },
    { metadata: { ...succeededIntent().metadata, voucherTitle: 'Other voucher' } },
    { metadata: { ...succeededIntent().metadata, extraSlug: 'other-offer' } },
  ]) {
    const stripe = createStripe(succeededIntent(changes));
    await assert.rejects(verifyPaymentIntent({ ...expected, stripe }));
  }
});

test('rejects malformed payment IDs without contacting Stripe', async () => {
  const stripe = createStripe(succeededIntent());
  await assert.rejects(verifyPaymentIntent({ ...expected, stripe, paymentIntentId: 'payment_fake' }), { statusCode: 400 });
  assert.equal(stripe.calls.length, 0);
});