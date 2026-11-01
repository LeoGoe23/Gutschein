const express = require('express');
const { randomInt, randomUUID } = require('node:crypto');
const firebaseAdmin = require('../lib/firebaseAdmin');
const { requireAdmin } = require('../lib/requireAdmin');
const demoSiteAnalyzer = require('../lib/demoSiteAnalyzer');
const { resolveCheckoutPurchase } = require('../lib/resolveCheckoutPurchase');
const defaultVoucherPdf = require('../lib/generateVoucherPdf');
const { replaceServiceVoucherList } = require('../lib/replaceServiceVoucherList');

const MAX_DEMO_IMAGE_BYTES = 5 * 1024 * 1024;

function routeError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function parseDemoImage(dataUrl) {
  if (typeof dataUrl !== 'string' || dataUrl.length > Math.ceil(MAX_DEMO_IMAGE_BYTES * 4 / 3) + 64) {
    throw routeError('Das Unternehmensbild darf höchstens 5 MB groß sein.');
  }
  const match = typeof dataUrl === 'string'
    ? dataUrl.match(/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/)
    : null;
  if (!match) throw routeError('Bitte ein PNG- oder JPEG-Unternehmensbild auswählen.');

  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_DEMO_IMAGE_BYTES) {
    throw routeError('Das Unternehmensbild darf höchstens 5 MB groß sein.');
  }
  const validSignature = match[1] === 'image/png'
    ? buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (!validSignature) throw routeError('Die Bilddatei ist beschädigt oder hat ein ungültiges Format.');

  return {
    contentType: match[1],
    extension: match[1] === 'image/jpeg' ? 'jpg' : 'png',
    buffer,
  };
}

function validateVoucherRequest(body = {}) {
  const email = typeof body.testEmail === 'string' ? body.testEmail.trim().toLowerCase() : '';
  const amount = Number(body.voucherAmount);
  const amountInCents = Math.round(amount * 100);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw routeError('Bitte eine gültige Test-E-Mail-Adresse eingeben.');
  }
  if (!Number.isFinite(amount) || amount < 1 || amount > 500 || !Number.isSafeInteger(amountInCents) || Math.abs(amount - amountInCents / 100) > 1e-8) {
    throw routeError('Der Testgutschein muss zwischen 1 € und 500 € liegen.');
  }

  return { email, amount, amountInCents };
}

function normalizeDemoServices(value, websiteOrigin) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 40) {
    throw routeError('Es können höchstens 40 Gutscheinangebote übernommen werden.');
  }

  const services = [];
  for (const [index, candidate] of value.entries()) {
    const rawName = typeof candidate?.name === 'string'
      ? candidate.name.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 100)
      : '';
    const splitName = demoSiteAnalyzer.splitServiceVariant(rawName);
    const name = splitName.name;
    const rawVariantName = typeof candidate?.variantName === 'string'
      ? candidate.variantName.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80)
      : '';
    const variantName = rawVariantName || splitName.variantName;
    const description = typeof candidate?.description === 'string'
      ? candidate.description.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 400)
      : '';
    const amount = Number(candidate?.price);
    const amountInCents = Math.round(amount * 100);

    if (!name || !Number.isFinite(amount) || amount <= 0 || amount > 5000 ||
        !Number.isSafeInteger(amountInCents) || Math.abs(amount - amountInCents / 100) > 1e-8) {
      throw routeError(`Das Angebot ${index + 1} benötigt einen Namen und einen gültigen Preis zwischen 0,01 € und 5.000,00 €.`);
    }

    let sourceUrl = websiteOrigin;
    if (typeof candidate.sourceUrl === 'string') {
      try {
        const parsedSource = demoSiteAnalyzer.normalizePublicUrl(candidate.sourceUrl);
        if (parsedSource.origin !== websiteOrigin) throw routeError('Die Quellseite eines Angebots muss zur analysierten Website gehören.');
        sourceUrl = parsedSource.toString();
      } catch (error) {
        if (error.statusCode) throw error;
        throw routeError('Die Quellseite eines Angebots ist ungültig.');
      }
    }

    services.push({
      id: `demo_service_${String(index + 1).padStart(2, '0')}`,
      name,
      ...(variantName && { variantName }),
      description: description || name,
      price: amountInCents / 100,
      sourceUrl,
    });
  }

  return services;
}

function stripServiceDuration(description) {
  return String(description || '')
    .replace(/(?:[\s,;:–—-]+)?(?:dauer\s+)?\d+(?:[.,]\d+)?\s*(?:min(?:ute)?n?\.?|std\.?|stunden?|h)\.?\s*$/i, '')
    .replace(/[\s,;:–—-]+$/g, '')
    .trim();
}

function groupDemoServices(services) {
  const groups = new Map();
  for (const service of services) {
    const key = service.name.toLocaleLowerCase('de').replace(/\s+/g, ' ').trim();
    if (!groups.has(key)) {
      groups.set(key, { id: service.id, name: service.name, services: [] });
    }
    groups.get(key).services.push(service);
  }

  return [...groups.values()].map((group, index) => {
    const hasVariants = group.services.length > 1;
    const firstService = group.services[0];
    const singleVariantName = firstService.variantName && !['standard', 'normal', 'basis'].includes(firstService.variantName.toLocaleLowerCase('de'))
      ? firstService.variantName
      : '';
    const voucherName = hasVariants || !singleVariantName ? group.name : `${group.name} - ${singleVariantName}`.slice(0, 100);
    const descriptionCounts = new Map();
    for (const service of group.services) {
      const description = stripServiceDuration(service.description);
      if (description) descriptionCounts.set(description, (descriptionCounts.get(description) || 0) + 1);
    }
    const groupDescription = [...descriptionCounts.entries()]
      .sort((left, right) => right[1] - left[1] || right[0].length - left[0].length)[0]?.[0] || firstService.description;
    return {
      id: group.id,
      name: voucherName,
      beschreibung: groupDescription,
      aktiv: true,
      reihenfolge: index + 1,
      ...(hasVariants ? {
        varianten: group.services.map((service, serviceIndex) => ({
          name: service.variantName || `${service.price.toFixed(2).replace('.', ',')} €`,
          preis: service.price.toFixed(2),
          beschreibung: stripServiceDuration(service.description) === groupDescription ? '' : stripServiceDuration(service.description),
          reihenfolge: serviceIndex + 1,
        })),
      } : { preis: firstService.price.toFixed(2) }),
    };
  });
}

function toIsoDate(value) {
  const date = value && typeof value.toDate === 'function'
    ? value.toDate()
    : value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

async function generateUniqueDemoSlug(firestore) {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let attempt = 0; attempt < 10; attempt += 1) {
    let slug = '';
    for (let index = 0; index < 6; index += 1) slug += characters[randomInt(characters.length)];
    const match = await firestore.collection('users').where('slug', '==', slug).limit(1).get();
    if (match.empty) return slug;
  }
  throw new Error('Es konnte kein eindeutiger Demo-Slug erzeugt werden.');
}

async function createDemoShop({ admin, body, requesterUid = '' }) {
  const companyName = typeof body.companyName === 'string'
    ? body.companyName.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120)
    : '';
  const industry = typeof body.industry === 'string' ? body.industry.trim().slice(0, 80) : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '';

  if (!companyName || !industry) {
    throw routeError('Unternehmensname und Branche sind erforderlich.');
  }

  const website = demoSiteAnalyzer.normalizePublicUrl(body.website).origin;
  const image = parseDemoImage(body.companyImageDataUrl);
  const services = normalizeDemoServices(body.services, website);
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
  if (!bucketName) throw routeError('Firebase Storage ist auf dem Server nicht konfiguriert.', 500);

  const firestore = admin.firestore();
  const groupedServices = groupDemoServices(services);
  let uploadedImageFile;
  let demoRef;

  try {
    const slug = await generateUniqueDemoSlug(firestore);
    demoRef = firestore.collection('users').doc();
    const imagePath = `demo-seiten/${slug}/company-image-${randomUUID()}.${image.extension}`;
    const downloadToken = randomUUID();
    uploadedImageFile = admin.storage().bucket(bucketName).file(imagePath);
    await uploadedImageFile.save(image.buffer, {
      metadata: {
        contentType: image.contentType,
        metadata: { firebaseStorageDownloadTokens: downloadToken },
      },
    });
    const imageURL = `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(imagePath)}?alt=media&token=${downloadToken}`;
    const currentMonth = new Date().toISOString().slice(0, 7);
    const shopData = {
      email: '',
      name: 'Demo-Shop',
      phone,
      createdAt: new Date(),
      registrationFinished: true,
      isAdmin: false,
      isDemo: true,
      slug,
      Provision: 0.08,
      Demo: {
        sourceWebsite: website,
        imagePath,
        services,
        testEmail: '',
        createdAt: new Date(),
        createdBy: requesterUid,
        publicCreated: !requesterUid,
      },
      Unternehmensdaten: {
        Vorname: 'Demo',
        Name: 'Shop',
        Unternehmensname: companyName,
        Branche: industry,
        Telefon: phone,
        Website: website,
      },
      Checkout: {
        Unternehmensname: companyName,
        BildURL: imageURL,
        GutscheinURL: '',
        GutscheinDesignURL: imageURL,
        DesignConfig: {
          betrag: { y: 390, size: 28, color: '#111827' },
          code: { y: 700, size: 18, color: '#111827' },
        },
        Dienstleistung: groupedServices.length > 0,
        Freibetrag: true,
        Gutscheinarten: {
          frei_wert: { typ: 'frei', name: 'Freie Wertangabe', aktiv: true },
          ...Object.fromEntries(groupedServices.map((service) => [service.id, {
            typ: 'dienstleistung',
            ...service,
          }])),
        },
        StripeAccountId: '',
        WidgetConfig: {
          enabled: true,
          source: 'checkout',
          customValue: true,
          displayMode: 'categorized',
          enableEnglish: false,
          languageDefault: 'de',
          customVouchers: [],
        },
      },
      agbAccepted: false,
      Einnahmen: {
        monatlich: { [currentMonth]: { verkaufteGutscheine: 0, gesamtUmsatz: 0 } },
      },
    };

    await demoRef.set(shopData);
    return {
      success: true,
      uid: demoRef.id,
      slug,
      companyName,
      serviceCount: services.length,
      voucherEmailSent: false,
      voucherEmailSkipped: true,
      checkoutUrl: `${(process.env.PUBLIC_SITE_URL || 'https://gutscheinery.de').replace(/\/$/, '')}/checkout/${encodeURIComponent(slug)}`,
    };
  } catch (error) {
    if (demoRef) await demoRef.delete().catch(() => {});
    if (uploadedImageFile) await uploadedImageFile.delete({ ignoreNotFound: true }).catch(() => {});
    throw error;
  }
}

async function sendDemoVoucher({
  shopData,
  slug,
  email,
  amountInCents,
  purchaseType = 'custom',
  voucherTitle = 'Freier Betrag',
  sendMail,
  generateVoucherPdf,
}) {
  const purchase = resolveCheckoutPurchase(shopData, {
    amountInCents,
    purchaseType,
    voucherTitle,
    allowDemo: true,
  });
  const voucherCode = `DEMO-${randomUUID().slice(0, 8).toUpperCase()}`;
  const pdf = await generateVoucherPdf({ shopData, purchase, voucherCode, isDemo: true });
  const checkoutUrl = `${(process.env.PUBLIC_SITE_URL || 'https://gutscheinery.de').replace(/\/$/, '')}/checkout/${encodeURIComponent(slug)}`;
  const companyName = String(shopData.Checkout.Unternehmensname || 'Demo-Shop').replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').trim();
  const htmlCompanyName = escapeHtml(companyName);
  const voucherDescription = purchase.voucherKind === 'service'
    ? `Ihr Demo-Gutschein für ${purchase.voucherTitle}`
    : `Ihr Demo-Wertgutschein über ${(amountInCents / 100).toFixed(2)} €`;
  const htmlVoucherDescription = escapeHtml(voucherDescription);

  await sendMail({
    from: process.env.EMAIL_USER,
    to: email,
    subject: `DEMO-Gutschein für ${companyName}`,
    text: `Dies ist ein nicht einlösbarer Testgutschein für die Demo-Seite ${checkoutUrl}.\n\n${voucherDescription}\nDemocode: ${voucherCode}\n\nDieser Gutschein ist ausschließlich zu Demonstrationszwecken erstellt und nicht einlösbar.`,
    html: `<h2>Dein Demo-Gutschein</h2><p>Dieser Gutschein wurde für die Demo-Seite <a href="${escapeHtml(checkoutUrl)}">${htmlCompanyName}</a> erstellt.</p><p><strong>${htmlVoucherDescription}</strong></p><p><strong>Democode:</strong> ${voucherCode}</p><p style="color:#b91c1c;font-weight:700">Nur zu Demonstrationszwecken. Nicht einlösbar.</p>`,
    attachments: [{ filename: `DEMO-Gutschein_${slug}.pdf`, content: pdf, contentType: 'application/pdf' }],
  });

  return { voucherCode, checkoutUrl };
}

function createDemoCheckoutRouter({
  adminProvider = () => firebaseAdmin.getFirebaseAdmin(),
  analyzeWebsite = (...args) => demoSiteAnalyzer.analyzePublicWebsite(...args),
  generatePdf = (...args) => defaultVoucherPdf.generateVoucherPdf(...args),
  sendMail = (mail) => require('../lib/mailer').sendMail(mail),
  now = Date.now,
  maxRequests = 3,
  maxCreateRequests = 3,
  windowMs = 60 * 60 * 1000,
} = {}) {
  const router = express.Router();
  const requestsByClient = new Map();
  const creationsByClient = new Map();

  const getClientIp = (req) => {
    const forwardedIp = req.headers['fly-client-ip'];
    return typeof forwardedIp === 'string' && forwardedIp
      ? forwardedIp
      : req.ip || req.socket.remoteAddress || 'unknown';
  };

  const checkRateLimit = (requests, key, limit, res) => {
    const timestamp = now();
    const previous = requests.get(key);
    if (!previous || timestamp - previous.startedAt >= windowMs) {
      requests.set(key, { startedAt: timestamp, count: 1 });
      if (requests.size > 5000) {
        for (const [storedKey, entry] of requests) {
          if (timestamp - entry.startedAt >= windowMs) requests.delete(storedKey);
        }
      }
      return true;
    }
    if (previous.count >= limit) {
      res.set('Retry-After', String(Math.ceil((windowMs - (timestamp - previous.startedAt)) / 1000)));
      return false;
    }
    previous.count += 1;
    return true;
  };

  router.post('/create', async (req, res) => {
    const website = typeof req.body?.website === 'string' ? req.body.website.trim() : '';
    if (!website || website.length > 2048) {
      return res.status(400).json({ error: 'Bitte gib eine gültige Website-Adresse ein.' });
    }
    if (!checkRateLimit(creationsByClient, getClientIp(req), maxCreateRequests, res)) {
      return res.status(429).json({ error: 'Zu viele Demo-Erstellungen. Bitte später erneut versuchen.' });
    }

    try {
      const analysis = await analyzeWebsite(website);
      const result = await createDemoShop({ admin: adminProvider(), body: analysis });
      return res.status(201).json(result);
    } catch (error) {
      console.error('Öffentliche Demo konnte nicht erstellt werden:', error.message);
      return res.status(error.statusCode || 502).json({
        error: error.statusCode ? error.message : 'Demo-Link konnte nicht erstellt werden. Bitte versuche es erneut.',
      });
    }
  });

  router.post('/:slug/test-voucher', async (req, res) => {
    const slug = typeof req.params.slug === 'string' ? req.params.slug.trim() : '';
    const amountInCents = Number(req.body?.amountInCents);
    if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
      return res.status(400).json({ error: 'Bitte einen gültigen Gutscheinbetrag eingeben.' });
    }

    let voucherRequest;
    try {
      voucherRequest = validateVoucherRequest({
        testEmail: req.body?.email,
        voucherAmount: amountInCents / 100,
      });
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }

    try {
      const matches = await adminProvider().firestore()
        .collection('users')
        .where('slug', '==', slug)
        .limit(1)
        .get();
      const shopData = matches.docs[0]?.data();
      if (!shopData || shopData.isDemo !== true) return res.status(404).json({ error: 'Demo-Shop nicht gefunden.' });

      const rateLimitKey = `${getClientIp(req)}:${slug}`;
      if (!checkRateLimit(requestsByClient, rateLimitKey, maxRequests, res)) {
        return res.status(429).json({ error: 'Zu viele Demo-Gutscheine in kurzer Zeit. Bitte später erneut versuchen.' });
      }

      const purchaseType = req.body?.purchaseType;
      if (!['custom', 'service'].includes(purchaseType)) {
        return res.status(400).json({ error: 'Ungültige Demo-Gutscheinart.' });
      }
      const voucherTitle = typeof req.body?.voucherTitle === 'string' ? req.body.voucherTitle.trim() : '';
      const result = await sendDemoVoucher({
        shopData,
        slug,
        email: voucherRequest.email,
        amountInCents,
        purchaseType,
        voucherTitle,
        sendMail,
        generateVoucherPdf: generatePdf,
      });
      return res.json({ success: true, ...result });
    } catch (error) {
      console.error('Demo-Testgutschein konnte nicht versandt werden:', error.message);
      return res.status(error.statusCode || 500).json({
        error: error.statusCode ? error.message : 'Demo-Testgutschein konnte nicht versandt werden.',
      });
    }
  });

  return router;
}

function createDemoRouter({
  adminProvider = () => firebaseAdmin.getFirebaseAdmin(),
  adminMiddleware = requireAdmin,
  analyzeWebsite = (...args) => demoSiteAnalyzer.analyzePublicWebsite(...args),
  generatePdf = (...args) => defaultVoucherPdf.generateVoucherPdf(...args),
  sendMail = (mail) => require('../lib/mailer').sendMail(mail),
} = {}) {
  const router = express.Router();

  router.get('/', adminMiddleware, async (_req, res) => {
    try {
      const snapshot = await adminProvider().firestore()
        .collection('users')
        .where('isDemo', '==', true)
        .get();
      const demos = snapshot.docs.map((document) => {
        const data = document.data();
        const companyName = data.Checkout?.Unternehmensname || data.Unternehmensdaten?.Unternehmensname || 'Demo-Shop';
        const slug = typeof data.slug === 'string' ? data.slug : '';
        const voucherTypes = data.Checkout?.Gutscheinarten && typeof data.Checkout.Gutscheinarten === 'object'
          ? data.Checkout.Gutscheinarten
          : {};
        const priceTargets = Object.entries(voucherTypes).flatMap(([voucherId, rawVoucher]) => {
          if (!rawVoucher || typeof rawVoucher !== 'object' || rawVoucher.typ !== 'dienstleistung') return [];
          const voucher = rawVoucher;
          const voucherName = typeof voucher.name === 'string' ? voucher.name : '';
          const variants = Array.isArray(voucher.varianten) ? voucher.varianten : [];
          if (variants.length) {
            return variants.map((rawVariant, variantIndex) => {
              const variant = rawVariant && typeof rawVariant === 'object' ? rawVariant : {};
              return {
                voucherId,
                variantIndex,
                name: voucherName,
                variantName: typeof variant.name === 'string' ? variant.name : '',
                description: typeof variant.beschreibung === 'string' ? variant.beschreibung : '',
                price: Number(variant.preis) || 0,
                sortOrder: Number(voucher.reihenfolge) || 0,
              };
            });
          }
          return [{
            voucherId,
            variantIndex: null,
            name: voucherName,
            description: typeof voucher.beschreibung === 'string' ? voucher.beschreibung : '',
            price: Number(voucher.preis) || 0,
            sortOrder: Number(voucher.reihenfolge) || 0,
          }];
        });
        return {
          uid: document.id,
          slug,
          companyName,
          website: data.Demo?.sourceWebsite || data.Unternehmensdaten?.Website || '',
          createdAt: toIsoDate(data.Demo?.createdAt || data.createdAt),
          serviceCount: Array.isArray(data.Demo?.services) ? data.Demo.services.length : 0,
          priceTargets,
          checkoutUrl: `${(process.env.PUBLIC_SITE_URL || 'https://gutscheinery.de').replace(/\/$/, '')}/checkout/${encodeURIComponent(slug)}`,
        };
      }).sort((left, right) => right.createdAt.localeCompare(left.createdAt));

      return res.json({ demos });
    } catch (error) {
      console.error('Demo-Shops konnten nicht geladen werden:', error.message);
      return res.status(500).json({ error: 'Demo-Shops konnten nicht geladen werden.' });
    }
  });

  router.post('/:demoId/prices', adminMiddleware, async (req, res) => {
    const updates = req.body?.updates;
    if (!Array.isArray(updates) || updates.length === 0 || updates.length > 40) {
      return res.status(400).json({ error: 'Bitte gib mindestens einen und höchstens 40 Preisupdates an.' });
    }

    const seenTargets = new Set();
    for (const update of updates) {
      const price = Number(update?.price);
      const priceInCents = Math.round(price * 100);
      const expectedPrice = Number(update?.expectedPrice);
      const expectedPriceInCents = Math.round(expectedPrice * 100);
      if (typeof update?.voucherId !== 'string' || !update.voucherId ||
          !(update.variantIndex === null || Number.isInteger(update.variantIndex) && update.variantIndex >= 0) ||
          !Number.isFinite(price) || price <= 0 || price > 5000 || !Number.isSafeInteger(priceInCents) || Math.abs(price - priceInCents / 100) > 1e-8 ||
          !Number.isFinite(expectedPrice) || expectedPrice < 0 || expectedPrice > 5000 || !Number.isSafeInteger(expectedPriceInCents) || Math.abs(expectedPrice - expectedPriceInCents / 100) > 1e-8) {
        return res.status(400).json({ error: 'Ein Preisupdate enthält ungültige Gutschein- oder Preisangaben.' });
      }
      const targetKey = `${update.voucherId}:${update.variantIndex === null ? 'single' : update.variantIndex}`;
      if (seenTargets.has(targetKey)) return res.status(400).json({ error: 'Ein Gutscheinpreis wurde mehrfach ausgewählt.' });
      seenTargets.add(targetKey);
    }

    try {
      const demoRef = adminProvider().firestore().collection('users').doc(req.params.demoId);
      const snapshot = await demoRef.get();
      if (!snapshot.exists || snapshot.data()?.isDemo !== true) {
        return res.status(404).json({ error: 'Demo-Shop nicht gefunden.' });
      }

      const checkout = snapshot.data().Checkout || {};
      const voucherTypes = checkout.Gutscheinarten && typeof checkout.Gutscheinarten === 'object'
        ? { ...checkout.Gutscheinarten }
        : {};
      for (const update of updates) {
        const voucher = voucherTypes[update.voucherId];
        if (!voucher || voucher.typ !== 'dienstleistung') {
          return res.status(409).json({ error: 'Ein zugeordneter Demo-Gutschein wurde geändert. Bitte aktualisiere die Liste.' });
        }

        if (update.variantIndex === null) {
          const currentPrice = Number(voucher.preis) || 0;
          if (currentPrice !== update.expectedPrice) {
            return res.status(409).json({ error: 'Ein Demo-Gutscheinpreis wurde inzwischen geändert. Bitte analysiere die Seite erneut.' });
          }
          voucherTypes[update.voucherId] = { ...voucher, preis: update.price };
          continue;
        }

        const variants = Array.isArray(voucher.varianten) ? [...voucher.varianten] : [];
        const variant = variants[update.variantIndex];
        if (!variant || typeof variant !== 'object' || Number(variant.preis) !== update.expectedPrice) {
          return res.status(409).json({ error: 'Eine Demo-Variante wurde inzwischen geändert. Bitte analysiere die Seite erneut.' });
        }
        variants[update.variantIndex] = { ...variant, preis: update.price };
        voucherTypes[update.voucherId] = { ...voucher, varianten: variants };
      }

      await demoRef.update({ 'Checkout.Gutscheinarten': voucherTypes });
      return res.json({ updated: updates.length });
    } catch (error) {
      console.error('Demo-Gutscheinpreise konnten nicht aktualisiert werden:', error.message);
      return res.status(500).json({ error: 'Demo-Gutscheinpreise konnten nicht aktualisiert werden.' });
    }
  });

  router.post('/:demoId/variants', adminMiddleware, async (req, res) => {
    const updates = req.body?.updates;
    if (!Array.isArray(updates) || updates.length === 0 || updates.length > 40) {
      return res.status(400).json({ error: 'Bitte gib mindestens eine und höchstens 40 Variantenänderungen an.' });
    }

    const seenTargets = new Set();
    for (const update of updates) {
      if (typeof update?.voucherId !== 'string' || !update.voucherId ||
          !(update.variantIndex === null || Number.isInteger(update.variantIndex) && update.variantIndex >= 0) ||
          typeof update.expectedName !== 'string' || !update.expectedName.trim() || update.expectedName.length > 100 ||
          typeof update.expectedDescription !== 'string' || update.expectedDescription.length > 5000 ||
          typeof update.name !== 'string' || !update.name.trim() || update.name.length > 100 ||
          typeof update.description !== 'string' || update.description.length > 5000) {
        return res.status(400).json({ error: 'Eine Variantenänderung enthält ungültige Namen oder Beschreibungen.' });
      }
      const targetKey = `${update.voucherId}:${update.variantIndex}`;
      if (seenTargets.has(targetKey)) return res.status(400).json({ error: 'Eine Demo-Variante wurde mehrfach ausgewählt.' });
      seenTargets.add(targetKey);
    }

    try {
      const demoRef = adminProvider().firestore().collection('users').doc(req.params.demoId);
      const snapshot = await demoRef.get();
      if (!snapshot.exists || snapshot.data()?.isDemo !== true) {
        return res.status(404).json({ error: 'Demo-Shop nicht gefunden.' });
      }

      const checkout = snapshot.data().Checkout || {};
      const voucherTypes = checkout.Gutscheinarten && typeof checkout.Gutscheinarten === 'object'
        ? { ...checkout.Gutscheinarten }
        : {};
      for (const update of updates) {
        const voucher = voucherTypes[update.voucherId];
        if (update.variantIndex === null) {
          if (!voucher || voucher.typ !== 'dienstleistung') {
            return res.status(409).json({ error: 'Ein zugeordnetes Demo-Angebot wurde geändert. Bitte aktualisiere die Liste.' });
          }
          if (voucher.name !== update.expectedName || (voucher.beschreibung || '') !== update.expectedDescription) {
            return res.status(409).json({ error: 'Ein Demo-Angebot wurde inzwischen geändert. Bitte aktualisiere die Liste.' });
          }
          voucherTypes[update.voucherId] = {
            ...voucher,
            name: update.name.trim(),
            beschreibung: update.description.trim(),
          };
          continue;
        }

        const variants = Array.isArray(voucher?.varianten) ? [...voucher.varianten] : [];
        const variant = variants[update.variantIndex];
        if (!voucher || voucher.typ !== 'dienstleistung' || !variant || typeof variant !== 'object') {
          return res.status(409).json({ error: 'Eine zugeordnete Demo-Variante wurde geändert. Bitte aktualisiere die Liste.' });
        }
        if (variant.name !== update.expectedName || (variant.beschreibung || '') !== update.expectedDescription) {
          return res.status(409).json({ error: 'Eine Demo-Variante wurde inzwischen geändert. Bitte aktualisiere die Liste.' });
        }

        variants[update.variantIndex] = {
          ...variant,
          name: update.name.trim(),
          beschreibung: update.description.trim(),
        };
        voucherTypes[update.voucherId] = { ...voucher, varianten: variants };
      }

      await demoRef.update({ 'Checkout.Gutscheinarten': voucherTypes });
      return res.json({ updated: updates.length });
    } catch (error) {
      console.error('Demo-Gutscheinvarianten konnten nicht aktualisiert werden:', error.message);
      return res.status(500).json({ error: 'Demo-Gutscheinvarianten konnten nicht aktualisiert werden.' });
    }
  });

  router.post('/:demoId/order', adminMiddleware, async (req, res) => {
    const orderedVoucherIds = req.body?.orderedVoucherIds;
    if (!Array.isArray(orderedVoucherIds) || orderedVoucherIds.length === 0 ||
        orderedVoucherIds.length > 40 ||
        orderedVoucherIds.some((voucherId) => typeof voucherId !== 'string' || !voucherId) ||
        new Set(orderedVoucherIds).size !== orderedVoucherIds.length) {
      return res.status(400).json({ error: 'Bitte gib eine eindeutige Reihenfolge der Demo-Angebote an.' });
    }

    try {
      const demoRef = adminProvider().firestore().collection('users').doc(req.params.demoId);
      const snapshot = await demoRef.get();
      if (!snapshot.exists || snapshot.data()?.isDemo !== true) {
        return res.status(404).json({ error: 'Demo-Shop nicht gefunden.' });
      }

      const checkout = snapshot.data().Checkout || {};
      const voucherTypes = checkout.Gutscheinarten && typeof checkout.Gutscheinarten === 'object'
        ? { ...checkout.Gutscheinarten }
        : {};
      const serviceVoucherIds = Object.entries(voucherTypes)
        .filter(([, voucher]) => voucher?.typ === 'dienstleistung')
        .map(([voucherId]) => voucherId);
      if (serviceVoucherIds.length !== orderedVoucherIds.length ||
          serviceVoucherIds.some((voucherId) => !orderedVoucherIds.includes(voucherId))) {
        return res.status(409).json({ error: 'Die Angebotsliste wurde inzwischen geändert. Bitte aktualisiere die Liste.' });
      }

      orderedVoucherIds.forEach((voucherId, index) => {
        voucherTypes[voucherId] = { ...voucherTypes[voucherId], reihenfolge: index + 1 };
      });
      await demoRef.update({ 'Checkout.Gutscheinarten': voucherTypes });
      return res.json({ updated: orderedVoucherIds.length });
    } catch (error) {
      console.error('Demo-Angebotsreihenfolge konnte nicht aktualisiert werden:', error.message);
      return res.status(500).json({ error: 'Demo-Angebotsreihenfolge konnte nicht aktualisiert werden.' });
    }
  });

  router.post('/:demoId/services', adminMiddleware, async (req, res) => {
    const name = typeof req.body?.name === 'string'
      ? req.body.name.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 100)
      : '';
    const description = typeof req.body?.description === 'string'
      ? req.body.description.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 5000)
      : '';
    const price = Number(req.body?.price);
    const amountInCents = Math.round(price * 100);
    if (!name || !description || !Number.isFinite(price) || price <= 0 || price > 5000 ||
        !Number.isSafeInteger(amountInCents) || Math.abs(price - amountInCents / 100) > 1e-8) {
      return res.status(400).json({ error: 'Das Angebot benötigt einen Namen, eine Beschreibung und einen gültigen Preis zwischen 0,01 € und 5.000,00 €.' });
    }

    try {
      const demoRef = adminProvider().firestore().collection('users').doc(req.params.demoId);
      const snapshot = await demoRef.get();
      if (!snapshot.exists || snapshot.data()?.isDemo !== true) {
        return res.status(404).json({ error: 'Demo-Shop nicht gefunden.' });
      }

      const shop = snapshot.data();
      const checkout = shop.Checkout || {};
      const voucherTypes = checkout.Gutscheinarten && typeof checkout.Gutscheinarten === 'object'
        ? { ...checkout.Gutscheinarten }
        : {};
      const normalizedName = name.toLocaleLowerCase('de-DE').replace(/\s+/g, ' ');
      if (Object.values(voucherTypes).some((voucher) =>
        voucher?.typ === 'dienstleistung' &&
        String(voucher.name || '').trim().toLocaleLowerCase('de-DE').replace(/\s+/g, ' ') === normalizedName
      )) {
        return res.status(409).json({ error: 'Ein Dienstleistungsgutschein mit diesem Namen existiert bereits.' });
      }

      let suffix = 1;
      let voucherId = `demo_service_added_${String(suffix).padStart(2, '0')}`;
      while (voucherTypes[voucherId]) {
        suffix += 1;
        voucherId = `demo_service_added_${String(suffix).padStart(2, '0')}`;
      }
      const nextOrder = Object.values(voucherTypes).reduce((maximum, voucher, index) => {
        const order = Number(voucher?.reihenfolge ?? index);
        return Math.max(maximum, Number.isFinite(order) ? order : -1);
      }, -1) + 1;
      const priceValue = amountInCents / 100;
      voucherTypes[voucherId] = {
        typ: 'dienstleistung',
        id: voucherId,
        name,
        beschreibung: description,
        aktiv: true,
        reihenfolge: nextOrder,
        preis: priceValue.toFixed(2),
      };

      const demo = shop.Demo || {};
      const services = Array.isArray(demo.services) ? [...demo.services] : [];
      services.push({
        id: voucherId,
        name,
        description,
        price: priceValue,
        sourceUrl: demo.sourceWebsite || shop.Unternehmensdaten?.Website || '',
      });
      await demoRef.update({
        'Checkout.Gutscheinarten': voucherTypes,
        'Demo.services': services,
      });
      return res.status(201).json({ created: true, voucherId });
    } catch (error) {
      console.error('Demo-Dienstleistung konnte nicht hinzugefügt werden:', error.message);
      return res.status(500).json({ error: 'Demo-Dienstleistung konnte nicht hinzugefügt werden.' });
    }
  });

  router.post('/:demoId/replace-services', adminMiddleware, async (req, res) => {
    try {
      const demoRef = adminProvider().firestore().collection('users').doc(req.params.demoId);
      const snapshot = await demoRef.get();
      if (!snapshot.exists || snapshot.data()?.isDemo !== true) {
        return res.status(404).json({ error: 'Demo-Shop nicht gefunden.' });
      }

      const shop = snapshot.data();
      const replacement = replaceServiceVoucherList(shop.Checkout?.Gutscheinarten, req.body?.services);
      await demoRef.update({
        'Checkout.Gutscheinarten': replacement.voucherTypes,
        'Demo.services': replacement.services,
      });
      return res.json({ replaced: replacement.services.length });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      console.error('Demo-Dienstleistungsliste konnte nicht ersetzt werden:', error.message);
      return res.status(500).json({ error: 'Demo-Dienstleistungsliste konnte nicht ersetzt werden.' });
    }
  });

  router.post('/analyze', adminMiddleware, async (req, res) => {
    try {
      const result = await analyzeWebsite(req.body?.website);
      return res.json(result);
    } catch (error) {
      return res.status(error.statusCode || 502).json({ error: error.message || 'Website konnte nicht analysiert werden.' });
    }
  });

  router.post('/', adminMiddleware, async (req, res) => {
    try {
      const result = await createDemoShop({
        admin: adminProvider(),
        body: req.body || {},
        requesterUid: req.requesterUid || '',
      });
      return res.status(201).json(result);
    } catch (error) {
      console.error('Fehler beim Anlegen des Demo-Shops:', error.message);
      return res.status(error.statusCode || 500).json({
        error: error.statusCode ? error.message : 'Demo-Shop konnte nicht angelegt werden.',
      });
    }
  });

  router.post('/:demoId/test-voucher', adminMiddleware, async (req, res) => {
    try {
      const { email, amountInCents } = validateVoucherRequest({
        testEmail: req.body?.testEmail,
        voucherAmount: Number(req.body?.amountInCents) / 100,
      });
      const demoRef = adminProvider().firestore().collection('users').doc(req.params.demoId);
      const snapshot = await demoRef.get();
      if (!snapshot.exists || snapshot.data()?.isDemo !== true) {
        return res.status(404).json({ error: 'Demo-Shop nicht gefunden.' });
      }

      const shopData = snapshot.data();
      const result = await sendDemoVoucher({
        shopData,
        slug: shopData.slug,
        email,
        amountInCents,
        sendMail,
        generateVoucherPdf: generatePdf,
      });
      return res.json({ success: true, ...result });
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Testgutschein konnte nicht versandt werden.' });
    }
  });

  router.delete('/:demoId', adminMiddleware, async (req, res) => {
    try {
      const admin = adminProvider();
      const firestore = admin.firestore();
      const demoRef = firestore.collection('users').doc(req.params.demoId);
      const snapshot = await demoRef.get();
      if (!snapshot.exists || snapshot.data()?.isDemo !== true) {
        return res.status(404).json({ error: 'Demo-Shop nicht gefunden.' });
      }

      const shopData = snapshot.data();
      const imagePath = shopData.Demo?.imagePath;
      const expectedPrefix = `demo-seiten/${shopData.slug}/`;
      if (typeof imagePath !== 'string' || !imagePath.startsWith(expectedPrefix)) {
        return res.status(409).json({ error: 'Das Demo-Bild kann nicht sicher zugeordnet werden; Demo wurde nicht gelöscht.' });
      }

      const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
      if (!bucketName) return res.status(500).json({ error: 'Firebase Storage ist auf dem Server nicht konfiguriert.' });

      try {
        await admin.storage().bucket(bucketName).file(imagePath).delete({ ignoreNotFound: true });
      } catch (error) {
        console.error('Demo-Bild konnte nicht gelöscht werden:', error.message);
        return res.status(500).json({ error: 'Demo-Bild konnte nicht gelöscht werden; die Demo bleibt erhalten.' });
      }

      try {
        await demoRef.delete();
      } catch (error) {
        console.error('Demo-Shop konnte nach dem Entfernen des Bilds nicht gelöscht werden:', error.message);
        return res.status(500).json({ error: 'Das Bild wurde entfernt, aber der Demo-Shop blieb bestehen. Bitte lösche die Demo erneut.' });
      }

      return res.json({ success: true, deleted: true });
    } catch (error) {
      console.error('Demo-Shop konnte nicht gelöscht werden:', error.message);
      return res.status(500).json({ error: 'Demo-Shop konnte nicht gelöscht werden.' });
    }
  });

  return router;
}

module.exports = createDemoRouter();
module.exports.createDemoRouter = createDemoRouter;
module.exports.createDemoCheckoutRouter = createDemoCheckoutRouter;
module.exports.groupDemoServices = groupDemoServices;
module.exports.normalizeDemoServices = normalizeDemoServices;
module.exports.parseDemoImage = parseDemoImage;
module.exports.sendDemoVoucher = sendDemoVoucher;