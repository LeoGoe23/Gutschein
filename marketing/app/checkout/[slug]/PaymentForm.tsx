'use client';

import { startTransition, useEffect, useState } from 'react';
import Script from 'next/script';
import { Alert, Box, Button, CircularProgress, TextField, Typography } from '@mui/material';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (
  process.env.NODE_ENV === 'development' ? 'http://localhost:8080' : 'https://gutschein-backend.fly.dev'
);
const LIVE_PUBLIC_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLIC_KEY || '';
const TEST_PUBLIC_KEY = process.env.NEXT_PUBLIC_STRIPE_TEST_KEY || '';

type StripeError = {
  code?: string;
  decline_code?: string;
  message?: string;
  type?: string;
};

type StripePaymentIntent = {
  id?: string;
  status?: string;
};

type StripePaymentElement = {
  on(event: 'ready', handler: () => void): void;
  on(event: 'change', handler: (event: { complete?: boolean }) => void): void;
  on(event: 'loaderror', handler: (event: unknown) => void): void;
  mount(container: HTMLElement): void;
  unmount(): void;
};

type StripeElements = {
  create(type: 'payment', options: Record<string, unknown>): StripePaymentElement;
  submit(): Promise<{ error?: StripeError }>;
};

type StripeInstance = {
  elements(options: Record<string, unknown>): StripeElements;
  confirmPayment(options: Record<string, unknown>): Promise<{ error?: StripeError; paymentIntent?: StripePaymentIntent }>;
};

type FailedAttempt = {
  phase: string;
  reason: string;
  slug: string;
  amount: number | null;
  customerEmail: string | null;
  stripeAccountId: string | null;
  apiUrl: string;
  isTestMode: boolean;
  details?: Record<string, unknown>;
};

async function recordFailedAttempt(attempt: FailedAttempt) {
  try {
    await addDoc(collection(db, 'FailedAttempts'), {
      createdAt: serverTimestamp(),
      ...attempt,
      page: 'checkoutc',
      path: window.location.pathname,
      href: window.location.href,
      userAgent: navigator.userAgent,
    });
  } catch (trackingError) {
    console.error('FailedAttempts tracking error:', trackingError);
  }
}

function getFriendlyPaymentError(stripeError: StripeError) {
  const code = stripeError.code;
  const declineCode = stripeError.decline_code;

  if (code === 'card_declined') {
    if (declineCode === 'insufficient_funds') return 'Die Zahlung wurde abgelehnt: Nicht ausreichendes Guthaben.';
    if (declineCode === 'expired_card') return 'Die Zahlung wurde abgelehnt: Die Karte ist abgelaufen.';
    if (declineCode === 'incorrect_cvc') return 'Die Zahlung wurde abgelehnt: Der Sicherheitscode ist falsch.';
    if (declineCode === 'incorrect_number') return 'Die Zahlung wurde abgelehnt: Die Kartennummer ist ungültig.';
    return 'Die Karte wurde von der Bank abgelehnt. Bitte andere Karte oder Zahlungsmethode nutzen.';
  }
  if (code === 'authentication_required') return 'Bitte bestätigen Sie die Zahlung in Ihrer Banking-App (3D Secure) und versuchen Sie es erneut.';
  if (code === 'expired_card') return 'Die Karte ist abgelaufen. Bitte eine andere Karte verwenden.';
  if (code === 'incorrect_cvc') return 'Der Sicherheitscode (CVC) ist ungültig.';
  if (code === 'incorrect_number') return 'Die Kartennummer ist ungültig.';
  if (code === 'processing_error') return 'Technischer Fehler bei der Verarbeitung. Bitte in 1-2 Minuten erneut versuchen.';
  if (code === 'rate_limit') return 'Zu viele Versuche in kurzer Zeit. Bitte kurz warten und erneut probieren.';
  return stripeError.message || 'Die Zahlung konnte nicht abgeschlossen werden. Bitte prüfen Sie Ihre Daten und versuchen Sie es erneut.';
}

declare global {
  interface Window {
    Stripe?: (key: string, options?: { stripeAccount?: string }) => StripeInstance;
  }
}

type CartPaymentItem = {
  amountInCents: number;
  purchaseType: 'custom' | 'service';
  voucherTitle: string;
};

type Props = {
  betrag: number | null;
  onPaymentSuccess: (betrag: number, email: string, paymentIntentId: string) => void;
  stripeAccountId: string;
  provision: number;
  slug: string;
  purchaseType: 'custom' | 'service' | 'extra';
  voucherTitle: string;
  extraSlug?: string;
  returnUrl?: string;
  allowDiscountCode?: boolean;
  cartItems?: CartPaymentItem[];
};

const euroFormatter = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export default function PaymentForm({ betrag, onPaymentSuccess, stripeAccountId, provision, slug, purchaseType, voucherTitle, extraSlug, returnUrl: returnUrlOverride, allowDiscountCode = false, cartItems }: Props) {
  const [customerEmail, setCustomerEmail] = useState('');
  const [discountCode, setDiscountCode] = useState('');
  const [appliedDiscountCode, setAppliedDiscountCode] = useState('');
  const [paymentAmountInCents, setPaymentAmountInCents] = useState<number | null>(null);
  const [discountAmountInCents, setDiscountAmountInCents] = useState(0);
  const [isTestMode, setIsTestMode] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [stripe, setStripe] = useState<StripeInstance | null>(null);
  const [elements, setElements] = useState<StripeElements | null>(null);
  const [clientSecret, setClientSecret] = useState('');
  const [paymentElementReady, setPaymentElementReady] = useState(false);
  const [paymentDetailsComplete, setPaymentDetailsComplete] = useState(false);
  const [error, setError] = useState('');

  const isEmailMissing = customerEmail.trim() === '';
  const isPaymentMethodMissing = paymentElementReady && !paymentDetailsComplete;
  const expectedAmountInCents = typeof betrag === 'number' && Number.isFinite(betrag) && betrag > 0
    ? Math.round(betrag * 100)
    : null;
  const cartItemsKey = cartItems ? JSON.stringify(cartItems) : '';
  const displayedPaymentAmountInCents = paymentAmountInCents ?? expectedAmountInCents;
  const showCheckoutHint = isEmailMissing || isPaymentMethodMissing;
  const checkoutHintText = isEmailMissing && isPaymentMethodMissing
    ? 'Bitte Mail eingeben und Zahlungsmethode ausfüllen, um fortzufahren.'
    : isEmailMissing
      ? 'Bitte Mail eingeben, um fortzufahren.'
      : isPaymentMethodMissing
        ? 'Bitte Zahlungsmethode ausfüllen, um fortzufahren.'
        : '';

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('canceled') === 'true') {
      startTransition(() => setError('Die Zahlung wurde abgebrochen. Es wurde nichts berechnet. Sie können es jederzeit erneut versuchen.'));
      void recordFailedAttempt({ phase: 'confirm_payment', reason: 'customer_canceled_payment', slug, amount: betrag, customerEmail: null, stripeAccountId, apiUrl: API_BASE, isTestMode: false });
    } else if (params.get('redirect_status') === 'failed') {
      startTransition(() => setError('Die Zahlung konnte nach der Weiterleitung nicht abgeschlossen werden. Bitte versuchen Sie es erneut oder nutzen Sie eine andere Zahlungsmethode.'));
      void recordFailedAttempt({ phase: 'confirm_payment', reason: 'redirect_status_failed', slug, amount: betrag, customerEmail: null, stripeAccountId, apiUrl: API_BASE, isTestMode: false });
    } else if (params.get('redirect_status') === 'requires_payment_method') {
      startTransition(() => setError('Die Zahlung wurde von der Bank nicht bestätigt. Bitte prüfen Sie die Zahlungsdaten oder wählen Sie eine andere Methode.'));
      void recordFailedAttempt({ phase: 'confirm_payment', reason: 'redirect_status_requires_payment_method', slug, amount: betrag, customerEmail: null, stripeAccountId, apiUrl: API_BASE, isTestMode: false });
    }
  }, [betrag, slug, stripeAccountId]);

  useEffect(() => {
    let cancelled = false;

    const initializeStripe = async () => {
      try {
        let attempts = 0;
        while (!window.Stripe && attempts < 50 && !cancelled) {
          await new Promise((resolve) => window.setTimeout(resolve, 100));
          attempts += 1;
        }

        if (cancelled) return;
        if (!window.Stripe) {
          void recordFailedAttempt({ phase: 'initialize_stripe', reason: 'stripe_js_not_loaded', slug, amount: null, customerEmail: null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode: false });
          setError('Stripe JS konnte nicht geladen werden. Bitte Seite neu laden.');
          return;
        }

        const response = await fetch(`${API_BASE}/api/zahlung/test-mode-status`);
        if (!response.ok) {
          const errorText = await response.text();
          void recordFailedAttempt({ phase: 'initialize_stripe', reason: 'test_mode_status_http_error', slug, amount: null, customerEmail: null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode: false, details: {
            status: response.status,
            errorText: String(errorText || '').slice(0, 500),
          } });
          setError(`Backend nicht erreichbar: ${response.status}`);
          return;
        }

        const data = await response.json();
        if (cancelled) return;
        const testMode = Boolean(data.testMode);
        setIsTestMode(testMode);
        const stripeKey = testMode ? TEST_PUBLIC_KEY : LIVE_PUBLIC_KEY;

        if (!stripeKey) {
          void recordFailedAttempt({ phase: 'initialize_stripe', reason: 'missing_stripe_key', slug, amount: null, customerEmail: null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode: testMode, details: { mode: testMode ? 'test' : 'live' } });
          setError(`Stripe Key fehlt für ${testMode ? 'Test' : 'Live'}-Modus. NEXT_PUBLIC_STRIPE_${testMode ? 'TEST' : 'PUBLIC'}_KEY muss gesetzt sein.`);
          return;
        }

        const expectedKeyPrefix = testMode ? 'pk_test_' : 'pk_live_';
        if (!stripeKey.startsWith(expectedKeyPrefix)) {
          setError(`Stripe Public Key passt nicht zum ${testMode ? 'Test' : 'Live'}-Modus.`);
          return;
        }

        const stripeOptions = stripeAccountId ? { stripeAccount: stripeAccountId } : {};
        setStripe(window.Stripe(stripeKey, stripeOptions));
      } catch (initializationError) {
        console.error('Fehler beim Initialisieren von Stripe:', initializationError);
        void recordFailedAttempt({ phase: 'initialize_stripe', reason: 'initialize_exception', slug, amount: null, customerEmail: null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode: false, details: { message: String(initializationError) } });
        setError(`Netzwerkfehler: ${initializationError}`);
      }
    };

    void initializeStripe();
    return () => { cancelled = true; };
  }, [slug, stripeAccountId]);

  useEffect(() => {
    if (!stripe || !betrag) return;
    let cancelled = false;

    const createPaymentIntent = async () => {
      try {
        setError('');
        if (betrag <= 0) {
          void recordFailedAttempt({ phase: 'create_payment_intent', reason: 'invalid_amount', slug, amount: betrag, customerEmail: null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: { amount: betrag } });
          setError('Ungültiger Betrag');
          return;
        }

        const amountInCents = Math.round(betrag * 100);
        const cartItemsForRequest: CartPaymentItem[] | null = cartItemsKey ? JSON.parse(cartItemsKey) : null;
        const requestData: Record<string, unknown> = cartItemsForRequest
          ? {
            items: cartItemsForRequest,
            slug,
            ...(appliedDiscountCode ? { discountCode: appliedDiscountCode } : {}),
          }
          : {
            amount: amountInCents,
            slug,
            purchaseType,
            voucherTitle,
            ...(appliedDiscountCode ? { discountCode: appliedDiscountCode } : {}),
            ...(extraSlug ? { extraSlug } : {}),
          };
        if (stripeAccountId) requestData.stripeAccountId = stripeAccountId;

        const response = await fetch(`${API_BASE}/api/zahlung/create-payment-intent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestData),
        });
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          void recordFailedAttempt({ phase: 'create_payment_intent', reason: 'payment_intent_http_error', slug, amount: betrag, customerEmail: null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: {
            status: response.status,
            error: data?.error,
            code: data?.code,
            type: data?.type,
          } });
          setError(data?.error || 'Zahlung momentan nicht verfügbar. Bitte in wenigen Minuten erneut versuchen.');
          return;
        }
        if (!data.clientSecret) {
          void recordFailedAttempt({ phase: 'create_payment_intent', reason: 'missing_client_secret', slug, amount: betrag, customerEmail: null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode });
          setError('Kein Client Secret erhalten');
          return;
        }

        const responseAmountInCents = Number(data.amountInCents);
        const responseDiscountAmountInCents = Number(data.discountAmountInCents);
        if (appliedDiscountCode && (
          !Number.isSafeInteger(responseAmountInCents)
          || !Number.isSafeInteger(responseDiscountAmountInCents)
          || responseAmountInCents <= 0
          || responseDiscountAmountInCents < 0
          || responseAmountInCents + responseDiscountAmountInCents !== amountInCents
        )) {
          setError('Der Rabatt konnte nicht bestätigt werden. Bitte versuchen Sie es später erneut.');
          return;
        }

        setClientSecret(data.clientSecret);
        setPaymentAmountInCents(Number.isSafeInteger(responseAmountInCents) && responseAmountInCents > 0
          ? responseAmountInCents
          : amountInCents);
        setDiscountAmountInCents(Number.isSafeInteger(responseDiscountAmountInCents) && responseDiscountAmountInCents > 0
          ? responseDiscountAmountInCents
          : 0);
        const elementsInstance = stripe.elements({
          clientSecret: data.clientSecret,
          appearance: {
            theme: 'stripe',
            variables: { colorPrimary: '#1976d2', fontFamily: 'system-ui, sans-serif', borderRadius: '8px' },
          },
          loader: 'auto',
        });
        setElements(elementsInstance);
      } catch (requestError) {
        console.error('Fehler beim Erstellen des Payment Intent:', requestError);
        void recordFailedAttempt({ phase: 'create_payment_intent', reason: 'create_payment_intent_exception', slug, amount: betrag, customerEmail: null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: { message: String(requestError) } });
        setError(`Fehler: ${requestError}`);
      }
    };

    void createPaymentIntent();
    return () => { cancelled = true; };
  }, [stripe, betrag, stripeAccountId, isTestMode, provision, slug, purchaseType, voucherTitle, extraSlug, appliedDiscountCode, cartItemsKey]);

  const applyDiscountCode = () => {
    setError('');
    setClientSecret('');
    setElements(null);
    setPaymentAmountInCents(null);
    setDiscountAmountInCents(0);
    setAppliedDiscountCode(discountCode.trim());
  };

  useEffect(() => {
    if (!elements || !clientSecret) return;
    const container = document.getElementById('payment-element');
    if (!container) return;

    const element = elements.create('payment', {
      layout: { type: 'tabs', defaultCollapsed: false, radios: false, spacedAccordionItems: true },
      fields: { billingDetails: { name: 'auto', email: 'auto', address: 'auto' } },
      terms: { sepaDebit: 'always' },
      wallets: { applePay: 'auto', googlePay: 'auto' },
    });

    element.on('ready', () => {
      setPaymentElementReady(true);
      setPaymentDetailsComplete(false);
    });
    element.on('change', (event: { complete?: boolean }) => setPaymentDetailsComplete(Boolean(event.complete)));
    element.on('loaderror', (event: unknown) => {
      console.error('Stripe Payment Element konnte nicht geladen werden:', event);
      setPaymentElementReady(false);
      setError('Das Zahlungsformular konnte nicht vollständig geladen werden. Bitte Seite neu laden.');
    });
    element.mount(container);

    return () => {
      setPaymentElementReady(false);
      setPaymentDetailsComplete(false);
      try { element.unmount(); } catch { /* Stripe may already have unmounted the element. */ }
    };
  }, [elements, clientSecret]);

  const handlePayment = async () => {
    if (!stripe || !elements || !clientSecret) {
      void recordFailedAttempt({ phase: 'confirm_payment', reason: 'stripe_not_ready', slug, amount: betrag, customerEmail: customerEmail || null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: {
        hasStripe: Boolean(stripe), hasElements: Boolean(elements), hasClientSecret: Boolean(clientSecret),
      } });
      setError('Das Zahlungsformular ist noch nicht vollständig geladen. Bitte kurz warten und erneut klicken.');
      return;
    }
    if (!paymentElementReady) {
      void recordFailedAttempt({ phase: 'confirm_payment', reason: 'payment_element_not_ready', slug, amount: betrag, customerEmail: customerEmail || null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: {
        paymentElementReady,
      } });
      setError('Das Zahlungsformular ist noch nicht bereit. Bitte 1-2 Sekunden warten und erneut versuchen.');
      return;
    }

    setIsProcessing(true);
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) {
        void recordFailedAttempt({ phase: 'confirm_payment', reason: 'elements_submit_error', slug, amount: betrag, customerEmail: customerEmail || null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: {
          code: submitError.code, type: submitError.type, message: submitError.message,
        } });
        setError(getFriendlyPaymentError(submitError));
        return;
      }

      const returnUrl = returnUrlOverride
        ? new URL(returnUrlOverride, window.location.origin).toString()
        : `${window.location.origin}/checkout/${slug}`;
      const { error: confirmationError, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: returnUrl,
          receipt_email: customerEmail,
          payment_method_data: { billing_details: { email: customerEmail, address: { country: 'DE' } } },
        },
        redirect: 'if_required',
      });

      if (confirmationError) {
        void recordFailedAttempt({ phase: 'confirm_payment', reason: 'stripe_confirm_error', slug, amount: betrag, customerEmail: customerEmail || null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: {
          code: confirmationError.code,
          declineCode: confirmationError.decline_code,
          type: confirmationError.type,
          message: confirmationError.message,
          paymentIntentId: paymentIntent?.id || null,
          paymentStatus: paymentIntent?.status || null,
        } });
        setError(getFriendlyPaymentError(confirmationError));
      } else if ((paymentIntent?.status === 'succeeded' || paymentIntent?.status === 'processing') && paymentIntent.id) {
        void fetch(`${API_BASE}/api/zahlung/complete-payment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paymentIntentId: paymentIntent.id, slug }),
        }).then(async (response) => {
          if (!response.ok && response.status !== 202) {
            const result = await response.json().catch(() => ({}));
            console.error('Server-Fulfillment wird über den Stripe-Webhook fortgesetzt:', result.error || response.status);
          }
        }).catch((fulfillmentError) => console.error('Server-Fulfillment wird über den Stripe-Webhook fortgesetzt:', fulfillmentError));
        onPaymentSuccess(betrag!, customerEmail, paymentIntent.id);
      } else {
        void recordFailedAttempt({ phase: 'confirm_payment', reason: 'unexpected_payment_status', slug, amount: betrag, customerEmail: customerEmail || null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: {
          paymentIntentId: paymentIntent?.id || null,
          paymentStatus: paymentIntent?.status || null,
        } });
        setError(`Zahlung nicht abgeschlossen (Status: ${paymentIntent?.status || 'unbekannt'})`);
      }
    } catch (paymentError) {
      const errorMessage = paymentError instanceof Error ? paymentError.message : String(paymentError);
      console.error('Zahlung fehlgeschlagen:', paymentError);
      void recordFailedAttempt({ phase: 'confirm_payment', reason: 'confirm_payment_exception', slug, amount: betrag, customerEmail: customerEmail || null, stripeAccountId: stripeAccountId || null, apiUrl: API_BASE, isTestMode, details: { message: errorMessage } });
      setError(`Zahlung fehlgeschlagen: ${errorMessage || 'Unbekannter Fehler'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Box sx={{ mt: 4 }}>
      <Script src="https://js.stripe.com/v3/" strategy="afterInteractive" />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!stripe && <Alert severity="info" sx={{ mb: 2 }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><CircularProgress size={20} />Lade Stripe...</Box></Alert>}
      {allowDiscountCode && (
        <Box sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
            <TextField
              label="Rabattcode"
              value={discountCode}
              onChange={(event) => setDiscountCode(event.target.value)}
              fullWidth
              autoComplete="off"
              slotProps={{ htmlInput: { 'aria-label': 'Rabattcode' } }}
            />
            <Button
              variant="outlined"
              onClick={applyDiscountCode}
              disabled={!stripe || isProcessing || discountCode.trim() === appliedDiscountCode}
              sx={{ minHeight: 56, whiteSpace: 'nowrap' }}
            >
              Anwenden
            </Button>
          </Box>
          <Typography variant="caption" color="text.secondary">
            Rabattcode erhalten? Bitte hier eingeben. Gültig ab 100 € bis 10.12.2026.
          </Typography>
        </Box>
      )}
      {isTestMode && (
        <Alert severity="warning" sx={{ mb: 2, bgcolor: '#fff3e0', borderColor: '#ff9800', '& .MuiAlert-icon': { color: '#ff9800' } }}>
          <strong>TEST-MODUS</strong>: Verwenden Sie Testkarte <code>4242 4242 4242 4242</code>
        </Alert>
      )}
      <TextField label="E-Mail-Adresse" type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} required fullWidth sx={{ mb: 3 }} />
      {clientSecret && discountAmountInCents > 0 && (
        <Box sx={{ mb: 2, p: 2, bgcolor: '#f8f9fb', borderRadius: 2 }} aria-live="polite">
          <Typography variant="body2">Gutscheinwert: {euroFormatter.format(betrag || 0)}</Typography>
          <Typography variant="body2" color="success.main">
            Rabatt {appliedDiscountCode}: −{euroFormatter.format(discountAmountInCents / 100)}
          </Typography>
          <Typography sx={{ mt: 0.5, fontWeight: 700 }}>
            Zahlbetrag: {euroFormatter.format((paymentAmountInCents ?? 0) / 100)}
          </Typography>
        </Box>
      )}
      {clientSecret && <Box sx={{ mb: 3 }}><Typography variant="h6" sx={{ mb: 2 }}>Zahlungsmethode wählen</Typography><Box id="payment-element" sx={{ p: 2, border: '1px solid #e0e0e0', borderRadius: 2, bgcolor: '#fafafa', minHeight: 200 }} /></Box>}
      <Button variant="contained" size="large" onClick={() => void handlePayment()} disabled={isProcessing || !clientSecret || isEmailMissing || isPaymentMethodMissing || Boolean(error) || !paymentElementReady} sx={{ borderRadius: 2, px: 4, py: 1.5, bgcolor: isTestMode ? '#ff9800' : '#1976d2', color: '#fff', fontWeight: 600, textTransform: 'none', boxShadow: 3, '&:hover': { bgcolor: isTestMode ? '#f57c00' : '#1565c0', boxShadow: 4 }, '&:disabled': { bgcolor: '#ccc', color: '#666' }, mt: 2, width: '100%' }}>
        {isProcessing
          ? <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><CircularProgress size={20} color="inherit" />Zahlung wird verarbeitet...</Box>
          : appliedDiscountCode && !clientSecret && !error
            ? 'Rabatt wird geprüft …'
            : `${isTestMode ? '🧪 Test-Zahlung durchführen' : '💳 Zahlung abschließen'}${displayedPaymentAmountInCents !== null ? ` (${euroFormatter.format(displayedPaymentAmountInCents / 100)})` : ''}`}
      </Button>
      {showCheckoutHint && <Alert severity="warning" sx={{ mt: 1.25, py: 0.25, borderRadius: 2, border: '1px solid #f6c453', background: 'linear-gradient(180deg, #fff8e1 0%, #fff3cd 100%)', color: '#8a5a00', '& .MuiAlert-message': { width: '100%', textAlign: 'center', fontWeight: 600 } }}>{checkoutHintText}</Alert>}
      {isTestMode && <Typography variant="caption" sx={{ display: 'block', mt: 1, color: '#ff9800', fontWeight: 600, textAlign: 'center' }}>Dies ist eine Test-Transaktion - kein echtes Geld wird abgebucht</Typography>}
    </Box>
  );
}