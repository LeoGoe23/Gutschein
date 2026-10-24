function redemptionError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function getRemainingCents(voucher) {
  const amountCents = Math.max(0, Math.round(Number(voucher.betrag || 0) * 100));
  if (voucher.eingeloest) return 0;
  if (voucher.restbetrag === undefined || voucher.restbetrag === null) return amountCents;
  return Math.max(0, Math.min(amountCents, Math.round(Number(voucher.restbetrag) * 100)));
}

function getLastActiveRedemptionIndex(history) {
  const undone = new Set(history
    .filter(entry => entry.typ === 'storno' && Number.isInteger(entry.reversesIndex))
    .map(entry => entry.reversesIndex));
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.typ === 'einloesung' && !undone.has(index)) return index;
  }
  return -1;
}

async function redeemSoldVoucher({ firestore, shopSlug, voucherId, action, amountCents, redemptionId, actorUid }) {
  if (!['partial', 'full', 'undo'].includes(action)) throw redemptionError('Ungültige Einlöseaktion.');
  if (typeof redemptionId !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(redemptionId)) {
    throw redemptionError('Ungültige Vorgangs-ID.');
  }
  if (typeof voucherId !== 'string' || !voucherId || voucherId.includes('/')) {
    throw redemptionError('Ungültiger Gutschein.');
  }

  const saleRef = firestore.collection('shops').doc(shopSlug).collection('verkaufte_gutscheine').doc(voucherId);
  const initialSnapshot = await saleRef.get();
  if (!initialSnapshot.exists) throw redemptionError('Gutschein nicht gefunden.', 404);
  const initialSale = initialSnapshot.data();

  let isService = Boolean(initialSale.dienstleistung);
  if (!isService && initialSale.gutscheinCode) {
    const linkSnapshot = await firestore.collection('gutscheinLinks')
      .where('gutscheinCode', '==', initialSale.gutscheinCode)
      .limit(1)
      .get();
    isService = Boolean(linkSnapshot.docs[0]?.data()?.dienstleistung);
  }
  if (isService && action === 'partial') {
    throw redemptionError('Dienstleistungsgutscheine können nur vollständig eingelöst werden.', 409);
  }
  if (action === 'partial' && (!Number.isSafeInteger(amountCents) || amountCents <= 0)) {
    throw redemptionError('Der Einlösungsbetrag muss größer als 0 sein.');
  }

  const operationRef = saleRef.collection('einloesungsvorgaenge').doc(redemptionId);
  return firestore.runTransaction(async (transaction) => {
    const [saleSnapshot, operationSnapshot] = await transaction.getAll(saleRef, operationRef);
    if (!saleSnapshot.exists) throw redemptionError('Gutschein nicht gefunden.', 404);
    if (operationSnapshot.exists) return saleSnapshot.data();

    const current = saleSnapshot.data();
    const totalCents = Math.max(0, Math.round(Number(current.betrag || 0) * 100));
    const oldRemainingCents = getRemainingCents(current);
    const history = Array.isArray(current.einloesungen) ? [...current.einloesungen] : [];
    const now = new Date().toISOString();
    let redeemedCents;
    let newRemainingCents;
    let entry;

    if (action === 'partial') {
      if (current.eingeloest) throw redemptionError('Dieser Gutschein ist bereits vollständig eingelöst.', 409);
      if (amountCents > oldRemainingCents) throw redemptionError('Der Einlösungsbetrag übersteigt das Restguthaben.', 409);
      redeemedCents = amountCents;
      newRemainingCents = oldRemainingCents - redeemedCents;
      entry = { id: redemptionId, typ: 'einloesung', betrag: redeemedCents / 100, datum: now, actorUid };
    } else if (action === 'full') {
      if (current.eingeloest || oldRemainingCents <= 0) throw redemptionError('Dieser Gutschein ist bereits vollständig eingelöst.', 409);
      redeemedCents = oldRemainingCents;
      newRemainingCents = 0;
      entry = { id: redemptionId, typ: 'einloesung', betrag: redeemedCents / 100, datum: now, actorUid };
    } else {
      const lastIndex = getLastActiveRedemptionIndex(history);
      redeemedCents = lastIndex >= 0
        ? Math.min(totalCents - oldRemainingCents, Math.round(Number(history[lastIndex].betrag || 0) * 100))
        : current.eingeloest ? totalCents : 0;
      if (redeemedCents <= 0) throw redemptionError('Es gibt keine Einlösung, die rückgängig gemacht werden kann.', 409);
      newRemainingCents = Math.min(totalCents, oldRemainingCents + redeemedCents);
      entry = {
        id: redemptionId,
        typ: 'storno',
        betrag: redeemedCents / 100,
        datum: now,
        actorUid,
        ...(lastIndex >= 0 && { reversesIndex: lastIndex }),
      };
    }

    history.push(entry);
    const updated = {
      restbetrag: newRemainingCents / 100,
      eingeloest: newRemainingCents === 0,
      eingeloesetAm: newRemainingCents === 0 ? now : null,
      einloesungen: history,
    };
    transaction.update(saleRef, updated);
    transaction.create(operationRef, { ...entry, action, remainingCents: newRemainingCents });
    return { ...current, ...updated };
  });
}

module.exports = { getRemainingCents, redeemSoldVoucher };