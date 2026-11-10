const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
const express = require('express');
const { createDemoCheckoutRouter, createDemoRouter } = require('../routes/demos');
const { resolveCheckoutPurchase } = require('../lib/resolveCheckoutPurchase');

let shopDocuments;
let uploadedFiles;
let outgoingMail;
let generatedPdfCount;
let nextDocumentId;
let failMail;
let demoRouter;
let publicDemoRouter;

function createAdminMock() {
  return {
    firestore: () => ({
      collection(name) {
        assert.equal(name, 'users');
        return {
          doc(id) {
            const documentId = id || `demo-doc-${++nextDocumentId}`;
            return {
              id: documentId,
              async set(data) { shopDocuments.set(documentId, data); },
              async get() {
                const data = shopDocuments.get(documentId);
                return { exists: Boolean(data), data: () => data };
              },
              async update(fields) {
                const data = shopDocuments.get(documentId);
                if (!data) throw new Error('Demo-Shop nicht gefunden.');
                if (fields['Checkout.Gutscheinarten']) {
                  data.Checkout = { ...data.Checkout, Gutscheinarten: fields['Checkout.Gutscheinarten'] };
                }
                if (fields['Demo.services']) {
                  data.Demo = { ...data.Demo, services: fields['Demo.services'] };
                }
                shopDocuments.set(documentId, data);
              },
              async delete() { shopDocuments.delete(documentId); },
            };
          },
          where(field, operator, value) {
            return {
              async get() {
                assert.deepEqual([field, operator], ['isDemo', '==']);
                return {
                  docs: [...shopDocuments.entries()]
                    .filter(([, shop]) => shop.isDemo === value)
                    .map(([id, shop]) => ({ id, data: () => shop })),
                };
              },
              limit() {
                assert.deepEqual([field, operator], ['slug', '==']);
                return {
                  async get() {
                    const docs = [...shopDocuments.entries()]
                      .filter(([, shop]) => shop.slug === value)
                      .map(([id, shop]) => ({ id, data: () => shop }));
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
      bucket(name) {
        assert.equal(name, 'test-bucket');
        return {
          file(path) {
            return {
              async save(buffer, options) { uploadedFiles.set(path, { buffer, options }); },
              async delete() { uploadedFiles.delete(path); },
            };
          },
        };
      },
    }),
  };
}

async function postRoute(context, path, body) {
  const app = express();
  app.use(express.json());
  app.use('/api/admin/demos', demoRouter);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  context.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/demos${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function postPublicRoute(context, path, body) {
  const app = express();
  app.use(express.json());
  app.use('/api/demo-checkout', publicDemoRouter);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  context.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/demo-checkout${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function deleteRoute(context, path) {
  const app = express();
  app.use(express.json());
  app.use('/api/admin/demos', demoRouter);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  context.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/demos${path}`, { method: 'DELETE' });
  return { status: response.status, body: await response.json() };
}

async function getRoute(context, path = '') {
  const app = express();
  app.use(express.json());
  app.use('/api/admin/demos', demoRouter);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  context.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/demos${path}`);
  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  shopDocuments = new Map();
  uploadedFiles = new Map();
  outgoingMail = [];
  generatedPdfCount = 0;
  nextDocumentId = 0;
  failMail = false;
  process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';
  process.env.PUBLIC_SITE_URL = 'https://gutscheinery.example';

  demoRouter = createDemoRouter({
    adminProvider: createAdminMock,
    adminMiddleware: (_req, _res, next) => next(),
    analyzeWebsite: async (website) => ({ website, companyName: 'Studio Nord', industry: 'Wellness' }),
    generatePdf: async ({ isDemo }) => {
      generatedPdfCount += 1;
      assert.equal(isDemo, true);
      return Buffer.from('%PDF-demo');
    },
    sendMail: async (mail) => {
      if (failMail) throw new Error('SMTP unavailable');
      outgoingMail.push(mail);
    },
  });
  publicDemoRouter = createDemoCheckoutRouter({
    adminProvider: createAdminMock,
    analyzeWebsite: async (website) => ({
      ...validDemoBody(),
      website: new URL(website).origin,
      companyImageDataUrl: validDemoBody().companyImageDataUrl,
    }),
    generatePdf: async ({ isDemo }) => {
      generatedPdfCount += 1;
      assert.equal(isDemo, true);
      return Buffer.from('%PDF-demo');
    },
    sendMail: async (mail) => {
      if (failMail) throw new Error('SMTP unavailable');
      outgoingMail.push(mail);
    },
    maxRequests: 1,
    maxCreateRequests: 1,
  });
});

function validDemoBody() {
  return {
    website: 'https://studio.example/angebot',
    companyName: 'Studio Nord',
    industry: 'Wellness',
    phone: '+49 30 123456',
    testEmail: ' Test@Example.com ',
    voucherAmount: 25,
    companyImageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    services: [
      {
        name: 'Massage 60 Min.',
        description: 'Ganzkörpermassage, 60 Minuten',
        price: 89.5,
        sourceUrl: 'https://studio.example/preise',
      },
      {
        name: 'Massage 90 Min.',
        description: 'Ganzkörpermassage, 90 Minuten',
        price: 119,
        sourceUrl: 'https://studio.example/preise',
      },
    ],
  };
}

test('creates a checkout-compatible demo shop without sending a test voucher', async (context) => {
  const result = await postRoute(context, '/', validDemoBody());

  assert.equal(result.status, 201);
  assert.equal(result.body.success, true);
  assert.equal(result.body.voucherEmailSent, false);
  assert.equal(result.body.voucherEmailSkipped, true);
  assert.equal(result.body.serviceCount, 2);
  assert.match(result.body.slug, /^[A-Z0-9]{6}$/);
  assert.equal(result.body.voucherCode, undefined);
  assert.equal(result.body.testEmail, undefined);
  assert.equal(result.body.voucherAmount, undefined);

  const shop = shopDocuments.get(result.body.uid);
  assert.equal(shop.isDemo, true);
  assert.equal(shop.isAdmin, false);
  assert.equal(shop.registrationFinished, true);
  assert.equal(shop.email, '');
  assert.equal(shop.slug, result.body.slug);
  assert.equal(shop.Checkout.Unternehmensname, 'Studio Nord');
  assert.equal(shop.Checkout.Freibetrag, true);
  assert.equal(shop.Checkout.StripeAccountId, '');
  assert.equal(shop.Checkout.WidgetConfig.enabled, true);
  assert.equal(shop.Checkout.Dienstleistung, true);
  assert.deepEqual(shop.Checkout.Gutscheinarten.demo_service_01, {
    typ: 'dienstleistung',
    id: 'demo_service_01',
    name: 'Massage',
    beschreibung: 'Ganzkörpermassage',
    aktiv: true,
    reihenfolge: 1,
    varianten: [
      { name: '60 Minuten', preis: '89.50', beschreibung: '', reihenfolge: 1 },
      { name: '90 Minuten', preis: '119.00', beschreibung: '', reihenfolge: 2 },
    ],
  });
  assert.equal(shop.Demo.services[0].sourceUrl, 'https://studio.example/preise');
  assert.equal(shop.Demo.services[0].name, 'Massage');
  assert.equal(shop.Demo.services[0].variantName, '60 Minuten');
  assert.equal(shop.Demo.services[1].variantName, '90 Minuten');
  const resolvedVariant = resolveCheckoutPurchase(shop, {
    amountInCents: 11900,
    purchaseType: 'service',
    voucherTitle: 'Massage - 90 Minuten',
    allowDemo: true,
  });
  assert.equal(resolvedVariant.voucherKind, 'service');
  assert.equal(resolvedVariant.voucherTitle, 'Massage - 90 Minuten');
  assert.equal(resolvedVariant.amountInCents, 11900);
  assert.equal(resolvedVariant.voucherDescription, 'Ganzkörpermassage');
  assert.match(shop.Checkout.BildURL, /^https:\/\/firebasestorage\.googleapis\.com\//);
  assert.equal(shop.Checkout.GutscheinDesignURL, shop.Checkout.BildURL);
  assert.equal(shop.Checkout.DesignConfig.betrag.y, 390);
  assert.equal(uploadedFiles.size, 1);
  assert.equal(outgoingMail.length, 0);
  assert.equal(generatedPdfCount, 0);
});

test('stores one labeled service option as a standalone voucher instead of a single variant', async (context) => {
  const body = validDemoBody();
  body.services = [{
    name: 'Massage',
    variantName: '45 Minuten',
    description: 'Massage zur Entspannung, 45 Minuten',
    price: 45,
    sourceUrl: 'https://studio.example/preise',
  }];
  const result = await postRoute(context, '/', body);

  assert.equal(result.status, 201);
  const voucher = shopDocuments.get(result.body.uid).Checkout.Gutscheinarten.demo_service_01;
  assert.equal(voucher.name, 'Massage - 45 Minuten');
  assert.equal(voucher.preis, '45.00');
  assert.equal(voucher.beschreibung, 'Massage zur Entspannung');
  assert.equal('varianten' in voucher, false);
});

test('groups Japanese Head Spa options but stores add-on packages as separate vouchers', async (context) => {
  const body = validDemoBody();
  body.services = [
    { name: 'Japanese Head Spa', variantName: 'Comfort 60 Min', description: 'Kopfhautpflege.', price: 85, sourceUrl: 'https://studio.example/preise' },
    { name: 'Japanese Head Spa', variantName: 'Deluxe 60 Min', description: 'Kopfhautpflege.', price: 94.5, sourceUrl: 'https://studio.example/preise' },
    { name: 'Japanese Head Spa', variantName: 'Deluxe 2 Std', description: 'Kopfhautpflege.', price: 189, sourceUrl: 'https://studio.example/preise' },
    { name: 'Japanese Head Spa', variantName: 'Premium 1,5 Std', description: 'Kopfhautpflege.', price: 119, sourceUrl: 'https://studio.example/preise' },
    { name: 'Japanese Head Spa', variantName: 'Luxury 2 Std', description: 'Kopfhautpflege.', price: 149, sourceUrl: 'https://studio.example/preise' },
    { name: 'Japanese Head Spa Comfort mit Wimpernlifting', description: 'Kombination mit Wimpernlifting.', price: 129, sourceUrl: 'https://studio.example/preise' },
    { name: 'Japanese Head Spa Comfort + Rückenmassage - 30 Minuten', description: 'Kombination mit Rückenmassage.', price: 109, sourceUrl: 'https://studio.example/preise' },
  ];
  const result = await postRoute(context, '/', body);

  assert.equal(result.status, 201);
  const vouchers = shopDocuments.get(result.body.uid).Checkout.Gutscheinarten;
  const headSpa = Object.values(vouchers).find((voucher) => voucher.name === 'Japanese Head Spa');
  assert.deepEqual(headSpa.varianten.map(({ name, preis }) => [name, preis]), [
    ['Comfort 60 Min', '85.00'],
    ['Deluxe 60 Min', '94.50'],
    ['Deluxe 2 Std', '189.00'],
    ['Premium 1,5 Std', '119.00'],
    ['Luxury 2 Std', '149.00'],
  ]);
  assert.equal(Object.values(vouchers).some((voucher) => voucher.name === 'Japanese Head Spa Comfort mit Wimpernlifting'), true);
  assert.equal(Object.values(vouchers).some((voucher) => voucher.name === 'Japanese Head Spa Comfort + Rückenmassage - 30 Minuten'), true);
  assert.equal(Object.values(vouchers).filter((voucher) => voucher.name === 'Japanese Head Spa').length, 1);
});

test('does not send a voucher during creation even if legacy email fields are supplied', async (context) => {
  failMail = true;
  const result = await postRoute(context, '/', validDemoBody());

  assert.equal(result.status, 201);
  assert.equal(result.body.voucherEmailSent, false);
  assert.equal(result.body.voucherEmailSkipped, true);
  assert.equal(result.body.serviceCount, 2);
  assert.equal(shopDocuments.get(result.body.uid).isDemo, true);
  assert.equal(uploadedFiles.size, 1);
  assert.equal(outgoingMail.length, 0);
  assert.equal(generatedPdfCount, 0);
});

test('creates a demo without a test email and skips voucher generation and mail', async (context) => {
  const body = validDemoBody();
  delete body.testEmail;
  delete body.voucherAmount;

  const result = await postRoute(context, '/', body);

  assert.equal(result.status, 201);
  assert.equal(result.body.voucherEmailSent, false);
  assert.equal(result.body.voucherEmailSkipped, true);
  assert.equal(result.body.testEmail, undefined);
  assert.equal(result.body.voucherAmount, undefined);
  assert.equal(shopDocuments.get(result.body.uid).isDemo, true);
  assert.equal(uploadedFiles.size, 1);
  assert.equal(outgoingMail.length, 0);
  assert.equal(generatedPdfCount, 0);
});

test('creates a public preview link without payments or email and rate limits creation', async (context) => {
  const first = await postPublicRoute(context, '/create', { website: 'https://studio.example/angebote' });
  const second = await postPublicRoute(context, '/create', { website: 'https://studio.example' });

  assert.equal(first.status, 201);
  assert.equal(first.body.success, true);
  assert.match(first.body.checkoutUrl, /^https:\/\/gutscheinery\.example\/checkout\/[A-Z0-9]{6}$/);
  assert.equal(second.status, 429);
  assert.equal(shopDocuments.size, 1);
  const shop = shopDocuments.get(first.body.uid);
  assert.equal(shop.isDemo, true);
  assert.equal(shop.Demo.publicCreated, true);
  assert.equal(shop.Checkout.StripeAccountId, '');
  assert.equal(outgoingMail.length, 0);
  assert.equal(generatedPdfCount, 0);
});

test('lists only demo shops with checkout and source metadata', async (context) => {
  shopDocuments.set('demo-shop', {
    isDemo: true,
    slug: 'DEMO42',
    createdAt: new Date('2026-10-20T10:00:00.000Z'),
    Demo: { sourceWebsite: 'https://studio.example', services: [{ name: 'Massage' }] },
    Checkout: { Unternehmensname: 'Studio Nord' },
    Unternehmensdaten: { Website: 'https://studio.example' },
  });
  shopDocuments.set('real-shop', {
    isDemo: false,
    slug: 'REAL42',
    Checkout: { Unternehmensname: 'Real Shop' },
  });

  const result = await getRoute(context);

  assert.equal(result.status, 200);
  assert.equal(result.body.demos.length, 1);
  assert.deepEqual(result.body.demos[0], {
    uid: 'demo-shop',
    slug: 'DEMO42',
    companyName: 'Studio Nord',
    website: 'https://studio.example',
    createdAt: '2026-10-20T10:00:00.000Z',
    serviceCount: 1,
    priceTargets: [],
    checkoutUrl: 'https://gutscheinery.example/checkout/DEMO42',
  });
});

test('lists existing demo price targets and updates only confirmed demo prices', async (context) => {
  shopDocuments.set('demo-shop', {
    isDemo: true,
    slug: 'DEMO42',
    Checkout: {
      Unternehmensname: 'Studio Nord',
      Gutscheinarten: {
        massage: {
          typ: 'dienstleistung',
          name: 'Massage',
          preis: 0,
          varianten: [{ name: '60 Minuten', preis: '55.00' }, { name: '90 Minuten', preis: '80.00' }],
        },
      },
    },
  });

  const listing = await getRoute(context);
  assert.deepEqual(listing.body.demos[0].priceTargets, [
    { voucherId: 'massage', variantIndex: 0, name: 'Massage', variantName: '60 Minuten', price: 55 },
    { voucherId: 'massage', variantIndex: 1, name: 'Massage', variantName: '90 Minuten', price: 80 },
  ]);

  const result = await postRoute(context, '/demo-shop/prices', {
    updates: [{ voucherId: 'massage', variantIndex: 1, expectedPrice: 80, price: 85 }],
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.updated, 1);
  assert.equal(shopDocuments.get('demo-shop').Checkout.Gutscheinarten.massage.varianten[0].preis, '55.00');
  assert.equal(shopDocuments.get('demo-shop').Checkout.Gutscheinarten.massage.varianten[1].preis, 85);
});

test('rejects price changes for regular shops and stale demo prices', async (context) => {
  shopDocuments.set('regular-shop', {
    isDemo: false,
    Checkout: { Gutscheinarten: { massage: { typ: 'dienstleistung', name: 'Massage', preis: 55 } } },
  });
  shopDocuments.set('demo-shop', {
    isDemo: true,
    Checkout: { Gutscheinarten: { massage: { typ: 'dienstleistung', name: 'Massage', preis: 60 } } },
  });

  const regularResult = await postRoute(context, '/regular-shop/prices', {
    updates: [{ voucherId: 'massage', variantIndex: null, expectedPrice: 55, price: 60 }],
  });
  const staleResult = await postRoute(context, '/demo-shop/prices', {
    updates: [{ voucherId: 'massage', variantIndex: null, expectedPrice: 55, price: 60 }],
  });

  assert.equal(regularResult.status, 404);
  assert.equal(staleResult.status, 409);
  assert.equal(shopDocuments.get('demo-shop').Checkout.Gutscheinarten.massage.preis, 60);
});

test('replaces a demo service list while preserving its free-value voucher', async (context) => {
  shopDocuments.set('demo-shop', {
    isDemo: true,
    slug: 'DEMO42',
    Checkout: {
      Unternehmensname: 'Studio Nord',
      Gutscheinarten: {
        frei_wert: { typ: 'frei', name: 'Freie Wertangabe', aktiv: true },
        old_service: { typ: 'dienstleistung', name: 'Alte Leistung', preis: 45, aktiv: true },
      },
    },
    Demo: { services: [{ name: 'Alte Leistung', price: 45 }] },
  });

  const result = await postRoute(context, '/demo-shop/replace-services', {
    services: [
      { name: 'Thai-Massage', variantName: '60 Minuten', description: 'Kurz', price: 55 },
      { name: 'Thai-Massage', variantName: '90 Minuten', description: 'Lang', price: 80 },
    ],
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.replaced, 2);
  const shop = shopDocuments.get('demo-shop');
  assert.deepEqual(shop.Checkout.Gutscheinarten.frei_wert, { typ: 'frei', name: 'Freie Wertangabe', aktiv: true });
  assert.equal(shop.Checkout.Gutscheinarten.old_service, undefined);
  assert.deepEqual(shop.Checkout.Gutscheinarten.service_0.varianten.map(({ name, preis }) => ({ name, preis })), [
    { name: '60 Minuten', preis: 55 },
    { name: '90 Minuten', preis: 80 },
  ]);
  assert.equal(shop.Demo.services.length, 2);
});

test('rejects offers sourced from another domain before creating a demo', async (context) => {
  const body = validDemoBody();
  body.services[0].sourceUrl = 'https://other.example/preise';
  const result = await postRoute(context, '/', body);

  assert.equal(result.status, 400);
  assert.equal(shopDocuments.size, 0);
  assert.equal(uploadedFiles.size, 0);
});

test('sends a sample voucher only after the explicit test-voucher request', async (context) => {
  shopDocuments.set('demo-shop', {
    isDemo: true,
    slug: 'DEMO42',
    Checkout: { Unternehmensname: 'Demo Shop', Freibetrag: true },
    Provision: 0.08,
  });
  const result = await postRoute(context, '/demo-shop/test-voucher', {
    testEmail: 'test@example.com',
    amountInCents: 2500,
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.match(result.body.voucherCode, /^DEMO-[A-F0-9]{8}$/);
  assert.equal(outgoingMail.length, 1);
  assert.equal(generatedPdfCount, 1);
});

test('does not send sample vouchers for regular shops', async (context) => {
  shopDocuments.set('real-shop', { isDemo: false, slug: 'REAL42', Checkout: { Unternehmensname: 'Real Shop' } });
  const result = await postRoute(context, '/real-shop/test-voucher', {
    testEmail: 'test@example.com',
    amountInCents: 2500,
  });

  assert.equal(result.status, 404);
  assert.equal(outgoingMail.length, 0);
});

test('sends only an explicitly requested demo service voucher without storing a purchase', async (context) => {
  shopDocuments.set('demo-service-shop', {
    isDemo: true,
    slug: 'DEMO42',
    Provision: 0.08,
    Checkout: {
      Unternehmensname: 'Studio Nord',
      Freibetrag: true,
      Gutscheinarten: {
        massage: {
          typ: 'dienstleistung',
          name: 'Thai-Massage',
          aktiv: true,
          varianten: [{ name: '60 Minuten', preis: '55.00', beschreibung: 'Entspannung' }],
        },
      },
    },
  });

  const result = await postPublicRoute(context, '/DEMO42/test-voucher', {
    email: 'demo@example.com',
    amountInCents: 5500,
    purchaseType: 'service',
    voucherTitle: 'Thai-Massage - 60 Minuten',
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(outgoingMail.length, 1);
  assert.match(outgoingMail[0].text, /Thai-Massage - 60 Minuten/);
  assert.match(outgoingMail[0].text, /nicht einlösbar/i);
  assert.equal(shopDocuments.size, 1);
  assert.equal(generatedPdfCount, 1);
});

test('rate limits explicit public demo voucher sends', async (context) => {
  shopDocuments.set('demo-service-shop', {
    isDemo: true,
    slug: 'DEMO42',
    Checkout: { Unternehmensname: 'Studio Nord', Freibetrag: true, Gutscheinarten: {} },
  });
  const body = { email: 'demo@example.com', amountInCents: 2500, purchaseType: 'custom', voucherTitle: 'Freier Betrag' };

  const first = await postPublicRoute(context, '/DEMO42/test-voucher', body);
  const second = await postPublicRoute(context, '/DEMO42/test-voucher', body);

  assert.equal(first.status, 200);
  assert.equal(second.status, 429);
  assert.equal(outgoingMail.length, 1);
});

test('does not send public test vouchers for regular shops or mismatched service prices', async (context) => {
  shopDocuments.set('real-shop', {
    isDemo: false,
    slug: 'REAL42',
    Checkout: { Unternehmensname: 'Real Shop', Freibetrag: true, Gutscheinarten: {} },
  });
  const regularShop = await postPublicRoute(context, '/REAL42/test-voucher', {
    email: 'demo@example.com', amountInCents: 2500, purchaseType: 'custom', voucherTitle: 'Freier Betrag',
  });

  shopDocuments.set('demo-shop', {
    isDemo: true,
    slug: 'DEMO43',
    Checkout: { Unternehmensname: 'Demo Shop', Freibetrag: false, Gutscheinarten: {} },
  });
  const invalidDemo = await postPublicRoute(context, '/DEMO43/test-voucher', {
    email: 'demo@example.com', amountInCents: 2500, purchaseType: 'custom', voucherTitle: 'Freier Betrag',
  });

  assert.equal(regularShop.status, 404);
  assert.equal(invalidDemo.status, 400);
  assert.equal(outgoingMail.length, 0);
  assert.equal(generatedPdfCount, 0);
});

test('deletes the complete demo shop and its image', async (context) => {
  const imagePath = 'demo-seiten/DEMO42/company-image-test.png';
  shopDocuments.set('demo-shop', {
    isDemo: true,
    slug: 'DEMO42',
    Demo: { imagePath },
  });
  uploadedFiles.set(imagePath, { buffer: Buffer.from('image') });

  const result = await deleteRoute(context, '/demo-shop');

  assert.equal(result.status, 200);
  assert.equal(result.body.deleted, true);
  assert.equal(shopDocuments.has('demo-shop'), false);
  assert.equal(uploadedFiles.has(imagePath), false);
});

test('does not delete a regular shop through the demo deletion endpoint', async (context) => {
  const imagePath = 'demo-seiten/REAL42/company-image-test.png';
  shopDocuments.set('real-shop', {
    isDemo: false,
    slug: 'REAL42',
    Demo: { imagePath },
  });
  uploadedFiles.set(imagePath, { buffer: Buffer.from('image') });

  const result = await deleteRoute(context, '/real-shop');

  assert.equal(result.status, 404);
  assert.equal(shopDocuments.has('real-shop'), true);
  assert.equal(uploadedFiles.has(imagePath), true);
});