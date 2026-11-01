const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const { createStripeFeesRouter } = require('../routes/stripeFees');

async function startServer(options) {
  const app = express();
  app.use('/fees', createStripeFeesRouter(options));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();

  return {
    server,
    request: (path, token) => fetch(`http://127.0.0.1:${address.port}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  };
}

function createAdmin({ accountId = 'acct_shop123', validToken = true, isAdmin = false } = {}) {
  return () => ({
    auth: () => ({
      verifyIdToken: async (token) => {
        if (!validToken || token !== 'shop-token') throw new Error('invalid token');
        return { uid: 'shop-user' };
      },
    }),
    firestore: () => ({
      collection: () => ({
        doc: (uid) => ({
          get: async () => ({
            exists: uid === 'shop-user' || (isAdmin && uid === 'shop-target'),
            data: () => uid === 'shop-user'
              ? { isAdmin, Checkout: { StripeAccountId: accountId } }
              : { Checkout: { StripeAccountId: 'acct_target456' } },
          }),
        }),
      }),
    }),
  });
}

test('requires a Firebase login before requesting Stripe fees', async (t) => {
  const { server, request } = await startServer({ firebaseAdminProvider: createAdmin() });
  t.after(() => server.close());

  const response = await request('/fees/monthly?fromMonth=2025-01');
  assert.equal(response.status, 401);
});

test('loads fees only for the connected account attached to the authenticated shop', async (t) => {
  let stripeOptions;
  const stripe = {
    balanceTransactions: {
      async list() {
        return {
          data: [{
            id: 'txn_fee',
            created: Math.floor(new Date('2025-01-12T12:00:00Z').getTime() / 1000),
            fee: 80,
            fee_details: [{ type: 'stripe_fee', amount: 80 }],
          }],
          has_more: false,
        };
      },
    },
    applicationFees: {
      async list() {
        return { data: [], has_more: false };
      },
    },
  };
  const { server, request } = await startServer({
    firebaseAdminProvider: createAdmin(),
    stripeFactory: () => {
      const connectedList = stripe.balanceTransactions.list;
      stripe.balanceTransactions.list = async (params, options) => {
        stripeOptions = options;
        return connectedList(params, options);
      };
      return stripe;
    },
  });
  t.after(() => server.close());

  const response = await request('/fees/monthly?fromMonth=2025-01', 'shop-token');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    feesByMonth: { '2025-01': 80 },
    applicationFeesByMonth: {},
  });
  assert.deepEqual(stripeOptions, { stripeAccount: 'acct_shop123' });
});

test('does not allow a request with an invalid Firebase token', async (t) => {
  const { server, request } = await startServer({ firebaseAdminProvider: createAdmin({ validToken: false }) });
  t.after(() => server.close());

  const response = await request('/fees/monthly?fromMonth=2025-01', 'shop-token');
  assert.equal(response.status, 401);
});

test('allows an admin preview to load the selected shop but blocks shop users from targeting another shop', async (t) => {
  let requestedAccount;
  const stripe = {
    balanceTransactions: {
      async list(_params, options) {
        requestedAccount = options.stripeAccount;
        return { data: [], has_more: false };
      },
    },
    applicationFees: {
      async list() {
        return { data: [], has_more: false };
      },
    },
  };
  const { server, request } = await startServer({
    firebaseAdminProvider: createAdmin({ isAdmin: true }),
    stripeFactory: () => stripe,
  });
  t.after(() => server.close());

  const response = await request('/fees/monthly?fromMonth=2025-01&shopUserId=shop-target', 'shop-token');
  assert.equal(response.status, 200);
  assert.equal(requestedAccount, 'acct_target456');
});

test('does not allow a shop user to request another shop\'s Stripe fees', async (t) => {
  const { server, request } = await startServer({ firebaseAdminProvider: createAdmin() });
  t.after(() => server.close());

  const response = await request('/fees/monthly?fromMonth=2025-01&shopUserId=shop-target', 'shop-token');
  assert.equal(response.status, 403);
});

test('monthly fees use the active Stripe mode without calling the live settlement client', async (t) => {
  const { createStripeClient } = require('../lib/stripeRuntime');
  const requestedKeys = [];
  let requestedAccount;
  const { server, request } = await startServer({
    firebaseAdminProvider: createAdmin(),
    stripeFactory: () => createStripeClient({
      STRIPE_TEST_MODE: 'true',
      STRIPE_TEST_SECRET_KEY: 'sk_test_example',
      STRIPE_SECRET_KEY: 'sk_live_example',
    }, key => {
      requestedKeys.push(key);
      return {
        balanceTransactions: {
          async list(_params, options) {
            requestedAccount = options.stripeAccount;
            return { data: [], has_more: false };
          },
        },
        applicationFees: { async list() { return { data: [], has_more: false }; } },
      };
    }),
    settlementStripeFactory: () => { throw new Error('Live settlement client must not be used.'); },
  });
  t.after(() => server.close());
  const response = await request('/fees/monthly?fromMonth=2025-01', 'shop-token');
  assert.equal(response.status, 200);
  assert.deepEqual(requestedKeys, ['sk_test_example']);
  assert.equal(requestedAccount, 'acct_shop123');
});