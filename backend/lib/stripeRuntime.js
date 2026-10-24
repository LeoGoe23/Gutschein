function getStripeConfig(env = process.env) {
  const mode = env.STRIPE_TEST_MODE ?? 'false';
  if (mode !== 'true' && mode !== 'false') {
    throw new Error('STRIPE_TEST_MODE muss true oder false sein.');
  }

  const testMode = mode === 'true';
  const secretKey = testMode ? env.STRIPE_TEST_SECRET_KEY : env.STRIPE_SECRET_KEY;
  const allowedPrefixes = testMode ? ['sk_test_', 'rk_test_'] : ['sk_live_', 'rk_live_'];

  if (!secretKey) {
    throw new Error(`Stripe-${testMode ? 'Sandbox' : 'Live'}-Schlüssel fehlt.`);
  }
  if (!allowedPrefixes.some((prefix) => secretKey.startsWith(prefix))) {
    throw new Error(`Der Stripe-Schlüssel passt nicht zum ${testMode ? 'Sandbox' : 'Live'}-Modus.`);
  }

  return { testMode, secretKey };
}

function createStripeClient(env = process.env, stripeFactory = require('stripe')) {
  const { secretKey } = getStripeConfig(env);
  return stripeFactory(secretKey);
}

function createLiveStripeClient(env = process.env, stripeFactory = require('stripe')) {
  return createStripeClient({ ...env, STRIPE_TEST_MODE: 'false' }, stripeFactory);
}

function getStripeWebhookSecrets(env = process.env) {
  const { testMode } = getStripeConfig(env);
  const secrets = testMode
    ? [env.STRIPE_TEST_WEBHOOK_SECRET, env.STRIPE_TEST_CONNECTED_WEBHOOK_SECRET]
    : [env.STRIPE_WEBHOOK_SECRET, env.STRIPE_CONNECTED_WEBHOOK_SECRET];
  const configuredSecrets = [...new Set(secrets.filter((secret) => typeof secret === 'string' && secret.trim()))];
  if (!configuredSecrets.length) {
    throw new Error(`Stripe-${testMode ? 'Sandbox' : 'Live'}-Webhook-Secret fehlt.`);
  }
  return configuredSecrets;
}

function getStripeWebhookSecret(env = process.env) {
  return getStripeWebhookSecrets(env)[0];
}

module.exports = { createLiveStripeClient, createStripeClient, getStripeConfig, getStripeWebhookSecret, getStripeWebhookSecrets };