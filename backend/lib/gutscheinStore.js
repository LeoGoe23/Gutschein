const { createHash, randomUUID } = require('node:crypto');
const { getFirebaseAdmin } = require('./firebaseAdmin');

function storeError(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

function documentId(value) {
  return createHash('sha256').update(value).digest('hex');
}

async function saveGutschein({ code, betrag, empfaengerEmail, stripeSessionId, paymentIntentId, linkData }) {
  if (typeof code !== 'string' || !code.trim() ||
      typeof empfaengerEmail !== 'string' || !empfaengerEmail.trim() ||
      !['number', 'string'].includes(typeof betrag) ||
      (typeof betrag === 'string' && !betrag.trim()) ||
      !Number.isFinite(Number(betrag))) {
    throw storeError('Code, Betrag und Empfaenger-E-Mail sind erforderlich.', 400);
  }

  const paymentIds = { stripeSessionId, paymentIntentId };
  for (const value of Object.values(paymentIds)) {
    if (value != null && (typeof value !== 'string' || !value.trim())) {
      throw storeError('Ungueltige Zahlungs-ID.', 400);
    }
  }

  const firestore = getFirebaseAdmin().firestore();
  const gutscheinRef = firestore.collection('gutscheinRegister').doc(documentId(code));
  if (linkData && (typeof linkData.downloadURL !== 'string' || !linkData.downloadURL || typeof linkData.slug !== 'string' || !linkData.slug)) {
    throw storeError('Ungueltige Gutschein-Download-Daten.', 400);
  }
  const linkRef = linkData ? firestore.collection('gutscheinLinks').doc(randomUUID()) : null;
  const paymentRefs = Object.entries(paymentIds)
    .filter(([, value]) => value != null)
    .map(([type, value]) => firestore.collection('gutscheinZahlungen').doc(documentId(`${type}:${value}`)));
  const gutschein = {
    code,
    betrag: Number(betrag),
    empfaengerEmail,
    erstelltAm: new Date(),
    eingeloest: false,
  };

  for (const [type, value] of Object.entries(paymentIds)) {
    if (value != null) gutschein[type] = value;
  }

  await firestore.runTransaction(async (transaction) => {
    const references = [gutscheinRef, ...paymentRefs, ...(linkRef ? [linkRef] : [])];
    const snapshots = await transaction.getAll(...references);
    if (snapshots[0].exists) {
      throw storeError('Gutschein-Code existiert bereits', 409);
    }
    if (snapshots.slice(1, 1 + paymentRefs.length).some((snapshot) => snapshot.exists)) {
      throw storeError('Fuer diese Zahlung wurde bereits ein Gutschein registriert.', 409);
    }
    if (linkRef && snapshots.at(-1).exists) {
      throw storeError('Der Gutschein-Link existiert bereits.', 409);
    }

    transaction.create(gutscheinRef, gutschein);
    for (const paymentRef of paymentRefs) {
      transaction.create(paymentRef, { gutscheinId: gutscheinRef.id, code });
    }
    if (linkRef) {
      transaction.create(linkRef, {
        gutscheinCode: code,
        downloadURL: linkData.downloadURL,
        betrag: Number(betrag),
        empfaengerEmail,
        unternehmensname: linkData.unternehmensname,
        slug: linkData.slug,
        createdAt: linkData.createdAt || new Date().toISOString(),
        clicks: 0,
        lastAccessed: null,
        ...(linkData.dienstleistung && { dienstleistung: linkData.dienstleistung }),
        ...(paymentIntentId && { paymentIntentId }),
      });
    }
  });

  return linkRef ? { gutscheinId: gutscheinRef.id, linkId: linkRef.id } : gutscheinRef.id;
}

module.exports = { saveGutschein };