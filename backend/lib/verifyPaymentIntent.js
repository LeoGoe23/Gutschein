function verificationError(message, statusCode = 409) {
  return Object.assign(new Error(message), { statusCode });
}

async function verifyPaymentIntent({
  stripe,
  paymentIntentId,
  amountInCents,
  slug,
  stripeAccountId,
  purchaseType,
  voucherKind,
  voucherTitle,
  extraSlug,
  voucherAmountInCents,
  discountCode = '',
  discountAmountInCents = 0,
}) {
  if (typeof paymentIntentId !== 'string' || !/^pi_[A-Za-z0-9]+$/.test(paymentIntentId)) {
    throw verificationError('Eine gültige Stripe-Zahlungs-ID ist erforderlich.', 400);
  }

  const requestOptions = stripeAccountId ? { stripeAccount: stripeAccountId } : undefined;
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['payment_method'] }, requestOptions);

  // SEPA-Lastschriften bleiben mehrere Tage "processing"; der Gutschein geht wie bisher sofort raus.
  const isSepaProcessing = paymentIntent.status === 'processing' && paymentIntent.payment_method?.type === 'sepa_debit';
  if (paymentIntent.id !== paymentIntentId || (paymentIntent.status !== 'succeeded' && !isSepaProcessing)) {
    throw verificationError('Die Stripe-Zahlung ist nicht abgeschlossen.');
  }
  if (paymentIntent.currency !== 'eur' || paymentIntent.amount !== amountInCents || (!isSepaProcessing && paymentIntent.amount_received !== amountInCents)) {
    throw verificationError('Betrag oder Währung der Stripe-Zahlung stimmen nicht überein.', 400);
  }

  const metadata = paymentIntent.metadata || {};
  if (metadata.slug !== slug || metadata.purchaseType !== purchaseType || metadata.voucherKind !== voucherKind || metadata.voucherTitle !== voucherTitle) {
    throw verificationError('Die Stripe-Zahlung gehört nicht zu diesem Gutschein.', 400);
  }
  if ((metadata.extraSlug || '') !== (extraSlug || '')) {
    throw verificationError('Die Stripe-Zahlung gehört nicht zu diesem Angebot.', 400);
  }
  if (voucherAmountInCents !== undefined
    && (metadata.voucherAmountInCents !== String(voucherAmountInCents)
      || (metadata.discountCode || '') !== discountCode
      || metadata.discountAmountInCents !== String(discountAmountInCents))) {
    throw verificationError('Gutscheinwert oder Rabatt der Stripe-Zahlung stimmen nicht überein.', 400);
  }

  return paymentIntent;
}

module.exports = { verifyPaymentIntent };