const { createHash, randomUUID } = require('node:crypto');
const { getFirebaseAdmin } = require('./firebaseAdmin');
const { createStripeClient } = require('./stripeRuntime');
const { resolveCheckoutPurchase } = require('./resolveCheckoutPurchase');
const { resolveCheckoutDiscount } = require('./resolveCheckoutDiscount');
const { resolveCartCheckout } = require('./cartCheckout');
const { verifyPaymentIntent } = require('./verifyPaymentIntent');
const { generateVoucherPdf } = require('./generateVoucherPdf');
const { uploadVoucherPdf } = require('./voucherPdfStorage');
const transporter = require('./mailer');

const PROCESSING_LEASE_MS = 2 * 60 * 1000;

function documentId(value) {
  return createHash('sha256').update(value).digest('hex');
}

function fulfillmentError(message, statusCode = 500) {
  return Object.assign(new Error(message), { statusCode });
}

function leaseTime(value) {
  if (value && typeof value.toDate === 'function') return value.toDate().getTime();
  const milliseconds = new Date(value || 0).getTime();
  return Number.isFinite(milliseconds) ? milliseconds : 0;
}

async function claimPayment(firestore, lineKey, paymentIntentId, purchase, shop, shopId, recipientEmail) {
  const paymentRef = firestore.collection('gutscheinZahlungen').doc(documentId(`paymentIntentId:${lineKey}`));
  const claimToken = randomUUID();
  let reservation;
  let alreadySent = false;
  let busy = false;

  await firestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(paymentRef);
    if (snapshot.exists) {
      const saved = snapshot.data();
      if (saved.emailSent || saved.status === 'sent' || (!saved.status && saved.gutscheinId)) {
        reservation = saved;
        alreadySent = true;
        return;
      }
      if (saved.status === 'processing' && leaseTime(saved.leaseUntil) > Date.now()) {
        reservation = saved;
        busy = true;
        return;
      }
      reservation = { ...saved, status: 'processing', claimToken, leaseUntil: new Date(Date.now() + PROCESSING_LEASE_MS) };
      transaction.update(paymentRef, {
        status: reservation.status,
        claimToken,
        leaseUntil: reservation.leaseUntil,
      });
      return;
    }

    const voucherCode = `GS-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
    const objectPath = `gutscheine/${voucherCode}_${documentId(lineKey).slice(0, 16)}.pdf`;
    const downloadToken = randomUUID();
    const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
    if (!bucketName) throw fulfillmentError('Firebase Storage ist auf dem Server nicht konfiguriert.');
    const now = new Date();

    reservation = {
      paymentIntentId,
      lineKey,
      status: 'processing',
      claimToken,
      leaseUntil: new Date(Date.now() + PROCESSING_LEASE_MS),
      emailSent: false,
      voucherCode,
      linkId: randomUUID(),
      storageObjectPath: objectPath,
      downloadToken,
      downloadURL: `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(objectPath)}?alt=media&token=${downloadToken}`,
      amount: purchase.amountInCents / 100,
      paidAmount: (purchase.paymentAmountInCents ?? purchase.amountInCents) / 100,
      discountAmount: (purchase.discountAmountInCents || 0) / 100,
      ...(purchase.discountCode && { discountCode: purchase.discountCode }),
      empfaengerEmail: recipientEmail,
      shopId,
      slug: shop.slug,
      unternehmensname: shop.Checkout?.Unternehmensname || shop.Unternehmensdaten?.Unternehmensname || 'Gutscheinery',
      website: shop.Unternehmensdaten?.Website || '',
      bildURL: shop.Checkout?.BildURL || '',
      gutscheinURL: shop.Checkout?.GutscheinDesignURL || '',
      ...(shop.Checkout?.DesignConfig && { designConfig: shop.Checkout.DesignConfig }),
      provision: purchase.provision,
      purchaseType: purchase.purchaseType,
      voucherKind: purchase.voucherKind,
      voucherTitle: purchase.voucherTitle,
      voucherDescription: purchase.voucherDescription,
      createdAt: now.toISOString(),
      month: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`,
      day: `${now.getUTCFullYear()}-${String(now.getUTCDate()).padStart(2, '0')}`,
    };
    transaction.create(paymentRef, reservation);
  });

  return { paymentRef, reservation, alreadySent, busy };
}

async function recordVoucherAndSales(firestore, paymentRef, reservation) {
  const increment = getFirebaseAdmin().firestore.FieldValue.increment;
  const amount = reservation.amount;
  const paidAmount = reservation.paidAmount ?? amount;
  const voucherRef = firestore.collection('gutscheinRegister').doc(documentId(reservation.voucherCode));
  const linkRef = firestore.collection('gutscheinLinks').doc(reservation.linkId);
  const saleRef = firestore.collection('shops').doc(reservation.slug)
    .collection('verkaufte_gutscheine').doc(documentId(reservation.lineKey ?? reservation.paymentIntentId));
  const shopRef = firestore.collection('users').doc(reservation.shopId);
  const globalRef = firestore.collection('admin_stats').doc('globalAdmin');
  const monthRef = globalRef.collection('Details').doc(reservation.month);
  const dayRef = monthRef.collection('Tage').doc(reservation.day);
  const service = reservation.voucherKind === 'service' ? reservation.voucherTitle : undefined;

  return firestore.runTransaction(async (transaction) => {
    const refs = [paymentRef, voucherRef, linkRef, saleRef, shopRef, globalRef, monthRef, dayRef];
    const [paymentSnap, voucherSnap, linkSnap, saleSnap, shopSnap, globalSnap] = await transaction.getAll(...refs);
    const payment = paymentSnap.data();
    if (payment?.status === 'sent' || payment?.emailSent) return { alreadySent: true };
    if (payment?.claimToken !== reservation.claimToken) throw fulfillmentError('Zahlung wird bereits verarbeitet.', 503);
    if (!shopSnap.exists) throw fulfillmentError('Shop nicht gefunden.', 404);

    if (!voucherSnap.exists) {
      transaction.create(voucherRef, {
        code: reservation.voucherCode,
        betrag: amount,
        empfaengerEmail: reservation.empfaengerEmail,
        erstelltAm: new Date(reservation.createdAt),
        eingeloest: false,
        paymentIntentId: reservation.paymentIntentId,
        emailSent: false,
      });
    }
    if (!linkSnap.exists) {
      transaction.create(linkRef, {
        gutscheinCode: reservation.voucherCode,
        downloadURL: reservation.downloadURL,
        betrag: amount,
        empfaengerEmail: reservation.empfaengerEmail,
        unternehmensname: reservation.unternehmensname,
        slug: reservation.slug,
        createdAt: reservation.createdAt,
        clicks: 0,
        lastAccessed: null,
        paymentIntentId: reservation.paymentIntentId,
        ...(reservation.voucherKind === 'service' && { dienstleistung: reservation.voucherTitle }),
      });
    }
    if (!saleSnap.exists) {
      transaction.create(saleRef, {
        gutscheinCode: reservation.voucherCode,
        betrag: amount,
        bezahlt: paidAmount,
        ...(reservation.discountCode && { rabattcode: reservation.discountCode, rabatt: reservation.discountAmount }),
        kaufdatum: reservation.createdAt,
        empfaengerEmail: reservation.empfaengerEmail,
        provision: reservation.provision,
        eingeloest: false,
        eingeloesetAm: null,
        paymentIntentId: reservation.paymentIntentId,
        ...(service && { dienstleistung: service }),
      });
      transaction.update(shopRef, {
        'Einnahmen.gesamtUmsatz': increment(paidAmount),
        'Einnahmen.anzahlVerkäufe': increment(1),
        [`Einnahmen.monatlich.${reservation.month}.gesamtUmsatz`]: increment(paidAmount),
        [`Einnahmen.monatlich.${reservation.month}.anzahlVerkäufe`]: increment(1),
      });

      const lastVoucher = {
        gutscheinCode: reservation.voucherCode,
        betrag: amount,
        kaufdatum: reservation.createdAt,
        empfaengerEmail: reservation.empfaengerEmail,
        ...(service && { dienstleistung: service }),
      };
      const previous = globalSnap.exists ? globalSnap.data().letzteDreiGutscheine || [] : [];
      transaction.set(globalRef, {
        gesamtUmsatz: increment(paidAmount),
        gesamtGutscheine: increment(1),
        letzteDreiGutscheine: [lastVoucher, ...previous].slice(0, 3),
      }, { merge: true });
      transaction.set(monthRef, { monatsUmsatz: increment(paidAmount), monatsGutscheine: increment(1) }, { merge: true });
      transaction.set(dayRef, { tagesUmsatz: increment(paidAmount), tagesGutscheine: increment(1) }, { merge: true });
    }

    transaction.update(paymentRef, { status: 'pending_email', linkId: reservation.linkId, downloadURL: reservation.downloadURL });
    return { alreadySent: false };
  });
}

async function updatePaymentStatus(firestore, paymentRef, voucherCode, claimToken, status, error) {
  const voucherRef = firestore.collection('gutscheinRegister').doc(documentId(voucherCode));
  await firestore.runTransaction(async (transaction) => {
    const paymentSnap = await transaction.get(paymentRef);
    if (!paymentSnap.exists || paymentSnap.data().claimToken !== claimToken) return;
    transaction.update(paymentRef, {
      status,
      emailSent: status === 'sent',
      leaseUntil: new Date(0),
      ...(status === 'sent' ? { emailSentAt: new Date() } : { lastError: String(error?.message || error).slice(0, 500) }),
    });
    if (status === 'sent') transaction.update(voucherRef, { emailSent: true, emailSentAt: new Date() });
  });
}

async function fulfillPaidVoucher(paymentIntentId, eventAccountId = '', expectedSlug = '') {
  const admin = getFirebaseAdmin();
  const firestore = admin.firestore();
  const stripe = createStripeClient();
  const eventOptions = eventAccountId ? { stripeAccount: eventAccountId } : undefined;
  const eventIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {}, eventOptions);
  const metadata = eventIntent.metadata || {};
  if (!metadata.slug) throw fulfillmentError('Shop-Slug fehlt in den Stripe-Metadaten.', 400);
  if (expectedSlug && metadata.slug !== expectedSlug) {
    throw fulfillmentError('Die Zahlung gehört nicht zu diesem Shop.', 400);
  }

  const shopSnapshot = await firestore.collection('users').where('slug', '==', metadata.slug).limit(1).get();
  const shopDocument = shopSnapshot.docs[0];
  if (!shopDocument) throw fulfillmentError('Shop nicht gefunden.', 404);
  const shopData = shopDocument.data();
  if (shopData.isDemo === true) return { status: 'ignored', reason: 'demo_shop' };
  if (metadata.purchaseType === 'cart') {
    return fulfillPaidCart({
      firestore, stripe, paymentIntentId, eventAccountId, eventIntent, shopData, shopDocumentId: shopDocument.id, metadata,
    });
  }

  const purchase = resolveCheckoutPurchase(shopData, {
    amountInCents: metadata.voucherAmountInCents === undefined
      ? eventIntent.amount
      : Number(metadata.voucherAmountInCents),
    purchaseType: metadata.purchaseType,
    voucherTitle: metadata.voucherTitle,
    extraSlug: metadata.extraSlug || '',
  });
  const voucherAmountInCents = purchase.amountInCents;
  const discount = resolveCheckoutDiscount({
    code: metadata.discountCode || '',
    slug: metadata.slug,
    purchaseType: purchase.purchaseType,
    amountInCents: voucherAmountInCents,
    now: eventIntent.created ? new Date(eventIntent.created * 1000) : new Date(0),
  });
  if (eventIntent.amount !== discount.paymentAmountInCents
    || (metadata.voucherAmountInCents !== undefined && metadata.voucherAmountInCents !== String(voucherAmountInCents))
    || (metadata.discountAmountInCents !== undefined && metadata.discountAmountInCents !== String(discount.discountAmountInCents))) {
    throw fulfillmentError('Gutscheinwert, Rabatt oder Zahlbetrag stimmen nicht überein.', 400);
  }
  purchase.paymentAmountInCents = discount.paymentAmountInCents;
  purchase.discountAmountInCents = discount.discountAmountInCents;
  purchase.discountCode = discount.code;
  if (eventAccountId && eventAccountId !== purchase.stripeAccountId) {
    throw fulfillmentError('Stripe-Connect-Konto stimmt nicht mit dem Shop überein.', 400);
  }

  const paymentIntent = await verifyPaymentIntent({
    stripe,
    paymentIntentId,
    amountInCents: purchase.paymentAmountInCents,
    slug: metadata.slug,
    stripeAccountId: purchase.stripeAccountId,
    purchaseType: purchase.purchaseType,
    voucherKind: purchase.voucherKind,
    voucherTitle: purchase.voucherTitle,
    extraSlug: purchase.extraSlug,
    ...(metadata.voucherAmountInCents !== undefined && {
      voucherAmountInCents,
      discountCode: discount.code,
      discountAmountInCents: discount.discountAmountInCents,
    }),
  });
  const recipientEmail = paymentIntent.receipt_email;
  if (!recipientEmail) throw fulfillmentError('Stripe-PaymentIntent enthält keine Empfängeradresse.', 400);
  return fulfillVoucherLine({
    firestore,
    shopData,
    shopDocumentId: shopDocument.id,
    purchase,
    paymentIntentId,
    lineKey: paymentIntentId,
    recipientEmail,
  });
}

async function fulfillVoucherLine({ firestore, shopData, shopDocumentId, purchase, paymentIntentId, lineKey, recipientEmail }) {
  const { paymentRef, reservation, alreadySent, busy } = await claimPayment(
    firestore, lineKey, paymentIntentId, purchase, shopData, shopDocumentId, recipientEmail
  );
  if (alreadySent) return { status: 'sent', voucherCode: reservation.voucherCode, downloadURL: reservation.downloadURL };
  if (busy) throw fulfillmentError('Diese Zahlung wird bereits verarbeitet.', 503);

  try {
    const pdf = await generateVoucherPdf({
      shopData,
      purchase,
      voucherCode: reservation.voucherCode,
      issuedAt: new Date(reservation.createdAt),
    });
    await uploadVoucherPdf(pdf, reservation.voucherCode, {
      objectPath: reservation.storageObjectPath,
      downloadToken: reservation.downloadToken,
    });
    const records = await recordVoucherAndSales(firestore, paymentRef, reservation);
    if (records.alreadySent) return { status: 'sent', voucherCode: reservation.voucherCode, downloadURL: reservation.downloadURL };

    const voucherDescription = reservation.voucherKind === 'service'
      ? `Ihr Gutschein für: ${reservation.voucherTitle}`
      : `Ihr Wertgutschein über ${reservation.amount} €`;
    const description = reservation.discountCode
      ? `${voucherDescription}\nRabattcode ${reservation.discountCode}: ${reservation.discountAmount.toFixed(2)} € Rabatt\nBezahlt: ${reservation.paidAmount.toFixed(2)} €`
      : voucherDescription;
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: recipientEmail,
      subject: `Ihr Gutschein von ${reservation.unternehmensname}`,
      text: `Hallo!\n\nVielen Dank für Ihren Einkauf bei ${reservation.unternehmensname}!\n\n${description}\n\nGutschein-Code: ${reservation.voucherCode}\n\nGutschein herunterladen: ${reservation.downloadURL}\n\nViele Grüße\nIhr Team von ${reservation.unternehmensname}`,
      html: `<h2>Vielen Dank für Ihren Einkauf!</h2><p>Ihr Gutschein von <strong>${reservation.unternehmensname}</strong> ist erstellt.</p><p>${description}</p><p><strong>Gutschein-Code:</strong> ${reservation.voucherCode}</p><p><a href="${reservation.downloadURL}">Gutschein herunterladen</a></p>`,
      attachments: [{ filename: `Gutschein_${reservation.unternehmensname}_${reservation.voucherCode}.pdf`, content: pdf, contentType: 'application/pdf' }],
    });
    await updatePaymentStatus(firestore, paymentRef, reservation.voucherCode, reservation.claimToken, 'sent');

    try {
      if (shopData.email) {
        await transporter.sendMail({
          from: process.env.EMAIL_USER,
          to: shopData.email,
          subject: '🎉 Herzlichen Glückwunsch! Sie haben soeben einen Gutschein verkauft',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
              <h2 style="color: #4caf50;">🎉 Herzlichen Glückwunsch!</h2>
              <p>Sie haben soeben einen Gutschein verkauft!</p>
              <div style="background: #f5f5f5; padding: 15px; border-radius: 5px; margin: 20px 0;">
                <p><strong>Gutschein-Code:</strong> ${reservation.voucherCode}</p>
                <p><strong>Gutscheinwert:</strong> ${reservation.amount} €</p>
                <p><strong>Bezahlt:</strong> ${reservation.paidAmount} €</p>
                <p><strong>Empfänger:</strong> ${recipientEmail}</p>
              </div>
              <p>Viele Grüße,<br>Ihr Gutschein-System</p>
            </div>
          `,
        });
      }
    } catch (error) {
      console.error('Betreiber-Benachrichtigung fehlgeschlagen:', error.message);
    }

    return { status: 'sent', voucherCode: reservation.voucherCode, downloadURL: reservation.downloadURL };
  } catch (error) {
    await updatePaymentStatus(firestore, paymentRef, reservation.voucherCode, reservation.claimToken, 'pending_email', error);
    throw error;
  }
}

async function fulfillPaidCart({
  firestore, stripe, paymentIntentId, eventAccountId, eventIntent, shopData, shopDocumentId, metadata,
}) {
  const cartSnapshot = await firestore.collection('gutscheinWarenkoerbe').doc(paymentIntentId).get();
  if (!cartSnapshot.exists) throw fulfillmentError('Warenkorb nicht gefunden.', 404);
  const cart = cartSnapshot.data();
  if (cart.slug !== metadata.slug) throw fulfillmentError('Der Warenkorb gehört nicht zu diesem Shop.', 400);

  // Positionen, Preise und Rabatt werden aus dem Shop neu berechnet. Die gespeicherte Liste dient nur als Eingabe,
  // damit Gutscheinwerte nicht allein aus Firestore-Daten übernommen werden.
  let expected;
  try {
    expected = resolveCartCheckout(shopData, {
      items: (cart.items || []).map(({ amountInCents, purchaseType, voucherTitle, extraSlug }) => ({
        amountInCents, purchaseType, voucherTitle, extraSlug,
      })),
      discountCode: metadata.discountCode || '',
      slug: metadata.slug,
      now: eventIntent.created ? new Date(eventIntent.created * 1000) : new Date(0),
    });
  } catch (error) {
    throw fulfillmentError(error.message, error.statusCode || 400);
  }
  if (eventAccountId && eventAccountId !== (expected.stripeAccountId || '')) {
    throw fulfillmentError('Stripe-Connect-Konto stimmt nicht mit dem Shop überein.', 400);
  }
  if (metadata.voucherAmountInCents !== String(expected.totalInCents)
    || (metadata.discountAmountInCents || '') !== String(expected.discountAmountInCents)
    || (metadata.discountCode || '') !== expected.discountCode
    || cart.totalInCents !== expected.totalInCents
    || cart.paymentAmountInCents !== expected.paymentAmountInCents
    || eventIntent.amount !== expected.paymentAmountInCents) {
    throw fulfillmentError('Warenkorbwert oder Rabatt stimmen nicht überein.', 400);
  }

  const paymentIntent = await verifyPaymentIntent({
    stripe,
    paymentIntentId,
    amountInCents: expected.paymentAmountInCents,
    slug: metadata.slug,
    stripeAccountId: expected.stripeAccountId,
    purchaseType: 'cart',
    voucherKind: 'cart',
    voucherTitle: 'Warenkorb',
    extraSlug: '',
  });
  const recipientEmail = paymentIntent.receipt_email;
  if (!recipientEmail) throw fulfillmentError('Stripe-PaymentIntent enthält keine Empfängeradresse.', 400);

  // Jede Position läuft einzeln durch die Pipeline und wird eigens gespeichert.
  // Bei einem Fehler wird beim nächsten Webhook-Versuch dort fortgesetzt, wo abgebrochen wurde.
  for (const item of expected.lines) {
    await fulfillVoucherLine({
      firestore,
      shopData,
      shopDocumentId,
      purchase: item,
      paymentIntentId,
      lineKey: `${paymentIntentId}#${item.index}`,
      recipientEmail,
    });
  }
  return getPaymentFulfillmentStatus(paymentIntentId);
}

async function getCartFulfillmentStatus(firestore, paymentIntentId, cart) {
  const vouchers = [];
  for (const item of cart.items) {
    const snapshot = await firestore.collection('gutscheinZahlungen')
      .doc(documentId(`paymentIntentId:${paymentIntentId}#${item.index}`)).get();
    const data = snapshot.exists ? snapshot.data() : null;
    if (data?.status !== 'sent') return { status: 'pending' };
    vouchers.push({
      voucherCode: data.voucherCode,
      downloadURL: data.downloadURL,
      linkId: data.linkId,
      amount: data.amount,
      voucherTitle: data.voucherTitle,
      voucherKind: data.voucherKind,
    });
  }
  return { status: 'sent', vouchers };
}

async function getPaymentFulfillmentStatus(paymentIntentId) {
  const firestore = getFirebaseAdmin().firestore();
  const cartSnapshot = await firestore.collection('gutscheinWarenkoerbe').doc(paymentIntentId).get();
  if (cartSnapshot.exists) return getCartFulfillmentStatus(firestore, paymentIntentId, cartSnapshot.data());
  const ref = firestore.collection('gutscheinZahlungen').doc(documentId(`paymentIntentId:${paymentIntentId}`));
  const snapshot = await ref.get();
  if (!snapshot.exists) return { status: 'pending' };
  const data = snapshot.data();
  if (!data.status && data.gutscheinId) return { status: 'sent', voucherCode: data.code };
  return {
    status: data.status || 'pending',
    ...(data.status === 'sent' && {
      voucherCode: data.voucherCode,
      downloadURL: data.downloadURL,
      linkId: data.linkId,
      amount: data.amount,
      voucherTitle: data.voucherTitle,
      voucherKind: data.voucherKind,
    }),
  };
}

module.exports = { fulfillPaidVoucher, getPaymentFulfillmentStatus };