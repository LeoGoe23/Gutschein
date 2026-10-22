const assert = require('node:assert/strict');
const { test } = require('node:test');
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