require("dotenv").config();
const express = require("express");
const { createStripeClient, getStripeConfig } = require('../lib/stripeRuntime');
const { getFirebaseAdmin } = require('../lib/firebaseAdmin');
const { resolveCheckoutPurchase } = require('../lib/resolveCheckoutPurchase');
const { resolveCheckoutDiscount } = require('../lib/resolveCheckoutDiscount');
const { fulfillPaidVoucher } = require('../lib/fulfillPaidVoucher');
const { resolveCartCheckout } = require('../lib/cartCheckout');

const router = express.Router();

const stripeConfig = getStripeConfig();
const stripe = createStripeClient();

router.get('/test-mode-status', async (req, res) => {
  try {
    res.json({
      testMode: stripeConfig.testMode,
      message: stripeConfig.testMode ? 'Sandbox aktiv' : 'Live-Modus aktiv'
    });
  } catch (err) {
    console.error('Fehler beim Abrufen des Test-Mode Status:', err);
    res.status(500).json({ error: 'Server-Fehler' });
  }
});

router.post('/complete-payment', async (req, res) => {
  const { paymentIntentId, slug } = req.body || {};
  if (typeof paymentIntentId !== 'string' || !/^pi_[A-Za-z0-9]+$/.test(paymentIntentId) || typeof slug !== 'string' || !slug) {
    return res.status(400).json({ error: 'PaymentIntent-ID und Shop-Slug sind erforderlich.' });
  }

  try {
    const shops = await getFirebaseAdmin().firestore()
      .collection('users')
      .where('slug', '==', slug)
      .limit(1)
      .get();
    const shop = shops.docs[0]?.data();
    if (!shop) return res.status(404).json({ error: 'Shop nicht gefunden.' });
    if (shop.isDemo === true) return res.status(403).json({ error: 'Demo-Shops akzeptieren keine echten Zahlungen.' });

    const stripeAccountId = typeof shop.Checkout?.StripeAccountId === 'string'
      ? shop.Checkout.StripeAccountId.trim()
      : '';
    const result = await fulfillPaidVoucher(paymentIntentId, stripeAccountId, slug);
    return res.json(result);
  } catch (error) {
    if (error.statusCode === 503) return res.status(202).json({ status: 'processing' });
    console.error('Payment-Intent-Fulfillment fehlgeschlagen:', error.message);
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Gutschein wird noch verarbeitet.' });
  }
});

async function createStripePaymentIntent({ paymentAmountInCents, provisionRate, stripeAccountId, metadata }) {
  let paymentMethodTypes = ['card'];
  if (stripeConfig.testMode) {
    paymentMethodTypes = ['card', 'sepa_debit'];
  } else if (stripeAccountId) {
    try {
      const account = await stripe.accounts.retrieve(stripeAccountId);
      const capabilities = account.capabilities || {};
      const availableMethods = ['card'];

      if (capabilities.sepa_debit_payments === 'active') availableMethods.push('sepa_debit');
      if (capabilities.giropay_payments === 'active') availableMethods.push('giropay');
      if (capabilities.sofort_payments === 'active') availableMethods.push('sofort');

      paymentMethodTypes = availableMethods;
    } catch (capErr) {
      console.warn('Capabilities konnten nicht geladen werden, fallback auf card:', capErr?.message || capErr);
    }
  }

  const provisionAmount = Math.round(paymentAmountInCents * provisionRate);
  const paymentIntentConfig = {
    amount: paymentAmountInCents,
    currency: 'eur',
    payment_method_types: paymentMethodTypes,
    metadata: { ...metadata, provisionAmount: String(provisionAmount) },
  };

  if (stripeAccountId) {
    if (provisionAmount > 0) {
      paymentIntentConfig.application_fee_amount = provisionAmount;
    }
    return stripe.paymentIntents.create(paymentIntentConfig, { stripeAccount: stripeAccountId });
  }
  return stripe.paymentIntents.create(paymentIntentConfig);
}

async function createCartPaymentIntent(req, res) {
  const { slug, items, discountCode } = req.body || {};
  if (!slug) {
    return res.status(400).json({ error: 'Slug fehlt' });
  }

  try {
    const shops = await getFirebaseAdmin().firestore()
      .collection('users')
      .where('slug', '==', slug)
      .limit(1)
      .get();
    const shopDocument = shops.docs[0];
    if (!shopDocument) return res.status(404).json({ error: 'Shop nicht gefunden.' });

    let cart;
    try {
      cart = resolveCartCheckout(shopDocument.data(), { items, discountCode, slug });
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }

    const paymentIntent = await createStripePaymentIntent({
      paymentAmountInCents: cart.paymentAmountInCents,
      provisionRate: cart.provision,
      stripeAccountId: cart.stripeAccountId,
      metadata: {
        slug,
        purchaseType: 'cart',
        voucherKind: 'cart',
        voucherTitle: 'Warenkorb',
        extraSlug: '',
        originalAmount: String(cart.totalInCents / 100),
        voucherAmountInCents: String(cart.totalInCents),
        discountCode: cart.discountCode,
        discountAmountInCents: String(cart.discountAmountInCents),
        itemCount: String(cart.lines.length),
      },
    });

    // Der Warenkorb wird über die PaymentIntent-ID gefunden; die Positionen werden bei Zahlungseingang einzeln verarbeitet.
    await getFirebaseAdmin().firestore().collection('gutscheinWarenkoerbe').doc(paymentIntent.id).set({
      slug,
      paymentIntentId: paymentIntent.id,
      stripeAccountId: cart.stripeAccountId,
      items: cart.lines,
      totalInCents: cart.totalInCents,
      paymentAmountInCents: cart.paymentAmountInCents,
      discountAmountInCents: cart.discountAmountInCents,
      discountCode: cart.discountCode,
      createdAt: new Date().toISOString(),
    });

    return res.json({
      clientSecret: paymentIntent.client_secret,
      testMode: stripeConfig.testMode,
      amountInCents: cart.paymentAmountInCents,
      discountAmountInCents: cart.discountAmountInCents,
    });
  } catch (err) {
    console.error('Stripe Warenkorb Payment Intent Fehler:', err);
    res.status(500).json({
      error: err.message,
      code: err.code,
      type: err.type
    });
  }
}

router.post('/create-payment-intent', async (req, res) => {
  if (Array.isArray(req.body?.items)) return createCartPaymentIntent(req, res);

  const { amount, stripeAccountId: requestedStripeAccountId, slug, purchaseType, voucherTitle, extraSlug, discountCode } = req.body || {};

  const amountInCents = Math.round(Number(amount));
  if (!Number.isFinite(amountInCents) || amountInCents <= 0) {
    return res.status(400).json({ error: 'Ungültiger Betrag' });
  }
  if (!slug) {
    return res.status(400).json({ error: 'Slug fehlt' });
  }

  try {
    const shops = await getFirebaseAdmin().firestore()
      .collection('users')
      .where('slug', '==', slug)
      .limit(1)
      .get();
    const shopDocument = shops.docs[0];
    if (!shopDocument) return res.status(404).json({ error: 'Shop nicht gefunden.' });

    let purchase;
    try {
      purchase = resolveCheckoutPurchase(shopDocument.data(), {
        amountInCents,
        purchaseType,
        voucherTitle,
        extraSlug,
      });
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }

    let discount;
    try {
      discount = resolveCheckoutDiscount({
        code: discountCode,
        slug,
        purchaseType: purchase.purchaseType,
        amountInCents: purchase.amountInCents,
      });
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }

    if (requestedStripeAccountId && requestedStripeAccountId !== purchase.stripeAccountId) {
      return res.status(400).json({ error: 'Das Stripe-Konto stimmt nicht mit dem Shop überein.' });
    }

    const paymentIntent = await createStripePaymentIntent({
      paymentAmountInCents: discount.paymentAmountInCents,
      provisionRate: purchase.provision,
      stripeAccountId: purchase.stripeAccountId,
      metadata: {
        slug,
        purchaseType: purchase.purchaseType,
        voucherKind: purchase.voucherKind,
        voucherTitle: purchase.voucherTitle,
        extraSlug: purchase.extraSlug,
        originalAmount: String(purchase.amountInCents / 100),
        voucherAmountInCents: String(purchase.amountInCents),
        discountCode: discount.code,
        discountAmountInCents: String(discount.discountAmountInCents),
      },
    });
    return res.json({
      clientSecret: paymentIntent.client_secret,
      testMode: stripeConfig.testMode,
      amountInCents: discount.paymentAmountInCents,
      discountAmountInCents: discount.discountAmountInCents,
    });
  } catch (err) {
    console.error('Stripe Payment Intent Fehler:', err);
    res.status(500).json({
      error: err.message,
      code: err.code,
      type: err.type
    });
  }
});

router.post('/create-stripe-session', async (req, res) => {
  const { amount, customerEmail, stripeAccountId, slug, provision } = req.body;
  if (!amount || !customerEmail || !stripeAccountId || !slug) {
    return res.status(400).json({ error: "amount, customerEmail, stripeAccountId und slug sind erforderlich" });
  }
  try {
    const shops = await getFirebaseAdmin().firestore()
      .collection('users')
      .where('slug', '==', slug)
      .limit(1)
      .get();
    if (shops.docs[0]?.data()?.isDemo === true) {
      return res.status(403).json({ error: 'Demo-Shops akzeptieren keine echten Zahlungen.' });
    }

    const provisionRate = provision || 0.015;
    const provisionAmount = Math.round(amount * provisionRate);

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card', 'sofort', 'giropay', 'klarna', 'bancontact', 'ideal', 'eps'],
      line_items: [{
        price_data: {
          currency: 'eur',
          product_data: { name: 'Gutschein' },
          unit_amount: amount,
        },
        quantity: 1,
      }],
      mode: 'payment',
      customer_email: customerEmail,
      success_url: `${process.env.DOMAIN}/checkout/${slug}?success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.DOMAIN}/checkout/${slug}?canceled=true`,
      payment_intent_data: {
        application_fee_amount: provisionAmount
      }
    }, {
      stripeAccount: stripeAccountId
    });

    res.json({ paymentUrl: session.url, sessionId: session.id }); // sessionId für redirectToCheckout
  } catch (err) {
    console.error("Stripe-Fehler:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/stripe-session-info', async (req, res) => {
  const { session_id, stripeAccountId } = req.query;
  if (!session_id) return res.status(400).json({ error: 'session_id erforderlich' });
  if (!stripeAccountId) return res.status(400).json({ error: 'stripeAccountId erforderlich' });
  try {
    const session = await stripe.checkout.sessions.retrieve(session_id, {
      stripeAccount: stripeAccountId
    });
    res.json({
      amount: session.amount_total,
      customerEmail: session.customer_email
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;