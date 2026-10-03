const stripeRuntime = require('../lib/stripeRuntime');

function createStripeWebhookHandler({
  stripeFactory = () => stripeRuntime.createStripeClient(),
  secretProvider = () => stripeRuntime.getStripeWebhookSecrets(),
  fulfill = (...args) => require('../lib/fulfillPaidVoucher').fulfillPaidVoucher(...args),
} = {}) {
  return async function paymentWebhook(req, res) {
    const signature = req.headers['stripe-signature'];
    if (!Buffer.isBuffer(req.body) || !signature) {
      return res.status(400).json({ error: 'Stripe-Webhook-Signatur oder Raw-Body fehlt.' });
    }

    let stripe;
    let secrets;
    try {
      stripe = stripeFactory();
      const configuredSecrets = secretProvider();
      secrets = Array.isArray(configuredSecrets) ? configuredSecrets : [configuredSecrets];
    } catch (error) {
      console.error('Stripe-Webhook-Konfiguration ungültig:', error.message);
      return res.status(500).json({ error: 'Stripe-Webhook ist nicht konfiguriert.' });
    }

    let event;
    for (const secret of secrets) {
      try {
        event = stripe.webhooks.constructEvent(req.body, signature, secret);
        break;
      } catch {
        // Try the other configured signing secret for the same mode.
      }
    }
    if (!event) {
      console.error('Stripe-Webhook-Signatur ungültig.');
      return res.status(400).json({ error: 'Ungültige Stripe-Webhook-Signatur.' });
    }

    if (event.type !== 'payment_intent.succeeded') {
      return res.status(200).json({ received: true, ignored: true });
    }

    try {
      await fulfill(event.data.object.id, event.account || '');
      return res.status(200).json({ received: true });
    } catch (error) {
      console.error('Stripe PaymentIntent Fulfillment fehlgeschlagen:', error.message);
      return res.status(500).json({ error: 'Gutschein konnte noch nicht verarbeitet werden.' });
    }
  };
}

module.exports = createStripeWebhookHandler();
module.exports.createStripeWebhookHandler = createStripeWebhookHandler;