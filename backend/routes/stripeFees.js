const express = require('express');
const { getFirebaseAdmin } = require('../lib/firebaseAdmin');
const { createLiveStripeClient, createStripeClient } = require('../lib/stripeRuntime');
const { getStripeMonthlyApplicationFees, getStripeMonthlyFeeBreakdown, getStripeMonthlyFees } = require('../lib/stripeMonthlyFees');
const { generateMonthlySettlementPdf, monthPeriod, reserveMonthlyInvoice } = require('../lib/monthlySettlement');

function cents(value) {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

function getMerchantAddress(account, shop) {
  const address = account.company?.address || account.individual?.address || {};
  const street = [address.line1, address.line2].filter(Boolean).join(', ');
  const city = [address.postal_code, address.city].filter(Boolean).join(' ');
  const country = address.country || '';
  const fromStripe = [street, city, country].filter(Boolean);
  if (fromStripe.length) return fromStripe;

  const company = shop.Unternehmensdaten || {};
  return [company.Adresse, [company.PLZ, company.Ort].filter(Boolean).join(' '), company.Land]
    .filter(value => typeof value === 'string' && value.trim());
}

function createStripeFeesRouter({
  firebaseAdminProvider = getFirebaseAdmin,
  stripeFactory = createStripeClient,
  settlementStripeFactory = createLiveStripeClient,
} = {}) {
  const router = express.Router();

  router.get('/monthly', async (req, res) => {
    const authorization = req.headers.authorization || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice('Bearer '.length).trim() : '';
    if (!token) return res.status(401).json({ error: 'Anmeldung erforderlich.' });

    let decodedToken;
    let admin;
    let requester;
    try {
      admin = firebaseAdminProvider();
      decodedToken = await admin.auth().verifyIdToken(token);
      const requesterSnapshot = await admin.firestore().collection('users').doc(decodedToken.uid).get();
      requester = requesterSnapshot.exists ? requesterSnapshot.data() : null;
    } catch {
      return res.status(401).json({ error: 'Ungültiges oder abgelaufenes Login.' });
    }

    try {
      const requestedShopUserId = typeof req.query.shopUserId === 'string' ? req.query.shopUserId : '';
      if (requestedShopUserId && requestedShopUserId !== decodedToken.uid && requester?.isAdmin !== true) {
        return res.status(403).json({ error: 'Keine Berechtigung für diesen Shop.' });
      }

      const shopUserId = requestedShopUserId || decodedToken.uid;
      const shopSnapshot = await admin.firestore().collection('users').doc(shopUserId).get();
      if (!shopSnapshot.exists) return res.status(404).json({ error: 'Shop nicht gefunden.' });

      const shop = shopSnapshot.data();
      if (shop.isDemo === true) return res.status(403).json({ error: 'Für Demo-Shops sind keine Stripe-Gebühren verfügbar.' });

      const stripeAccountId = typeof shop.Checkout?.StripeAccountId === 'string'
        ? shop.Checkout.StripeAccountId.trim()
        : '';
      const stripe = stripeFactory();
      const [feesByMonth, applicationFeesByMonth] = await Promise.all([
        getStripeMonthlyFees({
          stripe,
          stripeAccountId,
          fromMonth: req.query.fromMonth,
        }),
        getStripeMonthlyApplicationFees({
          stripe,
          stripeAccountId,
          fromMonth: req.query.fromMonth,
        }),
      ]);

      return res.json({ feesByMonth, applicationFeesByMonth });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      if (error.code === 'resource_missing' || /no such account/i.test(error.message || '')) {
        return res.status(409).json({
          error: 'Das verbundene Stripe-Konto ist im aktuellen Sandbox-/Live-Modus nicht verfügbar.',
        });
      }
      if (/Stripe-(Sandbox|Live)-Schlüssel fehlt/.test(error.message || '')) {
        return res.status(503).json({ error: 'Der Stripe-Schlüssel für den aktiven Modus ist im Backend nicht konfiguriert.' });
      }
      console.error('Stripe-Gebühren konnten nicht geladen werden:', error.message);
      return res.status(502).json({
        error: 'Stripe-Gebühren sind momentan nicht verfügbar. Bitte Stripe-Modus und Kontoverbindung prüfen.',
      });
    }
  });

  router.get('/settlement.pdf', async (req, res) => {
    const authorization = req.headers.authorization || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice('Bearer '.length).trim() : '';
    if (!token) return res.status(401).json({ error: 'Anmeldung erforderlich.' });

    let decodedToken;
    let admin;
    let requester;
    try {
      admin = firebaseAdminProvider();
      decodedToken = await admin.auth().verifyIdToken(token);
      const requesterSnapshot = await admin.firestore().collection('users').doc(decodedToken.uid).get();
      requester = requesterSnapshot.exists ? requesterSnapshot.data() : null;
    } catch {
      return res.status(401).json({ error: 'Ungültiges oder abgelaufenes Login.' });
    }

    try {
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const { start } = monthPeriod(month);
      const now = new Date();
      const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      if (start > currentMonthStart) {
        return res.status(409).json({ error: 'Für zukünftige Monate gibt es noch keine Abrechnung.' });
      }
      const isCurrentMonth = start.getTime() === currentMonthStart.getTime();

      const requestedShopUserId = typeof req.query.shopUserId === 'string' ? req.query.shopUserId : '';
      if (requestedShopUserId && requestedShopUserId !== decodedToken.uid && requester?.isAdmin !== true) {
        return res.status(403).json({ error: 'Keine Berechtigung für diesen Shop.' });
      }

      const shopUserId = requestedShopUserId || decodedToken.uid;
      const firestore = admin.firestore();
      const shopSnapshot = await firestore.collection('users').doc(shopUserId).get();
      if (!shopSnapshot.exists) return res.status(404).json({ error: 'Shop nicht gefunden.' });

      const shop = shopSnapshot.data();
      if (shop.isDemo === true) return res.status(403).json({ error: 'Für Demo-Shops gibt es keine Abrechnung.' });
      const shopSlug = typeof shop.slug === 'string' ? shop.slug.trim() : '';
      const stripeAccountId = typeof shop.Checkout?.StripeAccountId === 'string'
        ? shop.Checkout.StripeAccountId.trim()
        : '';
      if (!shopSlug || !stripeAccountId) return res.status(409).json({ error: 'Shop oder Stripe-Konto ist nicht vollständig eingerichtet.' });

      const statementRef = firestore.collection('shops').doc(shopSlug).collection('abrechnungen').doc(month);
      const statementSnapshot = isCurrentMonth ? null : await statementRef.get();
      let statement = statementSnapshot?.exists ? statementSnapshot.data() : null;
      const stripe = settlementStripeFactory();

      if (!statement) {
        const [{ feesByMonth, radarFeesByMonth }, applicationFeesByMonth, stripeAccount] = await Promise.all([
          getStripeMonthlyFeeBreakdown({ stripe, stripeAccountId, fromMonth: month }),
          getStripeMonthlyApplicationFees({ stripe, stripeAccountId, fromMonth: month }),
          stripe.accounts.retrieve(stripeAccountId),
        ]);
        const monthData = shop.Einnahmen?.monatlich?.[month] || {};
        const applicationFees = applicationFeesByMonth[month] || { gross: 0, refunded: 0, net: 0 };
        const businessProfile = stripeAccount.business_profile || {};
        const company = stripeAccount.company || {};
        const statementData = {
          grossSalesCents: cents(monthData.gesamtUmsatz),
          stripeFeesCents: feesByMonth[month] || 0,
          radarFeesCents: radarFeesByMonth[month] || 0,
          commissionGrossCents: applicationFees.gross,
          commissionRefundedCents: applicationFees.refunded,
          commissionNetCents: applicationFees.net,
          merchantName: company.name || businessProfile.name || shop.Checkout?.Unternehmensname || shop.Unternehmensdaten?.Unternehmensname || shop.name || '',
          merchantAddress: getMerchantAddress(stripeAccount, shop),
        };
        // The open month is only a preliminary overview: no invoice number is reserved and nothing is stored.
        statement = isCurrentMonth
          ? { ...statementData, month, preliminary: true, issuedAt: new Date().toISOString() }
          : await reserveMonthlyInvoice({ firestore, shopSlug, month, snapshot: statementData });
      }

      const pdf = await generateMonthlySettlementPdf({
        ...statement,
      });
      const fileName = statement.preliminary ? `vorlaeufige-abrechnung-${month}` : statement.invoiceNumber;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}.pdf"`);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).send(pdf);
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      if (error.code === 'resource_missing' || /no such account/i.test(error.message || '')) {
        return res.status(409).json({ error: 'Das verbundene Stripe-Konto ist im aktuellen Live-Modus nicht verfügbar.' });
      }
      if (/Stripe-Live-Schlüssel fehlt/.test(error.message || '')) {
        return res.status(503).json({ error: 'Der Live-Stripe-Schlüssel ist im lokalen Backend nicht konfiguriert.' });
      }
      console.error('Monatsabrechnung konnte nicht erstellt werden:', error.message);
      return res.status(502).json({ error: 'Die Monatsabrechnung ist momentan nicht verfügbar.' });
    }
  });

  return router;
}

module.exports = createStripeFeesRouter();
module.exports.createStripeFeesRouter = createStripeFeesRouter;