const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
const firebaseAdmin = require('../lib/firebaseAdmin');
const stripeRuntime = require('../lib/stripeRuntime');
const { fetchFirebaseImageAsDataUrl } = require('../lib/firebaseImageProxy');
const previousStorageBucket = process.env.FIREBASE_STORAGE_BUCKET;
process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';

function createFirestoreDouble() {
  const documents = new Map();
  let pending = Promise.resolve();
  let failWrites = false;
  return {
    documents,
    setFailWrites(value) { failWrites = value; },
    collection(collectionName) {
      return {
        doc(id) {
          return {
            id,
            path: `${collectionName}/${id}`,
            async get() { return { exists: true, data: () => ({ isAdmin: true }) }; },
          };
        },
        where() { return { limit() { return { get: async () => ({ docs: [] }) }; } }; },
      };
    },
    runTransaction(callback) {
      const result = pending.then(async () => {
        const writes = new Map();
        const transaction = {
          async getAll(...refs) {
            assert.equal(writes.size, 0);
            return refs.map((ref) => ({ exists: documents.has(ref.path) }));
          },
          create(ref, data) {
            assert.equal(documents.has(ref.path), false);
            assert.equal(writes.has(ref.path), false);
            writes.set(ref.path, data);
          },
        };
        await callback(transaction);
        if (failWrites) throw new Error('Firestore unavailable');
        for (const [key, value] of writes) documents.set(key, value);
      });
      pending = result.catch(() => {});
      return result;
    },
  };
}

let firestore;
let sentMessages;
let failMailTo;
let operatorEmail;
let stripePaymentIntent;
let uploadedPdfs;
stripeRuntime.createStripeClient = () => ({
  paymentIntents: {
    async retrieve() { return stripePaymentIntent; },
  },
});
firebaseAdmin.getFirebaseAdmin = () => ({
  firestore: () => firestore,
  auth: () => ({ verifyIdToken: async (token) => ({ uid: token }) }),
  storage: () => ({
    bucket(name) {
      assert.equal(name, 'test-bucket');
      return {
        file(path) {
          return {
            async save(buffer, options) { uploadedPdfs.set(path, { buffer, options }); },
            async delete() { uploadedPdfs.delete(path); },
          };
        },
      };
    },
  }),
});
const { saveGutschein } = require('../lib/gutscheinStore');
const baseGutschein = { code: 'GS-TEST', betrag: 25, empfaengerEmail: 'customer@example.com' };

require('nodemailer').createTransport = () => ({
  verify() {},
  async sendMail(message) {
    if (message.to === failMailTo) throw new Error('SMTP unavailable');
    sentMessages.push(message);
    return { messageId: `test-${sentMessages.length}` };
  },
});
const express = require('express');
const router = require('../routes/gutscheine');

beforeEach((context) => {
  firestore = createFirestoreDouble();
  sentMessages = [];
  failMailTo = null;
  operatorEmail = null;
  stripePaymentIntent = null;
  uploadedPdfs = new Map();
  for (const method of ['log', 'warn', 'error']) context.mock.method(console, method, () => {});
});

async function requestRoute(context) {
  const app = express();
  app.use(express.json());
  app.use('/api/gutscheine', router);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  context.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return async (path, body, { admin = true, token } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (admin) headers.Authorization = 'Bearer admin-test';
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/gutscheine${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    return { status: response.status, body: response.headers.get('content-type')?.includes('application/pdf')
      ? Buffer.from(await response.arrayBuffer()) : await response.json() };
  };
}

function setShopForSlug(slug, shopData) {
  const originalCollection = firestore.collection.bind(firestore);
  firestore.collection = (name) => {
    const collection = originalCollection(name);
    if (name !== 'users') return collection;
    return {
      ...collection,
      where(field, operation, value) {
        assert.deepEqual([field, operation], ['slug', '==']);
        return { limit: () => ({ get: async () => ({ docs: value === slug ? [{ data: () => shopData }] : [] }) }) };
      },
    };
  };
}

const pdfRequest = {
  gutscheinCode: 'GS-TEST',
  betrag: 25,
  empfaengerEmail: 'customer@example.com',
  unternehmensname: 'Test Shop',
  slug: 'test-shop',
  pdfBuffer: Buffer.from('%PDF-1.4 test').toString('base64'),
};

function setPreviewShops(shops) {
  const originalCollection = firestore.collection.bind(firestore);
  firestore.collection = name => {
    if (name !== 'users') return originalCollection(name);
    return {
      doc: id => ({
        get: async () => ({ exists: Object.hasOwn(shops, id), data: () => shops[id] }),
      }),
    };
  };
}

test('shop preview downloads a real PDF for its owner without sales, storage or mail', async (context) => {
  setPreviewShops({ owner: { Checkout: { Unternehmensname: 'Owner Shop' } } });
  const request = await requestRoute(context);
  const result = await request('/shop-preview-pdf', { shopId: 'owner' }, { token: 'owner' });
  assert.equal(result.status, 200);
  assert.equal(result.body.subarray(0, 5).toString(), '%PDF-');
  const pdf = await require('pdf-lib').PDFDocument.load(result.body);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(firestore.documents.size, 0);
  assert.equal(uploadedPdfs.size, 0);
  assert.equal(sentMessages.length, 0);
});

test('shop preview enforces authentication and ownership but allows admin previews', async (context) => {
  const shop = { Checkout: { GutscheinDesignURL: 'saved-design' } };
  setPreviewShops({ owner: shop, outsider: {}, operator: { isAdmin: true } });
  let rendered;
  context.mock.method(require('../lib/generateVoucherPdf'), 'generateVoucherPdf', async input => {
    rendered = input;
    return Buffer.from('%PDF-preview');
  });
  const request = await requestRoute(context);
  const body = { shopId: 'owner', voucherCode: 'GS-FAKE', amountInCents: 999999 };
  assert.equal((await request('/shop-preview-pdf', body, { admin: false })).status, 401);
  assert.equal((await request('/shop-preview-pdf', body, { token: 'outsider' })).status, 403);
  assert.equal((await request('/shop-preview-pdf', body, { token: 'missing' })).status, 403);
  assert.equal((await request('/shop-preview-pdf', { shopId: 'bad/path' }, { token: 'owner' })).status, 400);
  assert.equal((await request('/shop-preview-pdf', { shopId: 'missing' }, { token: 'operator' })).status, 404);
  assert.equal(rendered, undefined);
  assert.equal((await request('/shop-preview-pdf', body, { token: 'operator' })).status, 200);
  assert.equal(rendered.shopData, shop);
  assert.equal(rendered.purchase.amountInCents, 5000);
  assert.equal(rendered.voucherCode, 'TEST-VORSCHAU');
  assert.equal(rendered.requireDesign, true);
  assert.equal(firestore.documents.size, 0);
  assert.equal(uploadedPdfs.size, 0);
  assert.equal(sentMessages.length, 0);
});

test('shop preview surfaces template generation errors without storing or mailing', async (context) => {
  setPreviewShops({ owner: { Checkout: {} } });
  context.mock.method(require('../lib/generateVoucherPdf'), 'generateVoucherPdf', async () => {
    throw Object.assign(new Error('Vorlage konnte nicht geladen werden.'), { statusCode: 422 });
  });
  const request = await requestRoute(context);
  const result = await request('/shop-preview-pdf', { shopId: 'owner' }, { token: 'owner' });
  assert.equal(result.status, 422);
  assert.equal(result.body.error, 'Vorlage konnte nicht geladen werden.');
  assert.equal(firestore.documents.size, 0);
  assert.equal(uploadedPdfs.size, 0);
  assert.equal(sentMessages.length, 0);
});

test('admin PDF uses the live purchase resolver and renderer without storing or mailing', async (context) => {
  const shopData = { Checkout: { Freibetrag: true, Unternehmensname: 'Live Shop', DesignConfig: { code: { y: 700 } } } };
  setShopForSlug('test-shop', shopData);
  let rendered;
  context.mock.method(require('../lib/generateVoucherPdf'), 'generateVoucherPdf', async (input) => {
    rendered = input;
    return Buffer.from('%PDF-live-renderer');
  });
  const request = await requestRoute(context);
  const result = await request('/admin-pdf', { slug: 'test-shop', amountInCents: 2500, purchaseType: 'custom', voucherTitle: 'Freier Betrag', voucherCode: 'TEST-VORSCHAU' });
  assert.equal(result.status, 200);
  assert.equal(result.body.toString(), '%PDF-live-renderer');
  assert.equal(rendered.shopData, shopData);
  assert.equal(rendered.purchase.amountInCents, 2500);
  assert.equal(rendered.purchase.voucherKind, 'custom');
  assert.equal(rendered.voucherCode, 'TEST-VORSCHAU');
  assert.equal(firestore.documents.size, 0);
  assert.equal(uploadedPdfs.size, 0);
  assert.equal(sentMessages.length, 0);
});

test('admin PDF rejects unauthenticated requests and prices differing from live offers', async (context) => {
  setShopForSlug('test-shop', { Checkout: { Gutscheinarten: { massage: { typ: 'dienstleistung', name: 'Massage', preis: 50 } } } });
  const request = await requestRoute(context);
  const body = { slug: 'test-shop', amountInCents: 2500, purchaseType: 'service', voucherTitle: 'Massage', voucherCode: 'TEST-VORSCHAU' };
  assert.equal((await request('/admin-pdf', body, { admin: false })).status, 401);
  assert.equal((await request('/admin-pdf', body)).status, 400);
  assert.equal(firestore.documents.size, 0);
  assert.equal(sentMessages.length, 0);
});

test('admin regenerates an existing voucher without writing or mailing', async (context) => {
  const shop = { Checkout: { Unternehmensname: 'Test Shop' } };
  const sale = { gutscheinCode: 'GS-0F2A656A34', betrag: 85, kaufdatum: '2026-10-28T08:44:19.687Z' };
  const payment = { slug: 'test-shop', voucherKind: 'service', voucherTitle: 'Postnatale Massage - 60 Minuten' };
  let linkDocuments = [{ data: () => ({ slug: 'test-shop', dienstleistung: 'Alte Massage' }) }];
  setShopForSlug('test-shop', shop);
  const previousCollection = firestore.collection.bind(firestore);
  firestore.collection = name => {
    if (name === 'shops') return { doc: slug => ({ collection: collectionName => ({ doc: id => ({ get: async () => ({ exists: slug === 'test-shop' && collectionName === 'verkaufte_gutscheine' && id === 'sale-1', data: () => sale }) }) }) }) };
    if (name === 'gutscheinZahlungen') return { where: () => ({ limit: () => ({ get: async () => ({ docs: [{ data: () => payment }] }) }) }) };
    if (name === 'gutscheinLinks') return { where: () => ({ limit: () => ({ get: async () => ({ docs: linkDocuments }) }) }) };
    return previousCollection(name);
  };
  let rendered;
  context.mock.method(require('../lib/generateVoucherPdf'), 'generateVoucherPdf', async input => {
    rendered = input;
    return Buffer.from('%PDF-regenerated');
  });
  const request = await requestRoute(context);
  const body = { slug: 'test-shop', voucherId: 'sale-1', amountInCents: 999999, voucherCode: 'GS-FAKE', voucherTitle: 'Manipulated' };
  assert.equal((await request('/admin-regenerate-pdf', body, { admin: false })).status, 401);
  const result = await request('/admin-regenerate-pdf', body);
  assert.equal(result.status, 200);
  assert.equal(result.body.toString(), '%PDF-regenerated');
  assert.equal(rendered.voucherCode, sale.gutscheinCode);
  assert.equal(rendered.purchase.amountInCents, 8500);
  assert.equal(rendered.purchase.voucherTitle, payment.voucherTitle);
  assert.equal(rendered.issuedAt.toISOString(), sale.kaufdatum);
  assert.equal(rendered.requireDesign, true);
  assert.equal((await request('/admin-regenerate-pdf', { ...body, voucherId: 'missing' })).status, 404);
  payment.slug = 'another-shop';
  assert.equal((await request('/admin-regenerate-pdf', body)).status, 409);
  payment.slug = 'test-shop';
  delete payment.voucherKind;
  assert.equal((await request('/admin-regenerate-pdf', body)).status, 200);
  assert.equal(rendered.purchase.voucherTitle, 'Alte Massage');
  linkDocuments = [];
  assert.equal((await request('/admin-regenerate-pdf', body)).status, 422);
  assert.equal(firestore.documents.size, 0);
  assert.equal(uploadedPdfs.size, 0);
  assert.equal(sentMessages.length, 0);
});

test('stores voucher and both payment references atomically', async () => {
  const id = await saveGutschein({ ...baseGutschein, stripeSessionId: 'cs_test', paymentIntentId: 'pi_test' });
  const stored = firestore.documents.get(`gutscheinRegister/${id}`);
  assert.equal(stored.code, baseGutschein.code);
  assert.equal(stored.betrag, 25);
  assert.equal(stored.empfaengerEmail, baseGutschein.empfaengerEmail);
  assert.equal(stored.eingeloest, false);
  assert.ok(stored.erstelltAm instanceof Date);
  assert.equal(stored.stripeSessionId, 'cs_test');
  assert.equal(stored.paymentIntentId, 'pi_test');
  assert.equal(firestore.documents.size, 3);
});

test('converts images from the configured Firebase bucket to data URLs', async () => {
  const result = await fetchFirebaseImageAsDataUrl(
    'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/seiten%2Ftest%2Flogo.png?alt=media&token=abc',
    {
      bucketName: 'test-bucket',
      fetchImpl: async () => new Response(Buffer.from('png-data'), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      }),
    }
  );

  assert.equal(result.base64, `data:image/png;base64,${Buffer.from('png-data').toString('base64')}`);
  assert.equal(result.mimeType, 'image/png');
  assert.equal(result.size, 8);
});

test('rejects image proxy targets outside the configured Firebase bucket without fetching', async () => {
  let fetchCalled = false;
  await assert.rejects(fetchFirebaseImageAsDataUrl('http://127.0.0.1/admin', {
    bucketName: 'test-bucket',
    fetchImpl: async () => {
      fetchCalled = true;
      return new Response('unexpected');
    },
  }), { statusCode: 400 });
  assert.equal(fetchCalled, false);
});

test('supports independent vouchers without payment IDs and numeric amounts as strings', async () => {
  await saveGutschein(baseGutschein);
  await saveGutschein({ ...baseGutschein, code: 'GS-SECOND', betrag: '30' });
  assert.equal(firestore.documents.size, 2);
  assert.deepEqual([...firestore.documents.values()].map((value) => value.betrag), [25, 30]);
});

test('rejects duplicate codes and each duplicate payment ID without partial writes', async () => {
  await saveGutschein({ ...baseGutschein, stripeSessionId: 'cs_test', paymentIntentId: 'pi_test' });
  for (const data of [
    { ...baseGutschein, paymentIntentId: 'pi_other' },
    { ...baseGutschein, code: 'GS-SECOND', stripeSessionId: 'cs_test' },
    { ...baseGutschein, code: 'GS-THIRD', paymentIntentId: 'pi_test' },
  ]) {
    await assert.rejects(saveGutschein(data), { statusCode: 409 });
  }
  assert.equal(firestore.documents.size, 3);
});

test('only one concurrent request can reserve a payment', async () => {
  const results = await Promise.allSettled([
    saveGutschein({ ...baseGutschein, paymentIntentId: 'pi_same' }),
    saveGutschein({ ...baseGutschein, code: 'GS-SECOND', paymentIntentId: 'pi_same' }),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.find((result) => result.status === 'rejected').reason.statusCode, 409);
  assert.equal(firestore.documents.size, 2);
});

test('does not store malformed vouchers or invalid payment IDs', async () => {
  for (const changes of [
    { code: '' }, { code: {} }, { empfaengerEmail: '' },
    { betrag: null }, { betrag: '' }, { betrag: ' ' }, { betrag: Infinity }, { betrag: {} },
    { stripeSessionId: {} }, { paymentIntentId: '' },
  ]) {
    await assert.rejects(saveGutschein({ ...baseGutschein, ...changes }), { statusCode: 400 });
  }
  assert.equal(firestore.documents.size, 0);
});

test('a failed transaction leaves no voucher or payment reservation', async () => {
  firestore.setFailWrites(true);
  await assert.rejects(saveGutschein({ ...baseGutschein, paymentIntentId: 'pi_test' }), /Firestore unavailable/);
  assert.equal(firestore.documents.size, 0);
});

test('PDF endpoint preserves customer mail and stores voucher without MongoDB', async (context) => {
  const request = await requestRoute(context);
  const result = await request('/send-gutschein', pdfRequest);
  assert.equal(result.status, 200);
  assert.equal(result.body.messageId, 'test-1');
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].to, pdfRequest.empfaengerEmail);
  assert.equal(sentMessages[0].attachments[0].content.toString(), '%PDF-1.4 test');
  assert.match(sentMessages[0].text, /Wertgutschein.*25/);
  assert.equal(firestore.documents.size, 2);
  assert.equal(uploadedPdfs.size, 1);
  assert.ok([...firestore.documents.keys()].every((key) => !key.startsWith('shops/')));
});

test('PDF endpoint preserves service vouchers and operator notification', async (context) => {
  operatorEmail = 'operator@example.com';
  const originalCollection = firestore.collection;
  firestore.collection = (name) => {
    const collection = originalCollection(name);
    if (name !== 'users') return collection;
    return {
      ...collection,
      where(field, operation, value) {
        assert.deepEqual([field, operation, value], ['slug', '==', 'test-shop']);
        return { limit: () => ({ get: async () => ({ docs: [{ data: () => ({ email: operatorEmail }) }] }) }) };
      },
    };
  };
  const request = await requestRoute(context);
  const result = await request('/send-gutschein', {
    ...pdfRequest, slug: 'test-shop', dienstleistung: { shortDesc: 'Massage' },
  });
  assert.equal(result.status, 200);
  assert.deepEqual(sentMessages.map((message) => message.to), [pdfRequest.empfaengerEmail, operatorEmail]);
  assert.match(sentMessages[0].text, /Massage/);
});

test('PDF endpoint rejects repeated admin voucher codes before sending another email', async (context) => {
  const request = await requestRoute(context);
  assert.equal((await request('/send-gutschein', pdfRequest)).status, 200);
  assert.equal((await request('/send-gutschein', pdfRequest)).status, 409);
  assert.equal(sentMessages.length, 1);
  assert.equal(firestore.documents.size, 2);
});

test('PDF endpoint accepts independent demo or admin vouchers without payment IDs', async (context) => {
  const request = await requestRoute(context);
  for (const gutscheinCode of ['GS-FIRST', 'GS-SECOND']) {
    assert.equal((await request('/send-gutschein', { ...pdfRequest, gutscheinCode })).status, 200);
  }
  assert.equal(sentMessages.length, 2);
  assert.equal(firestore.documents.size, 4);
});

test('PDF endpoint validates input before storing or mailing', async (context) => {
  const request = await requestRoute(context);
  for (const changes of [{ empfaengerEmail: 'invalid' }, { pdfBuffer: '' }, { betrag: null }]) {
    assert.equal((await request('/send-gutschein', { ...pdfRequest, ...changes })).status, 400);
  }
  assert.equal(sentMessages.length, 0);
  assert.equal(firestore.documents.size, 0);
});

test('PDF endpoint sends no mail when Firestore fails', async (context) => {
  firestore.setFailWrites(true);
  const request = await requestRoute(context);
  assert.equal((await request('/send-gutschein', pdfRequest)).status, 500);
  assert.equal(sentMessages.length, 0);
  assert.equal(firestore.documents.size, 0);
});

test('PDF endpoint keeps the existing reservation behavior after mail failure', async (context) => {
  failMailTo = pdfRequest.empfaengerEmail;
  const request = await requestRoute(context);
  assert.equal((await request('/send-gutschein', pdfRequest)).status, 500);
  assert.equal(firestore.documents.size, 2);
  assert.equal((await request('/send-gutschein', pdfRequest)).status, 409);
  assert.equal(uploadedPdfs.size, 1);
  assert.equal(sentMessages.length, 0);
});

test('legacy create endpoint uses Firestore and retains response status codes', async (context) => {
  const request = await requestRoute(context);
  assert.equal((await request('/', baseGutschein)).status, 201);
  assert.equal((await request('/', baseGutschein)).status, 409);
  assert.equal((await request('/', { ...baseGutschein, code: 'GS-BAD', betrag: '25' })).status, 400);
  failMailTo = baseGutschein.empfaengerEmail;
  assert.equal((await request('/', { ...baseGutschein, code: 'GS-MAIL-FAIL' })).status, 502);
  assert.equal(firestore.documents.size, 2);
  assert.equal(sentMessages.length, 1);
});

test('simple demo email remains independent of the database', async (context) => {
  firestore.setFailWrites(true);
  const request = await requestRoute(context);
  assert.equal((await request('/send-simple-gutschein', pdfRequest)).status, 200);
  assert.equal(firestore.documents.size, 0);
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].attachments, undefined);
});

test('rejects unpaid voucher issuance without an authenticated admin token', async (context) => {
  const request = await requestRoute(context);
  assert.equal((await request('/send-gutschein', pdfRequest, { admin: false })).status, 401);
  assert.equal((await request('/', baseGutschein, { admin: false })).status, 401);
  assert.equal(sentMessages.length, 0);
  assert.equal(firestore.documents.size, 0);
});

test('sends a paid voucher only after Stripe confirms the matching PaymentIntent', async (context) => {
  const slug = 'paid-shop';
  const paymentIntentId = 'pi_paid123';
  setShopForSlug(slug, {
    Provision: 0.08,
    Checkout: { Freibetrag: true, StripeAccountId: '' },
  });
  stripePaymentIntent = {
    id: paymentIntentId,
    status: 'succeeded',
    currency: 'eur',
    amount: 2500,
    amount_received: 2500,
    metadata: {
      slug,
      purchaseType: 'custom',
      voucherKind: 'custom',
      voucherTitle: 'Freier Betrag',
      extraSlug: '',
    },
  };

  const request = await requestRoute(context);
  const paidRequest = {
    ...pdfRequest,
    paymentIntentId,
    slug,
    purchaseType: 'custom',
    voucherTitle: 'Freier Betrag',
    extraSlug: '',
  };
  const result = await request('/send-gutschein', paidRequest, { admin: false });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(sentMessages.length, 1);
  assert.equal([...firestore.documents.values()].find((entry) => entry.code === pdfRequest.gutscheinCode).paymentIntentId, paymentIntentId);

  stripePaymentIntent.status = 'processing';
  const pendingResult = await request('/send-gutschein', { ...paidRequest, gutscheinCode: 'GS-PENDING' }, { admin: false });
  assert.equal(pendingResult.status, 409);
  assert.equal(sentMessages.length, 1);
  assert.equal([...firestore.documents.values()].some((entry) => entry.code === 'GS-PENDING'), false);
});

test.after(() => {
  if (previousStorageBucket === undefined) delete process.env.FIREBASE_STORAGE_BUCKET;
  else process.env.FIREBASE_STORAGE_BUCKET = previousStorageBucket;
});