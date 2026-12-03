const { resolveCheckoutPurchase } = require('./resolveCheckoutPurchase');
const { resolveCheckoutDiscount } = require('./resolveCheckoutDiscount');

const MAX_CART_ITEMS = 10;

function cartError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

// Der Rabatt wird auf die Gesamtsumme berechnet und anteilig auf die Positionen verteilt,
// damit jeder Gutschein seinen vollen Wert behält und die Summe der Teilbeträge exakt dem Zahlbetrag entspricht.
function distributeDiscount(lines, discountAmountInCents, totalInCents, discountCode) {
  let remaining = discountAmountInCents;
  lines.forEach((line, position) => {
    const isLast = position === lines.length - 1;
    const share = isLast
      ? remaining
      : Math.floor(discountAmountInCents * line.amountInCents / totalInCents);
    remaining -= share;
    line.discountCode = discountCode;
    line.discountAmountInCents = share;
    line.paymentAmountInCents = line.amountInCents - share;
  });
}

function resolveCartCheckout(shopData, { items, discountCode, slug, now }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw cartError('Der Warenkorb ist leer.');
  }
  if (items.length > MAX_CART_ITEMS) {
    throw cartError(`Pro Bestellung sind maximal ${MAX_CART_ITEMS} Gutscheine möglich.`);
  }

  const lines = items.map((item, index) => ({
    index,
    ...resolveCheckoutPurchase(shopData, {
      amountInCents: item?.amountInCents,
      purchaseType: item?.purchaseType,
      voucherTitle: item?.voucherTitle,
      extraSlug: item?.extraSlug,
    }),
  }));

  const totalInCents = lines.reduce((sum, line) => sum + line.amountInCents, 0);
  const hasExtra = lines.some((line) => line.purchaseType === 'extra');
  const discount = resolveCheckoutDiscount({
    code: discountCode,
    slug,
    purchaseType: hasExtra ? 'extra' : 'service',
    amountInCents: totalInCents,
    now,
  });
  distributeDiscount(lines, discount.discountAmountInCents, totalInCents, discount.code);

  return {
    lines,
    totalInCents,
    discountCode: discount.code,
    discountAmountInCents: discount.discountAmountInCents,
    paymentAmountInCents: discount.paymentAmountInCents,
    provision: lines[0].provision,
    stripeAccountId: lines[0].stripeAccountId,
  };
}

module.exports = { MAX_CART_ITEMS, resolveCartCheckout };
