const express    = require("express");
const router     = express.Router();
const { saveGutschein } = require("../lib/gutscheinStore");
const { fetchFirebaseImageAsDataUrl } = require('../lib/firebaseImageProxy');
const path       = require("path");
const fs         = require("fs");
const { getFirebaseAdmin } = require("../lib/firebaseAdmin");
const transporter = require('../lib/mailer');
const { requireAdmin, verifyAdminToken } = require('../lib/requireAdmin');
const { resolveCheckoutPurchase } = require('../lib/resolveCheckoutPurchase');
const { verifyPaymentIntent } = require('../lib/verifyPaymentIntent');
const { uploadVoucherPdf } = require('../lib/voucherPdfStorage');
const stripeRuntime = require('../lib/stripeRuntime');
const { getPaymentFulfillmentStatus } = require('../lib/fulfillPaidVoucher');
const voucherPdf = require('../lib/generateVoucherPdf');
const { redeemSoldVoucher } = require('../lib/redeemSoldVoucher');

router.post('/shop-preview-pdf', async (req, res) => {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: 'Anmeldung erforderlich.' });

  let admin;
  let decodedToken;
  try {
    admin = getFirebaseAdmin();
    decodedToken = await admin.auth().verifyIdToken(token);
  } catch {
    return res.status(401).json({ error: 'Ungültiges oder abgelaufenes Login.' });
  }

  const { shopId } = req.body || {};
  if (typeof shopId !== 'string' || !shopId || shopId.includes('/')) {
    return res.status(400).json({ error: 'Ein gültiger Shop ist erforderlich.' });
  }
  try {
    const firestore = admin.firestore();
    const requester = await firestore.collection('users').doc(decodedToken.uid).get();
    if (!requester.exists || (decodedToken.uid !== shopId && requester.data().isAdmin !== true)) {
      return res.status(403).json({ error: 'Shopzugriff nicht erlaubt.' });
    }
    const shop = decodedToken.uid === shopId
      ? requester
      : await firestore.collection('users').doc(shopId).get();
    if (!shop.exists) return res.status(404).json({ error: 'Shop nicht gefunden.' });
    const pdf = await voucherPdf.generateVoucherPdf({
      shopData: shop.data(),
      purchase: { amountInCents: 5000, voucherKind: 'custom', voucherTitle: '', voucherDescription: '' },
      voucherCode: 'TEST-VORSCHAU',
      requireDesign: true,
    });
    res.set('Cache-Control', 'no-store');
    res.set('Content-Disposition', 'attachment; filename="Testgutschein.pdf"');
    res.type('application/pdf');
    return res.send(pdf);
  } catch (error) {
    console.error('Testgutschein konnte nicht erstellt werden:', error);
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : 'Testgutschein konnte nicht erstellt werden.',
    });
  }
});

router.post('/admin-regenerate-pdf', requireAdmin, async (req, res) => {
  try {
    const { slug, voucherId } = req.body || {};
    if (typeof slug !== 'string' || !slug || slug.includes('/') || typeof voucherId !== 'string' || !voucherId || voucherId.includes('/')) {
      return res.status(400).json({ error: 'Shop und verkaufter Gutschein sind erforderlich.' });
    }
    const firestore = getFirebaseAdmin().firestore();
    const [shops, soldSnapshot] = await Promise.all([
      firestore.collection('users').where('slug', '==', slug).limit(1).get(),
      firestore.collection('shops').doc(slug).collection('verkaufte_gutscheine').doc(voucherId).get(),
    ]);
    if (!shops.docs[0]) return res.status(404).json({ error: 'Shop nicht gefunden.' });
    if (!soldSnapshot.exists) return res.status(404).json({ error: 'Verkaufter Gutschein nicht gefunden.' });
    const shopData = shops.docs[0].data();
    const sold = soldSnapshot.data();
    if (shopData.isDemo === true) return res.status(400).json({ error: 'Demo-Gutscheine können hier nicht neu generiert werden.' });
    if (typeof sold.gutscheinCode !== 'string' || !/^GS-[A-Z0-9-]+$/.test(sold.gutscheinCode)) {
      return res.status(422).json({ error: 'Der gespeicherte Gutschein-Code ist ungültig.' });
    }
    const amountInCents = Math.round(Number(sold.betrag) * 100);
    if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
      return res.status(422).json({ error: 'Der gespeicherte Gutscheinbetrag ist ungültig.' });
    }
    const payments = await firestore.collection('gutscheinZahlungen').where('voucherCode', '==', sold.gutscheinCode).limit(2).get();
    if (payments.docs.length > 1) return res.status(409).json({ error: 'Der Gutscheincode ist mehreren Zahlungen zugeordnet.' });
    const payment = payments.docs[0]?.data();
    if (payment && payment.slug !== slug) return res.status(409).json({ error: 'Die Gutscheinzahlung gehört zu einem anderen Shop.' });
    let serviceTitle = payment?.voucherKind === 'service' ? payment.voucherTitle : sold.dienstleistung;
    if (payment?.voucherKind === 'service' && !serviceTitle) {
      return res.status(422).json({ error: 'Die gespeicherte Dienstleistung fehlt.' });
    }
    if (!payment?.voucherKind && !serviceTitle) {
      const links = await firestore.collection('gutscheinLinks').where('gutscheinCode', '==', sold.gutscheinCode).limit(2).get();
      if (links.docs.length !== 1 || links.docs[0].data().slug !== slug) {
        return res.status(422).json({ error: 'Die Gutscheinart konnte aus den gespeicherten Daten nicht eindeutig ermittelt werden.' });
      }
      serviceTitle = links.docs[0].data().dienstleistung;
    }
    const purchase = {
      amountInCents,
      voucherKind: serviceTitle ? 'service' : 'custom',
      voucherTitle: serviceTitle || '',
      voucherDescription: payment?.voucherDescription || '',
    };
    const soldDate = sold.kaufdatum?.toDate ? sold.kaufdatum.toDate() : new Date(sold.kaufdatum);
    if (Number.isNaN(soldDate.getTime())) return res.status(422).json({ error: 'Das gespeicherte Verkaufsdatum ist ungültig.' });
    const pdf = await voucherPdf.generateVoucherPdf({ shopData, purchase, voucherCode: sold.gutscheinCode, issuedAt: soldDate, requireDesign: true });
    res.set('Cache-Control', 'no-store');
    res.type('application/pdf');
    return res.send(pdf);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Gutschein-PDF konnte nicht erstellt werden.' });
  }
});

router.post('/admin-pdf', requireAdmin, async (req, res) => {
  try {
    const { slug, amountInCents, purchaseType, voucherTitle, extraSlug, voucherCode } = req.body;
    if (typeof slug !== 'string' || !slug || typeof voucherCode !== 'string' || !/^GS-[A-Z0-9]{9}$|^TEST-VORSCHAU$/.test(voucherCode)) {
      return res.status(400).json({ error: 'Shop und Gutschein-Code sind erforderlich.' });
    }
    const snapshot = await getFirebaseAdmin().firestore().collection('users').where('slug', '==', slug).limit(1).get();
    const shopDocument = snapshot.docs[0];
    if (!shopDocument) return res.status(404).json({ error: 'Shop nicht gefunden.' });
    const shopData = shopDocument.data();
    const purchase = resolveCheckoutPurchase(shopData, { amountInCents, purchaseType, voucherTitle, extraSlug });
    const pdf = await voucherPdf.generateVoucherPdf({ shopData, purchase, voucherCode });
    res.set('Cache-Control', 'no-store');
    res.type('application/pdf');
    return res.send(pdf);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Gutschein-PDF konnte nicht erstellt werden.' });
  }
});

router.post("/", requireAdmin, async (req, res) => {
  const { code, betrag, empfaengerEmail } = req.body;

  // 1) Basic Input Validation
  if (!code || typeof betrag !== "number" || !empfaengerEmail) {
    return res.status(400).json({ error: "code, betrag und empfaengerEmail sind erforderlich" });
  }

  try {
    // 2) Speichern
    await saveGutschein({ code, betrag, empfaengerEmail });
    console.log("Gutschein gespeichert");

    // 3) Mail versenden
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: empfaengerEmail,
        subject: "Dein Gutschein",
        text: `Hallo! Dein Gutschein-Code lautet: ${code}. Wert: ${betrag} €`,
      });
      console.log("E-Mail versandt");
      return res.status(201).json({ message: "Gutschein erstellt & E-Mail gesendet" });
    } catch (mailErr) {
      console.error("Fehler beim Senden der E-Mail:", mailErr);
      return res.status(502).json({ error: "Gutschein gespeichert, aber E-Mail fehlgeschlagen" });
    }

  } catch (err) {
    console.error("Fehler im POST /api/gutscheine:", err);
    if (err.statusCode === 409) {
      return res.status(409).json({ error: "Gutschein-Code existiert bereits" });
    }
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

router.post('/image-to-base64', async (req, res) => {
  try {
    const result = await fetchFirebaseImageAsDataUrl(req.body?.imageUrl);
    return res.json(result);
  } catch (error) {
    return res.status(error.statusCode || 502).json({
      error: error.statusCode ? error.message : 'Bild konnte nicht aus Firebase Storage geladen werden.',
    });
  }
});

router.post('/shop-redemption', async (req, res) => {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length).trim()
    : '';
  if (!token) return res.status(401).json({ error: 'Anmeldung erforderlich.' });

  let admin;
  let decodedToken;
  try {
    admin = getFirebaseAdmin();
    decodedToken = await admin.auth().verifyIdToken(token);
  } catch {
    return res.status(401).json({ error: 'Ungültiges oder abgelaufenes Login.' });
  }

  const { shopSlug, voucherId, action, amountCents, redemptionId } = req.body || {};
  if (typeof shopSlug !== 'string' || !shopSlug || typeof voucherId !== 'string' || !voucherId) {
    return res.status(400).json({ error: 'Shop und Gutschein sind erforderlich.' });
  }

  try {
    const firestore = admin.firestore();
    const ownerSnapshot = await firestore.collection('users').doc(decodedToken.uid).get();
    if (!ownerSnapshot.exists) return res.status(403).json({ error: 'Shopzugriff nicht erlaubt.' });
    const owner = ownerSnapshot.data();
    if (owner.slug !== shopSlug || owner.isDemo === true) {
      return res.status(403).json({ error: 'Shopzugriff nicht erlaubt.' });
    }

    const voucher = await redeemSoldVoucher({
      firestore,
      shopSlug,
      voucherId,
      action,
      amountCents,
      redemptionId,
      actorUid: decodedToken.uid,
    });
    return res.json({ voucher });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : 'Gutschein konnte nicht eingelöst werden.',
    });
  }
});

router.get('/payment-status/:paymentIntentId', async (req, res) => {
  const paymentIntentId = req.params.paymentIntentId;
  if (!/^pi_[A-Za-z0-9]+$/.test(paymentIntentId)) {
    return res.status(400).json({ error: 'Ungültige Stripe-Zahlungs-ID.' });
  }
  try {
    return res.json(await getPaymentFulfillmentStatus(paymentIntentId));
  } catch (error) {
    console.error('Payment-Fulfillment-Status konnte nicht geladen werden:', error.message);
    return res.status(500).json({ error: 'Zahlungsstatus konnte nicht geladen werden.' });
  }
});

// Verbesserte Route für Gutschein-E-Mail mit PDF-Anhang und Stripe-Session-Absicherung
router.post("/send-gutschein", async (req, res) => {
  console.log("=== DEBUG: /send-gutschein Route aufgerufen ===");
  console.log("Timestamp:", new Date().toISOString());
  console.log("Request body keys:", Object.keys(req.body));
  
  const { empfaengerEmail, unternehmensname, pdfBuffer, gutscheinCode, betrag, dienstleistung, stripeSessionId, paymentIntentId, slug, purchaseType, voucherTitle, extraSlug } = req.body;

  console.log("=== EINGABE-PARAMETER ===");
  console.log("Empfänger E-Mail:", empfaengerEmail);
  console.log("Empfänger E-Mail Type:", typeof empfaengerEmail);
  console.log("Unternehmensname:", unternehmensname);
  console.log("Gutschein-Code:", gutscheinCode);
  console.log("Betrag:", betrag, "(Type:", typeof betrag, ")");
  console.log("PDF Buffer vorhanden:", !!pdfBuffer);
  console.log("PDF Buffer type:", typeof pdfBuffer);
  console.log("PDF Buffer length:", pdfBuffer ? pdfBuffer.length : 'undefined');
  console.log("Dienstleistung:", dienstleistung);
  console.log("Stripe-Session-ID:", stripeSessionId);

  // Erweiterte Validierung
  if (!empfaengerEmail || !unternehmensname || !pdfBuffer || !gutscheinCode) {
    console.log("=== VALIDIERUNG FEHLGESCHLAGEN ===");
    console.log("empfaengerEmail:", !!empfaengerEmail);
    console.log("unternehmensname:", !!unternehmensname);
    console.log("pdfBuffer:", !!pdfBuffer);
    console.log("gutscheinCode:", !!gutscheinCode);
    return res.status(400).json({ error: "Alle Felder sind erforderlich" });
  }

  // E-Mail-Format validieren
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(empfaengerEmail)) {
    console.log("=== UNGÜLTIGE E-MAIL-ADRESSE ===");
    return res.status(400).json({ error: "Ungültige E-Mail-Adresse" });
  }

  try {
    const isPaidPurchase = typeof paymentIntentId === 'string' && paymentIntentId.startsWith('pi_');
    let paidShopPurchase;

    if (isPaidPurchase) {
      if (!slug || !purchaseType || !voucherTitle || !Number.isFinite(Number(betrag))) {
        throw Object.assign(new Error('Zahlungs- und Gutscheindaten sind unvollständig.'), { statusCode: 400 });
      }

      const shopSnapshot = await getFirebaseAdmin().firestore()
        .collection('users')
        .where('slug', '==', slug)
        .limit(1)
        .get();
      const shopDocument = shopSnapshot.docs[0];
      if (!shopDocument) throw Object.assign(new Error('Shop nicht gefunden.'), { statusCode: 404 });

      paidShopPurchase = resolveCheckoutPurchase(shopDocument.data(), {
        amountInCents: Math.round(Number(betrag) * 100),
        purchaseType,
        voucherTitle,
        extraSlug,
      });

      if (paidShopPurchase.voucherKind === 'service' && dienstleistung?.shortDesc !== paidShopPurchase.voucherTitle) {
        throw Object.assign(new Error('Die Gutscheinleistung stimmt nicht mit dem bezahlten Angebot überein.'), { statusCode: 400 });
      }
      if (paidShopPurchase.voucherKind !== 'service' && dienstleistung) {
        throw Object.assign(new Error('Für diesen Gutschein ist keine Dienstleistung vorgesehen.'), { statusCode: 400 });
      }

      const stripe = stripeRuntime.createStripeClient();
      await verifyPaymentIntent({
        stripe,
        paymentIntentId,
        amountInCents: paidShopPurchase.amountInCents,
        slug,
        stripeAccountId: paidShopPurchase.stripeAccountId,
        purchaseType: paidShopPurchase.purchaseType,
        voucherKind: paidShopPurchase.voucherKind,
        voucherTitle: paidShopPurchase.voucherTitle,
        extraSlug: paidShopPurchase.extraSlug,
      });
    } else {
      await verifyAdminToken(req);
    }

    console.log("=== PDF BUFFER VERARBEITUNG ===");
    
    // PDF Buffer validieren und konvertieren
    let pdfData;
    try {
      pdfData = Buffer.from(pdfBuffer, 'base64');
      console.log("PDF Data Buffer erfolgreich erstellt, Größe:", pdfData.length);
      
      // Prüfen ob es wirklich ein PDF ist (einfache Signatur-Prüfung)
      const pdfSignature = pdfData.slice(0, 4).toString();
      console.log("PDF Signature:", pdfSignature);
      if (!pdfSignature.includes('%PDF')) {
        console.warn("⚠️ PDF Signatur nicht erkannt - könnte kein valides PDF sein");
      }
    } catch (bufferError) {
      console.error("=== FEHLER bei PDF Buffer Konvertierung ===");
      console.error(bufferError);
      return res.status(400).json({ error: "Ungültiger PDF Buffer" });
    }

    const uploadedVoucher = await uploadVoucherPdf(pdfData, gutscheinCode);
    let savedVoucher;
    try {
      savedVoucher = await saveGutschein({
        code: gutscheinCode,
        betrag,
        empfaengerEmail,
        ...(isPaidPurchase ? { paymentIntentId } : {}),
        linkData: {
          downloadURL: uploadedVoucher.downloadURL,
          unternehmensname,
          slug,
          dienstleistung: dienstleistung?.shortDesc,
        },
      });
    } catch (saveError) {
      await uploadedVoucher.delete().catch((cleanupError) => {
        console.error('Nicht gespeichertes Gutschein-PDF konnte nicht entfernt werden:', cleanupError);
      });
      throw saveError;
    }

    // E-Mail-Text basierend auf Gutschein-Typ
    const emailText = dienstleistung 
      ? `Hallo!\n\nVielen Dank für Ihren Einkauf bei ${unternehmensname}!\n\nIm Anhang finden Sie Ihren Gutschein für: ${dienstleistung.shortDesc}\n\nGutschein-Code: ${gutscheinCode}\n\nWir freuen uns auf Ihren Besuch!\n\nViele Grüße\nIhr Team von ${unternehmensname}`
      : `Hallo!\n\nVielen Dank für Ihren Einkauf bei ${unternehmensname}!\n\nIm Anhang finden Sie Ihren Wertgutschein über ${betrag}€.\n\nGutschein-Code: ${gutscheinCode}\n\nWir freuen uns auf Ihren Besuch!\n\nViele Grüße\nIhr Team von ${unternehmensname}`;

    console.log("=== E-MAIL KONFIGURATION ===");
    console.log("Von:", process.env.EMAIL_USER);
    console.log("An:", empfaengerEmail);
    console.log("Betreff: Ihr Gutschein von", unternehmensname);
    console.log("Anhang Dateiname:", `Gutschein_${unternehmensname}_${gutscheinCode}.pdf`);
    console.log("Anhang Größe:", pdfData.length, "bytes");

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: empfaengerEmail,
      subject: `Ihr Gutschein von ${unternehmensname}`,
      text: `${emailText}\n\nGutschein herunterladen: ${uploadedVoucher.downloadURL}`,
      html: `
        <h2>Vielen Dank für Ihren Einkauf!</h2>
        <p>Hallo!</p>
        <p>Vielen Dank für Ihren Einkauf bei <strong>${unternehmensname}</strong>!</p>
        <p>Im Anhang finden Sie Ihren ${dienstleistung ? `Gutschein für: <strong>${dienstleistung.shortDesc}</strong>` : `Wertgutschein über <strong>${betrag}€</strong>`}.</p>
        <p><strong>Gutschein-Code:</strong> ${gutscheinCode}</p>
        <p><a href="${uploadedVoucher.downloadURL}">Gutschein herunterladen</a></p>
        <p>Wir freuen uns auf Ihren Besuch!</p>
        <p>Viele Grüße<br>Ihr Team von ${unternehmensname}</p>
      `,
      attachments: [{
        filename: `Gutschein_${unternehmensname}_${gutscheinCode}.pdf`,
        content: pdfData,
        contentType: 'application/pdf'
      }]
    };

    console.log("=== E-MAIL WIRD VERSENDET ===");
    console.log("Transporter ready:", transporter ? "✓" : "✗");
    
    const info = await transporter.sendMail(mailOptions);
    
    console.log("=== E-MAIL ERFOLGREICH VERSANDT ===");
    console.log("Message ID:", info.messageId);
    console.log("Response:", info.response);
    console.log("Envelope:", info.envelope);

    try {
      if (!slug) {
        console.warn("Betreiber-Benachrichtigung übersprungen: Slug fehlt");
      } else {
        const userSnap = await getFirebaseAdmin().firestore().collection('users').where('slug', '==', slug).limit(1).get();
        const betreiberEmail = userSnap.docs[0]?.data().email;
        if (betreiberEmail) {
          const betreiberInfo = await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: betreiberEmail,
            subject: "🎉 Herzlichen Glückwunsch! Sie haben einen Gutschein verkauft",
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #4caf50;">🎉 Herzlichen Glückwunsch!</h2>
                <p>Sie haben soeben einen Gutschein verkauft!</p>
                <div style="background: #f5f5f5; padding: 15px; border-radius: 5px; margin: 20px 0;">
                  <p><strong>Gutschein-Code:</strong> ${gutscheinCode}</p>
                  <p><strong>Betrag:</strong> ${betrag} €</p>
                  <p><strong>Empfänger:</strong> ${empfaengerEmail}</p>
                </div>
                <p>Viele Grüße,<br>Ihr Gutschein-System</p>
              </div>
            `
          });
          console.log("Betreiber-Benachrichtigung versandt an:", betreiberEmail, betreiberInfo.messageId);
        } else {
          console.warn("Betreiber-Benachrichtigung übersprungen: Keine Shop-E-Mail für Slug", slug);
        }
      }
    } catch (betreiberErr) {
      console.error("Fehler beim Senden der Betreiber-Benachrichtigung:", betreiberErr);
    }
    
    res.status(200).json({ 
      message: "Gutschein-E-Mail erfolgreich versandt",
      messageId: info.messageId,
      linkId: savedVoucher.linkId,
      downloadURL: uploadedVoucher.downloadURL,
    });

  } catch (err) {
    console.error("=== DETAILLIERTER FEHLER beim Senden der E-Mail ===");
    console.error("Error name:", err.name);
    console.error("Error message:", err.message);
    console.error("Error code:", err.code);
    console.error("Error command:", err.command);
    console.error("Error response:", err.response);
    console.error("Error responseCode:", err.responseCode);
    console.error("Full error object:", err);
    
    res.status(err.statusCode || 500).json({
      error: err.statusCode ? err.message : "Fehler beim Senden der E-Mail",
      details: err.message,
      code: err.code,
      smtpResponse: err.response,
      smtpResponseCode: err.responseCode,
      smtpCommand: err.command,
    });
  }
});

// NEUE TEST-ROUTE: Einfache E-Mail ohne PDF
router.post("/send-simple-gutschein", requireAdmin, async (req, res) => {
  console.log("=== DEBUG: /send-simple-gutschein Route aufgerufen ===");
  console.log("Timestamp:", new Date().toISOString());
  
  const { empfaengerEmail, unternehmensname, gutscheinCode, betrag, dienstleistung } = req.body;

  console.log("=== EINGABE-PARAMETER (ohne PDF) ===");
  console.log("Empfänger E-Mail:", empfaengerEmail);
  console.log("Unternehmensname:", unternehmensname);
  console.log("Gutschein-Code:", gutscheinCode);
  console.log("Betrag:", betrag);
  console.log("Dienstleistung:", dienstleistung);

  // Validierung
  if (!empfaengerEmail || !unternehmensname || !gutscheinCode) {
    console.log("=== VALIDIERUNG FEHLGESCHLAGEN ===");
    return res.status(400).json({ error: "E-Mail, Unternehmensname und Gutschein-Code sind erforderlich" });
  }

  // E-Mail-Format validieren
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(empfaengerEmail)) {
    console.log("=== UNGÜLTIGE E-MAIL-ADRESSE ===");
    return res.status(400).json({ error: "Ungültige E-Mail-Adresse" });
  }

  try {
    // E-Mail-Text erstellen
    const emailText = dienstleistung 
      ? `Hallo!\n\nVielen Dank für Ihren Einkauf bei ${unternehmensname}!\n\nIhr Gutschein für: ${dienstleistung.shortDesc}\n\nGutschein-Code: ${gutscheinCode}\n\nWir freuen uns auf Ihren Besuch!\n\nViele Grüße\nIhr Team von ${unternehmensname}`
      : `Hallo!\n\nVielen Dank für Ihren Einkauf bei ${unternehmensname}!\n\nIhr Wertgutschein über ${betrag}€\n\nGutschein-Code: ${gutscheinCode}\n\nWir freuen uns auf Ihren Besuch!\n\nViele Grüße\nIhr Team von ${unternehmensname}`;

    console.log("=== E-MAIL WIRD VERSENDET (ohne PDF) ===");
    
    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: empfaengerEmail,
      subject: `Ihr Gutschein von ${unternehmensname}`,
      text: emailText,
      html: `
        <h2>Vielen Dank für Ihren Einkauf!</h2>
        <p>Hallo!</p>
        <p>Vielen Dank für Ihren Einkauf bei <strong>${unternehmensname}</strong>!</p>
        <p>${dienstleistung ? `Ihr Gutschein für: <strong>${dienstleistung.shortDesc}</strong>` : `Ihr Wertgutschein über <strong>${betrag}€</strong>`}</p>
        <p><strong>Gutschein-Code:</strong> ${gutscheinCode}</p>
        <p>Wir freuen uns auf Ihren Besuch!</p>
        <p>Viele Grüße<br>Ihr Team von ${unternehmensname}</p>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    
    console.log("=== E-MAIL ERFOLGREICH VERSANDT (ohne PDF) ===");
    console.log("Message ID:", info.messageId);
    console.log("Response:", info.response);
    
    res.status(200).json({ 
      message: "Gutschein-E-Mail erfolgreich versandt (ohne PDF)",
      messageId: info.messageId 
    });

  } catch (err) {
    console.error("=== DETAILLIERTER FEHLER beim Senden der E-Mail ===");
    console.error("Error name:", err.name);
    console.error("Error message:", err.message);
    console.error("Error code:", err.code);
    console.error("Error response:", err.response);
    console.error("Full error object:", err);
    
    res.status(500).json({ 
      error: "Fehler beim Senden der E-Mail",
      details: err.message,
      code: err.code,
      smtpResponse: err.response,
      smtpResponseCode: err.responseCode,
      smtpCommand: err.command,
    });
  }
});

module.exports = router;