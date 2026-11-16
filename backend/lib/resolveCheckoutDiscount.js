const EARLYBIRD = {
  code: 'EARLYBIRD',
  slug: 'VIQ3KQ',
  minimumAmountInCents: 10000,
  percent: 10,
  expiresAt: Date.parse('2026-12-10T23:59:59.999+01:00'),
};

function discountError(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function resolveCheckoutDiscount({ code, slug, purchaseType, amountInCents, now = new Date() }) {
  const normalizedCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!normalizedCode) {
    return { code: '', discountAmountInCents: 0, paymentAmountInCents: amountInCents };
  }
  if (normalizedCode !== EARLYBIRD.code) {
    throw discountError('Der Rabattcode ist ungültig.');
  }
  if (slug !== EARLYBIRD.slug || !['custom', 'service'].includes(purchaseType)) {
    throw discountError('Der Rabattcode gilt nicht für diesen Gutschein.');
  }
  if (!Number.isSafeInteger(amountInCents) || amountInCents < EARLYBIRD.minimumAmountInCents) {
    throw discountError('Der Rabattcode gilt ab einem Gutscheinwert von 100 €.');
  }
  if (new Date(now).getTime() > EARLYBIRD.expiresAt) {
    throw discountError('Der Rabattcode ist abgelaufen.');
  }

  const discountAmountInCents = Math.round(amountInCents * EARLYBIRD.percent / 100);
  return {
    code: EARLYBIRD.code,
    discountAmountInCents,
    paymentAmountInCents: amountInCents - discountAmountInCents,
  };
}

module.exports = { EARLYBIRD, resolveCheckoutDiscount };
