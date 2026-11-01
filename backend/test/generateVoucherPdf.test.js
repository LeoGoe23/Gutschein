const assert = require('node:assert/strict');
const { test } = require('node:test');
const QRCode = require('qrcode');
const { PDFDocument, PDFDict, PDFName, StandardFonts } = require('pdf-lib');
const { generateVoucherPdf } = require('../lib/generateVoucherPdf');

test('embeds selected fonts in image and PDF templates and preserves legacy defaults', async (context) => {
  const template = await PDFDocument.create();
  template.addPage([595, 842]);
  const templateBytes = await template.save();
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  const previousBucket = process.env.FIREBASE_STORAGE_BUCKET;
  process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';
  context.after(() => {
    if (previousBucket === undefined) delete process.env.FIREBASE_STORAGE_BUCKET;
    else process.env.FIREBASE_STORAGE_BUCKET = previousBucket;
  });
  for (const format of ['png', 'pdf']) {
    context.mock.method(globalThis, 'fetch', async () => new Response(format === 'pdf' ? templateBytes : image, {
      headers: { 'content-type': format === 'pdf' ? 'application/pdf' : 'image/png' },
    }));
    for (const family of [undefined, 'Helvetica', 'Times', 'Courier', 'Clear Sans']) {
      const pdf = await generateVoucherPdf({
        shopData: { Checkout: {
          GutscheinDesignURL: `https://firebasestorage.googleapis.com/v0/b/test-bucket/o/design.${format}?token=test`,
          DesignConfig: {
            betrag: { x: 297, y: 400, size: 20, fontFamily: family },
            code: { x: 297, y: 600, size: 18, fontFamily: family },
            ausgestelltAm: { x: 297, y: 740, size: 12, fontFamily: family },
          },
        } },
        purchase: { amountInCents: 5000, voucherKind: 'custom' },
        voucherCode: 'TEST-VORSCHAU',
        requireDesign: true,
      });
      const document = await PDFDocument.load(pdf);
      const fonts = document.context.enumerateIndirectObjects()
        .filter(([, object]) => object instanceof PDFDict)
        .map(([, object]) => object.get(PDFName.of('BaseFont'))?.toString());
      const expected = family === 'Clear Sans' ? [] : family === undefined
        ? ['/Helvetica-Bold', '/Courier-Bold', '/Helvetica']
        : family === 'Times' ? ['/Times-Bold', '/Times-Roman'] : [`/${family}-Bold`, `/${family}`];
      for (const font of expected) assert.ok(fonts.includes(font), `${format}: missing ${font}`);
      if (family === 'Clear Sans') {
        assert.ok(fonts.some(font => /ClearSans-Bold/.test(font || '')));
        assert.ok(fonts.some(font => /ClearSans/.test(font || '') && !font.includes('Bold')));
        const descriptors = document.context.enumerateIndirectObjects()
          .filter(([, object]) => object instanceof PDFDict && object.get(PDFName.of('Type'))?.toString() === '/FontDescriptor')
          .map(([, object]) => object);
        assert.ok(descriptors.length >= 2);
        for (const descriptor of descriptors) {
          assert.ok(descriptor.get(PDFName.of('FontFile2')), `${format}: font program is not embedded`);
        }
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const rendered = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: false }).promise;
        try {
          const text = (await (await rendered.getPage(1)).getTextContent()).items.map(item => item.str || '').join(' ');
          assert.match(text, /50,00/);
          assert.match(text, /TEST-VORSCHAU/);
          assert.match(text, /Ausgestellt am:/);
        } finally {
          await rendered.destroy();
        }
      }
      assert.equal(document.getPageCount(), 1);
    }
  }
});

test('strict previews reject unsupported configured fonts instead of silently changing the design', async () => {
  await assert.rejects(() => generateVoucherPdf({
    shopData: { Checkout: { GutscheinDesignURL: 'saved-design', DesignConfig: { betrag: { fontFamily: 'Unknown Font' } } } },
    purchase: { amountInCents: 5000, voucherKind: 'custom' },
    voucherCode: 'TEST-VORSCHAU',
    requireDesign: true,
  }), { statusCode: 422 });
});

for (const failure of ['unsupported', 'missing', 'corrupt', 'loading']) {
  for (const format of ['png', 'pdf']) {
    test(`paid ${format} vouchers fall back on ${failure} fonts while strict previews reject them`, async (context) => {
      const template = await PDFDocument.create();
      const page = template.addPage([595, 842]);
      page.drawText('Original motif');
      const templateBytes = await template.save();
      const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
      context.mock.method(globalThis, 'fetch', async () => new Response(format === 'pdf' ? templateBytes : image, {
        headers: { 'content-type': format === 'pdf' ? 'application/pdf' : 'image/png' },
      }));
      const previousBucket = process.env.FIREBASE_STORAGE_BUCKET;
      process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';
      context.after(() => {
        if (previousBucket === undefined) delete process.env.FIREBASE_STORAGE_BUCKET;
        else process.env.FIREBASE_STORAGE_BUCKET = previousBucket;
      });
      const warnings = [];
      context.mock.method(console, 'warn', (...args) => warnings.push(args.join(' ')));
      const fs = require('node:fs');
      const readFile = fs.readFileSync;
      if (failure === 'missing' || failure === 'corrupt') {
        context.mock.method(fs, 'readFileSync', function (file, ...args) {
          if (String(file).includes('ClearSans-')) {
            if (failure === 'missing') throw new Error('Font file missing');
            return Buffer.from('Invalid font');
          }
          return readFile.call(this, file, ...args);
        });
      }
      if (failure === 'loading') {
        if (format === 'pdf') {
          const embedFont = PDFDocument.prototype.embedFont;
          context.mock.method(PDFDocument.prototype, 'embedFont', function (font, options) {
            if (Buffer.isBuffer(font)) throw new Error('Embedding failed');
            return embedFont.call(this, font, options);
          });
        } else {
          const PDFKit = require('pdfkit');
          const setFont = PDFKit.prototype.font;
          context.mock.method(PDFKit.prototype, 'font', function (font, ...args) {
            if (typeof font === 'string' && font.includes('ClearSans-')) throw new Error('Loading failed');
            return setFont.call(this, font, ...args);
          });
        }
      }
      const fontFamily = failure === 'unsupported' ? 'Unknown Font' : 'Clear Sans';
      const designConfig = {
        betrag: { x: 297, y: 400, size: 20, fontFamily },
        code: { x: 297, y: 600, size: 18, fontFamily },
        ausgestelltAm: { x: 297, y: 740, size: 12, fontFamily },
      };
      const input = {
        shopData: { Checkout: {
          GutscheinDesignURL: `https://firebasestorage.googleapis.com/v0/b/test-bucket/o/design.${format}?token=test`,
          DesignConfig: designConfig,
        } },
        purchase: { amountInCents: 5000, voucherKind: 'custom' },
        voucherCode: 'GS-FALLBACK123',
        issuedAt: new Date('2025-01-02T12:00:00Z'),
      };
      const pdf = await generateVoucherPdf(input);
      const document = await PDFDocument.load(pdf);
      const fonts = document.context.enumerateIndirectObjects()
        .filter(([, object]) => object instanceof PDFDict)
        .map(([, object]) => object.get(PDFName.of('BaseFont'))?.toString());
      for (const font of ['/Helvetica-Bold', '/Courier-Bold', '/Helvetica']) assert.ok(fonts.includes(font));
      assert.ok(warnings.some(message => message.includes('wird genutzt')));
      assert.equal(designConfig.betrag.fontFamily, fontFamily);
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const rendered = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
      try {
        const text = (await (await rendered.getPage(1)).getTextContent()).items.map(item => item.str || '').join(' ');
        assert.match(text, /50,00/);
        assert.match(text, /GS-FALLBACK123/);
        assert.match(text, /02\.01\.2025/);
        if (format === 'pdf') assert.match(text, /Original motif/);
        else assert.match(pdf.toString('latin1'), /\/Subtype\s*\/Image/);
      } finally {
        await rendered.destroy();
      }
      await assert.rejects(() => generateVoucherPdf({ ...input, requireDesign: true }));
    });
  }
}

test('rejects regeneration when the saved design cannot be loaded', async () => {
  await assert.rejects(() => generateVoucherPdf({
    shopData: { Checkout: { GutscheinDesignURL: 'https://example.invalid/design.pdf' } },
    purchase: { amountInCents: 5000, voucherKind: 'custom' },
    voucherCode: 'GS-EXISTING01',
    requireDesign: true,
  }), /Gutschein-Design/);
});

test('uses an existing PDF template for ordinary purchases and regeneration', async (context) => {
  const template = await PDFDocument.create();
  const page = template.addPage([595, 842]);
  const font = await template.embedFont(StandardFonts.Helvetica);
  page.drawText('Original template', { x: 50, y: 780, font, size: 12 });
  const templateBytes = await template.save();
  context.mock.method(globalThis, 'fetch', async () => new Response(templateBytes, { headers: { 'content-type': 'application/pdf' } }));
  const previousBucket = process.env.FIREBASE_STORAGE_BUCKET;
  process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';
  context.after(() => {
    if (previousBucket === undefined) delete process.env.FIREBASE_STORAGE_BUCKET;
    else process.env.FIREBASE_STORAGE_BUCKET = previousBucket;
  });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  for (const requireDesign of [false, true]) {
    const pdf = await generateVoucherPdf({
      shopData: { Checkout: {
        GutscheinDesignURL: 'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/design.pdf?token=test',
        DesignConfig: {
          betrag: { x: 297, y: 400, size: 20 },
          code: { x: 297, y: 600, size: 18 },
          ausgestelltAm: { x: 297, y: 740, size: 12, color: '#666666' },
        },
      } },
      purchase: { amountInCents: 8500, voucherKind: 'service', voucherTitle: 'Massage 60 Minuten' },
      voucherCode: 'GS-0F2A656A34',
      issuedAt: new Date('2025-01-02T12:00:00Z'),
      requireDesign,
    });
    const document = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
    try {
      assert.equal(document.numPages, 1);
      const text = (await (await document.getPage(1)).getTextContent()).items.map(item => item.str || '').join(' ');
      assert.match(text, /Original template/);
      assert.match(text, /Massage 60 Minuten/);
      assert.match(text, /GS-0F2A656A34/);
      assert.match(text, /Ausgestellt am: 02\.01\.2025/);
    } finally {
      await document.destroy();
    }
  }
});

test('continues to use an image template for ordinary purchases', async (context) => {
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  context.mock.method(globalThis, 'fetch', async () => new Response(image, { headers: { 'content-type': 'image/png' } }));
  const previousBucket = process.env.FIREBASE_STORAGE_BUCKET;
  process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';
  context.after(() => {
    if (previousBucket === undefined) delete process.env.FIREBASE_STORAGE_BUCKET;
    else process.env.FIREBASE_STORAGE_BUCKET = previousBucket;
  });
  const pdf = await generateVoucherPdf({
    shopData: {
      Checkout: {
        GutscheinDesignURL: 'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/design.png?token=test',
        DesignConfig: {
          betrag: { y: 400 },
          code: { y: 600 },
          ausgestelltAm: { x: 297, y: 740, size: 12, color: '#666666' },
        },
      },
    },
    purchase: { amountInCents: 5000, voucherKind: 'custom' },
    voucherCode: 'GS-IMAGE123',
    issuedAt: new Date('2025-01-02T12:00:00Z'),
  });
  assert.match(pdf.toString('latin1'), /\/Subtype\s*\/Image/);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const document = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  try {
    const text = (await (await document.getPage(1)).getTextContent()).items.map(item => item.str || '').join(' ');
    assert.match(text, /Ausgestellt am: 02\.01\.2025/);
  } finally {
    await document.destroy();
  }
});

test('retains the ordinary fallback when a design cannot be fetched', async () => {
  const pdf = await generateVoucherPdf({
    shopData: { Checkout: { GutscheinDesignURL: 'https://example.invalid/design.png' } },
    purchase: { amountInCents: 5000, voucherKind: 'custom' },
    voucherCode: 'GS-FALLBACK',
  });
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.doesNotMatch(pdf.toString('latin1'), /\/Subtype\s*\/Image/);
});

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