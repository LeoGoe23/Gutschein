const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { test } = require('node:test');
const PDFDocument = require('pdfkit');
const {
  analyzePublicWebsite,
  extractPdfPageData,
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
  document.text('Preisliste\nAromamassage 60 Minuten 89,00 EUR');
  document.end();
  const pdfBuffer = await pdfBufferPromise;
  const page = await extractPdfPageData(pdfBuffer, links[0].url);

  assert.equal(page.source, 'PDF-Preisliste');
  assert.match(page.pageText, /Aromamassage/);
  assert.match(page.pageText, /89,00 EUR/);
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
    { name: 'Massage', variantName: '60 Minuten', description: 'Ganzkörpermassage', price: 89, sourceUrl: 'https://studio.example/preise' },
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
    { name: 'Rückenmassage', variantName: '30 Minuten', price: 35 },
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
  let openRouterOptions;
  let requestedModel;
  const previousModel = process.env.OPENROUTER_MODEL;
  delete process.env.OPENROUTER_MODEL;
  const pdfBuffer = await createPdfBuffer('Preisliste\nTiefengewebe Massage 90 Minuten 119,00 EUR');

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
                aiPages = JSON.parse(request.messages[1].content[0].text).pages;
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
                  services: [{ name: 'Tiefengewebe Massage', description: '90 Minuten', price: 119, sourcePageIndex: 2 }],
                }) } }] };
              },
            },
          },
        };
      },
    });

    assert.deepEqual(aiPages.map((page) => page.url), [baseUrl, priceUrl, pdfUrl]);
    assert.equal(openRouterOptions.baseURL, 'https://openrouter.ai/api/v1');
    assert.equal(requestedModel, 'anthropic/claude-haiku-5.5');
    assert.deepEqual(aiImageDetails, ['high']);
    assert.match(imageSelectionPrompt, /nach Schärfe, Detailgrad\/Auflösung, Belichtung/);
    assert.equal(result.selectedImageIndex, 0);
    assert.deepEqual(result.imageCandidates.map(({ index, qualityScore, qualityReason, sizeBytes }) => ({ index, qualityScore, qualityReason, sizeBytes })), [
      { index: 0, qualityScore: 4, qualityReason: 'Scharf und gut belichtet.', sizeBytes: Buffer.byteLength('fake-image-bytes') },
    ]);
    assert.match(result.imageCandidates[0].dataUrl, /^data:image\/png;base64,/);
    assert.match(aiPages[2].text, /Tiefengewebe Massage 90 Minuten 119,00 EUR/);
    assert.ok(fetchedUrls.includes('https://studio.example/sitemap.xml'));
    assert.equal(result.services.length, 3);
    assert.deepEqual(result.services.map(({ name, price }) => ({ name, price })), [
      { name: 'Fußmassage', price: 65 },
      { name: 'Aromamassage', price: 79 },
      { name: 'Tiefengewebe Massage', price: 119 },
    ]);
    assert.deepEqual(result.scannedPages.map(({ url, source, structuredOfferCount, offerCount }) => ({ url, source, structuredOfferCount, offerCount })), [
      { url: baseUrl, source: 'Startseite', structuredOfferCount: 1, offerCount: 1 },
      { url: priceUrl, source: 'Sitemap', structuredOfferCount: 1, offerCount: 1 },
      { url: pdfUrl, source: 'PDF-Preisliste', structuredOfferCount: 0, offerCount: 1 },
    ]);
  } finally {
    if (previousApiKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousApiKey;
    if (previousModel === undefined) delete process.env.OPENROUTER_MODEL;
    else process.env.OPENROUTER_MODEL = previousModel;
  }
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