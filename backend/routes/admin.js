const express = require('express');
const router = express.Router();
const { randomInt, randomUUID } = require('node:crypto');
const { getFirebaseAdmin } = require('../lib/firebaseAdmin');
const { requireAdmin } = require('../lib/requireAdmin');
const demoSiteAnalyzer = require('../lib/demoSiteAnalyzer');
const { replaceServiceVoucherList } = require('../lib/replaceServiceVoucherList');

function generateTemporaryPassword(length = 12) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let password = '';

  for (let i = 0; i < length; i += 1) {
    password += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }

  return password;
}

async function generateUniqueShopSlug(firestore) {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

  for (let attempt = 0; attempt < 10; attempt += 1) {
    let slug = '';
    for (let index = 0; index < 6; index += 1) {
      slug += characters[randomInt(characters.length)];
    }

    const match = await firestore.collection('users').where('slug', '==', slug).limit(1).get();
    if (match.empty) return slug;
  }

  throw new Error('Es konnte kein eindeutiger Shop-Slug erzeugt werden.');
}

function parseShopImage(dataUrl) {
  const match = typeof dataUrl === 'string'
    ? dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/)
    : null;
  if (!match) throw Object.assign(new Error('Bitte ein PNG-, JPEG- oder WebP-Unternehmensbild hochladen.'), { statusCode: 400 });

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    throw Object.assign(new Error('Das Unternehmensbild darf höchstens 5 MB groß sein.'), { statusCode: 400 });
  }

  return {
    contentType: match[1],
    extension: match[1] === 'image/jpeg' ? 'jpg' : match[1].slice('image/'.length),
    buffer,
  };
}

async function uploadShopImage(admin, slug, image) {
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
  if (!bucketName) throw new Error('Firebase Storage ist auf dem Server nicht konfiguriert.');

  const imagePath = `seiten/${slug}/company-image-${randomUUID()}.${image.extension}`;
  const downloadToken = randomUUID();
  const file = admin.storage().bucket(bucketName).file(imagePath);
  await file.save(image.buffer, {
    metadata: {
      contentType: image.contentType,
      metadata: { firebaseStorageDownloadTokens: downloadToken },
    },
  });

  return {
    file,
    imageURL: `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(imagePath)}?alt=media&token=${downloadToken}`,
  };
}

async function fetchMassageNamesFromOverpass(bundesland, limit = 1000) {
  const query = `
[out:json][timeout:90];
area["name"="${bundesland}"]["boundary"="administrative"]["admin_level"="4"]->.searchArea;
(
  nwr["name"]["shop"="massage"](area.searchArea);
  nwr["name"]["beauty"="massage"](area.searchArea);
  nwr["name"]["amenity"="spa"](area.searchArea);
);
out tags;
`;

  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!response.ok) {
    throw new Error(`Overpass request failed with status ${response.status}`);
  }

  const data = await response.json();
  const elements = Array.isArray(data?.elements) ? data.elements : [];

  const uniqueNames = Array.from(
    new Set(
      elements
        .map((el) => (el?.tags?.name || '').trim())
        .filter((name) => name.length > 0)
    )
  );

  return uniqueNames.slice(0, Math.max(1, Math.min(limit, 5000)));
}

// POST /api/admin/customer-auth/reset-link
router.post('/customer-auth/reset-link', requireAdmin, async (req, res) => {
  try {
    const { email } = req.body || {};

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'E-Mail ist erforderlich.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const admin = getFirebaseAdmin();

    await admin.auth().getUserByEmail(normalizedEmail);

    const resetLink = await admin.auth().generatePasswordResetLink(normalizedEmail);

    return res.json({
      success: true,
      email: normalizedEmail,
      resetLink,
    });
  } catch (error) {
    console.error('Fehler beim Erzeugen des Reset-Links:', error);

    if (error.code === 'auth/user-not-found') {
      return res.status(404).json({ error: 'Zu dieser E-Mail wurde kein Nutzer gefunden.' });
    }

    return res.status(500).json({ error: 'Reset-Link konnte nicht erstellt werden.' });
  }
});

// POST /api/admin/customer-auth/start-password
router.post('/customer-auth/start-password', requireAdmin, async (req, res) => {
  try {
    const { email } = req.body || {};

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'E-Mail ist erforderlich.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const admin = getFirebaseAdmin();
    const userRecord = await admin.auth().getUserByEmail(normalizedEmail);
    const temporaryPassword = generateTemporaryPassword(12);

    await admin.auth().updateUser(userRecord.uid, {
      password: temporaryPassword,
    });

    await admin
      .firestore()
      .collection('users')
      .doc(userRecord.uid)
      .set(
        {
          forcePasswordChange: true,
          forcePasswordChangeSetAt: new Date().toISOString(),
        },
        { merge: true }
      );

    return res.json({
      success: true,
      email: normalizedEmail,
      temporaryPassword,
    });
  } catch (error) {
    console.error('Fehler beim Setzen des Startpassworts:', error);

    if (error.code === 'auth/user-not-found') {
      return res.status(404).json({ error: 'Zu dieser E-Mail wurde kein Nutzer gefunden.' });
    }

    return res.status(500).json({ error: 'Startpasswort konnte nicht gesetzt werden.' });
  }
});

router.post('/shops', requireAdmin, async (req, res) => {
  const {
    email,
    firstName,
    lastName,
    companyName,
    industry,
    phone = '',
    website = '',
    stripeAccountId = '',
    companyImageDataUrl,
    provisionPercent = 8,
  } = req.body || {};

  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const normalizedFirstName = typeof firstName === 'string' ? firstName.trim() : '';
  const normalizedLastName = typeof lastName === 'string' ? lastName.trim() : '';
  const normalizedCompanyName = typeof companyName === 'string' ? companyName.trim() : '';
  const normalizedIndustry = typeof industry === 'string' ? industry.trim() : '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
      !normalizedFirstName || !normalizedLastName || !normalizedCompanyName || !normalizedIndustry) {
    return res.status(400).json({ error: 'E-Mail, Vorname, Nachname, Unternehmensname und Branche sind erforderlich.' });
  }

  const provision = Number(provisionPercent);
  if (!Number.isFinite(provision) || provision < 0 || provision > 100) {
    return res.status(400).json({ error: 'Die Provision muss zwischen 0 und 100 Prozent liegen.' });
  }

  let companyImage;
  try {
    companyImage = parseShopImage(companyImageDataUrl);
  } catch (error) {
    return res.status(error.statusCode || 400).json({ error: error.message });
  }

  if (!process.env.FIREBASE_STORAGE_BUCKET) {
    return res.status(500).json({ error: 'Firebase Storage ist auf dem Server nicht konfiguriert.' });
  }

  const admin = getFirebaseAdmin();
  const firestore = admin.firestore();
  let createdUser;
  let uploadedImageFile;
  let imageURL;

  try {
    createdUser = await admin.auth().createUser({
      email: normalizedEmail,
      displayName: `${normalizedFirstName} ${normalizedLastName}`,
    });

    const slug = await generateUniqueShopSlug(firestore);
    const uploadedImage = await uploadShopImage(admin, slug, companyImage);
    uploadedImageFile = uploadedImage.file;
    imageURL = uploadedImage.imageURL;

    const currentMonth = new Date().toLocaleDateString('de-DE', { year: 'numeric', month: '2-digit' });
    const voucherTypes = {
      frei_wert: {
      typ: 'frei',
      name: 'Freie Wertangabe',
      aktiv: true,
      },
    };

    const shopData = {
      email: normalizedEmail,
      name: `${normalizedFirstName} ${normalizedLastName}`,
      phone: typeof phone === 'string' ? phone.trim() : '',
      createdAt: new Date(),
      registrationFinished: true,
      isAdmin: false,
      slug,
      Provision: provision / 100,
      Unternehmensdaten: {
        Vorname: normalizedFirstName,
        Name: normalizedLastName,
        Unternehmensname: normalizedCompanyName,
        Branche: normalizedIndustry,
        Telefon: typeof phone === 'string' ? phone.trim() : '',
        Website: typeof website === 'string' ? website.trim() : '',
      },
      Checkout: {
        Unternehmensname: normalizedCompanyName,
        BildURL: imageURL,
        GutscheinURL: '',
        GutscheinDesignURL: '',
        Dienstleistung: false,
        Freibetrag: true,
        Gutscheinarten: voucherTypes,
        StripeAccountId: typeof stripeAccountId === 'string' ? stripeAccountId.trim() : '',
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
        monatlich: {
          [currentMonth]: { verkaufteGutscheine: 0, gesamtUmsatz: 0 },
        },
      },
    };

    const passwordResetLink = await admin.auth().generatePasswordResetLink(normalizedEmail);
    await firestore.collection('users').doc(createdUser.uid).set(shopData);

    return res.status(201).json({
      success: true,
      uid: createdUser.uid,
      slug,
      email: normalizedEmail,
      imageURL,
      passwordResetLink,
    });
  } catch (error) {
    if (uploadedImageFile) {
      await uploadedImageFile.delete({ ignoreNotFound: true }).catch((cleanupError) => {
        console.error('Shopbild konnte nach fehlgeschlagener Shop-Erstellung nicht entfernt werden:', cleanupError);
      });
    }
    if (createdUser) {
      await admin.auth().deleteUser(createdUser.uid).catch((cleanupError) => {
        console.error('Firebase-Auth-Nutzer konnte nach fehlgeschlagener Shop-Erstellung nicht entfernt werden:', cleanupError);
      });
    }

    console.error('Fehler beim Anlegen des Shops:', error);
    if (error.code === 'auth/email-already-exists') {
      return res.status(409).json({ error: 'Zu dieser E-Mail-Adresse existiert bereits ein Firebase-Konto.' });
    }
    return res.status(500).json({ error: 'Shop konnte nicht angelegt werden.' });
  }
});

router.post('/gutscheine/analyze-prices', requireAdmin, async (req, res) => {
  const website = typeof req.body?.website === 'string' ? req.body.website.trim() : '';
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const pdfUrl = typeof req.body?.pdfUrl === 'string' ? req.body.pdfUrl.trim() : '';
  const pdfDataUrl = typeof req.body?.pdfDataUrl === 'string' ? req.body.pdfDataUrl : '';
  const detailUrls = Array.isArray(req.body?.detailUrls) ? req.body.detailUrls : [];
  if (website.length > 2048 || pdfUrl.length > 2048 || detailUrls.length > 5 || detailUrls.some((url) => typeof url !== 'string' || url.trim().length > 2048)) {
    return res.status(400).json({ error: 'Der Quellenlink darf höchstens 2048 Zeichen enthalten.' });
  }
  if (text.length > 60_000) {
    return res.status(413).json({ error: 'Der eingefügte Preislistentext darf höchstens 60.000 Zeichen enthalten.' });
  }
  if (pdfDataUrl.length > Math.ceil(5 * 1024 * 1024 * 4 / 3) + 64) {
    return res.status(413).json({ error: 'Das Preislisten-PDF darf höchstens 5 MB groß sein.' });
  }
  if (!text && !website && !pdfDataUrl && !pdfUrl) {
    return res.status(400).json({ error: 'Bitte gib einen Website-Link ein, lade ein PDF hoch oder füge den Preislistentext ein.' });
  }

  try {
    let primarySource;
    if (pdfDataUrl) {
      const match = pdfDataUrl.match(/^data:application\/pdf;base64,([A-Za-z0-9+/]+={0,2})$/);
      if (!match) return res.status(400).json({ error: 'Bitte lade eine gültige PDF-Datei hoch.' });
      const pdfBuffer = Buffer.from(match[1], 'base64');
      if (!pdfBuffer.length || pdfBuffer.length > 5 * 1024 * 1024 || pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        return res.status(400).json({ error: 'Bitte lade eine gültige PDF-Datei mit höchstens 5 MB hoch.' });
      }
      primarySource = { type: 'pdf', buffer: pdfBuffer, sourceUrl: website };
    } else if (text) {
      primarySource = { type: 'text', text, sourceUrl: website };
    } else if (pdfUrl) {
      primarySource = { type: 'url', url: pdfUrl };
    } else {
      primarySource = { type: 'url', url: website };
    }
    const analysis = await demoSiteAnalyzer.analyzeCombinedPriceSources({
      primarySource,
      detailUrls: detailUrls.map((url) => url.trim()).filter(Boolean),
    }, {
      instructions: typeof req.body?.instructions === 'string' ? req.body.instructions.trim() : '',
    });
    return res.json({
      website: analysis.website,
      services: analysis.services,
      scannedPages: analysis.scannedPages,
    });
  } catch (error) {
    console.error('Gutscheinpreise konnten nicht analysiert werden:', error.message);
    return res.status(error.statusCode || 502).json({ error: error.message || 'Preise konnten nicht analysiert werden.' });
  }
});

router.post('/gutscheine/replace-services', requireAdmin, async (req, res) => {
  const shopId = typeof req.body?.shopId === 'string' ? req.body.shopId.trim() : '';
  if (!shopId) return res.status(400).json({ error: 'Shop-ID ist erforderlich.' });

  try {
    const admin = getFirebaseAdmin();
    const shopRef = admin.firestore().collection('users').doc(shopId);
    const snapshot = await shopRef.get();
    if (!snapshot.exists) return res.status(404).json({ error: 'Shop nicht gefunden.' });
    const shop = snapshot.data();
    if (shop.isDemo === true) return res.status(409).json({ error: 'Demo-Shops müssen über die Demo-Verwaltung aktualisiert werden.' });

    const replacement = replaceServiceVoucherList(shop.Checkout?.Gutscheinarten, req.body?.services);
    await shopRef.update({ 'Checkout.Gutscheinarten': replacement.voucherTypes });
    return res.json({ replaced: replacement.services.length });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    console.error('Dienstleistungsliste konnte nicht ersetzt werden:', error.message);
    return res.status(500).json({ error: 'Dienstleistungsliste konnte nicht ersetzt werden.' });
  }
});

router.post('/shops/:shopId/image', requireAdmin, async (req, res) => {
  let uploadedImageFile;

  try {
    const admin = getFirebaseAdmin();
    const shopRef = admin.firestore().collection('users').doc(req.params.shopId);
    const shopSnapshot = await shopRef.get();
    if (!shopSnapshot.exists) return res.status(404).json({ error: 'Shop nicht gefunden.' });

    const slug = shopSnapshot.data()?.slug;
    if (!slug) return res.status(400).json({ error: 'Für diesen Shop ist kein Slug gespeichert.' });

    const image = parseShopImage(req.body?.companyImageDataUrl);
    const uploadedImage = await uploadShopImage(admin, slug, image);
    uploadedImageFile = uploadedImage.file;
    await shopRef.update({ 'Checkout.BildURL': uploadedImage.imageURL });

    return res.json({ success: true, imageURL: uploadedImage.imageURL });
  } catch (error) {
    if (uploadedImageFile) {
      await uploadedImageFile.delete({ ignoreNotFound: true }).catch((cleanupError) => {
        console.error('Neues Shopbild konnte nach fehlgeschlagenem Update nicht entfernt werden:', cleanupError);
      });
    }
    console.error('Fehler beim Aktualisieren des Shopbilds:', error);
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Shopbild konnte nicht gespeichert werden.' });
  }
});

// GET /api/admin/lead-research/osm-massage-names?bundesland=Bayern&limit=1000
router.get('/lead-research/osm-massage-names', requireAdmin, async (req, res) => {
  try {
    const bundeslandRaw = (req.query.bundesland || '').toString().trim();
    const limitRaw = parseInt((req.query.limit || '1000').toString(), 10);

    if (!bundeslandRaw) {
      return res.status(400).json({ error: 'Query-Parameter "bundesland" ist erforderlich.' });
    }

    const names = await fetchMassageNamesFromOverpass(bundeslandRaw, Number.isNaN(limitRaw) ? 1000 : limitRaw);

    return res.json({
      success: true,
      source: 'openstreetmap-overpass',
      bundesland: bundeslandRaw,
      count: names.length,
      names,
    });
  } catch (error) {
    console.error('Fehler bei OSM-Recherche:', error);
    return res.status(500).json({ error: 'OSM-Recherche fehlgeschlagen.' });
  }
});

module.exports = router;
