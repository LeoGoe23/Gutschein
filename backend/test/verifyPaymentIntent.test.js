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
  assert.deepEqual(stripe.calls, [[expected.paymentIntentId, { expand: ['payment_method'] }, { stripeAccount: expected.stripeAccountId }]]);
});

test('accepts a processing SEPA debit but rejects other processing payments', async () => {
  const sepa = createStripe(succeededIntent({ status: 'processing', amount_received: 0, payment_method: { type: 'sepa_debit' } }));
  const result = await verifyPaymentIntent({ ...expected, stripe: sepa });
  assert.equal(result.status, 'processing');

  const card = createStripe(succeededIntent({ status: 'processing', amount_received: 0, payment_method: { type: 'card' } }));
  await assert.rejects(verifyPaymentIntent({ ...expected, stripe: card }), { statusCode: 409 });

  const wrongAmount = createStripe(succeededIntent({ status: 'processing', amount: 100, amount_received: 0, payment_method: { type: 'sepa_debit' } }));
  await assert.rejects(verifyPaymentIntent({ ...expected, stripe: wrongAmount }), { statusCode: 400 });
});

test('rejects processing payments without a SEPA debit', async () => {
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

test('verifies a discounted payment against its full voucher value and discount metadata', async () => {
  const expectedDiscounted = {
    ...expected,
    amountInCents: 9000,
    voucherAmountInCents: 10000,
    discountCode: 'EARLYBIRD',
    discountAmountInCents: 1000,
  };
  const metadata = {
    ...succeededIntent().metadata,
    voucherAmountInCents: '10000',
    discountCode: 'EARLYBIRD',
    discountAmountInCents: '1000',
  };
  const stripe = createStripe(succeededIntent({
    amount: 9000,
    amount_received: 9000,
    metadata,
  }));
  await verifyPaymentIntent({ ...expectedDiscounted, stripe });

  const mismatched = createStripe(succeededIntent({
    amount: 9000,
    amount_received: 9000,
    metadata: { ...metadata, discountAmountInCents: '999' },
  }));
  await assert.rejects(verifyPaymentIntent({ ...expectedDiscounted, stripe: mismatched }), { statusCode: 400 });
});

test('rejects malformed payment IDs without contacting Stripe', async () => {
  const stripe = createStripe(succeededIntent());
  await assert.rejects(verifyPaymentIntent({ ...expected, stripe, paymentIntentId: 'payment_fake' }), { statusCode: 400 });
  assert.equal(stripe.calls.length, 0);
});