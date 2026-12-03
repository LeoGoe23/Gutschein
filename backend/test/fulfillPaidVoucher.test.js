const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
const firebaseAdmin = require('../lib/firebaseAdmin');
const stripeRuntime = require('../lib/stripeRuntime');
const storage = require('../lib/voucherPdfStorage');
const QRCode = require('qrcode');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const pdfGenerator = require('../lib/generateVoucherPdf');
const actualPdfGenerator = pdfGenerator.generateVoucherPdf;
const previousStorageBucket = process.env.FIREBASE_STORAGE_BUCKET;
process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';

function createFirestoreDouble(shopData) {
  const documents = new Map();

  function ref(path) {
    return {
      path,
      id: path.split('/').at(-1),
      collection(name) { return collection(`${path}/${name}`); },
      async get() {
        const value = documents.get(path);
        return { exists: Boolean(value), data: () => value };
      },
      async update(data) {
        documents.set(path, { ...(documents.get(path) || {}), ...data });
      },
    };
  }

  function collection(path) {
    return {
      doc(id) { return ref(`${path}/${id}`); },
      where(field, operation, value) {
        assert.deepEqual([field, operation, value], ['slug', '==', shopData.slug]);
        return {
          limit() {
            return { get: async () => ({ docs: [{ id: 'shop-user-1', data: () => shopData }] }) };
          },
        };
      },
    };
  }

  return {
    documents,
    collection,
    async runTransaction(callback) {
      const writes = [];
      const transaction = {
        async get(documentRef) {
          const value = documents.get(documentRef.path);
          return { exists: Boolean(value), data: () => value };
        },
        async getAll(...refs) {
          return refs.map((documentRef) => {
            const value = documents.get(documentRef.path);
            return { exists: Boolean(value), data: () => value };
          });
        },
        create(documentRef, data) { writes.push({ type: 'create', ref: documentRef, data }); },
        update(documentRef, data) { writes.push({ type: 'update', ref: documentRef, data }); },
        set(documentRef, data) { writes.push({ type: 'set', ref: documentRef, data }); },
      };
      const result = await callback(transaction);
      for (const write of writes) {
        const previous = documents.get(write.ref.path) || {};
        if (write.type === 'create' && documents.has(write.ref.path)) throw new Error('already exists');
        documents.set(write.ref.path, write.type === 'create' ? write.data : { ...previous, ...write.data });
      }
      return result;
    },
  };
}

const shopData = {
  slug: 'sandbox-shop',
  email: '',
  Provision: 0.08,
  Unternehmensdaten: { Unternehmensname: 'Sandbox Massage', Website: '' },
  Checkout: {
    Unternehmensname: 'Sandbox Massage',
    BildURL: '',
    GutscheinDesignURL: '',
    Freibetrag: true,
    StripeAccountId: '',
    Gutscheinarten: {},
  },
};

let firestore;
let sentMail;
let uploadCalls;
let paymentIntent;
let lastPdfArgs;
const fakeAdmin = {
  firestore: () => firestore,
};
fakeAdmin.firestore.FieldValue = {
  increment: (amount) => ({ increment: amount }),
};
firebaseAdmin.getFirebaseAdmin = () => fakeAdmin;
stripeRuntime.createStripeClient = () => ({
  paymentIntents: {
    async retrieve() { return paymentIntent; },
  },
});
storage.uploadVoucherPdf = async (_pdf, _code, options) => {
  uploadCalls.push(options);
  return { downloadURL: 'https://storage.test/voucher.pdf', delete: async () => {} };
};
let useActualPdfGenerator = false;
const mockedPdfGenerator = async (args) => {
  if (useActualPdfGenerator) return actualPdfGenerator(args);
  lastPdfArgs = args;
  return Buffer.from(`%PDF-1.4 ${args.voucherCode}`);
};
pdfGenerator.generateVoucherPdf = mockedPdfGenerator;
require('nodemailer').createTransport = () => ({
  verify() {},
  async sendMail(message) {
    if (sentMail.failNext) {
      sentMail.failNext = false;
      throw new Error('SMTP temporary failure');
    }
    sentMail.messages.push(message);
    return { messageId: `mail-${sentMail.messages.length}` };
  },
});

const { fulfillPaidVoucher, getPaymentFulfillmentStatus } = require('../lib/fulfillPaidVoucher');

beforeEach(() => {
  useActualPdfGenerator = false;
  shopData.isDemo = false;
  shopData.email = '';
  firestore = createFirestoreDouble(shopData);
  firestore.documents.set('users/shop-user-1', shopData);
  sentMail = { messages: [], failNext: false };
  uploadCalls = [];
  lastPdfArgs = null;
  paymentIntent = {
    id: 'pi_sandboxtest',
    status: 'succeeded',
    currency: 'eur',
    amount: 2500,
    amount_received: 2500,
    receipt_email: 'buyer@example.com',
    metadata: {
      slug: shopData.slug,
      purchaseType: 'custom',
      voucherKind: 'custom',
      voucherTitle: 'Freier Betrag',
      extraSlug: '',
    },
  };
});

test('ignores paid Stripe events for demo shops without issuing vouchers or emails', async () => {
  shopData.isDemo = true;

  const result = await fulfillPaidVoucher(paymentIntent.id);

  assert.deepEqual(result, { status: 'ignored', reason: 'demo_shop' });
  assert.equal(sentMail.messages.length, 0);
  assert.equal(uploadCalls.length, 0);
  assert.equal(firestore.documents.size, 1);
});

test('fulfills once and exposes the download only after the webhook sends email', async () => {
  const result = await fulfillPaidVoucher(paymentIntent.id);
  assert.equal(result.status, 'sent');
  assert.ok(lastPdfArgs.issuedAt instanceof Date);
  assert.equal(lastPdfArgs.issuedAt.toISOString(), [...firestore.documents.values()].find((value) => value.paymentIntentId === paymentIntent.id).createdAt);
  assert.equal(sentMail.messages.length, 1);
  assert.equal(firestore.documents.size, 8);

  const status = await getPaymentFulfillmentStatus(paymentIntent.id);
  assert.equal(status.status, 'sent');
  assert.equal(status.voucherCode, result.voucherCode);
  assert.equal(status.downloadURL, result.downloadURL);

  const repeated = await fulfillPaidVoucher(paymentIntent.id);
  assert.equal(repeated.status, 'sent');
  assert.equal(repeated.voucherCode, result.voucherCode);
  assert.equal(sentMail.messages.length, 1);
  assert.equal(uploadCalls.length, 1);
});

test('fulfills a paid voucher using the PDF design in the email attachment', async (context) => {
  const template = await PDFDocument.create();
  const page = template.addPage([595, 842]);
  const font = await template.embedFont(StandardFonts.Helvetica);
  page.drawText('Original template', { x: 50, y: 780, font, size: 12 });
  const templateBytes = await template.save();
  context.mock.method(globalThis, 'fetch', async () => new Response(templateBytes, { headers: { 'content-type': 'application/pdf' } }));
  shopData.Checkout.GutscheinDesignURL = 'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/design.pdf?token=test';
  shopData.Checkout.DesignConfig = { betrag: { x: 297, y: 400, size: 20 }, code: { x: 297, y: 600, size: 18 } };
  useActualPdfGenerator = true;

  try {
    const result = await fulfillPaidVoucher(paymentIntent.id);
    assert.equal(result.status, 'sent');
    assert.equal(uploadCalls.length, 1);
    assert.equal(sentMail.messages.length, 1);
    const attachment = sentMail.messages[0].attachments[0].content;
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const document = await pdfjs.getDocument({ data: new Uint8Array(attachment), useSystemFonts: true }).promise;
    try {
      assert.equal(document.numPages, 1);
      const text = (await (await document.getPage(1)).getTextContent()).items.map(item => item.str || '').join(' ');
      assert.match(text, /Original template/);
      assert.ok(text.includes(result.voucherCode));
    } finally {
      await document.destroy();
    }
  } finally {
    useActualPdfGenerator = false;
    shopData.Checkout.GutscheinDesignURL = '';
    delete shopData.Checkout.DesignConfig;
  }
});

test('sends the paid voucher with the standard design when the PDF design is invalid', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response('invalid pdf', { headers: { 'content-type': 'application/pdf' } }));
  shopData.Checkout.GutscheinDesignURL = 'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/design.pdf?token=test';
  useActualPdfGenerator = true;

  try {
    const result = await fulfillPaidVoucher(paymentIntent.id);
    assert.equal(result.status, 'sent');
    assert.equal(sentMail.messages.length, 1);
    assert.equal(uploadCalls.length, 1);
    assert.match(sentMail.messages[0].attachments[0].content.toString('latin1'), /^%PDF-/);
  } finally {
    useActualPdfGenerator = false;
    shopData.Checkout.GutscheinDesignURL = '';
  }
});

test('retries email with the same voucher and link after a transient SMTP failure', async () => {
  sentMail.failNext = true;
  await assert.rejects(fulfillPaidVoucher(paymentIntent.id), /SMTP temporary failure/);
  const statusAfterFailure = await getPaymentFulfillmentStatus(paymentIntent.id);
  assert.equal(statusAfterFailure.status, 'pending_email');
  const savedBeforeRetry = [...firestore.documents.values()].find((value) => value.paymentIntentId === paymentIntent.id);

  const retried = await fulfillPaidVoucher(paymentIntent.id);
  assert.equal(retried.status, 'sent');
  assert.equal(retried.voucherCode, savedBeforeRetry.voucherCode);
  assert.equal(sentMail.messages.length, 1);
  assert.equal(uploadCalls.length, 2);
  assert.deepEqual(uploadCalls[0], uploadCalls[1]);
});

test('sends the congratulations notification to the shop account email', async () => {
  shopData.email = 'shop-owner@example.com';
  const result = await fulfillPaidVoucher(paymentIntent.id);

  assert.equal(result.status, 'sent');
  assert.equal(sentMail.messages.length, 2);
  assert.equal(sentMail.messages[1].to, 'shop-owner@example.com');
  assert.match(sentMail.messages[1].subject, /Herzlichen Glückwunsch/);
  assert.match(sentMail.messages[1].html, /Gutschein-Code/);
  assert.match(sentMail.messages[1].html, /Empfänger/);
});

test('sends the paid voucher when configured QR generation fails', async () => {
  const originalToBuffer = QRCode.toBuffer;
  useActualPdfGenerator = true;
  shopData.Checkout.DesignConfig = { qr: { x: 120, y: 240, size: 100 } };
  QRCode.toBuffer = async () => { throw new Error('QR encoder unavailable'); };

  try {
    const result = await fulfillPaidVoucher(paymentIntent.id);
    const status = await getPaymentFulfillmentStatus(paymentIntent.id);

    assert.equal(result.status, 'sent');
    assert.equal(status.status, 'sent');
    assert.equal(sentMail.messages.length, 1);
    assert.equal(uploadCalls.length, 1);
    assert.equal(sentMail.messages[0].attachments[0].content.subarray(0, 5).toString(), '%PDF-');
    assert.doesNotMatch(sentMail.messages[0].attachments[0].content.toString('latin1'), /\/Subtype\s*\/Image/);
  } finally {
    QRCode.toBuffer = originalToBuffer;
    useActualPdfGenerator = false;
    delete shopData.Checkout.DesignConfig;
  }
});

function cartPaymentIntent(id, amountInCents) {
  return {
    id,
    status: 'succeeded',
    currency: 'eur',
    amount: amountInCents,
    amount_received: amountInCents,
    receipt_email: 'buyer@example.com',
    metadata: {
      slug: shopData.slug,
      purchaseType: 'cart',
      voucherKind: 'cart',
      voucherTitle: 'Warenkorb',
      extraSlug: '',
      voucherAmountInCents: String(amountInCents),
      discountCode: '',
      discountAmountInCents: '0',
    },
  };
}

function seedCart(paymentIntentId, items) {
  const { resolveCartCheckout } = require('../lib/cartCheckout');
  const cart = resolveCartCheckout(shopData, { items, discountCode: '', slug: shopData.slug });
  firestore.documents.set(`gutscheinWarenkoerbe/${paymentIntentId}`, {
    slug: shopData.slug,
    paymentIntentId,
    stripeAccountId: cart.stripeAccountId,
    items: cart.lines,
    totalInCents: cart.totalInCents,
    paymentAmountInCents: cart.paymentAmountInCents,
    discountAmountInCents: cart.discountAmountInCents,
    discountCode: cart.discountCode,
  });
  paymentIntent = cartPaymentIntent(paymentIntentId, cart.paymentAmountInCents);
  return cart;
}

const twoVoucherCart = [
  { amountInCents: 2500, purchaseType: 'custom', voucherTitle: 'Freier Betrag' },
  { amountInCents: 3000, purchaseType: 'custom', voucherTitle: 'Freier Betrag' },
];

test('fulfills each cart line as its own voucher with its own email', async () => {
  seedCart('pi_cart123', twoVoucherCart);

  const result = await fulfillPaidVoucher('pi_cart123');

  assert.equal(result.status, 'sent');
  assert.equal(result.vouchers.length, 2);
  assert.deepEqual(result.vouchers.map((voucher) => voucher.amount), [25, 30]);
  assert.notEqual(result.vouchers[0].voucherCode, result.vouchers[1].voucherCode);
  assert.equal(sentMail.messages.length, 2);
  assert.deepEqual(sentMail.messages.map((message) => message.to), ['buyer@example.com', 'buyer@example.com']);
  assert.equal(uploadCalls.length, 2);

  const statusAfterSend = await getPaymentFulfillmentStatus('pi_cart123');
  assert.equal(statusAfterSend.status, 'sent');
  assert.deepEqual(statusAfterSend.vouchers.map((voucher) => voucher.voucherCode), result.vouchers.map((voucher) => voucher.voucherCode));
});

test('repeating a paid cart returns the same vouchers without sending again', async () => {
  seedCart('pi_cart123', twoVoucherCart);
  const first = await fulfillPaidVoucher('pi_cart123');

  const repeated = await fulfillPaidVoucher('pi_cart123');

  assert.equal(repeated.status, 'sent');
  assert.deepEqual(repeated.vouchers.map((voucher) => voucher.voucherCode), first.vouchers.map((voucher) => voucher.voucherCode));
  assert.equal(sentMail.messages.length, 2);
  assert.equal(uploadCalls.length, 2);
});

test('continues a partly failed cart without issuing new vouchers', async () => {
  seedCart('pi_cart123', twoVoucherCart);
  sentMail.failNext = true;
  await assert.rejects(fulfillPaidVoucher('pi_cart123'), /SMTP temporary failure/);
  assert.equal((await getPaymentFulfillmentStatus('pi_cart123')).status, 'pending');

  const retried = await fulfillPaidVoucher('pi_cart123');

  assert.equal(retried.status, 'sent');
  assert.equal(sentMail.messages.length, 2);
  assert.equal(new Set(retried.vouchers.map((voucher) => voucher.voucherCode)).size, 2);
  const registeredVouchers = [...firestore.documents.keys()].filter((key) => key.startsWith('gutscheinRegister/'));
  assert.equal(registeredVouchers.length, 2);
});

test('rejects a stored cart whose total does not match the Stripe payment', async () => {
  seedCart('pi_cart123', twoVoucherCart);
  firestore.documents.get('gutscheinWarenkoerbe/pi_cart123').totalInCents = 6000;

  await assert.rejects(fulfillPaidVoucher('pi_cart123'), /Warenkorbwert oder Rabatt stimmen nicht überein/);
  assert.equal(sentMail.messages.length, 0);
  assert.equal(uploadCalls.length, 0);
});

test('rejects a stored cart line that the shop does not offer', async () => {
  seedCart('pi_cart123', twoVoucherCart);
  firestore.documents.get('gutscheinWarenkoerbe/pi_cart123').items[0].purchaseType = 'service';
  firestore.documents.get('gutscheinWarenkoerbe/pi_cart123').items[0].voucherTitle = 'Nicht im Shop';

  await assert.rejects(fulfillPaidVoucher('pi_cart123'));
  assert.equal(sentMail.messages.length, 0);
  assert.equal(uploadCalls.length, 0);
});

test.after(() => {
  if (previousStorageBucket === undefined) delete process.env.FIREBASE_STORAGE_BUCKET;
  else process.env.FIREBASE_STORAGE_BUCKET = previousStorageBucket;
});