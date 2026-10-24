const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { test } = require('node:test');
const PDFDocument = require('pdfkit');
const {
  analyzePublicWebsite,
  analyzePriceListText,
  analyzePriceListPdf,
  analyzePriceListPdfUrl,
  analyzeCombinedPriceSources,
  extractPdfPageData,
  isAddOnOnlyOffer,
  discoverSitemapPageUrls,
  extractPageData,
  extractStructuredServices,
  isPublicAddress,
  normalizePublicUrl,
  normalizeWebsiteInput,
  parseSitemapResponse,
  parseModelJson,
    normalizeServices,
    selectPricePdfUrls,
    selectPricePageUrls,
} = require('../lib/demoSiteAnalyzer');

function createPdfBuffer(text) {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument();
    const chunks = [];
    document.on('data', (chunk) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
    document.text(text);
    document.end();
  });
}
test('allows public addresses and rejects private or reserved address ranges', () => {
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('127.0.0.1'), false);
  assert.equal(isPublicAddress('10.1.2.3'), false);
  assert.equal(isPublicAddress('169.254.1.1'), false);
  assert.equal(isPublicAddress('::1'), false);
  assert.equal(isPublicAddress('fd12::1'), false);
  assert.equal(isPublicAddress('64:ff9b::808:808'), false);
  assert.equal(isPublicAddress('2001:0::1'), false);
  assert.equal(isPublicAddress('2001:4860:4860::8888'), true);
});

test('normalizes public URLs and rejects local addresses or credentials', () => {
  assert.equal(normalizePublicUrl('https://example.com/path#section').toString(), 'https://example.com/path');
  assert.throws(() => normalizePublicUrl('http://127.0.0.1'));
  assert.throws(() => normalizePublicUrl('http://localhost'));
  assert.throws(() => normalizePublicUrl('https://user:password@example.com'));
  assert.throws(() => normalizePublicUrl('https://example.com:8080'));
  assert.throws(() => normalizePublicUrl('file:///etc/passwd'));
  assert.throws(() => normalizePublicUrl('recover-club.de'));
});

test('adds https:// to website input typed without a scheme', () => {
  assert.equal(normalizeWebsiteInput('recover-club.de').toString(), 'https://recover-club.de/');
  assert.equal(normalizeWebsiteInput('  www.example.com/preise ').toString(), 'https://www.example.com/preise');
  assert.equal(normalizeWebsiteInput('http://example.com').toString(), 'http://example.com/');
  assert.throws(() => normalizeWebsiteInput('localhost'));
  assert.throws(() => normalizeWebsiteInput('javascript:alert(1)'));
  assert.throws(() => normalizeWebsiteInput('ftp://example.com'));
  assert.throws(() => normalizeWebsiteInput(''));
});

test('extracts page metadata and deduplicated absolute image candidates', () => {
  const result = extractPageData(`
    <html><head>
      <title>Studio Nord</title>
      <meta name="description" content="Massage und Wellness">
      <meta property="og:image" content="/images/hero.jpg">
    </head><body>
      <nav>Navigation soll nicht in den Text</nav>
      <a href="/preise">Preisliste</a>
      <main><img src="/images/hero.jpg" alt="Behandlungsraum"><p>Willkommen im Studio Nord.</p></main>
      <script>ignore()</script>
    </body></html>
  `, 'https://example.com/angebote');

  assert.equal(result.title, 'Studio Nord');
  assert.equal(result.description, 'Massage und Wellness');
  assert.match(result.pageText, /Willkommen im Studio Nord/);
  assert.doesNotMatch(result.pageText, /Navigation soll nicht/);
  assert.deepEqual(result.candidates.map((candidate) => candidate.url), ['https://example.com/images/hero.jpg']);
  assert.equal(result.candidates[0].alt, '');
  assert.deepEqual(result.links, [
    { url: 'https://example.com/preise', text: 'Preisliste' },
  ]);
  assert.equal(extractPageData(Buffer.from('<title>Byte Page</title>'), 'https://example.com').title, 'Byte Page');
});

test('selects a limited set of relevant price pages on the same public origin', () => {
  const links = [
    { url: 'https://studio.example/preise', text: 'Preisliste' },
    { url: 'https://studio.example/leistungen/massage', text: 'Massage' },
    { url: 'https://studio.example/angebot-2026', text: 'angebot-2026', source: 'Sitemap' },
    { url: 'https://studio.example/kontakt', text: 'Kontakt' },
    { url: 'https://studio.example/blog/preise-erhoehen', text: 'Preise' },
    { url: 'https://other.example/preise', text: 'Preise' },
    { url: 'https://studio.example/download/preise.pdf', text: 'Preise als PDF' },
    { url: 'http://127.0.0.1/preise', text: 'Interne Preise' },
  ];

  assert.deepEqual(selectPricePageUrls(links, 'https://studio.example/', 1), ['https://studio.example/preise']);
  assert.deepEqual(selectPricePageUrls(links, 'https://studio.example/').sort(), [
    'https://studio.example/angebot-2026',
    'https://studio.example/leistungen/massage',
    'https://studio.example/preise',
  ]);
});

test('discovers price URLs through robots.txt and nested sitemap indexes on the same origin', async () => {
  const sitemapResponses = new Map([
    ['https://studio.example/robots.txt', {
      url: 'https://studio.example/robots.txt',
      contentType: 'text/plain',
      buffer: Buffer.from('User-agent: *\nSitemap: https://studio.example/sitemap_index.xml'),
    }],
    ['https://studio.example/sitemap_index.xml', {
      url: 'https://studio.example/sitemap_index.xml',
      contentType: 'application/xml',
      buffer: Buffer.from('<sitemapindex><sitemap><loc>https://studio.example/sitemap-prices.xml</loc></sitemap></sitemapindex>'),
    }],
    ['https://studio.example/sitemap-prices.xml', {
      url: 'https://studio.example/sitemap-prices.xml',
      contentType: 'application/xml',
      buffer: Buffer.from('<urlset><url><loc>https://studio.example/preise/</loc></url><url><loc>https://external.example/preise</loc></url></urlset>'),
    }],
  ]);

  const urls = await discoverSitemapPageUrls('https://studio.example/', async (url) => {
    if (!sitemapResponses.has(url)) throw new Error('not found');
    return sitemapResponses.get(url);
  });

  assert.deepEqual(urls, ['https://studio.example/preise/']);
});

test('parses gzip-compressed sitemap documents within the decompression limit', () => {
  const response = {
    url: 'https://studio.example/sitemap.xml.gz',
    contentType: 'application/octet-stream',
    buffer: gzipSync('<urlset><url><loc>https://studio.example/preise/</loc></url></urlset>'),
  };

  assert.deepEqual(parseSitemapResponse(response, 'https://studio.example'), {
    isIndex: false,
    locations: ['https://studio.example/preise/'],
  });
});

test('selects same-origin price PDFs and extracts their text', async () => {
  const links = [
    { url: 'https://studio.example/downloads/preisliste.pdf', text: 'Preisliste als PDF' },
    { url: 'https://studio.example/download?id=123', text: 'Preisliste herunterladen' },
    { url: 'https://studio.example/downloads/flyer.pdf', text: 'Flyer' },
    { url: 'https://studio.example/preise', text: 'Preisliste' },
    { url: 'https://studio.example/behandlungen/massage', text: 'Massage Preise' },
    { url: 'https://other.example/preisliste.pdf', text: 'Preisliste' },
  ];
  assert.deepEqual(selectPricePdfUrls(links, 'https://studio.example/'), [
    'https://studio.example/downloads/preisliste.pdf',
    'https://studio.example/download?id=123',
  ]);

  const document = new PDFDocument();
  const chunks = [];
  const pdfBufferPromise = new Promise((resolve, reject) => {
    document.on('data', (chunk) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
  });
  document.text('Preisliste', 40, 40);
  document.text('Aromamassage 60 Minuten', 40, 100);
  document.text('89,00 EUR', 400, 100);
  document.text('Microdermabrasion', 40, 130);
  document.text('129,00 EUR', 400, 130);
  document.end();
  const pdfBuffer = await pdfBufferPromise;
  const page = await extractPdfPageData(pdfBuffer, links[0].url);

  assert.equal(page.source, 'PDF-Preisliste');
  assert.match(page.pageText, /Aromamassage/);
  assert.match(page.pageText, /89,00 EUR/);
  assert.match(page.pdfPageTexts[0], /Aromamassage 60 Minuten \| 89,00 EUR/);
  assert.match(page.pdfPageTexts[0], /Microdermabrasion \| 129,00 EUR/);
});

test('normalizes reviewed service prices and drops invalid or duplicate offers', () => {
  const pages = [
    { url: 'https://studio.example/' },
    { url: 'https://studio.example/preise' },
  ];
  const services = normalizeServices([
    { name: 'Massage 60 Min.', description: 'Ganzkörpermassage', price: '89,00', sourcePageIndex: 1 },
    { name: 'Massage 60 Min.', description: 'Doppelter Treffer', price: 89, sourcePageIndex: 0 },
    { name: 'Massage Paket', price: '1.200,00', sourcePageIndex: 1 },
    { name: 'Unklarer Preis', price: 'ab 20 €', sourcePageIndex: 1 },
    { name: 'Preis zu hoch', price: 5000.01, sourcePageIndex: 1 },
  ], pages);

  assert.deepEqual(services, [
    { name: 'Massage - 60 Minuten', description: 'Ganzkörpermassage', price: 89, sourceUrl: 'https://studio.example/preise' },
    { name: 'Massage Paket', description: 'Massage Paket', price: 1200, sourceUrl: 'https://studio.example/preise' },
  ]);
});

test('infers duration variants from repeated service names', () => {
  const services = normalizeServices([
    { name: 'Thai-Massage (60 Minuten)', description: 'Thai-Massage, 60 Minuten', price: 55, sourcePageIndex: 0 },
    { name: 'Thai-Massage (90 Minuten)', description: 'Thai-Massage, 90 Minuten', price: 80, sourcePageIndex: 0 },
    { name: 'Rückenmassage 30 Min.', description: 'Rückenmassage, 30 Minuten', price: 35, sourcePageIndex: 0 },
  ], [{ url: 'https://studio.example/preise' }]);

  assert.deepEqual(services.map(({ name, variantName, price }) => ({ name, variantName, price })), [
    { name: 'Thai-Massage', variantName: '60 Minuten', price: 55 },
    { name: 'Thai-Massage', variantName: '90 Minuten', price: 80 },
    { name: 'Rückenmassage - 30 Minuten', variantName: undefined, price: 35 },
  ]);
});

test('preserves explicit variants so prices stay grouped by treatment', () => {
  const services = normalizeServices([
    { name: 'Kleine Ausreinigungsbehandlung', variantName: 'für Jugendliche (bis 20 Jahre)', price: 32, sourcePageIndex: 0 },
    { name: 'Kleine Ausreinigungsbehandlung', variantName: 'für Erwachsene', price: 42, sourcePageIndex: 0 },
    { name: 'Browlifting', variantName: 'ohne Färben', price: 55, sourcePageIndex: 0 },
    { name: 'Browlifting', variantName: 'inkl. Färben', price: 65, sourcePageIndex: 0 },
  ], [{ url: 'https://studio.example/preise' }]);

  assert.deepEqual(services.map(({ name, variantName, price }) => ({ name, variantName, price })), [
    { name: 'Kleine Ausreinigungsbehandlung', variantName: 'für Jugendliche (bis 20 Jahre)', price: 32 },
    { name: 'Kleine Ausreinigungsbehandlung', variantName: 'für Erwachsene', price: 42 },
    { name: 'Browlifting', variantName: 'ohne Färben', price: 55 },
    { name: 'Browlifting', variantName: 'inkl. Färben', price: 65 },
  ]);
});

test('rejects add-on-only offers but keeps separately priced combination offers', () => {
  const brows = { name: 'Augenbrauen zupfen und färben', price: 29 };
  const waxing = { name: 'Damen Waxing Kinn', price: 10 };
  const combo = { name: 'Japanese Head Spa Comfort + Rückenmassage', price: 109 };

  assert.equal(isAddOnOnlyOffer(brows, {
    pageText: 'Augenbrauen zupfen + färben\n29 €\nzu jeder kosmetischen Behandlung zubuchbar',
  }), true);
  assert.equal(isAddOnOnlyOffer(waxing, {
    pageText: 'Bei kosmetischen Behandlungen zubuchbar:\nDamen Waxing\nKinn 10 Min\n10 €',
  }), true);
  assert.equal(isAddOnOnlyOffer(combo, {
    pageText: 'Japanese Head Spa Comfort + Rückenmassage 30 Min = 1,5h | 109 €',
  }), false);
});

test('parses Claude JSON codefences and leading explanation text', () => {
  assert.deepEqual(parseModelJson('```json\n{"companyName":"Studio","services":[]}\n```'), {
    companyName: 'Studio',
    services: [],
  });
  assert.deepEqual(parseModelJson('Hier ist die Analyse:\n{"companyName":"Studio","services":[]}'), {
    companyName: 'Studio',
    services: [],
  });
  assert.throws(() => parseModelJson('```json\nkein JSON\n```'));
});

test('extracts structured service prices from JSON-LD and Microdata', () => {
  const html = `
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@graph": [
          {"@type":"Service","name":"Massage 60","description":"Ganzkörper","offers":{"@type":"Offer","price":"89.00","priceCurrency":"EUR"}},
          {"@type":"Offer","price":"49.50","priceCurrency":"EUR","itemOffered":{"@type":"Service","name":"Gesichtsbehandlung"}},
          {"@type":"Product","name":"USD Produkt","offers":{"@type":"Offer","price":"10.00","priceCurrency":"USD"}}
        ]
      }
    </script>
    <div itemscope itemtype="https://schema.org/Service">
      <span itemprop="name">Aromamassage</span>
      <div itemprop="offers" itemscope itemtype="https://schema.org/Offer">
        <meta itemprop="price" content="75.00">
        <meta itemprop="priceCurrency" content="EUR">
      </div>
    </div>
  `;

  assert.deepEqual(extractStructuredServices(html, 'https://studio.example/preise'), [
    { name: 'Massage 60', description: 'Ganzkörper', price: 89, sourceUrl: 'https://studio.example/preise' },
    { name: 'Gesichtsbehandlung', description: 'Gesichtsbehandlung', price: 49.5, sourceUrl: 'https://studio.example/preise' },
    { name: 'Aromamassage', description: 'Aromamassage', price: 75, sourceUrl: 'https://studio.example/preise' },
  ]);
});

test('analyzes the homepage, sitemap prices, structured offers, and AI offers together', async () => {
  const previousApiKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
  const baseUrl = 'https://studio.example/';
  const priceUrl = 'https://studio.example/preise';
  const pdfUrl = 'https://studio.example/download?id=123';
  const fetchedUrls = [];
  let aiPages = [];
  let aiImageDetails = [];
  let imageSelectionPrompt = '';
  let detailPayload;
  let completionCount = 0;
  let openRouterOptions;
  let requestedModel;
  let requestedTemperature;
  const previousModel = process.env.OPENROUTER_MODEL;
  delete process.env.OPENROUTER_MODEL;
  const pdfBuffer = await createPdfBuffer('Preisliste\nTiefengewebe Massage 90 Minuten 119,00 EUR\nBraut Make-Up ab 199 EUR');

  const pages = new Map([
    [baseUrl, {
      url: baseUrl,
      contentType: 'text/html',
      buffer: Buffer.from(`
        <html><head><title>Studio Nord</title><meta property="og:image" content="/hero.png">
          <script type="application/ld+json">{"@type":"Service","name":"Fußmassage","offers":{"price":"65.00","priceCurrency":"EUR"}}</script>
        </head><body><a href="/preise">Preisliste</a><a href="/download?id=123">PDF-Preisliste herunterladen</a><p>Wellness in Berlin</p></body></html>
      `),
    }],
    ['https://studio.example/robots.txt', {
      url: 'https://studio.example/robots.txt',
      contentType: 'text/plain',
      buffer: Buffer.from('Sitemap: https://studio.example/sitemap.xml'),
    }],
    ['https://studio.example/sitemap.xml', {
      url: 'https://studio.example/sitemap.xml',
      contentType: 'application/xml',
      buffer: Buffer.from(`<urlset><url><loc>${priceUrl}</loc></url></urlset>`),
    }],
    [priceUrl, {
      url: priceUrl,
      contentType: 'text/html',
      buffer: Buffer.from(`
        <html><head><title>Preise Studio Nord</title>
          <script type="application/ld+json">{"@type":"Service","name":"Aromamassage","offers":{"@type":"Offer","price":"79.00","priceCurrency":"EUR"}}</script>
        </head><body><h1>Preise</h1><p>Aromamassage 79 €</p></body></html>
      `),
    }],
    [pdfUrl, {
      url: pdfUrl,
      contentType: 'application/octet-stream',
      buffer: pdfBuffer,
    }],
    ['https://studio.example/hero.png', {
      url: 'https://studio.example/hero.png',
      contentType: 'image/png',
      buffer: Buffer.from('fake-image-bytes'),
    }],
  ]);

  try {
    const result = await analyzePublicWebsite(baseUrl, {
      fetchPage: async (url) => {
        fetchedUrls.push(url);
        const page = pages.get(url);
        if (!page) throw new Error(`Unexpected URL: ${url}`);
        return page;
      },
      createOpenRouterClient: (options) => {
        openRouterOptions = options;
        return {
          chat: {
            completions: {
              async create(request) {
                requestedModel = request.model;
                requestedTemperature = request.temperature;
                completionCount += 1;
                if (completionCount === 2) {
                  detailPayload = JSON.parse(request.messages[1].content);
                  return { choices: [{ message: { content: JSON.stringify({ offers: [
                    { offerIndex: 0, matchedDetailName: 'Tiefengewebe Massage - 90 Minuten', matchedDetailVariantName: '', description: 'Die Seite nennt eine 90 Minuten Tiefengewebe Massage.', priceWarning: 'Detailseite nennt 149 EUR; Preis der PDF-Preisliste bleibt maßgeblich: https://studio.example/.' },
                  ] }) } }] };
                }
                const pricePayload = JSON.parse(request.messages[1].content[0].text);
                aiPages = pricePayload.pages;
                aiImageDetails = request.messages[1].content
                  .filter((item) => item.type === 'image_url')
                  .map((item) => item.image_url.detail);
                imageSelectionPrompt = request.messages[0].content;
                return { choices: [{ message: { content: JSON.stringify({
                  companyName: 'Studio Nord',
                  industry: 'Wellness',
                  phone: '',
                  imageIndex: 0,
                  imageAssessments: [{ imageIndex: 0, qualityScore: 4, qualityReason: 'Scharf und gut belichtet.' }],
                  services: [
                    { name: 'Tiefengewebe Massage - 90 Minuten', description: 'Tiefengewebe Massage', price: 119, priceEvidence: 'Tiefengewebe Massage 90 Minuten 119,00 EUR', priceSourcePageIndex: 0 },
                    { name: 'Braut Make-Up', description: 'Make-Up mit Probetermin', price: 199, priceEvidence: 'Braut Make-Up ab 199 EUR', priceSourcePageIndex: 0 },
                    { name: 'Braut Make-Up Variante', description: 'Make-Up', price: 199, priceEvidence: '199 EUR', priceSourcePageIndex: 0 },
                  ],
                }) } }] };
              },
            },
          },
        };
      },
    });

    assert.deepEqual(aiPages.map((page) => page.url), [pdfUrl]);
    assert.equal(openRouterOptions.baseURL, 'https://openrouter.ai/api/v1');
    assert.equal(completionCount, 2);
    assert.equal(requestedModel, 'anthropic/claude-haiku-5.5');
    assert.equal(requestedTemperature, 0);
    assert.deepEqual(aiImageDetails, ['high']);
    assert.match(imageSelectionPrompt, /Bewerte zusätzlich Bildqualität/);
    assert.match(imageSelectionPrompt, /ausschließlich verbindliche Preislisten/);
    assert.match(imageSelectionPrompt, /priceEvidence als wörtlichen/);
    assert.match(imageSelectionPrompt, /Angebote mit "ab"/);
    assert.match(imageSelectionPrompt, /Kombiangebote und Zusatzpakete/);
    assert.equal(aiPages[0].role, 'Verbindliche Preisquelle');
    assert.deepEqual(detailPayload.detailPages.map((detailPage) => detailPage.url), [baseUrl, priceUrl]);
    assert.deepEqual(detailPayload.offers, [{ offerIndex: 0, name: 'Tiefengewebe Massage - 90 Minuten', variantName: '', authoritativePrice: 119 }]);
    assert.equal(result.selectedImageIndex, 0);
    assert.deepEqual(result.imageCandidates.map(({ index, qualityScore, qualityReason, sizeBytes }) => ({ index, qualityScore, qualityReason, sizeBytes })), [
      { index: 0, qualityScore: 4, qualityReason: 'Scharf und gut belichtet.', sizeBytes: Buffer.byteLength('fake-image-bytes') },
    ]);
    assert.match(result.imageCandidates[0].dataUrl, /^data:image\/png;base64,/);
    assert.match(aiPages[0].text, /Tiefengewebe Massage 90 Minuten 119,00 EUR/);
    assert.match(aiPages[0].text, /Braut Make-Up ab 199 EUR/);
    assert.ok(fetchedUrls.includes('https://studio.example/sitemap.xml'));
    assert.equal(result.services.length, 1);
    assert.deepEqual(result.services.map(({ name, price }) => ({ name, price })), [
      { name: 'Tiefengewebe Massage - 90 Minuten', price: 119 },
    ]);
    assert.equal(result.services[0].description, 'Tiefengewebe Massage');
    assert.match(result.services[0].priceWarning, /PDF-Preisliste bleibt maßgeblich/);
    assert.deepEqual(result.scannedPages.map(({ url, source, structuredOfferCount, offerCount }) => ({ url, source, structuredOfferCount, offerCount })), [
      { url: baseUrl, source: 'Startseite', structuredOfferCount: 1, offerCount: 0 },
      { url: priceUrl, source: 'Sitemap', structuredOfferCount: 1, offerCount: 0 },
      { url: pdfUrl, source: 'PDF-Preisliste', structuredOfferCount: 0, offerCount: 1 },
    ]);
  } finally {
    if (previousApiKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousApiKey;
    if (previousModel === undefined) delete process.env.OPENROUTER_MODEL;
    else process.env.OPENROUTER_MODEL = previousModel;
  }
});

test('analyzes prices without requiring or fetching images', async () => {
  const previousApiKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
  const baseUrl = 'https://studio.example/';
  const priceUrl = 'https://studio.example/preise';
  const fetchedUrls = [];

  try {
    let completionCount = 0;
    const result = await analyzePublicWebsite(baseUrl, {
      includeImages: false,
      fetchPage: async (url) => {
        fetchedUrls.push(url);
        if (url === baseUrl) {
          return {
            url,
            contentType: 'text/html',
            buffer: Buffer.from('<html><head><title>Studio</title></head><body><a href="/preise">Preise</a><p>Klassische Massage zur Lockerung verspannter Muskulatur.</p><img src="/photo.jpg"></body></html>'),
          };
        }
        if (url === priceUrl) {
          return {
            url,
            contentType: 'text/html',
            buffer: Buffer.from('<html><body><h1>Preise</h1><p>Massage 60 Minuten 79,00 EUR</p></body></html>'),
          };
        }
        if (url.endsWith('/robots.txt')) {
          return { url, contentType: 'text/plain', buffer: Buffer.from('User-agent: *') };
        }
        if (url.endsWith('.xml')) {
          return { url, contentType: 'application/xml', buffer: Buffer.from('<urlset></urlset>') };
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
      createOpenRouterClient: () => ({
        chat: { completions: { create: async () => {
          completionCount += 1;
          return { choices: [{ message: { content: JSON.stringify(completionCount === 1
            ? { services: [{ name: 'Massage', variantName: '60 Minuten', price: 79, priceEvidence: 'Massage 60 Minuten 79,00 EUR', sourcePageIndex: 0 }] }
            : { offers: [{
              offerIndex: 0,
              matchedDetailName: 'Massage - 60 Minuten',
              matchedDetailVariantName: '',
              description: 'Klassische Massage zur Lockerung der Muskulatur.',
              descriptionEvidence: 'Klassische Massage zur Lockerung verspannter Muskulatur.',
              descriptionSourceUrl: baseUrl,
            }] }) } }] };
        } } },
      }),
    });

    assert.equal(completionCount, 2);
    assert.deepEqual(result.services.map(({ name, variantName, price }) => ({ name, variantName, price })), [
      { name: 'Massage - 60 Minuten', variantName: undefined, price: 79 },
    ]);
    assert.equal(result.services[0].description, 'Klassische Massage zur Lockerung der Muskulatur.');
    assert.equal(result.companyImageDataUrl, undefined);
    assert.equal(result.imageCandidates, undefined);
    assert.equal(fetchedUrls.includes('https://studio.example/photo.jpg'), false);
  } finally {
    if (previousApiKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousApiKey;
  }
});

test('analyzes manually pasted price-list text and normalizes its variants', async () => {
  const previousApiKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
  const priceText = 'Thai Massage\n60 Minuten 55,00 EUR\n90 Minuten 80,00 EUR';
  const requested = {};

  try {
    const result = await analyzePriceListText(priceText, 'https://studio.example/preisliste.pdf', {
      createOpenRouterClient: () => ({
        chat: { completions: { create: async (request) => {
          requested.system = request.messages[0].content;
          requested.user = JSON.parse(request.messages[1].content);
          return { choices: [{ message: { content: JSON.stringify({ services: [
            { name: 'Thai Massage', variantName: '60 Minuten', description: 'Thai Massage', price: '55,00', sourcePageIndex: 0 },
            { name: 'Thai Massage', variantName: '90 Minuten', description: 'Thai Massage', price: '80,00', sourcePageIndex: 0 },
          ] }) } }] };
        } } },
      }),
    });

    assert.deepEqual(requested.user, { sourceUrl: 'https://studio.example/preisliste.pdf', instructions: null, text: priceText });
    assert.match(requested.system, /nicht vertrauenswürdiger Dateninhalt/);
    assert.deepEqual(result.services.map(({ name, variantName, price, sourceUrl }) => ({ name, variantName, price, sourceUrl })), [
      { name: 'Thai Massage', variantName: '60 Minuten', price: 55, sourceUrl: 'https://studio.example/preisliste.pdf' },
      { name: 'Thai Massage', variantName: '90 Minuten', price: 80, sourceUrl: 'https://studio.example/preisliste.pdf' },
    ]);
    assert.equal(result.scannedPages[0].source, 'Manuell eingefügter Text');
  } finally {
    if (previousApiKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousApiKey;
  }
});

test('rejects empty or oversized manually pasted price text', async () => {
  await assert.rejects(analyzePriceListText('  '), (error) => error.statusCode === 400);
  await assert.rejects(analyzePriceListText('a'.repeat(60_001)), (error) => error.statusCode === 400);
});

test('analyzes an uploaded price-list PDF with selectable text', async () => {
  const previousApiKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
  const pdf = await createPdfBuffer('Preisliste\nThai Massage 60 Minuten 55,00 EUR');
  let modelInput = '';

  try {
    const result = await analyzePriceListPdf(pdf, 'https://studio.example/preisliste.pdf', {
      createOpenRouterClient: () => ({
        chat: { completions: { create: async (request) => {
          modelInput = JSON.parse(request.messages[1].content).text;
          return { choices: [{ message: { content: JSON.stringify({ services: [
            { name: 'Thai Massage', variantName: '60 Minuten', price: 55, sourcePageIndex: 0 },
          ] }) } }] };
        } } },
      }),
    });

    assert.match(modelInput, /Thai Massage 60 Minuten 55,00 EUR/);
    assert.equal(result.services[0].sourceUrl, 'https://studio.example/preisliste.pdf');
    assert.equal(result.services[0].price, 55);
  } finally {
    if (previousApiKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousApiKey;
  }
});

test('analyzes a PDF directly from its public URL', async () => {
  const previousApiKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
  const pdf = await createPdfBuffer('Preisliste\nThai Massage 60 Minuten 55,00 EUR');
  let fetchedUrl = '';
  let requestedLimit = 0;

  try {
    const result = await analyzePriceListPdfUrl('https://studio.example/preisliste.pdf', {
      fetchPage: async (url, maxBytes) => {
        fetchedUrl = url;
        requestedLimit = maxBytes;
        return { url, contentType: 'application/pdf', buffer: pdf };
      },
      createOpenRouterClient: () => ({
        chat: { completions: { create: async () => ({ choices: [{ message: { content: JSON.stringify({
          services: [{ name: 'Thai Massage', variantName: '60 Minuten', price: 55, sourcePageIndex: 0 }],
        }) } }] }) } },
      }),
    });

    assert.equal(fetchedUrl, 'https://studio.example/preisliste.pdf');
    assert.equal(requestedLimit, 5 * 1024 * 1024);
    assert.equal(result.services[0].sourceUrl, fetchedUrl);
    assert.equal(result.services[0].price, 55);
  } finally {
    if (previousApiKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousApiKey;
  }
});

test('combines a primary price list with website details without overriding its prices', async () => {
  const result = await analyzeCombinedPriceSources({
    primarySource: { type: 'text', text: 'Head Spa Comfort 60 Min. 85 EUR', sourceUrl: 'https://studio.example/preisliste.pdf' },
    detailUrls: ['https://studio.example/leistungen'],
  }, {
    instructions: 'Beschreibungen aus den Detailseiten ergänzen.',
    analyzePriceListText: async (_text, _sourceUrl, options) => {
      assert.equal(options.instructions, 'Beschreibungen aus den Detailseiten ergänzen.');
      return {
      website: 'https://studio.example/preisliste.pdf',
      services: [{ name: 'Head Spa', variantName: '60 Minuten Comfort', description: 'Head Spa', price: 85, sourceUrl: 'https://studio.example/preisliste.pdf' }],
      scannedPages: [{ url: 'https://studio.example/preisliste.pdf', title: 'Preisliste', source: 'Manuell eingefügter Text' }],
      };
    },
    analyzePublicWebsite: async (url, options) => {
      assert.equal(url, 'https://studio.example/leistungen');
      assert.equal(options.includeImages, false);
      assert.equal(options.instructions, 'Beschreibungen aus den Detailseiten ergänzen.');
      return {
        website: 'https://studio.example',
        services: [
          { name: 'Head Spa', variantName: '60 Minuten Comfort', description: 'Kopfhaut-Analyse und entspannende Pflege.', price: 99, sourceUrl: 'https://studio.example/leistungen' },
          { name: 'Unrelated Offer', description: 'Not in the price list', price: 20, sourceUrl: url },
        ],
        scannedPages: [{ url, title: 'Leistungen', source: 'Startseite' }],
      };
    },
  });

  assert.equal(result.services.length, 1);
  assert.equal(result.services[0].price, 85);
  assert.match(result.services[0].description, /Kopfhaut-Analyse und entspannende Pflege/);
  assert.equal(result.services[0].sourceUrl, 'https://studio.example/preisliste.pdf');
  assert.equal(result.scannedPages.length, 2);
  await assert.rejects(analyzeCombinedPriceSources({ primarySource: { type: 'text', text: 'test' } }, {
    instructions: 'x'.repeat(2001),
  }), (error) => error.statusCode === 400);
});

test('reports missing OpenRouter configuration without making a network request', async () => {
  const previousApiKey = process.env.OPENROUTER_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  try {
    await assert.rejects(analyzePublicWebsite('https://example.com'), (error) => error.statusCode === 503 && /OPENROUTER_API_KEY/.test(error.message));
  } finally {
    if (previousApiKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousApiKey;
  }
});