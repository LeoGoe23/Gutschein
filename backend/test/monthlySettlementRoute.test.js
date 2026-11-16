const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const { createStripeFeesRouter } = require('../routes/stripeFees');

function createFirestore() {
  const documents = new Map();

  function document(path) {
    return {
      id: path.split('/').at(-1),
      path,
      collection: name => collection(`${path}/${name}`),
      async get() {
        const value = documents.get(path);
        return { exists: Boolean(value), data: () => value };
      },
    };
  }

  function collection(path) {
    return { doc: id => document(`${path}/${id}`) };
  }

  const firestore = {
    documents,
    collection,
    async runTransaction(callback) {
      const writes = [];
      const transaction = {
        async get(ref) {
          const value = documents.get(ref.path);
          return { exists: Boolean(value), data: () => value };
        },
        create(ref, value) { writes.push({ type: 'create', ref, value }); },
        set(ref, value) { writes.push({ type: 'set', ref, value }); },
      };
      const result = await callback(transaction);
      for (const write of writes) {
        if (write.type === 'create' && documents.has(write.ref.path)) throw new Error('Document already exists');
        documents.set(write.ref.path, write.value);
      }
      return result;
    },
  };

  return firestore;
}

async function startServer({ firestore, stripe }) {
  const app = express();
  const admin = {
    auth: () => ({ verifyIdToken: async () => ({ uid: 'shop-user' }) }),
    firestore: () => firestore,
  };
  app.use('/fees', createStripeFeesRouter({ firebaseAdminProvider: () => admin, settlementStripeFactory: () => stripe }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const address = server.address();
  return {
    server,
    request: path => fetch(`http://127.0.0.1:${address.port}${path}`, {
      headers: { Authorization: 'Bearer shop-token' },
    }),
  };
}

test('downloads an immutable monthly PDF with actual fee data and a stable invoice number', async t => {
  const firestore = createFirestore();
  firestore.documents.set('users/shop-user', {
    slug: 'shop-slug',
    isAdmin: false,
    Unternehmensdaten: { Unternehmensname: 'Shop Name' },
    Checkout: { Unternehmensname: 'Shop Name', StripeAccountId: 'acct_shop123' },
    Einnahmen: { monatlich: { '2025-01': { gesamtUmsatz: 100, anzahlVerkäufe: 1 } } },
  });
  const stripe = {
    balanceTransactions: {
      async list() {
        return {
          data: [
            { id: 'txn_1', created: Date.UTC(2025, 0, 15) / 1000, fee: 150, fee_details: [{ type: 'stripe_fee', amount: 150 }] },
            { id: 'txn_radar', type: 'stripe_fee', created: Date.UTC(2025, 0, 16) / 1000, amount: -5, fee: 0, fee_details: [], description: 'Radar (2025-01-15): Standard' },
          ],
          has_more: false,
        };
      },
    },
    applicationFees: {
      async list() {
        return {
          data: [{ id: 'fee_1', account: 'acct_shop123', created: Date.UTC(2025, 0, 15) / 1000, amount: 2500, amount_refunded: 500, currency: 'eur' }],
          has_more: false,
        };
      },
    },
    accounts: {
      async retrieve() {
        return { company: { name: 'Shop Name', address: { line1: 'Teststraße 1', postal_code: '12345', city: 'Teststadt', country: 'DE' } } };
      },
    },
  };
  const { server, request } = await startServer({ firestore, stripe });
  t.after(() => server.close());

  const response = await request('/fees/settlement.pdf?month=2025-01');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/pdf/);
  assert.match(response.headers.get('content-disposition'), /RE-2025-01-0001\.pdf/);
  const pdf = Buffer.from(await response.arrayBuffer());
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const parsedDocument = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  assert.equal(parsedDocument.numPages, 1, 'Monthly settlement should fit on one page');
  const page = await parsedDocument.getPage(1);
  const textItems = (await page.getTextContent()).items.filter(item => typeof item.str === 'string');
  const extractedText = textItems.map(item => item.str).join(' ');
  assert.ok(textItems.some(item => item.str.includes('244 / 152 / 50130')));
  assert.doesNotMatch(extractedText, /TATSÄCHLICHE STRIPE-AUSZAHLUNGEN/);
  assert.doesNotMatch(extractedText, /Ausgezahlt|Unterwegs|Ausstehend/);
  assert.match(extractedText, /Stripe Radar \(Betrugsschutz\)/);
  assert.match(extractedText, /Transaktionsgebühren Stripe/);
  assert.match(extractedText, /Rechnerischer Rest nach Gebühren/);
  const invoiceLabel = textItems.find(item => item.str === 'RECHNUNGS-NR.');
  assert.ok(invoiceLabel);
  assert.ok(invoiceLabel.transform[4] > 300, 'Invoice label should be in the header panel');
  const leftLabels = ['Gutscheinumsatz im Zeitraum', 'Plattformprovision Gutscheinery'];
  for (const label of leftLabels) {
    const item = textItems.find(textItem => textItem.str.startsWith(label));
    assert.ok(item, `PDF should contain ${label}`);
    assert.ok(item.transform[4] < 100, `${label} should remain in the left column`);
  }
  const invoiceNumber = textItems.find(item => item.str === 'RE-2025-01-0001');
  assert.ok(invoiceNumber);
  assert.ok(invoiceNumber.transform[4] > 300, 'Invoice number should be in the right column');
  await parsedDocument.destroy();

  const statementRef = 'shops/shop-slug/abrechnungen/2025-01';
  const saved = firestore.documents.get(statementRef);
  assert.equal(saved.grossSalesCents, 10000);
  assert.equal(saved.stripeFeesCents, 155);
  assert.equal(saved.radarFeesCents, 5);
  assert.equal(saved.commissionGrossCents, 2500);
  assert.equal(saved.commissionRefundedCents, 500);
  assert.equal(saved.commissionNetCents, 2000);
  assert.deepEqual(saved.merchantAddress, ['Teststraße 1', '12345 Teststadt', 'DE']);

  const secondResponse = await request('/fees/settlement.pdf?month=2025-01');
  assert.equal(secondResponse.headers.get('content-disposition'), response.headers.get('content-disposition'));
  assert.equal(firestore.documents.get('system/monthlyInvoiceCounter').nextNumber, 2);
});

test('serves a preliminary PDF for the current open month without reserving an invoice number', async t => {
  const firestore = createFirestore();
  const now = new Date();
  const currentMonth = now.toISOString().slice(0, 7);
  const createdInCurrentMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000;
  firestore.documents.set('users/shop-user', {
    slug: 'shop-slug',
    isAdmin: false,
    Unternehmensdaten: { Unternehmensname: 'Shop Name' },
    Checkout: { Unternehmensname: 'Shop Name', StripeAccountId: 'acct_shop123' },
    Einnahmen: { monatlich: { [currentMonth]: { gesamtUmsatz: 100, anzahlVerkäufe: 1 } } },
  });
  const stripe = {
    balanceTransactions: {
      async list() {
        return {
          data: [{ id: 'txn_1', created: createdInCurrentMonth, fee: 150, fee_details: [{ type: 'stripe_fee', amount: 150 }] }],
          has_more: false,
        };
      },
    },
    applicationFees: {
      async list() {
        return {
          data: [{ id: 'fee_1', account: 'acct_shop123', created: createdInCurrentMonth, amount: 2500, amount_refunded: 0, currency: 'eur' }],
          has_more: false,
        };
      },
    },
    accounts: {
      async retrieve() {
        return { company: { name: 'Shop Name' } };
      },
    },
  };
  const { server, request } = await startServer({ firestore, stripe });
  t.after(() => server.close());

  const response = await request(`/fees/settlement.pdf?month=${currentMonth}`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-disposition'), new RegExp(`vorlaeufige-abrechnung-${currentMonth}\\.pdf`));
  const pdf = Buffer.from(await response.arrayBuffer());
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const parsedDocument = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  const page = await parsedDocument.getPage(1);
  const extractedText = (await page.getTextContent()).items.map(item => item.str).join(' ');
  assert.match(extractedText, /VORLÄUFIG/);
  assert.doesNotMatch(extractedText, /RE-\d{4}-\d{2}-\d{4}/);
  await parsedDocument.destroy();

  assert.equal(firestore.documents.has(`shops/shop-slug/abrechnungen/${currentMonth}`), false);
  assert.equal(firestore.documents.has('system/monthlyInvoiceCounter'), false);
});

test('does not create a settlement for a future month', async t => {
  const firestore = createFirestore();
  firestore.documents.set('users/shop-user', { isAdmin: false });
  const { server, request } = await startServer({ firestore, stripe: {} });
  t.after(() => server.close());

  const now = new Date();
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  const response = await request(`/fees/settlement.pdf?month=${nextMonth}`);
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'Für zukünftige Monate gibt es noch keine Abrechnung.' });
});