const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const firebaseAdmin = require('../lib/firebaseAdmin');

function createFirestore() {
  const documents = new Map();
  let pending = Promise.resolve();

  function reference(path) {
    return {
      id: path.split('/').at(-1),
      path,
      collection(name) { return collection(`${path}/${name}`); },
      async get() {
        const value = documents.get(path);
        return { exists: documents.has(path), data: () => value };
      },
    };
  }

  function collection(path) {
    return {
      doc(id) { return reference(`${path}/${id}`); },
      where(field, operator, value) {
        return {
          limit() {
            return {
              async get() {
                const docs = [...documents.entries()]
                  .filter(([key, data]) => key.startsWith(`${path}/`) && operator === '==' && data[field] === value)
                  .map(([key, data]) => ({ id: key.split('/').at(-1), data: () => data }));
                return { docs };
              },
            };
          },
        };
      },
    };
  }

  return {
    documents,
    collection,
    runTransaction(callback) {
      const result = pending.then(async () => {
        const writes = [];
        const transaction = {
          async getAll(...refs) {
            return refs.map(item => ({ exists: documents.has(item.path), data: () => documents.get(item.path) }));
          },
          update(ref, value) { writes.push({ type: 'update', ref, value }); },
          create(ref, value) { writes.push({ type: 'create', ref, value }); },
        };
        const resultValue = await callback(transaction);
        for (const write of writes) {
          if (write.type === 'create' && documents.has(write.ref.path)) throw new Error('Document already exists');
          documents.set(write.ref.path, { ...(documents.get(write.ref.path) || {}), ...write.value });
        }
        return resultValue;
      });
      pending = result.catch(() => {});
      return result;
    },
  };
}

const firestore = createFirestore();
firestore.documents.set('users/owner-a', { slug: 'shop-a', isDemo: false });
firestore.documents.set('shops/shop-a/verkaufte_gutscheine/voucher-a', {
  gutscheinCode: 'GS-REAL-001',
  betrag: 50,
  eingeloest: false,
});
firestore.documents.set('users/owner-demo', { slug: 'demo-shop', isDemo: true });

firebaseAdmin.getFirebaseAdmin = () => ({
  auth: () => ({
    verifyIdToken: async token => {
      if (!token.startsWith('token-')) throw new Error('Invalid token');
      return { uid: token.slice('token-'.length) };
    },
  }),
  firestore: () => firestore,
});

require('nodemailer').createTransport = () => ({ verify() {}, async sendMail() { return {}; } });
const router = require('../routes/gutscheine');

async function startServer(context) {
  const app = express();
  app.use(express.json());
  app.use('/api/gutscheine', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  context.after(() => server.close());
  return async (body, token) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/gutscheine/shop-redemption`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
}

test('requires login and only allows the authenticated shop owner', async context => {
  const request = await startServer(context);
  const body = { shopSlug: 'shop-a', voucherId: 'voucher-a', action: 'partial', amountCents: 1000, redemptionId: 'owner-request-01' };

  assert.equal((await request(body)).status, 401);
  assert.equal((await request({ ...body, shopSlug: 'another-shop' }, 'token-owner-a')).status, 403);
});

test('redeems part of a real value voucher through the authenticated endpoint', async context => {
  const request = await startServer(context);
  const response = await request({
    shopSlug: 'shop-a',
    voucherId: 'voucher-a',
    action: 'partial',
    amountCents: 1250,
    redemptionId: 'owner-request-02',
  }, 'token-owner-a');

  assert.equal(response.status, 200);
  assert.equal(response.data.voucher.restbetrag, 37.5);
  assert.equal(response.data.voucher.eingeloest, false);
  assert.equal(response.data.voucher.einloesungen.length, 1);
});

test('rejects demo shops on the real redemption endpoint', async context => {
  const request = await startServer(context);
  const response = await request({
    shopSlug: 'demo-shop',
    voucherId: 'voucher-a',
    action: 'full',
    redemptionId: 'owner-request-03',
  }, 'token-owner-demo');

  assert.equal(response.status, 403);
});
