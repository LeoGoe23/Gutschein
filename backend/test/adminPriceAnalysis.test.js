const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const firebaseAdmin = require('../lib/firebaseAdmin');
const demoSiteAnalyzer = require('../lib/demoSiteAnalyzer');
const shopDocuments = new Map();

const adminMock = {
  auth: () => ({
    async verifyIdToken(token) {
      assert.equal(token, 'admin-token');
      return { uid: 'admin-uid' };
    },
  }),
  firestore: () => ({
    collection(name) {
      assert.equal(name, 'users');
      return {
        doc(uid) {
          if (uid !== 'admin-uid') {
            return {
              async get() {
                const shop = shopDocuments.get(uid);
                return { exists: Boolean(shop), data: () => shop };
              },
              async update(fields) {
                const shop = shopDocuments.get(uid);
                if (!shop) throw new Error('Shop not found');
                shop.Checkout = { ...shop.Checkout, Gutscheinarten: fields['Checkout.Gutscheinarten'] };
              },
            };
          }
          return {
            async get() {
              return { exists: true, data: () => ({ isAdmin: true }) };
            },
          };
        },
      };
    },
  }),
};

firebaseAdmin.getFirebaseAdmin = () => adminMock;
const router = require('../routes/admin');

async function startServer(context) {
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
  return `http://127.0.0.1:${server.address().port}`;
}

test('admin price analysis returns price-only results without writing to Firestore', async (context) => {
  const originalAnalyzeCombined = demoSiteAnalyzer.analyzeCombinedPriceSources;
  let analyzerArguments;
  demoSiteAnalyzer.analyzeCombinedPriceSources = async (...args) => {
    analyzerArguments = args;
    return {
      website: 'https://studio.example',
      services: [{ name: 'Massage', variantName: '60 Minuten', price: 79 }],
      scannedPages: [{ url: 'https://studio.example/preise', offerCount: 1 }],
    };
  };
  context.after(() => {
    demoSiteAnalyzer.analyzeCombinedPriceSources = originalAnalyzeCombined;
  });

  const baseUrl = await startServer(context);
  const response = await fetch(`${baseUrl}/api/admin/gutscheine/analyze-prices`, {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      website: 'https://studio.example/preise',
      detailUrls: ['https://studio.example/leistungen', 'https://studio.example/ueber-uns'],
      instructions: 'Beschreibungen aus den Detailseiten ergänzen.',
    }),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    website: 'https://studio.example',
    services: [{ name: 'Massage', variantName: '60 Minuten', price: 79 }],
    scannedPages: [{ url: 'https://studio.example/preise', offerCount: 1 }],
  });
  assert.deepEqual(analyzerArguments, [{
    primarySource: { type: 'url', url: 'https://studio.example/preise' },
    detailUrls: ['https://studio.example/leistungen', 'https://studio.example/ueber-uns'],
  }, { instructions: 'Beschreibungen aus den Detailseiten ergänzen.' }]);
});

test('admin price analysis rejects requests without an admin token', async (context) => {
  const originalAnalyzeCombined = demoSiteAnalyzer.analyzeCombinedPriceSources;
  let analyzerCalled = false;
  demoSiteAnalyzer.analyzeCombinedPriceSources = async () => {
    analyzerCalled = true;
    return { services: [] };
  };
  context.after(() => {
    demoSiteAnalyzer.analyzeCombinedPriceSources = originalAnalyzeCombined;
  });

  const baseUrl = await startServer(context);
  const response = await fetch(`${baseUrl}/api/admin/gutscheine/analyze-prices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ website: 'https://studio.example' }),
  });

  assert.equal(response.status, 401);
  assert.equal(analyzerCalled, false);
});

test('admin price analysis sends pasted text and its optional source URL to the text analyzer', async (context) => {
  const originalAnalyzeCombined = demoSiteAnalyzer.analyzeCombinedPriceSources;
  let analyzerArguments;
  demoSiteAnalyzer.analyzeCombinedPriceSources = async (...args) => {
    analyzerArguments = args;
    return {
      website: 'https://studio.example/preisliste.pdf',
      services: [{ name: 'Massage', variantName: '60 Minuten', price: 79 }],
      scannedPages: [{ url: 'https://studio.example/preisliste.pdf', title: 'Eingefügter Preislistentext' }],
    };
  };
  context.after(() => {
    demoSiteAnalyzer.analyzeCombinedPriceSources = originalAnalyzeCombined;
  });

  const baseUrl = await startServer(context);
  const response = await fetch(`${baseUrl}/api/admin/gutscheine/analyze-prices`, {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ website: 'https://studio.example/preisliste.pdf', text: 'Massage 60 Minuten 79 EUR' }),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(analyzerArguments, [{
    primarySource: { type: 'text', text: 'Massage 60 Minuten 79 EUR', sourceUrl: 'https://studio.example/preisliste.pdf' },
    detailUrls: [],
  }, { instructions: '' }]);
  assert.equal((await response.json()).services[0].price, 79);
});

test('admin price analysis extracts text from an uploaded PDF', async (context) => {
  const originalAnalyzeCombined = demoSiteAnalyzer.analyzeCombinedPriceSources;
  let analyzerArguments;
  demoSiteAnalyzer.analyzeCombinedPriceSources = async (...args) => {
    analyzerArguments = args;
    return { website: '', services: [{ name: 'Massage', price: 50 }], scannedPages: [] };
  };
  context.after(() => {
    demoSiteAnalyzer.analyzeCombinedPriceSources = originalAnalyzeCombined;
  });

  const pdfDataUrl = `data:application/pdf;base64,${Buffer.from('%PDF-test').toString('base64')}`;
  const baseUrl = await startServer(context);
  const response = await fetch(`${baseUrl}/api/admin/gutscheine/analyze-prices`, {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ pdfDataUrl }),
  });

  assert.equal(response.status, 200);
  assert.equal(analyzerArguments[0].primarySource.buffer.subarray(0, 5).toString(), '%PDF-');
  assert.deepEqual(analyzerArguments[0].detailUrls, []);
});

test('admin price analysis fetches a PDF URL directly', async (context) => {
  const originalAnalyzeCombined = demoSiteAnalyzer.analyzeCombinedPriceSources;
  let analyzerSource;
  demoSiteAnalyzer.analyzeCombinedPriceSources = async (source) => {
    analyzerSource = source;
    return { website: 'https://studio.example/preisliste.pdf', services: [{ name: 'Massage', price: 50 }], scannedPages: [] };
  };
  context.after(() => {
    demoSiteAnalyzer.analyzeCombinedPriceSources = originalAnalyzeCombined;
  });

  const baseUrl = await startServer(context);
  const response = await fetch(`${baseUrl}/api/admin/gutscheine/analyze-prices`, {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ pdfUrl: 'https://studio.example/preisliste.pdf', detailUrls: ['https://studio.example/leistungen'] }),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(analyzerSource, {
    primarySource: { type: 'url', url: 'https://studio.example/preisliste.pdf' },
    detailUrls: ['https://studio.example/leistungen'],
  });
  assert.equal((await response.json()).services[0].price, 50);
});

test('regular-shop replacement preserves free vouchers and rejects demo shops', async (context) => {
  shopDocuments.clear();
  shopDocuments.set('real-shop', {
    isDemo: false,
    Checkout: { Gutscheinarten: {
      frei_wert: { typ: 'frei', name: 'Freier Betrag' },
      old: { typ: 'dienstleistung', name: 'Alt', preis: 25 },
    } },
  });
  shopDocuments.set('demo-shop', { isDemo: true, Checkout: { Gutscheinarten: {} } });

  const baseUrl = await startServer(context);
  const replacementResponse = await fetch(`${baseUrl}/api/admin/gutscheine/replace-services`, {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      shopId: 'real-shop',
      services: [{ name: 'Neue Massage', variantName: '60 Minuten', price: 60 }],
    }),
  });
  const demoResponse = await fetch(`${baseUrl}/api/admin/gutscheine/replace-services`, {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ shopId: 'demo-shop', services: [{ name: 'Massage', price: 50 }] }),
  });

  assert.equal(replacementResponse.status, 200);
  assert.equal(demoResponse.status, 409);
  const voucherTypes = shopDocuments.get('real-shop').Checkout.Gutscheinarten;
  assert.deepEqual(voucherTypes.frei_wert, { typ: 'frei', name: 'Freier Betrag' });
  assert.equal(voucherTypes.old, undefined);
  assert.equal(voucherTypes.service_0.name, 'Neue Massage - 60 Minuten');
  assert.equal(voucherTypes.service_0.preis, 60);
  assert.deepEqual(voucherTypes.service_0.varianten, []);
});
