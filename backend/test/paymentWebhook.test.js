const assert = require('node:assert/strict');
const { test } = require('node:test');
const Stripe = require('stripe');
const { createStripeWebhookHandler } = require('../routes/paymentWebhook');

const webhookSecret = 'whsec_local_test_secret';
const stripe = new Stripe('sk_test_webhook_unit_test');

function responseDouble() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function signedRequest(event, secret = webhookSecret) {
  const body = Buffer.from(JSON.stringify(event));
  return {
    body,
    headers: {
      'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload: body, secret }),
    },
  };
}

test('fulfills a signed succeeded PaymentIntent and acknowledges unrelated events', async () => {
  const fulfilled = [];
  const handler = createStripeWebhookHandler({
    stripeFactory: () => stripe,
    secretProvider: () => webhookSecret,
    fulfill: async (...args) => fulfilled.push(args),
  });
  const success = responseDouble();
  await handler(signedRequest({ type: 'payment_intent.succeeded', data: { object: { id: 'pi_test', object: 'payment_intent' } } }), success);
  assert.equal(success.statusCode, 200);
  assert.deepEqual(fulfilled, [['pi_test', '']]);

  const ignored = responseDouble();
  await handler(signedRequest({ type: 'payment_intent.processing', data: { object: { id: 'pi_pending' } } }), ignored);
  assert.equal(ignored.statusCode, 200);
  assert.equal(ignored.body.ignored, true);
  assert.equal(fulfilled.length, 1);
});

test('rejects an invalid signature before calling fulfillment', async () => {
  let fulfilled = false;
  const handler = createStripeWebhookHandler({
    stripeFactory: () => stripe,
    secretProvider: () => webhookSecret,
    fulfill: async () => { fulfilled = true; },
  });
  const request = signedRequest({ type: 'payment_intent.succeeded', data: { object: { id: 'pi_test' } } });
  request.headers['stripe-signature'] = 't=0,v1=invalid';
  const response = responseDouble();

  await handler(request, response);
  assert.equal(response.statusCode, 400);
  assert.equal(fulfilled, false);
});

test('accepts a connected-account destination signature from the secondary secret', async () => {
  const fulfilled = [];
  const handler = createStripeWebhookHandler({
    stripeFactory: () => stripe,
    secretProvider: () => [webhookSecret, 'whsec_connected_secret'],
    fulfill: async (...args) => fulfilled.push(args),
  });
  const response = responseDouble();
  await handler(signedRequest({
    type: 'payment_intent.succeeded',
    account: 'acct_connected',
    data: { object: { id: 'pi_connected', object: 'payment_intent' } },
  }, 'whsec_connected_secret'), response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(fulfilled, [['pi_connected', 'acct_connected']]);
});

test('returns a retryable server error when fulfillment fails', async () => {
  const handler = createStripeWebhookHandler({
    stripeFactory: () => stripe,
    secretProvider: () => webhookSecret,
    fulfill: async () => { throw new Error('Firestore unavailable'); },
  });
  const response = responseDouble();

  await handler(signedRequest({ type: 'payment_intent.succeeded', data: { object: { id: 'pi_test' } } }), response);
  assert.equal(response.statusCode, 500);
});