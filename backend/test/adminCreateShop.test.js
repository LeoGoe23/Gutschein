const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
const firebaseAdmin = require('../lib/firebaseAdmin');

let users;
let authUsers;
let failShopWrite;
let rejectAdmin;
let createdUserCount;
let uploadedFiles;

const adminMock = {
  auth: () => ({
    async verifyIdToken(token) {
      assert.equal(token, 'admin-token');
      return { uid: 'admin-uid' };
    },
    async createUser(data) {
      if (authUsers.has(data.email)) {
        const error = new Error('Email exists');
        error.code = 'auth/email-already-exists';
        throw error;
      }
      const record = { uid: `shop-uid-${++createdUserCount}`, ...data };
      authUsers.set(data.email, record);
      return record;
    },
    async generatePasswordResetLink(email) {
      return `https://example.test/reset?email=${encodeURIComponent(email)}`;
    },
    async deleteUser(uid) {
      for (const [email, user] of authUsers) {
        if (user.uid === uid) authUsers.delete(email);
      }
    },
  }),
  firestore: () => ({
    collection(collectionName) {
      assert.equal(collectionName, 'users');
      return {
        doc(id) {
          return {
            async get() {
              if (id === 'admin-uid') {
                return { exists: !rejectAdmin, data: () => ({ isAdmin: !rejectAdmin }) };
              }
              return { exists: users.has(id), data: () => users.get(id) };
            },
            async set(data) {
              if (failShopWrite) throw new Error('Firestore unavailable');
              users.set(id, data);
            },
            async update(fields) {
              if (!users.has(id)) throw new Error('Shop not found');
              const user = users.get(id);
              user.Checkout = { ...user.Checkout, BildURL: fields['Checkout.BildURL'] };
              users.set(id, user);
            },
          };
        },
        where(field, operator, value) {
          assert.deepEqual([field, operator], ['slug', '==']);
          return {
            limit() {
              return {
                async get() {
                  const docs = [...users.values()].filter((user) => user.slug === value);
                  return { empty: docs.length === 0, docs };
                },
              };
            },
          };
        },
      };
    },
  }),
  storage: () => ({
    bucket(bucketName) {
      assert.equal(bucketName, 'test-bucket');
      return {
        file(path) {
          return {
            async save(buffer, options) {
              uploadedFiles.set(path, { buffer, options });
            },
            async delete() {
              uploadedFiles.delete(path);
            },
          };
        },
      };
    },
  }),
};

firebaseAdmin.getFirebaseAdmin = () => adminMock;
const express = require('express');
const router = require('../routes/admin');

beforeEach(() => {
  users = new Map();
  authUsers = new Map();
  failShopWrite = false;
  rejectAdmin = false;
  createdUserCount = 0;
  uploadedFiles = new Map();
  process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';
});

async function requestRoute(context, path, body, authorization = 'Bearer admin-token') {
  const app = express();
  app.use(express.json());
  app.use('/api/admin', router);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  context.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin${path}`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test('creates an auth account and a complete shop document with a reset link', async (context) => {
  const result = await requestRoute(context, '/shops', {
    email: '  Shop@Example.com ',
    firstName: 'Ada',
    lastName: 'Lovelace',
    companyName: 'Analytical Shop',
    industry: 'Wellness',
    companyImageDataUrl: 'data:image/png;base64,aGVsbG8=',
  });

  assert.equal(result.status, 201);
  assert.equal(result.body.email, 'shop@example.com');
  assert.match(result.body.slug, /^[A-Z0-9]{6}$/);
  assert.match(result.body.passwordResetLink, /shop%40example.com/);
  assert.equal(authUsers.get('shop@example.com').displayName, 'Ada Lovelace');

  const shop = users.get(result.body.uid);
  assert.equal(shop.registrationFinished, true);
  assert.deepEqual(Object.keys(shop.Einnahmen.monatlich), [new Date().toISOString().slice(0, 7)]);
  assert.equal(shop.isAdmin, false);
  assert.equal(shop.slug, result.body.slug);
  assert.equal(shop.Provision, 0.08);
  assert.equal(shop.Unternehmensdaten.Unternehmensname, 'Analytical Shop');
  assert.deepEqual(shop.Checkout.Gutscheinarten, {
    frei_wert: { typ: 'frei', name: 'Freie Wertangabe', aktiv: true },
  });
  assert.equal(shop.Checkout.Freibetrag, true);
  assert.equal(shop.Checkout.WidgetConfig.enabled, true);
  assert.equal(shop.Checkout.WidgetConfig.customValue, true);
  assert.equal(shop.Checkout.StripeAccountId, '');
  assert.match(shop.Checkout.BildURL, /^https:\/\/firebasestorage\.googleapis\.com\//);
  assert.equal(uploadedFiles.size, 1);
});

test('requires an admin token and does not create accounts for unauthorized requests', async (context) => {
  const result = await requestRoute(context, '/shops', {}, '');

  assert.equal(result.status, 401);
  assert.equal(authUsers.size, 0);
});

test('rejects authenticated users without admin privileges', async (context) => {
  rejectAdmin = true;
  const result = await requestRoute(context, '/shops', {
    email: 'shop@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    companyName: 'Analytical Shop',
    industry: 'Wellness',
    companyImageDataUrl: 'data:image/png;base64,aGVsbG8=',
  });

  assert.equal(result.status, 403);
  assert.equal(authUsers.size, 0);
});

test('uploads an image to storage and updates the existing shop image URL', async (context) => {
  users.set('existing-shop', {
    slug: 'SHOP42',
    Checkout: { Unternehmensname: 'Existing Shop', BildURL: '' },
  });

  const result = await requestRoute(context, '/shops/existing-shop/image', {
    companyImageDataUrl: 'data:image/png;base64,aGVsbG8=',
  });

  assert.equal(result.status, 200);
  assert.match(result.body.imageURL, /^https:\/\/firebasestorage\.googleapis\.com\//);
  assert.equal(users.get('existing-shop').Checkout.BildURL, result.body.imageURL);
  assert.equal(uploadedFiles.size, 1);
});

test('removes the auth account if writing the shop document fails', async (context) => {
  context.mock.method(console, 'error', () => {});
  failShopWrite = true;
  const result = await requestRoute(context, '/shops', {
    email: 'shop@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    companyName: 'Analytical Shop',
    industry: 'Wellness',
    companyImageDataUrl: 'data:image/png;base64,aGVsbG8=',
  });

  assert.equal(result.status, 500);
  assert.equal(authUsers.size, 0);
  assert.equal(users.size, 0);
  assert.equal(uploadedFiles.size, 0);
});