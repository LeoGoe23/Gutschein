import { Box, Typography, Button, ToggleButton, ToggleButtonGroup, CircularProgress, Alert, TextField, Accordion, AccordionSummary, AccordionDetails } from '@mui/material';
import { ExpandMore } from '@mui/icons-material';
import { useState, useEffect, useRef } from 'react';
import TopLeftLogo from '../components/home/TopLeftLogo';
import { useParams, useLocation } from 'react-router-dom';
import { loadCheckoutDataBySlug, CheckoutData } from '../utils/loadCheckoutData';
import { generateGutscheinPDF } from '../utils/generateGutscheinPDF';
import { saveSoldGutscheinToShop, updateUserEinnahmenStats } from '../utils/saveSoldGutscheinToShop';
import { doc, updateDoc, increment, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../auth/firebase';
import { saveAdminStats, saveAdminHit } from '../utils/saveAdminStats';
import { uploadPDFToStorage, saveGutscheinLink } from '../utils/firebaseStorage';

const API_URL = process.env.REACT_APP_API_URL;

function PaymentForm({ betrag, onPaymentSuccess, stripeAccountId, provision }: { betrag: number | null; onPaymentSuccess: (betrag: number, email: string) => void, stripeAccountId: string, provision: number }) {
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [isTestMode, setIsTestMode] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [stripe, setStripe] = useState<any>(null);
  const [elements, setElements] = useState<any>(null);
  const [clientSecret, setClientSecret] = useState<string>('');
  const [paymentElement, setPaymentElement] = useState<any>(null);
  const [paymentElementReady, setPaymentElementReady] = useState<boolean>(false);
  const [paymentDetailsComplete, setPaymentDetailsComplete] = useState<boolean>(false);
  const [error, setError] = useState<string>(''); // ✅ NEU: Error State
  const isEmailMissing = customerEmail.trim() === '';
  const isPaymentMethodMissing = paymentElementReady && !paymentDetailsComplete;
  const showCheckoutHint = isEmailMissing || isPaymentMethodMissing;

  let checkoutHintText = '';
  if (isEmailMissing && isPaymentMethodMissing) {
    checkoutHintText = 'Bitte Mail eingeben und Zahlungsmethode ausfuellen, um fortzufahren.';
  } else if (isEmailMissing) {
    checkoutHintText = 'Bitte Mail eingeben, um fortzufahren.';
  } else if (isPaymentMethodMissing) {
    checkoutHintText = 'Bitte Zahlungsmethode ausfuellen, um fortzufahren.';
  }

  const trackFailedAttempt = async (phase: string, reason: string, details?: Record<string, any>) => {
    try {
      const slug = window.location.pathname.split('/').pop() || null;
      await addDoc(collection(db, 'FailedAttempts'), {
        createdAt: serverTimestamp(),
        phase,
        reason,
        details: details || {},
        slug,
        amount: betrag ?? null,
        customerEmail: customerEmail || null,
        stripeAccountId: stripeAccountId || null,
        apiUrl: API_URL || null,
        isTestMode,
        page: 'checkoutc',
        path: window.location.pathname,
        href: window.location.href,
        userAgent: navigator.userAgent
      });
    } catch (trackingError) {
      console.error('FailedAttempts tracking error:', trackingError);
    }
  };

  const getFriendlyPaymentError = (stripeError: any) => {
    const code = stripeError?.code;
    const declineCode = stripeError?.decline_code;

    if (code === 'card_declined') {
      if (declineCode === 'insufficient_funds') return 'Die Zahlung wurde abgelehnt: Nicht ausreichendes Guthaben.';
      if (declineCode === 'expired_card') return 'Die Zahlung wurde abgelehnt: Die Karte ist abgelaufen.';
      if (declineCode === 'incorrect_cvc') return 'Die Zahlung wurde abgelehnt: Der Sicherheitscode ist falsch.';
      if (declineCode === 'incorrect_number') return 'Die Zahlung wurde abgelehnt: Die Kartennummer ist ungültig.';
      return 'Die Karte wurde von der Bank abgelehnt. Bitte andere Karte oder Zahlungsmethode nutzen.';
    }

    if (code === 'authentication_required') {
      return 'Bitte bestätigen Sie die Zahlung in Ihrer Banking-App (3D Secure) und versuchen Sie es erneut.';
    }

    if (code === 'expired_card') return 'Die Karte ist abgelaufen. Bitte eine andere Karte verwenden.';
    if (code === 'incorrect_cvc') return 'Der Sicherheitscode (CVC) ist ungültig.';
    if (code === 'incorrect_number') return 'Die Kartennummer ist ungültig.';
    if (code === 'processing_error') return 'Technischer Fehler bei der Verarbeitung. Bitte in 1-2 Minuten erneut versuchen.';
    if (code === 'rate_limit') return 'Zu viele Versuche in kurzer Zeit. Bitte kurz warten und erneut probieren.';

    return stripeError?.message || 'Die Zahlung konnte nicht abgeschlossen werden. Bitte prüfen Sie Ihre Daten und versuchen Sie es erneut.';
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const canceled = params.get('canceled');
    const redirectStatus = params.get('redirect_status');

    if (canceled === 'true') {
      setError('Die Zahlung wurde abgebrochen. Es wurde nichts berechnet. Sie koennen es jederzeit erneut versuchen.');
      void trackFailedAttempt('confirm_payment', 'customer_canceled_payment');
      return;
    }

    if (redirectStatus === 'failed') {
      setError('Die Zahlung konnte nach der Weiterleitung nicht abgeschlossen werden. Bitte versuchen Sie es erneut oder nutzen Sie eine andere Zahlungsmethode.');
      void trackFailedAttempt('confirm_payment', 'redirect_status_failed');
      return;
    }

    if (redirectStatus === 'requires_payment_method') {
      setError('Die Zahlung wurde von der Bank nicht bestaetigt. Bitte pruefen Sie die Zahlungsdaten oder waehlen Sie eine andere Methode.');
      void trackFailedAttempt('confirm_payment', 'redirect_status_requires_payment_method');
    }
  }, []);

  // ✅ VERBESSERTE Stripe-Initialisierung
  useEffect(() => {
    const initializeStripe = async () => {
      try {
        console.log('🔄 Initialisiere Stripe...');
        console.log('🌍 Window.Stripe verfügbar:', !!(window as any).Stripe);
        
        // ✅ WARTEN bis Stripe geladen ist
        let attempts = 0;
        while (!(window as any).Stripe && attempts < 50) {
          await new Promise(resolve => setTimeout(resolve, 100));
          attempts++;
        }
        
        if (!(window as any).Stripe) {
          void trackFailedAttempt('initialize_stripe', 'stripe_js_not_loaded');
          setError('Stripe JS konnte nicht geladen werden. Bitte Seite neu laden.');
          return;
        }

        // Test-Mode Status abrufen
        const response = await fetch(`${API_URL}/api/zahlung/test-mode-status`);
        console.log('📡 Test-Mode Request zu:', `${API_URL}/api/zahlung/test-mode-status`);
        console.log('📡 Response Status:', response.status);
        
        if (response.ok) {
          const data = await response.json();
          console.log('📊 Test-Mode Response:', data);
          setIsTestMode(data.testMode);
          
          // Richtigen Stripe Key wählen
          const stripeKey = data.testMode 
            ? process.env.REACT_APP_STRIPE_TEST_KEY 
            : process.env.REACT_APP_STRIPE_PUBLIC_KEY;

          console.log('🔑 Stripe Key Status:', {
            testMode: data.testMode,
            keyExists: !!stripeKey,
            keyPrefix: stripeKey?.substring(0, 7),
            stripeAccountId: stripeAccountId || 'nicht vorhanden'
          });

          if (!stripeKey) {
            void trackFailedAttempt('initialize_stripe', 'missing_stripe_key', {
              mode: data.testMode ? 'test' : 'live'
            });
            setError(`Stripe Key fehlt für ${data.testMode ? 'Test' : 'Live'} Modus`);
            return;
          }

          // In Test-Modus nicht mit Connect-Account laden,
          // da oft nur Live-Connect-Accounts gespeichert sind.
          let stripeLoadConfig: any = {};
          if (stripeAccountId && !data.testMode) {
            stripeLoadConfig.stripeAccount = stripeAccountId;
            console.log(`🔗 Lade Stripe MIT Connect Account (${data.testMode ? 'TEST' : 'LIVE'}):`, stripeAccountId);
          } else if (stripeAccountId && data.testMode) {
            console.log('🧪 Test-Modus: Connect Account wird ignoriert, um Key/Account-Mismatch zu vermeiden');
          } else {
            console.log('⚠️ Lade Stripe OHNE Connect Account');
          }

          const stripeInstance = (window as any).Stripe(stripeKey, stripeLoadConfig);
          console.log('🎯 Stripe Instance:', stripeInstance ? 'Geladen' : 'Fehler!');
          setStripe(stripeInstance);
        } else {
          const errorText = await response.text();
          console.error('❌ Test-Mode Status Fehler:', response.status, errorText);
          void trackFailedAttempt('initialize_stripe', 'test_mode_status_http_error', {
            status: response.status,
            errorText: String(errorText || '').slice(0, 500)
          });
          setError(`Backend nicht erreichbar: ${response.status}`);
        }
      } catch (err) {
        console.error('❌ Fehler beim Initialisieren von Stripe:', err);
        void trackFailedAttempt('initialize_stripe', 'initialize_exception', {
          message: String(err)
        });
        setError(`Netzwerkfehler: ${err}`);
      }
    };

    initializeStripe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ✅ DEBUG: Payment Intent erstellen
  useEffect(() => {
    if (!stripe || !betrag) {
      console.log('⏳ Warte auf:', { 
        stripe: !!stripe, 
        betrag: !!betrag
        // customerEmail entfernt!
      });
      return;
    }

    // ✅ Nur noch wenn User tatsächlich auf "Zahlen" klickt wird Email validiert
    const createPaymentIntent = async () => {
      try {
        console.log('💳 Erstelle Payment Intent...');
        const slug = window.location.pathname.split('/').pop();

        // ✅ FIX: Amount Validation im Frontend
        if (!betrag || betrag <= 0) {
          console.error('❌ Ungültiger Betrag:', betrag);
          void trackFailedAttempt('create_payment_intent', 'invalid_amount', {
            amount: betrag
          });
          setError('Ungültiger Betrag');
          return;
        }

        const amountInCents = Math.round(betrag * 100);
        
        const requestData: Record<string, any> = {
          amount: amountInCents,
          customerEmail: 'placeholder@example.com', // ✅ Placeholder für Payment Intent Creation
          slug,
          provision
        };

        if (!isTestMode && stripeAccountId) {
          requestData.stripeAccountId = stripeAccountId;
        }

        console.log('📤 Request Data:', {
          ...requestData,
          amountOriginal: betrag,
          amountInCents: amountInCents
        });

        const response = await fetch(`${API_URL}/api/zahlung/create-payment-intent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestData),
        });

        console.log('📥 Response Status:', response.status);

        const data = await response.json();
        console.log('📥 Response Data:', data);

        if (!response.ok) {
          console.error('❌ Payment Intent Fehler:', data.error);
          void trackFailedAttempt('create_payment_intent', 'payment_intent_http_error', {
            status: response.status,
            error: data?.error,
            code: data?.code,
            type: data?.type
          });
          setError('Zahlung momentan nicht verfuegbar. Bitte in wenigen Minuten erneut versuchen.');
          return;
        }

        if (!data.clientSecret) {
          console.error('❌ Kein Client Secret erhalten');
          void trackFailedAttempt('create_payment_intent', 'missing_client_secret');
          setError('Kein Client Secret erhalten');
          return;
        }

        setClientSecret(data.clientSecret);
        console.log('✅ Client Secret erhalten:', data.clientSecret.substring(0, 20) + '...');

        // ✅ Elements Configuration
        const elementsConfig = {
          clientSecret: data.clientSecret,
          appearance: {
            theme: 'stripe' as const,
            variables: { 
              colorPrimary: '#1976d2',
              fontFamily: 'system-ui, sans-serif',
              borderRadius: '8px'
            }
          },
          loader: 'auto' as const
        };

        console.log('🎯 Elements Config:', {
          hasClientSecret: !!elementsConfig.clientSecret,
          testMode: isTestMode
        });

        const elementsInstance = stripe.elements(elementsConfig);
        setElements(elementsInstance);

      } catch (err) {
        console.error('❌ Fehler beim Erstellen des Payment Intent:', err);
        void trackFailedAttempt('create_payment_intent', 'create_payment_intent_exception', {
          message: String(err)
        });
        setError(`Fehler: ${err}`);
      }
    };

    createPaymentIntent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stripe, betrag, stripeAccountId, isTestMode]); // ✅ customerEmail dependency entfernt!

  // ✅ BESSER: Separater useEffect für Payment Element
  useEffect(() => {
    if (!elements || !clientSecret) {
      console.log('⏳ Warte auf Payment Element:', { 
        hasElements: !!elements, 
        hasClientSecret: !!clientSecret 
      });
      return;
    }
    setPaymentElementReady(false);
    
    const container = document.getElementById('payment-element');
    if (!container) {
      console.log('⚠️ Payment Element Container nicht gefunden, warte...');
      return;
    }
    
    console.log('🎯 Erstelle Payment Element...');
    
    // ✅ FIX: Entweder address sammeln ODER beim confirmPayment übergeben
    const paymentElementInstance = elements.create('payment', {
      layout: { 
        type: 'tabs',
        defaultCollapsed: false,
        radios: false,
        spacedAccordionItems: true
      },
      fields: {
        billingDetails: {
          name: 'auto',
          email: 'auto',
          address: 'auto' // ✅ ÄNDERN: 'auto' statt 'never'
        }
      },
      terms: {
        sepaDebit: 'always'
      },
      wallets: {
        applePay: 'auto',     // ✅ Apple Pay aktiviert (nur auf Apple-Geräten sichtbar)
        googlePay: 'auto'     // ✅ Google Pay aktiviert (nur auf Android/Chrome)
      }
    });

    paymentElementInstance.on('ready', () => {
      console.log('✅ Payment Element ready');
      setPaymentElementReady(true);
      setPaymentDetailsComplete(false);
    });

    paymentElementInstance.on('change', (event: any) => {
      setPaymentDetailsComplete(!!event.complete);
    });

    paymentElementInstance.on('loaderror', (event: any) => {
      console.error('❌ Payment Element load error:', event);
      setPaymentElementReady(false);
      setError('Das Zahlungsformular konnte nicht vollstaendig geladen werden. Bitte Seite neu laden.');
    });
    
    paymentElementInstance.mount('#payment-element');
    setPaymentElement(paymentElementInstance);
    
    console.log('✅ Payment Element gemountet');
    
    return () => {
      try {
        setPaymentElementReady(false);
        setPaymentDetailsComplete(false);
        paymentElementInstance.unmount();
      } catch (e) {
        // Element bereits unmounted
      }
    };
  }, [elements, clientSecret]);

  // ✅ ALTERNATIVE: Billing Details manuell übergeben
  const handlePayment = async () => {
    if (!stripe || !elements || !clientSecret) {
      void trackFailedAttempt('confirm_payment', 'stripe_not_ready', {
        hasStripe: !!stripe,
        hasElements: !!elements,
        hasClientSecret: !!clientSecret
      });
      setError('Das Zahlungsformular ist noch nicht vollstaendig geladen. Bitte kurz warten und erneut klicken.');
      return;
    }

    if (!paymentElement || !paymentElementReady) {
      void trackFailedAttempt('confirm_payment', 'payment_element_not_ready', {
        hasPaymentElement: !!paymentElement,
        paymentElementReady
      });
      setError('Das Zahlungsformular ist noch nicht bereit. Bitte 1-2 Sekunden warten und erneut versuchen.');
      return;
    }

    setIsProcessing(true);

    try {
      console.log('💳 Starte Payment Confirmation...');

      const { error: submitError } = await elements.submit();
      if (submitError) {
        console.error('❌ Elements Submit Error:', submitError);
        void trackFailedAttempt('confirm_payment', 'elements_submit_error', {
          code: submitError.code,
          type: submitError.type,
          message: submitError.message
        });
        setError(getFriendlyPaymentError(submitError));
        return;
      }
      
      // ✅ FIX: Billing Details explizit übergeben wenn address: 'never'
      const currentSlug = window.location.pathname.split('/').pop() || '';
      const safeReturnUrl = `${window.location.origin}/checkout/${currentSlug}`;
      const confirmConfig = {
        elements,
        confirmParams: {
          return_url: safeReturnUrl,
          receipt_email: customerEmail,
          // ✅ HINZUFÜGEN: Billing Details wenn address: 'never'
          payment_method_data: {
            billing_details: {
              email: customerEmail,
              // Minimale Adresse für Stripe-Compliance
              address: {
                country: 'DE' // Deutschland als Standard
              }
            }
          }
        },
        redirect: 'if_required' as const
      };

      console.log('🔗 Payment Config:', {
        hasElements: !!confirmConfig.elements,
        returnUrl: confirmConfig.confirmParams.return_url,
        email: confirmConfig.confirmParams.receipt_email
      });
      
      const { error, paymentIntent } = await stripe.confirmPayment(confirmConfig);
      
      if (error) {
        console.error('❌ Payment Error:', error);
        void trackFailedAttempt('confirm_payment', 'stripe_confirm_error', {
          code: error.code,
          declineCode: error.decline_code,
          type: error.type,
          message: error.message,
          paymentIntentId: paymentIntent?.id || null,
          paymentStatus: paymentIntent?.status || null
        });
        setError(getFriendlyPaymentError(error));
      } else if (paymentIntent && paymentIntent.status === 'succeeded') {
        console.log('✅ Payment successful:', paymentIntent.id);
        onPaymentSuccess(betrag!, customerEmail);
      } else {
        console.log('⏳ Payment Status:', paymentIntent?.status);
        if (paymentIntent?.status === 'processing') {
          onPaymentSuccess(betrag!, customerEmail);
        } else {
          void trackFailedAttempt('confirm_payment', 'unexpected_payment_status', {
            paymentIntentId: paymentIntent?.id || null,
            paymentStatus: paymentIntent?.status || null
          });
          setError(`Zahlung nicht abgeschlossen (Status: ${paymentIntent?.status || 'unbekannt'})`);
        }
      }
    } catch (err: any) {
      console.error('❌ Payment Exception:', err);
      void trackFailedAttempt('confirm_payment', 'confirm_payment_exception', {
        message: err?.message || 'Unbekannter Fehler',
        type: err?.type || null,
        code: err?.code || null
      });
      setError('Zahlung fehlgeschlagen: ' + (err?.message || 'Unbekannter Fehler'));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Box sx={{ mt: 4 }}>
      {/* ✅ DEBUG: Error-Anzeige */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* ✅ DEBUG: Loading-Anzeige */}
      {!stripe && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CircularProgress size={20} />
            <span>Lade Stripe...</span>
          </Box>
        </Alert>
      )}

      {isTestMode && (
        <Alert 
          severity="warning" 
          sx={{ 
            mb: 2,
            backgroundColor: '#fff3e0',
            borderColor: '#ff9800',
            '& .MuiAlert-icon': { color: '#ff9800' }
          }}
        >
          🧪 <strong>TEST-MODUS</strong>: Verwenden Sie Testkarte <code>4242 4242 4242 4242</code>
        </Alert>
      )}
      
      <TextField
        label="E-Mail-Adresse"
        type="email"
        value={customerEmail}
        onChange={(e) => setCustomerEmail(e.target.value)}
        required
        fullWidth
        sx={{ mb: 3 }}
      />

      {/* Stripe Payment Element Container */}
      {clientSecret && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ mb: 2 }}>
            Zahlungsmethode wählen
          </Typography>
          <Box 
            id="payment-element"
            sx={{
              padding: 2,
              border: '1px solid #e0e0e0',
              borderRadius: 2,
              backgroundColor: '#fafafa',
              minHeight: '200px' // ✅ NEU: Mindesthöhe für bessere Sichtbarkeit
            }}
          />
        </Box>
      )}
      
      <Button
        variant="contained"
        size="large"
        sx={{
          borderRadius: 2,
          px: 4,
          py: 1.5,
          backgroundColor: isTestMode ? '#ff9800' : '#1976d2',
          color: '#fff',
          fontWeight: 600,
          textTransform: 'none',
          boxShadow: 3,
          '&:hover': { 
            backgroundColor: isTestMode ? '#f57c00' : '#1565c0',
            boxShadow: 4
          },
          '&:disabled': {
            backgroundColor: '#ccc',
            color: '#666'
          },
          mt: 2,
          width: '100%'
        }}
        onClick={handlePayment}
        disabled={isProcessing || !clientSecret || isEmailMissing || isPaymentMethodMissing || !!error || !paymentElementReady}
      >
        {isProcessing ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CircularProgress size={20} color="inherit" />
            Zahlung wird verarbeitet...
          </Box>
        ) : (
          <>
            {isTestMode ? '🧪 Test-Zahlung durchführen' : '💳 Zahlung abschließen'}
            {betrag && ` (${betrag}€)`}
          </>
        )}
      </Button>

      {showCheckoutHint && (
        <Alert
          severity="warning"
          sx={{
            mt: 1.25,
            py: 0.25,
            borderRadius: 2,
            border: '1px solid #f6c453',
            background: 'linear-gradient(180deg, #fff8e1 0%, #fff3cd 100%)',
            color: '#8a5a00',
            '& .MuiAlert-message': {
              width: '100%',
              textAlign: 'center',
              fontWeight: 600
            }
          }}
        >
          {checkoutHintText}
        </Alert>
      )}

      {isTestMode && (
        <Typography 
          variant="caption" 
          sx={{ 
            display: 'block', 
            mt: 1, 
            color: '#ff9800',
            fontWeight: 600,
            textAlign: 'center'
          }}
        >
          Dies ist eine Test-Transaktion - kein echtes Geld wird abgebucht
        </Typography>
      )}
    </Box>
  );
}

function SuccessPage({ 
  purchasedBetrag, 
  selectedDienstleistung, 
  checkoutData,
  customerEmail
}: { 
  purchasedBetrag: number, 
  selectedDienstleistung?: { shortDesc: string; longDesc: string; price: string } | null,
  checkoutData: CheckoutData,
  customerEmail: string
}) {
  const [isSending, setIsSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [downloadLink, setDownloadLink] = useState<string>('');
  const [pdfGenerated, setPdfGenerated] = useState(false);
  const hasSentRef = useRef(false);

  // ✅ ÄNDERUNG: Keine sessionId mehr - verwende paymentIntentId oder Timestamp
  const paymentId = `payment_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const sentKey = `gutschein_sent_${paymentId}`;

  useEffect(() => {
    // ✅ ÄNDERUNG: Keine sessionId-Checks mehr
    if (localStorage.getItem(sentKey)) return;
    if (hasSentRef.current) return;
    if (!purchasedBetrag || !customerEmail) return;
    
    hasSentRef.current = true;

    const sendGutscheinEmail = async () => {
      setIsSending(true);
      
      try {
        const gutscheinCode = generateGutscheinCode();
        
        console.log('🎨 Generiere PDF...');
        const pdfBlob = await generateGutscheinPDF({
          unternehmen: checkoutData.unternehmensname,
          betrag: selectedDienstleistung ? '' : purchasedBetrag.toString(),
          gutscheinCode,
          ausstelltAm: new Date().toLocaleDateString(),
          website: checkoutData.website,
          bildURL: checkoutData.bildURL,
          dienstleistung: selectedDienstleistung
            ? {
                shortDesc: selectedDienstleistung.shortDesc,
                longDesc: selectedDienstleistung.longDesc,
              }
            : undefined,
          gutscheinDesignURL: checkoutData.gutscheinURL,
          designConfig: checkoutData.designConfig
        });

        console.log('📤 Lade PDF zu Firebase hoch...');
        const fileName = `${checkoutData.slug}_${gutscheinCode}_${Date.now()}.pdf`;
        const downloadURL = await uploadPDFToStorage(pdfBlob, fileName);
        
        console.log('💾 Speichere Download-Link...');
        const linkId = await saveGutscheinLink({
          gutscheinCode,
          downloadURL,
          betrag: purchasedBetrag,
          empfaengerEmail: customerEmail,
          unternehmensname: checkoutData.unternehmensname,
          slug: checkoutData.slug,
          createdAt: new Date().toISOString(),
          dienstleistung: selectedDienstleistung?.shortDesc || undefined,
          paymentIntentId: paymentId // ✅ ÄNDERUNG: paymentIntentId statt sessionId
        });

        const publicDownloadLink = `${API_URL}/api/gutscheine/download/${linkId}`;
        setDownloadLink(publicDownloadLink);
        setPdfGenerated(true);

        // E-Mail-Versand mit deiner Provision (bleibt gleich!)
        const pdfArrayBuffer = await pdfBlob.arrayBuffer();
        function arrayBufferToBase64(buffer: ArrayBuffer) {
          let binary = '';
          const bytes = new Uint8Array(buffer);
          const len = bytes.byteLength;
          for (let i = 0; i < len; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          return window.btoa(binary);
        }
        const pdfBase64 = arrayBufferToBase64(pdfArrayBuffer);

        const emailData = {
          empfaengerEmail: customerEmail,
          unternehmensname: checkoutData.unternehmensname,
          gutscheinCode,
          betrag: purchasedBetrag,
          dienstleistung: selectedDienstleistung,
          pdfBuffer: pdfBase64,
          paymentIntentId: paymentId, // ✅ ÄNDERUNG: paymentIntentId statt stripeSessionId
          slug: checkoutData.slug,
          downloadLink: publicDownloadLink
        };

        // E-Mail senden (gleich wie vorher)
        fetch(`${API_URL}/api/gutscheine/send-gutschein`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(emailData),
        })
        .then(async (response) => {
          if (response.ok) {
            setEmailSent(true);
            localStorage.setItem(sentKey, 'true');
            
            // ✅ PROVISION: Deine bestehende Logik bleibt gleich!
            await saveSoldGutscheinToShop({
              gutscheinCode,
              betrag: purchasedBetrag,
              kaufdatum: new Date().toISOString(),
              empfaengerEmail: customerEmail,
              slug: checkoutData.slug,
              provision: checkoutData.Provision // ✅ Provision bleibt gleich
            });

            if (checkoutData.userId) {
              await updateUserEinnahmenStats({
                userId: checkoutData.userId,
                betrag: purchasedBetrag,
                dienstleistung: selectedDienstleistung?.shortDesc,
                isFreierBetrag: !selectedDienstleistung,
                provision: checkoutData.Provision // ✅ Provision bleibt gleich
              });
            }

            await saveAdminStats({
              adminId: 'globalAdmin',
              gutschein: {
                gutscheinCode,
                betrag: purchasedBetrag,
                kaufdatum: new Date().toISOString(),
                empfaengerEmail: customerEmail,
                dienstleistung: selectedDienstleistung?.shortDesc,
              }
            });
          }
        });

      } catch (error: any) {
        console.error('❌ Fehler bei PDF-Erstellung:', error);
      } finally {
        setIsSending(false);
      }
    };

    sendGutscheinEmail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purchasedBetrag, customerEmail]); // ✅ ÄNDERUNG: sessionId dependency entfernt

  const generateGutscheinCode = () => {
    return 'GS-' + Math.random().toString(36).substr(2, 9).toUpperCase();
  };

  // Download-Handler
  const handleDownload = async () => {
    if (!downloadLink) return;
    
    try {
      const response = await fetch(downloadLink);
      const data = await response.json();
      
      if (data.success && data.downloadURL) {
        window.open(data.downloadURL, '_blank');
      } else {
        alert('Download-Link nicht verfügbar');
      }
    } catch (error) {
      console.error('Download-Fehler:', error);
      alert('Fehler beim Download');
    }
  };

  // ✅ FIX: Conditional Return NACH useEffect
  if (!purchasedBetrag || !customerEmail) {
    return (
      <Box sx={{ mt: 4, textAlign: 'center' }}>
        <Typography variant="h4" sx={{ fontWeight: 700, mb: 2, color: '#4caf50' }}>
          Zahlung erfolgreich!
        </Typography>
        <Typography variant="body1" sx={{ mb: 4, color: 'grey.600' }}>
          Ihr Gutschein wird verarbeitet...
        </Typography>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ mt: 4, textAlign: 'center' }}>
      <Typography variant="h4" sx={{ fontWeight: 700, mb: 2, color: '#4caf50' }}>
        Vielen Dank für Ihren Einkauf!
      </Typography>
      <Typography variant="h6" sx={{ mb: 2, color: 'grey.700' }}>
        {selectedDienstleistung 
          ? `Ihr Gutschein für: ${selectedDienstleistung.shortDesc}` 
          : `Ihr Wertgutschein über ${purchasedBetrag}€`}
      </Typography>
      <Typography variant="body1" sx={{ mb: 4, color: 'grey.600' }}>
        Wir freuen uns auf Ihren Besuch!
      </Typography>
      
      {/* NEU: Verschiedene Status-Anzeigen */}
      {isSending && !pdfGenerated && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CircularProgress size={20} />
            <span>Gutschein wird erstellt...</span>
          </Box>
        </Alert>
      )}

      {/* NEU: PDF fertig, aber E-Mail wird noch versendet */}
      {isSending && pdfGenerated && !emailSent && (
        <Alert severity="success" sx={{ mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <span>✅ Gutschein erstellt! E-Mail wird versendet...</span>
            <CircularProgress size={16} />
          </Box>
        </Alert>
      )}
      
      {emailSent && (
        <Alert severity="success" sx={{ mb: 2 }}>
          ✅ Gutschein wurde erfolgreich an {customerEmail} gesendet!
        </Alert>
      )}
      
      {/* NEU: Download-Button erscheint SOFORT nach PDF-Erstellung */}
      {pdfGenerated && downloadLink && (
        <Box sx={{ mt: 3, display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {emailSent 
              ? "Sie können Ihren Gutschein auch direkt herunterladen:" 
              : "Ihr Gutschein ist bereit zum Download (E-Mail folgt):"}
          </Typography>
          <Button
            variant="contained"
            color="primary"
            size="large"
            onClick={handleDownload}
            sx={{
              borderRadius: 2,
              px: 4,
              py: 1.5,
              fontWeight: 600,
              textTransform: 'none',
              backgroundColor: '#1976d2',
              boxShadow: 3,
              '&:hover': { 
                backgroundColor: '#1565c0',
                boxShadow: 4
              },
            }}
          >
            📄 Gutschein jetzt herunterladen
          </Button>
          
          {!emailSent && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
              Der Download ist sofort verfügbar, auch wenn die E-Mail noch versendet wird.
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
}

// Hilfsfunktion für Hit-Tracking
const trackWebsiteHit = async (userId: string) => {
  const now = new Date();
  const monat = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const userRef = doc(db, 'users', userId);

  await updateDoc(userRef, {
    'Einnahmen.gesamtHits': increment(1),
    [`Einnahmen.monatlich.${monat}.hits`]: increment(1),
  });
  await saveAdminHit('globalAdmin'); // <--- NEU: Admin-Hit speichern
};

export default function GutscheinLandingPage() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const [checkoutData, setCheckoutData] = useState<CheckoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  
  const [betrag, setBetrag] = useState<number | null>(null);
  const [selectedDienstleistung, setSelectedDienstleistung] = useState<{ shortDesc: string; longDesc: string; price: string; varianteName?: string } | null>(null);
  const [purchasedBetrag, setPurchasedBetrag] = useState<number>(0);
  const [expandedAccordion, setExpandedAccordion] = useState<string | false>(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showSuccessPage, setShowSuccessPage] = useState(false);
  const [gutscheinType, setGutscheinType] = useState<'wert' | 'dienstleistung'>('wert');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [prefillTitel, setPrefillTitel] = useState<string>('');
  const hitTrackedRef = useRef(false);
  const prefillAppliedRef = useRef(false);

  // Lade Daten basierend auf Slug
  useEffect(() => {
    const loadData = async () => {
      if (!slug) {
        setError('Kein Slug in der URL gefunden');
        setLoading(false);
        return;
      }

      try {
        const data = await loadCheckoutDataBySlug(slug);
        if (data) {
          setCheckoutData(data);
          // Nur Hit zählen, wenn KEIN Stripe-Redirect (success) vorliegt und noch nicht getrackt
          const params = new URLSearchParams(window.location.search);
          if (!params.get('success') && data.userId && !hitTrackedRef.current) {
            hitTrackedRef.current = true;
            trackWebsiteHit(data.userId);
          }
        } else {
          setError('Unternehmen nicht gefunden');
        }
      } catch (err) {
        console.error('Fehler beim Laden der Checkout-Daten:', err);
        setError('Fehler beim Laden der Daten');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [slug]);

  useEffect(() => {
    if (!checkoutData || prefillAppliedRef.current) return;

    const params = new URLSearchParams(location.search);
    const titelParam = params.get('titel')?.trim();
    const betragParam = params.get('betrag');
    const shouldOpenPayment = params.get('openPayment') === '1';
    let hasPrefillSelection = false;

    if (titelParam) {
      const normalizedTitle = titelParam.toLowerCase();
      setPrefillTitel(titelParam);

      for (let i = 0; i < checkoutData.dienstleistungen.length; i++) {
        const dienstleistung: any = checkoutData.dienstleistungen[i];

        if (dienstleistung.varianten && dienstleistung.varianten.length > 0) {
          const matchedVariante = dienstleistung.varianten.find((variante: any) =>
            `${dienstleistung.shortDesc} - ${variante.name}`.toLowerCase() === normalizedTitle
          );

          if (matchedVariante) {
            setGutscheinType('dienstleistung');
            setExpandedAccordion(`panel${i}`);
            setSelectedDienstleistung({
              shortDesc: `${dienstleistung.shortDesc} - ${matchedVariante.name}`,
              longDesc: matchedVariante.beschreibung || dienstleistung.longDesc,
              price: matchedVariante.preis,
              varianteName: matchedVariante.name
            });
            setBetrag(Number(matchedVariante.preis));
            hasPrefillSelection = true;
            break;
          }
        }

        if ((dienstleistung.shortDesc || '').toLowerCase() === normalizedTitle) {
          setGutscheinType('dienstleistung');
          setSelectedDienstleistung({
            shortDesc: dienstleistung.shortDesc,
            longDesc: dienstleistung.longDesc,
            price: dienstleistung.price
          });
          setBetrag(Number(dienstleistung.price));
          hasPrefillSelection = true;
          break;
        }
      }
    }

    if (!hasPrefillSelection && betragParam && checkoutData.customValue) {
      const parsedBetrag = Number(betragParam);
      if (Number.isFinite(parsedBetrag) && parsedBetrag > 0) {
        setGutscheinType('wert');
        setSelectedDienstleistung(null);
        setBetrag(parsedBetrag);
        hasPrefillSelection = true;
      }
    }

    if (hasPrefillSelection && shouldOpenPayment) {
      setShowPaymentForm(true);
    }

    prefillAppliedRef.current = true;
  }, [checkoutData, location.search]);

  // ✅ NEU: Einfacher Payment Success Handler
  const handlePaymentSuccess = (betrag: number, email: string) => {
    setPurchasedBetrag(betrag);
    setCustomerEmail(email);
    setShowSuccessPage(true);
    // Keine URL-Parameter oder Session-Handling mehr nötig!
  };

  // Loading State
  if (loading) {
    return (
      <Box sx={{ 
        display: 'flex',
        justifyContent: 'center', 
        alignItems: 'center', 
        minHeight: '100vh',
        flexDirection: 'column',
        gap: 2
      }}>
        <CircularProgress />
        <Typography>Lade Gutschein-Daten...</Typography>
      </Box>
    );
  }

  // Error State
  if (error || !checkoutData) {
    return (
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        minHeight: '100vh',
        flexDirection: 'column',
        gap: 2
      }}>
        <Alert severity="error">{error || 'Unternehmen nicht gefunden'}</Alert>
        <Typography>Bitte überprüfen Sie die URL</Typography>
      </Box>
    );
  }

  // Prüfe verfügbare Optionen
  const hasWertGutschein = checkoutData.customValue;
  const hasDienstleistungGutschein = checkoutData.dienstleistungen.length > 0;
  const hasBoth = hasWertGutschein && hasDienstleistungGutschein;

  const getBeschreibung = () => {
    if (hasBoth) {
      return gutscheinType === 'wert' 
        ? "Geben Sie einen beliebigen Betrag für Ihren Wertgutschein ein. Für alle Angebote möglich."
        : "Verschenken Sie eine spezifische Dienstleistung - der perfekte Gutschein für jeden Anlass.";
    } else if (hasWertGutschein) {
      return "Geben Sie einen beliebigen Betrag für Ihren Wertgutschein ein. Kann für alle Produkte und Dienstleistungen verwendet werden.";
    } else if (hasDienstleistungGutschein) {
      return "Verschenken Sie eine spezifische Dienstleistung - der perfekte Gutschein für jeden Anlass.";
    }
    return "Ihr Gutschein kann direkt nach dem Kauf per E-Mail versendet oder ausgedruckt werden.";
  };

  const handleWeiterZurBestellung = () => {
    if (!betrag) {
      alert('Bitte wählen Sie einen Betrag oder eine Dienstleistung aus.');
      return;
    }
    // Dienstleistung im LocalStorage sichern
    if (selectedDienstleistung) {
      localStorage.setItem('selectedDienstleistung', JSON.stringify(selectedDienstleistung));
    } else {
      localStorage.removeItem('selectedDienstleistung');
    }
    setShowPaymentForm(true);
  };

  const handleDienstleistungSelect = (dienstleistung: { shortDesc: string; longDesc: string; price: string; varianteName?: string }) => {
    setBetrag(Number(dienstleistung.price));
    setSelectedDienstleistung(dienstleistung);
  };

  const handleVarianteSelect = (dienstleistung: any, variante: any) => {
    setBetrag(Number(variante.preis));
    setSelectedDienstleistung({
      shortDesc: `${dienstleistung.shortDesc} - ${variante.name}`,
      longDesc: variante.beschreibung || dienstleistung.longDesc,
      price: variante.preis,
      varianteName: variante.name
    });
  };

  const handleToggleChange = (event: React.MouseEvent<HTMLElement>, newType: 'wert' | 'dienstleistung') => {
    if (newType) {
      setGutscheinType(newType);
      setBetrag(null);
      setSelectedDienstleistung(null);
    }
  };

  const selectedLabel = selectedDienstleistung?.shortDesc || prefillTitel;
  const isWidgetFlow = (new URLSearchParams(location.search).get('source') || '').startsWith('widget-');

  return (
      <Box sx={{ minHeight: '100vh', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: { xs: 'column', md: 'row' } }}>
        <TopLeftLogo />

        <Box
          sx={{
            width: { xs: '100%', md: '50%' },
            backgroundColor: '#fff',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            p: { xs: 4, md: 8 },
          }}
        >
          <Box sx={{ maxWidth: '450px', width: '100%', textAlign: { xs: 'center', md: 'left' }, mt: { xs: 12, md: 6 } }}>
            {!showSuccessPage ? (
              <>
                <Typography variant="h5" sx={{ fontWeight: 500, mb: 1, color: 'grey.600' }}>
                  Gutschein für
                </Typography>
                <Typography variant="h3" sx={{ fontWeight: 700, mb: 4, color: 'grey.800' }}>
                  {checkoutData.unternehmensname}
                </Typography>

                {!isWidgetFlow && (
                  <Typography variant="body1" sx={{ color: 'grey.700', mb: 4, lineHeight: 1.6 }}>
                    {getBeschreibung()}
                  </Typography>
                )}

                {/* Toggle für beide Optionen */}
                {!isWidgetFlow && hasBoth && (
                  <Box sx={{ mb: 4, display: 'flex', justifyContent: 'center' }}>
                    <ToggleButtonGroup
                      value={gutscheinType}
                      exclusive
                      onChange={handleToggleChange}
                      sx={{ 
                        mb: 2,
                        '& .MuiToggleButton-root': {
                          borderRadius: '8px',
                          px: 3,
                          py: 1,
                          textTransform: 'none',
                          fontWeight: 600,
                        }
                      }}
                    >
                      <ToggleButton value="wert">Wertgutschein</ToggleButton>
                      <ToggleButton value="dienstleistung">Dienstleistung</ToggleButton>
                    </ToggleButtonGroup>
                  </Box>
                )}

                {!showPaymentForm && (
                  <Box sx={{ minHeight: '200px', mb: 4 }}>
                    {/* Wertgutschein */}
                    {gutscheinType === 'wert' && hasWertGutschein && (
                      <Box>
                        <Typography variant="body1" sx={{ fontWeight: 700, mb: 2 }}>
                          Welchen Betrag möchten Sie schenken?
                        </Typography>
                        <Box sx={{ display: 'flex', justifyContent: { xs: 'center', md: 'flex-start' }, alignItems: 'center' }}>
                          <input
                            type="number"
                            placeholder="Betrag eingeben"
                            value={betrag || ''}
                            onChange={(e) => {
                              setBetrag(Number(e.target.value));
                              setSelectedDienstleistung(null);
                            }}
                            style={{
                              padding: '1rem',
                              borderRadius: '8px',
                              border: '1px solid #ccc',
                              width: '250px',
                              fontSize: '1.1rem',
                              marginRight: '0.5rem',
                            }}
                          />
                          <Typography variant="body1" sx={{ fontSize: '1.2rem', fontWeight: 600 }}>€</Typography>
                        </Box>
                      </Box>
                    )}

                    {/* Dienstleistungen */}
                    {((hasBoth && gutscheinType === 'dienstleistung') || (!hasWertGutschein && hasDienstleistungGutschein)) && (
                      <Box>
                        <Typography variant="body1" sx={{ fontWeight: 700, mb: 2 }}>
                          Welche Dienstleistung möchten Sie verschenken?
                        </Typography>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {checkoutData.dienstleistungen.map((dienstleistung: any, index) => {
                            // Prüfe ob Dienstleistung Varianten hat
                            if (dienstleistung.varianten && dienstleistung.varianten.length > 0) {
                              // Dienstleistung mit Varianten - zeige Accordion
                              return (
                                <Accordion
                                  key={index}
                                  expanded={expandedAccordion === `panel${index}`}
                                  onChange={(e, isExpanded) => setExpandedAccordion(isExpanded ? `panel${index}` : false)}
                                  sx={{
                                    borderRadius: '8px !important',
                                    boxShadow: 1,
                                    '&:before': { display: 'none' },
                                    mb: 0
                                  }}
                                >
                                  <AccordionSummary
                                    expandIcon={<ExpandMore />}
                                    sx={{
                                      fontWeight: 700,
                                      '& .MuiAccordionSummary-content': {
                                        my: 1.5
                                      }
                                    }}
                                  >
                                    <Typography sx={{ fontWeight: 600 }}>{dienstleistung.shortDesc}</Typography>
                                  </AccordionSummary>
                                  <AccordionDetails sx={{ pt: 0, pb: 2 }}>
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                      {dienstleistung.varianten.map((variante: any, vIndex: number) => {
                                        const isSelected = selectedDienstleistung?.shortDesc === `${dienstleistung.shortDesc} - ${variante.name}`;
                                        return (
                                          <Button
                                            key={vIndex}
                                            variant={isSelected ? "contained" : "outlined"}
                                            onClick={() => handleVarianteSelect(dienstleistung, variante)}
                                            sx={{
                                              borderRadius: 2,
                                              px: 3,
                                              py: 1.5,
                                              textTransform: 'none',
                                              textAlign: 'left',
                                              justifyContent: 'space-between',
                                              display: 'flex',
                                              fontWeight: 500,
                                              boxShadow: isSelected ? 3 : 0,
                                              borderColor: '#bdbdbd',
                                              backgroundColor: isSelected ? '#1976d2' : '#fff',
                                              color: isSelected ? '#fff' : '#222',
                                              '&:hover': {
                                                backgroundColor: isSelected ? '#1565c0' : '#f5f5f5',
                                                boxShadow: 2,
                                              },
                                            }}
                                          >
                                            <span>{variante.name}</span>
                                            <span style={{ fontWeight: 700 }}>{variante.preis}€</span>
                                          </Button>
                                        );
                                      })}
                                    </Box>
                                  </AccordionDetails>
                                </Accordion>
                              );
                            } else {
                              // Flache Dienstleistung ohne Varianten (wie bisher)
                              return (
                                <Button
                                  key={index}
                                  variant={selectedDienstleistung?.shortDesc === dienstleistung.shortDesc ? "contained" : "outlined"}
                                  onClick={() => handleDienstleistungSelect(dienstleistung)}
                                  sx={{
                                    borderRadius: 2,
                                    px: 3,
                                    py: 2,
                                    textTransform: 'none',
                                    textAlign: 'left',
                                    justifyContent: 'space-between',
                                    display: 'flex',
                                    fontWeight: 600,
                                    width: '100%',
                                    minWidth: '220px',
                                    boxShadow: selectedDienstleistung?.shortDesc === dienstleistung.shortDesc ? 4 : 1,
                                    borderColor: '#bdbdbd',
                                    backgroundColor: selectedDienstleistung?.shortDesc === dienstleistung.shortDesc ? '#e3f2fd' : '#fff',
                                    color: '#222',
                                    transition: 'all 0.2s',
                                    '&:hover': {
                                      backgroundColor: '#f5f5f5',
                                      boxShadow: 3,
                                    },
                                  }}
                                >
                                  <span>{dienstleistung.shortDesc}</span>
                                  <span style={{ fontWeight: 700 }}>{dienstleistung.price}€</span>
                                </Button>
                              );
                            }
                          })}
                        </Box>
                      </Box>
                    )}

                    {/* Hinweis, falls nichts verfügbar */}
                    {!hasWertGutschein && !hasDienstleistungGutschein && (
                      <Typography variant="body2" color="text.secondary">
                        Es sind aktuell keine Gutscheine verfügbar.
                      </Typography>
                    )}

                    {/* Weiter zur Bestellung Button */}
                    {!showPaymentForm && (
                      <Box sx={{ mt: 3, display: 'flex', justifyContent: { xs: 'flex-start', md: 'flex-start' } }}>
                        <Button
                          variant="contained"
                          color="primary"
                          size="large"
                          sx={{
                            borderRadius: 2,
                            px: 4,
                            py: 1.5,
                            fontWeight: 600,
                            boxShadow: 2,
                            textTransform: 'none',
                            backgroundColor: '#1976d2',
                            '&:hover': { backgroundColor: '#1565c0' },
                          }}
                          onClick={handleWeiterZurBestellung}
                          disabled={
                            (gutscheinType === 'wert' && (!betrag || betrag <= 0)) ||
                            (gutscheinType === 'dienstleistung' && !selectedDienstleistung)
                          }
                        >
                          Jetzt zahlen
                        </Button>
                      </Box>
                    )}
                  </Box>
                )}

                {showPaymentForm && (
                  <>
                    <Box
                      sx={{
                        mb: 2,
                        p: 2,
                        border: '1px solid #e0e0e0',
                        borderRadius: 2,
                        backgroundColor: '#f8f9fb'
                      }}
                    >
                      <Typography variant="body2" sx={{ color: 'grey.700', mb: 0.5 }}>
                        Ausgewählter Gutschein
                      </Typography>
                      <Typography variant="h6" sx={{ fontWeight: 700, color: 'grey.900' }}>
                        {selectedLabel || 'Wertgutschein'}
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 600, color: '#1976d2' }}>
                        {betrag ? `${betrag}€` : '-'}
                      </Typography>
                    </Box>

                    <PaymentForm
                      betrag={betrag}
                      onPaymentSuccess={handlePaymentSuccess}
                      stripeAccountId={checkoutData.StripeAccountId}
                      provision={checkoutData.Provision || 0.08} // <--- NEU
                    />
                  </>
                )}
              </>
            ) : (
              // ✅ FIX: Success Page auch ohne vollständige Daten anzeigen
              <SuccessPage 
                purchasedBetrag={purchasedBetrag} 
                selectedDienstleistung={selectedDienstleistung}
                checkoutData={checkoutData}
                customerEmail={customerEmail}
              />
            )}
          </Box>
        </Box>

        {/* Hintergrundbild */}
        <Box
          sx={{
            width: { xs: '100%', md: '50%' },
            position: { xs: 'relative', md: 'fixed' }, // Fixed on desktop, relative on mobile
            right: { md: 0 }, // Stick to right side on desktop
            top: { md: 0 }, // Start from top on desktop
            height: { xs: '300px', md: '100vh' }, // Full viewport height on desktop
            backgroundImage: checkoutData.bildURL ? `url(${checkoutData.bildURL})` : 'none',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundColor: '#222',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            p: 2,
            zIndex: 1, // Keep
          }}
        >
        </Box>
      </Box>
  );
}
