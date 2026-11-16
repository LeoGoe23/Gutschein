function monthStartSeconds(month) {
  const match = typeof month === 'string' ? month.match(/^(\d{4})-(\d{2})$/) : null;
  if (!match) throw Object.assign(new Error('Ungültiger Startmonat.'), { statusCode: 400 });

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) {
    throw Object.assign(new Error('Ungültiger Startmonat.'), { statusCode: 400 });
  }

  return Date.UTC(year, monthNumber - 1, 1) / 1000;
}

function getStripeMonthRange(fromMonth, now) {
  const start = monthStartSeconds(fromMonth);
  const startDate = new Date(start * 1000);
  const currentMonthIndex = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const requestedMonthIndex = startDate.getUTCFullYear() * 12 + startDate.getUTCMonth();
  const monthDistance = currentMonthIndex - requestedMonthIndex;
  if (monthDistance < 0 || monthDistance > 23) {
    throw Object.assign(new Error('Der Zeitraum muss innerhalb der letzten 24 Monate liegen.'), { statusCode: 400 });
  }

  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) / 1000;
  return { start, end };
}

function validateStripeAccountId(stripeAccountId) {
  if (typeof stripeAccountId !== 'string' || !/^acct_[A-Za-z0-9]+$/.test(stripeAccountId)) {
    throw Object.assign(new Error('Stripe-Konto nicht verfügbar.'), { statusCode: 409 });
  }
}

async function collectStripeMonthlyFees({ stripe, stripeAccountId, fromMonth, now = new Date() }) {
  validateStripeAccountId(stripeAccountId);
  const { start, end } = getStripeMonthRange(fromMonth, now);
  const feesByMonth = {};
  const radarFeesByMonth = {};
  let startingAfter;

  do {
    const params = {
      created: { gte: start, lt: end },
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    };
    const page = await stripe.balanceTransactions.list(params, { stripeAccount: stripeAccountId });

    for (const transaction of page.data || []) {
      if (!Number.isFinite(transaction.created)) continue;
      const month = new Date(transaction.created * 1000).toISOString().slice(0, 7);
      const feeDetails = Array.isArray(transaction.fee_details) ? transaction.fee_details : [];
      // Standalone Stripe charges (e.g. Radar) have no fee field; they are booked as a negative amount.
      const isStandaloneFee = feeDetails.length === 0 && transaction.type === 'stripe_fee';
      const stripeFee = feeDetails.length
        ? feeDetails.filter((detail) => detail.type === 'stripe_fee').reduce((total, detail) => total + Number(detail.amount || 0), 0)
        : isStandaloneFee
          ? Math.abs(Number(transaction.amount || 0))
          : Number(transaction.fee || 0);

      feesByMonth[month] = (feesByMonth[month] || 0) + stripeFee;
      if (isStandaloneFee && /^Radar\b/i.test(transaction.description || '')) {
        radarFeesByMonth[month] = (radarFeesByMonth[month] || 0) + stripeFee;
      }
    }

    const lastTransaction = page.data?.[page.data.length - 1];
    if (!page.has_more) break;
    if (!lastTransaction?.id || lastTransaction.id === startingAfter) {
      throw new Error('Stripe-Gebühren konnten nicht vollständig geladen werden.');
    }
    startingAfter = lastTransaction.id;
  } while (true);

  return { feesByMonth, radarFeesByMonth };
}

async function getStripeMonthlyFees(options) {
  const { feesByMonth } = await collectStripeMonthlyFees(options);
  return feesByMonth;
}

async function getStripeMonthlyFeeBreakdown(options) {
  return collectStripeMonthlyFees(options);
}

async function getStripeMonthlyApplicationFees({ stripe, stripeAccountId, fromMonth, now = new Date() }) {
  validateStripeAccountId(stripeAccountId);
  const { start, end } = getStripeMonthRange(fromMonth, now);
  const feesByMonth = {};
  let startingAfter;

  do {
    const params = {
      created: { gte: start, lt: end },
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    };
    const page = await stripe.applicationFees.list(params);

    for (const fee of page.data || []) {
      const feeAccountId = typeof fee.account === 'string' ? fee.account : fee.account?.id;
      if (feeAccountId !== stripeAccountId || fee.currency !== 'eur' || !Number.isFinite(fee.created)) continue;

      const month = new Date(fee.created * 1000).toISOString().slice(0, 7);
      const monthlyFee = feesByMonth[month] || { gross: 0, refunded: 0, net: 0 };
      monthlyFee.gross += Number(fee.amount || 0);
      monthlyFee.refunded += Number(fee.amount_refunded || 0);
      monthlyFee.net = monthlyFee.gross - monthlyFee.refunded;
      feesByMonth[month] = monthlyFee;
    }

    const lastFee = page.data?.[page.data.length - 1];
    if (!page.has_more) break;
    if (!lastFee?.id || lastFee.id === startingAfter) {
      throw new Error('Stripe-Provisionen konnten nicht vollständig geladen werden.');
    }
    startingAfter = lastFee.id;
  } while (true);

  return feesByMonth;
}

module.exports = { getStripeMonthlyApplicationFees, getStripeMonthlyFeeBreakdown, getStripeMonthlyFees };