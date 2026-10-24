const assert = require('node:assert/strict');
const { test } = require('node:test');
const QRCode = require('qrcode');
const { generateVoucherPdf } = require('../lib/generateVoucherPdf');

test('generates a server-side PDF containing a valid PDF signature', async () => {
  const pdf = await generateVoucherPdf({
    shopData: {
      Checkout: { Unternehmensname: 'Sandbox Shop' },
      Unternehmensdaten: { Website: 'https://example.invalid' },
    },
    purchase: {
      amountInCents: 9000,
      voucherKind: 'service',
      voucherTitle: 'Massage1',
      voucherDescription: 'Testmassage',
    },
    voucherCode: 'GS-SERVER123',
    issuedAt: new Date('2026-10-03T00:00:00Z'),
  });

  assert.ok(pdf.length > 1000);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.doesNotMatch(pdf.toString('latin1'), /\/Subtype\s*\/Image/);
});

test('adds a QR image only when the design has a configured QR position', async () => {
  const pdf = await generateVoucherPdf({
    shopData: {
      Checkout: {
        Unternehmensname: 'Sandbox Shop',
        DesignConfig: { qr: { x: 120, y: 240, size: 100 } },
      },
    },
    purchase: {
      amountInCents: 5000,
      voucherKind: 'custom',
      voucherTitle: 'Wertgutschein',
    },
    voucherCode: 'GS-QR1234567',
  });

  assert.match(pdf.toString('latin1'), /\/Subtype\s*\/Image/);
});

test('still generates the voucher PDF when QR generation fails', async () => {
  const originalToBuffer = QRCode.toBuffer;
  QRCode.toBuffer = async () => { throw new Error('QR encoder unavailable'); };

  try {
    const pdf = await generateVoucherPdf({
      shopData: {
        Checkout: {
          Unternehmensname: 'Sandbox Shop',
          DesignConfig: { qr: { x: 120, y: 240, size: 100 } },
        },
      },
      purchase: {
        amountInCents: 5000,
        voucherKind: 'custom',
        voucherTitle: 'Wertgutschein',
      },
      voucherCode: 'GS-QR1234567',
    });

    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.doesNotMatch(pdf.toString('latin1'), /\/Subtype\s*\/Image/);
  } finally {
    QRCode.toBuffer = originalToBuffer;
  }
});

test('generates a text-only demo voucher placeholder', async () => {
  const pdf = await generateVoucherPdf({
    shopData: {
      Checkout: { Unternehmensname: 'Sandbox Shop', BildURL: 'https://example.invalid/shop.png' },
      Unternehmensdaten: { Website: 'https://example.invalid' },
    },
    purchase: {
      amountInCents: 9000,
      voucherKind: 'service',
      voucherTitle: 'Massage',
      voucherDescription: 'Testmassage',
    },
    voucherCode: 'DEMO-TEST123',
    isDemo: true,
  });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const document = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;

  try {
    const page = await document.getPage(1);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => typeof item.str === 'string' ? item.str : '')
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    assert.equal(text, 'Vielen Dank für das Ausprobieren der Demo! Hier befindet sich später der Gutschein');
    assert.doesNotMatch(pdf.toString('latin1'), /\/Subtype\s*\/Image/);
  } finally {
    await document.destroy();
  }
});