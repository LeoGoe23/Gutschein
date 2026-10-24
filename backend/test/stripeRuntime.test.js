const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createLiveStripeClient, createStripeClient, getStripeConfig, getStripeWebhookSecrets } = require('../lib/stripeRuntime');

test('selects the sandbox key when the single mode switch is enabled', () => {
  const config = getStripeConfig({
    STRIPE_TEST_MODE: 'true',
    STRIPE_TEST_SECRET_KEY: 'sk_test_sandbox',
    STRIPE_SECRET_KEY: 'sk_live_production',
  });

  assert.deepEqual(config, { testMode: true, secretKey: 'sk_test_sandbox' });
});

test('selects live by default and supports restricted Stripe keys', () => {
  const config = getStripeConfig({ STRIPE_SECRET_KEY: 'rk_live_production' });

  assert.deepEqual(config, { testMode: false, secretKey: 'rk_live_production' });
});

test('rejects a missing key or a key from the wrong Stripe mode', () => {
  assert.throws(() => getStripeConfig({ STRIPE_TEST_MODE: 'true' }), /Schlüssel fehlt/);
  assert.throws(() => getStripeConfig({ STRIPE_TEST_MODE: 'true', STRIPE_TEST_SECRET_KEY: 'sk_live_wrong' }), /passt nicht/);
  assert.throws(() => getStripeConfig({ STRIPE_SECRET_KEY: 'sk_test_wrong' }), /passt nicht/);
  assert.throws(() => getStripeConfig({ STRIPE_TEST_MODE: 'yes', STRIPE_TEST_SECRET_KEY: 'sk_test_key' }), /muss true oder false sein/);
});

test('creates the Stripe SDK client with the selected key', () => {
  let receivedKey;
  const client = createStripeClient({
    STRIPE_TEST_MODE: 'true',
    STRIPE_TEST_SECRET_KEY: 'sk_test_sandbox',
  }, (key) => {
    receivedKey = key;
    return { key };
  });

  assert.equal(receivedKey, 'sk_test_sandbox');
  assert.deepEqual(client, { key: 'sk_test_sandbox' });
});

test('creates a live Stripe client without changing the global sandbox setting', () => {
  let receivedKey;
  const env = {
    STRIPE_TEST_MODE: 'true',
    STRIPE_TEST_SECRET_KEY: 'sk_test_sandbox',
    STRIPE_SECRET_KEY: 'sk_live_production',
  };

  const client = createLiveStripeClient(env, (key) => {
    receivedKey = key;
    return { key };
  });

  assert.equal(receivedKey, 'sk_live_production');
  assert.equal(env.STRIPE_TEST_MODE, 'true');
  assert.deepEqual(client, { key: 'sk_live_production' });
});

test('loads platform and connected-account webhook secrets for the selected mode', () => {
  assert.deepEqual(getStripeWebhookSecrets({
    STRIPE_TEST_MODE: 'true',
    STRIPE_TEST_SECRET_KEY: 'sk_test_sandbox',
    STRIPE_TEST_WEBHOOK_SECRET: 'whsec_test_platform',
    STRIPE_TEST_CONNECTED_WEBHOOK_SECRET: 'whsec_test_connected',
    STRIPE_WEBHOOK_SECRET: 'whsec_live_platform',
  }), ['whsec_test_platform', 'whsec_test_connected']);

  assert.deepEqual(getStripeWebhookSecrets({
    STRIPE_SECRET_KEY: 'sk_live_production',
    STRIPE_WEBHOOK_SECRET: 'whsec_live_platform',
    STRIPE_CONNECTED_WEBHOOK_SECRET: 'whsec_live_connected',
  }), ['whsec_live_platform', 'whsec_live_connected']);
});