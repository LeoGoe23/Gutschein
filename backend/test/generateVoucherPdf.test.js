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