function purchaseError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function toCents(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

function resolveCheckoutPurchase(shopData, request) {
  if (shopData?.isDemo === true && request.allowDemo !== true) {
    throw purchaseError('Demo-Shops akzeptieren keine echten Zahlungen.', 403);
  }

  const checkout = shopData?.Checkout || {};
  const amountInCents = Number(request.amountInCents);
  if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
    throw purchaseError('Ungültiger Betrag.');
  }

  const purchaseType = request.purchaseType;
  let voucherTitle;
  let voucherDescription = '';
  let voucherKind;
  let extraSlug = '';

  if (purchaseType === 'extra') {
    const offer = checkout.ExtraOffer || {};
    extraSlug = typeof request.extraSlug === 'string' ? request.extraSlug : '';
    if (!offer.enabled || !extraSlug || offer.slug !== extraSlug) {
      throw purchaseError('Das Extra-Angebot ist nicht aktiv oder gehört nicht zu diesem Shop.', 404);
    }
    voucherTitle = typeof offer.voucherTitle === 'string' ? offer.voucherTitle.trim() : '';
    voucherDescription = typeof offer.voucherDescription === 'string' ? offer.voucherDescription.trim() : '';
    voucherKind = offer.voucherType === 'dienstleistung' ? 'service' : 'custom';
    if (!voucherTitle || amountInCents !== toCents(offer.voucherAmount)) {
      throw purchaseError('Der Preis stimmt nicht mit dem Extra-Angebot überein.');
    }
  } else if (purchaseType === 'custom') {
    if (!checkout.Freibetrag || request.voucherTitle !== 'Freier Betrag') {
      throw purchaseError('Freie Wertgutscheine sind für diesen Shop nicht verfügbar.');
    }
    voucherTitle = 'Freier Betrag';
    voucherDescription = 'Sie bestimmen den Wert';
    voucherKind = 'custom';
  } else if (purchaseType === 'service') {
    const voucherTypes = checkout.Gutscheinarten && typeof checkout.Gutscheinarten === 'object'
      ? Object.values(checkout.Gutscheinarten)
      : [];
    const candidates = [];

    voucherTypes.forEach((service) => {
      if (!service || service.typ !== 'dienstleistung' || service.aktiv === false) return;
      const serviceName = typeof service.name === 'string' ? service.name.trim() : '';
      const variants = Array.isArray(service.varianten) ? service.varianten : [];
      if (variants.length) {
        variants.forEach((variant) => {
          const variantName = typeof variant?.name === 'string' ? variant.name.trim() : '';
          const title = `${serviceName} - ${variantName}`;
          const priceInCents = toCents(variant?.preis);
          const description = typeof variant?.beschreibung === 'string' && variant.beschreibung
            ? variant.beschreibung
            : typeof service.beschreibung === 'string' ? service.beschreibung : serviceName;
          if (serviceName && variantName && priceInCents > 0) candidates.push({ title, priceInCents, description });
        });
      } else {
        const priceInCents = toCents(service.preis);
        const description = typeof service.beschreibung === 'string' ? service.beschreibung : serviceName;
        if (serviceName && priceInCents > 0) candidates.push({ title: serviceName, priceInCents, description });
      }
    });

    const candidate = candidates.find((item) => item.title === request.voucherTitle);
    if (!candidate || candidate.priceInCents !== amountInCents) {
      throw purchaseError('Leistung oder Preis stimmt nicht mit dem Shop-Angebot überein.');
    }
    voucherTitle = candidate.title;
    voucherDescription = candidate.description;
    voucherKind = 'service';
  } else {
    throw purchaseError('Ungültige Gutscheinart.');
  }

  const rawProvision = Number(shopData.Provision);
  const provision = Number.isFinite(rawProvision) ? rawProvision : 0.08;
  if (provision < 0 || provision > 1) {
    throw purchaseError('Die Shop-Provision ist ungültig.', 500);
  }

  return {
    amountInCents,
    extraSlug,
    provision,
    stripeAccountId: typeof checkout.StripeAccountId === 'string' ? checkout.StripeAccountId.trim() : '',
    purchaseType,
    voucherKind,
    voucherTitle,
    voucherDescription,
  };
}

module.exports = { resolveCheckoutPurchase };