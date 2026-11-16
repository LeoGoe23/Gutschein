const assert = require('node:assert/strict');
const { test } = require('node:test');
const { getStripeMonthlyApplicationFees, getStripeMonthlyFeeBreakdown, getStripeMonthlyFees } = require('../lib/stripeMonthlyFees');

function unixDate(value) {
  return Math.floor(new Date(value).getTime() / 1000);
}

test('groups Stripe processing fees by month and paginates within the connected account', async () => {
  const calls = [];
  const pages = [
    {
      data: [
        { id: 'txn_jan', created: unixDate('2025-01-14T12:00:00Z'), fee: 99, fee_details: [{ type: 'stripe_fee', amount: 79 }, { type: 'application_fee', amount: 20 }] },
        { id: 'txn_feb', created: unixDate('2025-02-03T12:00:00Z'), fee: 110, fee_details: [{ type: 'stripe_fee', amount: 110 }] },
      ],
      has_more: true,
    },
    {
      data: [{ id: 'txn_jan_2', created: unixDate('2025-01-20T12:00:00Z'), fee: 70 }],
      has_more: false,
    },
  ];
  const stripe = {
    balanceTransactions: {
      async list(...args) {
        calls.push(args);
        return pages.shift();
      },
    },
  };

  const fees = await getStripeMonthlyFees({
    stripe,
    stripeAccountId: 'acct_connected123',
    fromMonth: '2025-01',
    now: new Date('2025-02-10T12:00:00Z'),
  });

  assert.deepEqual(fees, { '2025-01': 149, '2025-02': 110 });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0][0], {
    created: { gte: unixDate('2025-01-01T00:00:00Z'), lt: unixDate('2025-03-01T00:00:00Z') },
    limit: 100,
  });
  assert.deepEqual(calls[0][1], { stripeAccount: 'acct_connected123' });
  assert.equal(calls[1][0].starting_after, 'txn_feb');
});

test('includes standalone Stripe fees such as Radar charges in the monthly fee total', async () => {
  const stripe = {
    balanceTransactions: {
      async list() {
        return {
          data: [
            { id: 'txn_charge', type: 'charge', created: unixDate('2025-01-14T12:00:00Z'), fee: 100, fee_details: [{ type: 'stripe_fee', amount: 100 }] },
            { id: 'txn_radar', type: 'stripe_fee', created: unixDate('2025-01-15T12:00:00Z'), amount: -15, fee: 0, fee_details: [] },
          ],
          has_more: false,
        };
      },
    },
  };

  const fees = await getStripeMonthlyFees({
    stripe,
    stripeAccountId: 'acct_connected123',
    fromMonth: '2025-01',
    now: new Date('2025-02-10T12:00:00Z'),
  });

  assert.deepEqual(fees, { '2025-01': 115 });
});

test('separates Radar fees from other Stripe fees in the breakdown', async () => {
  const stripe = {
    balanceTransactions: {
      async list() {
        return {
          data: [
            { id: 'txn_charge', type: 'charge', created: unixDate('2025-01-14T12:00:00Z'), fee: 100, fee_details: [{ type: 'stripe_fee', amount: 100 }] },
            { id: 'txn_radar_1', type: 'stripe_fee', created: unixDate('2025-01-15T12:00:00Z'), amount: -5, fee: 0, fee_details: [], description: 'Radar (2025-01-14): Standard' },
            { id: 'txn_radar_2', type: 'stripe_fee', created: unixDate('2025-02-01T12:00:00Z'), amount: -10, fee: 0, fee_details: [], description: 'Radar (2025-01-31): Standard' },
            { id: 'txn_other_fee', type: 'stripe_fee', created: unixDate('2025-01-16T12:00:00Z'), amount: -7, fee: 0, fee_details: [], description: 'Monatliche Gebühr' },
          ],
          has_more: false,
        };
      },
    },
  };

  const breakdown = await getStripeMonthlyFeeBreakdown({
    stripe,
    stripeAccountId: 'acct_connected123',
    fromMonth: '2025-01',
    now: new Date('2025-02-10T12:00:00Z'),
  });

  assert.deepEqual(breakdown, {
    feesByMonth: { '2025-01': 112, '2025-02': 10 },
    radarFeesByMonth: { '2025-01': 5, '2025-02': 10 },
  });
});

test('rejects invalid or excessively old month ranges before calling Stripe', async () => {
  const stripe = { balanceTransactions: { list: async () => assert.fail('Stripe should not be called') } };
  const options = { stripe, stripeAccountId: 'acct_connected123', now: new Date('2025-02-10T12:00:00Z') };

  await assert.rejects(getStripeMonthlyFees({ ...options, fromMonth: '2025-13' }), { statusCode: 400 });
  await assert.rejects(getStripeMonthlyFees({ ...options, fromMonth: '2022-01' }), { statusCode: 400 });
  await assert.rejects(getStripeMonthlyFees({ ...options, stripeAccountId: 'acct;other', fromMonth: '2025-01' }), { statusCode: 409 });
});

test('groups actual application fees by connected account and subtracts refunds', async () => {
  const calls = [];
  const pages = [
    {
      data: [
        { id: 'fee_jan', account: 'acct_connected123', created: unixDate('2025-01-14T12:00:00Z'), amount: 250, amount_refunded: 50, currency: 'eur' },
        { id: 'fee_other_shop', account: 'acct_other', created: unixDate('2025-01-15T12:00:00Z'), amount: 900, amount_refunded: 0, currency: 'eur' },
      ],
      has_more: true,
    },
    {
      data: [{ id: 'fee_feb', account: { id: 'acct_connected123' }, created: unixDate('2025-02-03T12:00:00Z'), amount: 300, amount_refunded: 0, currency: 'eur' }],
      has_more: false,
    },
  ];
  const stripe = {
    applicationFees: {
      async list(...args) {
        calls.push(args);
        return pages.shift();
      },
    },
  };

  const fees = await getStripeMonthlyApplicationFees({
    stripe,
    stripeAccountId: 'acct_connected123',
    fromMonth: '2025-01',
    now: new Date('2025-02-10T12:00:00Z'),
  });

  assert.deepEqual(fees, {
    '2025-01': { gross: 250, refunded: 50, net: 200 },
    '2025-02': { gross: 300, refunded: 0, net: 300 },
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0].created.gte, unixDate('2025-01-01T00:00:00Z'));
  assert.equal(calls[1][0].starting_after, 'fee_other_shop');
});
