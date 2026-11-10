'use client';

import { startTransition, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { doc, increment, updateDoc } from 'firebase/firestore';
import { collection, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { CheckoutData, Dienstleistung, DienstleistungVariante, loadCheckoutDataBySlug } from '../lib/checkoutData';
import PaymentForm from './PaymentForm';
import SuccessExperience from './SuccessExperience';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (
  process.env.NODE_ENV === 'development' ? 'http://localhost:8080' : 'https://gutschein-backend.fly.dev'
);

type SelectedDienstleistung = {
  shortDesc: string;
  longDesc: string;
  price: string;
  varianteName?: string;
};
type CheckoutInfoDialog = {
  title: string;
  description: string;
  service: Dienstleistung;
  variant?: DienstleistungVariante;
};

type Props = {
  slug: string;
  search: string;
};

function checkoutInfoText(service: Dienstleistung, variant?: DienstleistungVariante) {
  const serviceDescription = service.longDesc.trim() === service.shortDesc.trim() ? '' : service.longDesc.trim();
  return [serviceDescription, variant?.beschreibung?.trim()].filter(Boolean).join('\n\n');
}

async function trackWebsiteHit(userId: string) {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const day = `${now.getFullYear()}-${String(now.getDate()).padStart(2, '0')}`;

  await updateDoc(doc(db, 'users', userId), {
    'Einnahmen.gesamtHits': increment(1),
    [`Einnahmen.monatlich.${month}.hits`]: increment(1),
  });

  const statsRef = doc(db, 'admin_stats', 'globalAdmin');
  await setDoc(statsRef, { gesamtHits: increment(1) }, { merge: true });
  await setDoc(doc(collection(statsRef, 'Details'), month), { monatsHits: increment(1) }, { merge: true });
  await setDoc(doc(collection(statsRef, 'Details', month, 'Tage'), day), { tagesHits: increment(1) }, { merge: true });
}

export default function CheckoutExperience({ slug, search }: Props) {
  const routeParams = new URLSearchParams(search);
  const redirectedPaymentIntentId = routeParams.get('payment_intent') || '';
  const redirectSucceeded = routeParams.get('redirect_status') === 'succeeded' && Boolean(redirectedPaymentIntentId);
  const [checkoutData, setCheckoutData] = useState<CheckoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [betrag, setBetrag] = useState<number | null>(null);
  const [wertBetrag, setWertBetrag] = useState<number | null>(null);
  const [selectedDienstleistung, setSelectedDienstleistung] = useState<SelectedDienstleistung | null>(null);
  const [infoDialog, setInfoDialog] = useState<CheckoutInfoDialog | null>(null);
  const [gutscheinType, setGutscheinType] = useState<'wert' | 'dienstleistung'>('wert');
  const [expandedAccordion, setExpandedAccordion] = useState<string | false>(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showSuccessPage, setShowSuccessPage] = useState(redirectSucceeded);
  const [demoPaymentCompleted, setDemoPaymentCompleted] = useState(false);
  const [demoEmail, setDemoEmail] = useState('');
  const [demoPaymentSending, setDemoPaymentSending] = useState(false);
  const [demoAccountHolder, setDemoAccountHolder] = useState('Max Muster');
  const [demoIban, setDemoIban] = useState('DE00000000');
  const [demoPaymentError, setDemoPaymentError] = useState('');
  const [purchasedBetrag, setPurchasedBetrag] = useState(0);
  const [paymentIntentId, setPaymentIntentId] = useState(redirectedPaymentIntentId);
  const activePaymentIntentId = paymentIntentId || redirectedPaymentIntentId;
  const isSuccessPage = checkoutData ? !checkoutData.isDemo && (showSuccessPage || redirectSucceeded) : false;
  const isDemoSuccessPage = checkoutData?.isDemo === true && demoPaymentCompleted;
  const [prefillTitel, setPrefillTitel] = useState('');
  const hitTrackedRef = useRef(false);
  const prefillAppliedRef = useRef(false);

  useEffect(() => {
    let active = true;

    const loadData = async () => {
      try {
        const data = await loadCheckoutDataBySlug(slug);
        if (!active) return;
        if (!data) {
          setLoadError('Unternehmen nicht gefunden');
          return;
        }

        setCheckoutData(data);
        if (!data.isDemo && !new URLSearchParams(search).has('success') && data.userId && !hitTrackedRef.current) {
          hitTrackedRef.current = true;
          void trackWebsiteHit(data.userId).catch((error) => console.error('Checkout-Hit konnte nicht gespeichert werden:', error));
        }
      } catch (error) {
        console.error('Fehler beim Laden der Checkout-Daten:', error);
        if (active) setLoadError('Fehler beim Laden der Daten');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadData();
    return () => { active = false; };
  }, [slug, search]);

  useEffect(() => {
    if (!checkoutData || prefillAppliedRef.current) return;

    const params = new URLSearchParams(search);
    const titleParam = params.get('titel')?.trim();
    const amountParam = params.get('betrag');
    const shouldOpenPayment = params.get('openPayment') === '1';
    let hasPrefillSelection = false;
    let prefilledService: SelectedDienstleistung | null = null;
    let prefilledAmount: number | null = null;
    let prefilledServiceIndex: number | null = null;

    if (titleParam) {
      const normalizedTitle = titleParam.toLowerCase();

      for (let index = 0; index < checkoutData.dienstleistungen.length; index += 1) {
        const service = checkoutData.dienstleistungen[index];
        const matchingVariant = service.varianten?.find((variant) =>
          `${service.shortDesc} - ${variant.name}`.toLowerCase() === normalizedTitle
        );

        if (matchingVariant) {
          prefilledServiceIndex = index;
          prefilledService = {
            shortDesc: `${service.shortDesc} - ${matchingVariant.name}`,
            longDesc: checkoutInfoText(service, matchingVariant) || service.longDesc,
            price: matchingVariant.preis,
            varianteName: matchingVariant.name,
          };
          prefilledAmount = Number(matchingVariant.preis);
          hasPrefillSelection = true;
          break;
        }

        if (service.shortDesc.toLowerCase() === normalizedTitle) {
          prefilledService = {
            shortDesc: service.shortDesc,
            longDesc: service.longDesc,
            price: service.price || '',
          };
          prefilledAmount = Number(service.price);
          hasPrefillSelection = true;
          break;
        }
      }
    }

    if (!hasPrefillSelection && amountParam && checkoutData.customValue) {
      const parsedAmount = Number(amountParam);
      if (Number.isFinite(parsedAmount) && parsedAmount > 0) {
        prefilledService = null;
        prefilledAmount = parsedAmount;
        hasPrefillSelection = true;
      }
    }

    startTransition(() => {
      if (titleParam) setPrefillTitel(titleParam);
      if (prefilledAmount !== null) {
        setGutscheinType(prefilledService ? 'dienstleistung' : 'wert');
        setSelectedDienstleistung(prefilledService);
        setBetrag(prefilledAmount);
        if (!prefilledService) setWertBetrag(prefilledAmount);
      }
      if (prefilledServiceIndex !== null) setExpandedAccordion(`panel${prefilledServiceIndex}`);
      if (hasPrefillSelection && shouldOpenPayment && !checkoutData.isDemo) setShowPaymentForm(true);
    });
    prefillAppliedRef.current = true;
  }, [checkoutData, search]);

  if (loading) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 2 }}>
        <CircularProgress />
        <Typography>Lade Gutschein-Daten...</Typography>
      </Box>
    );
  }

  if (loadError || !checkoutData) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 2, p: 2 }}>
        <Alert severity="error">{loadError || 'Unternehmen nicht gefunden'}</Alert>
        <Typography>Bitte überprüfen Sie die URL</Typography>
      </Box>
    );
  }

  const hasWertGutschein = checkoutData.customValue;
  const hasDienstleistungGutschein = checkoutData.dienstleistungen.length > 0;
  const hasBoth = hasWertGutschein && hasDienstleistungGutschein;
  const isDemoShop = checkoutData.isDemo;
  const activeType = !hasWertGutschein && hasDienstleistungGutschein ? 'dienstleistung' : gutscheinType;
  const activeDienstleistung = activeType === 'dienstleistung' ? selectedDienstleistung : null;
  const isWidgetFlow = (new URLSearchParams(search).get('source') || '').startsWith('widget-');
  const selectedLabel = activeDienstleistung?.shortDesc || (activeType === 'wert' ? 'Freier Betrag' : prefillTitel);

  const description = hasBoth
    ? gutscheinDescription(gutscheinType)
    : hasWertGutschein
      ? 'Geben Sie einen beliebigen Betrag für Ihren Wertgutschein ein. Kann für alle Produkte und Dienstleistungen verwendet werden.'
      : hasDienstleistungGutschein
        ? 'Verschenken Sie eine spezifische Dienstleistung - der perfekte Gutschein für jeden Anlass.'
        : 'Ihr Gutschein kann direkt nach dem Kauf per E-Mail versendet oder ausgedruckt werden.';

  const continueToPayment = () => {
    if (!betrag) {
      window.alert('Bitte wählen Sie einen Betrag oder eine Dienstleistung aus.');
      return;
    }
    if (checkoutData.isDemo) {
      setShowPaymentForm(true);
      return;
    }
    if (activeDienstleistung) localStorage.setItem('selectedDienstleistung', JSON.stringify(activeDienstleistung));
    else localStorage.removeItem('selectedDienstleistung');
    setShowPaymentForm(true);
  };

  const selectService = (service: Dienstleistung) => {
    const price = service.price || '';
    setBetrag(Number(price));
    setSelectedDienstleistung({ shortDesc: service.shortDesc, longDesc: service.longDesc, price });
  };

  const selectVariant = (service: Dienstleistung, variant: NonNullable<Dienstleistung['varianten']>[number]) => {
    setBetrag(Number(variant.preis));
    setSelectedDienstleistung({
      shortDesc: `${service.shortDesc} - ${variant.name}`,
      longDesc: checkoutInfoText(service, variant) || service.longDesc,
      price: variant.preis,
      varianteName: variant.name,
    });
  };

  const buyInfoGutschein = () => {
    if (!infoDialog) return;
    const selected = infoDialog.variant
      ? {
          shortDesc: `${infoDialog.service.shortDesc} - ${infoDialog.variant.name}`,
          longDesc: checkoutInfoText(infoDialog.service, infoDialog.variant) || infoDialog.service.longDesc,
          price: infoDialog.variant.preis,
          varianteName: infoDialog.variant.name,
        }
      : {
          shortDesc: infoDialog.service.shortDesc,
          longDesc: infoDialog.service.longDesc,
          price: infoDialog.service.price || '',
        };

    setGutscheinType('dienstleistung');
    setBetrag(Number(selected.price));
    setSelectedDienstleistung(selected);
    localStorage.setItem('selectedDienstleistung', JSON.stringify(selected));
    setInfoDialog(null);
    setShowPaymentForm(true);
  };

  const handlePaymentSuccess = (amount: number, _email: string, intentId: string) => {
    setPurchasedBetrag(amount);
    setPaymentIntentId(intentId);
    setShowSuccessPage(true);
  };

  const handleDemoPaymentSkip = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!checkoutData.isDemo) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(demoEmail.trim())) {
      setDemoPaymentError('Bitte eine gültige E-Mail-Adresse für den Demo-Gutschein eingeben.');
      return;
    }
    if (!demoAccountHolder.trim()) {
      setDemoPaymentError('Bitte einen Kontoinhaber für die Demo eingeben.');
      return;
    }
    if (demoIban !== 'DE00000000') {
      setDemoPaymentError('Für diese Simulation wird ausschließlich der Demo-Testwert DE00000000 verwendet.');
      return;
    }
    setDemoPaymentError('');
    setDemoPaymentSending(true);
    try {
      const response = await fetch(`${API_BASE}/api/demo-checkout/${encodeURIComponent(slug)}/test-voucher`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: demoEmail.trim(),
          amountInCents: Math.round(Number(betrag) * 100),
          purchaseType: activeDienstleistung ? 'service' : 'custom',
          voucherTitle: activeDienstleistung?.shortDesc || 'Freier Betrag',
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Gutschein konnte nicht versandt werden.');
      setDemoAccountHolder('');
      setDemoIban('');
      setDemoPaymentCompleted(true);
    } catch (requestError) {
      setDemoPaymentError(requestError instanceof Error ? requestError.message : 'Demo-Gutschein konnte nicht versandt werden.');
    } finally {
      setDemoPaymentSending(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: { xs: 'column', md: 'row' } }}>
      <Box component="a" href="/" aria-label="GutscheinFabrik Startseite" sx={{ position: 'absolute', top: '1rem', left: '3%', display: 'flex', alignItems: 'center', cursor: 'pointer', zIndex: 10, textDecoration: 'none', color: 'inherit' }}>
        <Box component="img" src="/logo.png" alt="" sx={{ width: 60, height: 60 }} />
        <Typography sx={{ ml: 2, fontSize: '1.2rem', fontWeight: 700, color: '#333' }}>GutscheinFabrik</Typography>
      </Box>

      <Box sx={{ width: { xs: '100%', md: '50%' }, bgcolor: '#fff', display: 'flex', justifyContent: 'center', alignItems: 'center', p: { xs: 3, sm: 4, md: 8 }, zIndex: 2 }}>
        <Box sx={{ maxWidth: 450, width: '100%', textAlign: { xs: 'center', md: 'left' }, mt: { xs: 10, md: 6 } }}>
          {checkoutData.isDemo && !demoPaymentCompleted && <Alert severity="info" sx={{ mb: 2, textAlign: 'left' }}>Demo-Shop: Es wird nichts abgebucht. Gib hier bitte keine echte IBAN ein.</Alert>}
          {isDemoSuccessPage ? (
            <Box role="status" sx={{ textAlign: 'left' }}>
              <Alert severity="success" sx={{ mb: 2 }}>Demo abgeschlossen. Es wurde nichts abgebucht. Der nicht einlösbare Demo-Gutschein wurde an {demoEmail} versandt.</Alert>
              <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>Demo-Gutschein versendet</Typography>
              <Typography color="text.secondary">{selectedLabel || 'Wertgutschein'}{betrag ? ` · ${betrag} €` : ''}</Typography>
              <Button variant="outlined" onClick={() => { setDemoPaymentCompleted(false); setShowPaymentForm(false); }} sx={{ mt: 3 }}>
                Zurück zum Demo-Shop
              </Button>
            </Box>
          ) : isSuccessPage ? (
            <SuccessExperience
              paymentIntentId={activePaymentIntentId}
              initialVoucherTitle={activeDienstleistung?.shortDesc || 'Freier Betrag'}
              initialAmount={purchasedBetrag}
            />
          ) : (
            <>
              <Typography variant="h5" sx={{ fontWeight: 500, mb: 1, color: 'grey.600' }}>Gutschein für</Typography>
              <Typography variant="h3" sx={{ fontWeight: 700, mb: 4, color: 'grey.800' }}>{checkoutData.unternehmensname}</Typography>

              {!isWidgetFlow && <Typography sx={{ color: 'grey.700', mb: 4, lineHeight: 1.6 }}>{description}</Typography>}

              {!isWidgetFlow && hasBoth && (
            <Box sx={{ mb: 4, display: 'flex', justifyContent: { xs: 'center', md: 'flex-start' } }}>
              <ToggleButtonGroup value={gutscheinType} exclusive onChange={(_, nextType: 'wert' | 'dienstleistung' | null) => {
                if (!nextType) return;
                setGutscheinType(nextType);
                setBetrag(nextType === 'wert'
                  ? wertBetrag
                  : selectedDienstleistung ? Number(selectedDienstleistung.price) : null);
              }} sx={{ mb: 2, p: 0.5, gap: 0.5, bgcolor: '#f1f4f7', border: '1px solid #dce2e8', borderRadius: 1.5, '& .MuiToggleButtonGroup-grouped': { m: 0, border: '1px solid transparent !important', borderRadius: '8px !important' }, '& .MuiToggleButton-root': { minWidth: { xs: 142, sm: 164 }, minHeight: 48, px: 2, py: 1, textTransform: 'none', fontWeight: 650, fontSize: '1rem', color: '#59636e', '&.Mui-selected': { bgcolor: '#fff', color: '#145da0', boxShadow: '0 1px 4px rgba(27, 54, 77, 0.16)' }, '&.Mui-selected:hover': { bgcolor: '#fff' } } }}>
                <ToggleButton value="wert">Wertgutschein</ToggleButton>
                <ToggleButton value="dienstleistung">Dienstleistung</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          )}

              {!showPaymentForm && (
            <Box sx={{ minHeight: 200, mb: 4 }}>
              {gutscheinType === 'wert' && hasWertGutschein && (
                <Box>
                  <Typography sx={{ fontWeight: 700, mb: 2 }}>Welchen Betrag möchten Sie schenken?</Typography>
                  <Box sx={{ display: 'flex', justifyContent: { xs: 'center', md: 'flex-start' }, alignItems: 'center' }}>
                    <Box component="input" type="number" placeholder="Betrag eingeben" value={wertBetrag ?? ''} onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                      const amount = event.target.value === '' ? null : Number(event.target.value);
                      setBetrag(amount);
                      setWertBetrag(amount);
                    }} sx={{ p: 2, borderRadius: 1, border: '1px solid #ccc', width: 250, fontSize: '1.1rem', mr: 1 }} />
                    <Typography sx={{ fontSize: '1.2rem', fontWeight: 600 }}>€</Typography>
                  </Box>
                </Box>
              )}

              {((hasBoth && gutscheinType === 'dienstleistung') || (!hasWertGutschein && hasDienstleistungGutschein)) && (
                <Box>
                  <Typography sx={{ fontWeight: 700, mb: 2 }}>Welche Dienstleistung möchten Sie verschenken?</Typography>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {checkoutData.dienstleistungen.map((service, index) => service.varianten?.length ? (
                      <Accordion key={`${service.shortDesc}-${index}`} expanded={expandedAccordion === `panel${index}`} onChange={(_, expanded) => setExpandedAccordion(expanded ? `panel${index}` : false)} sx={{ borderRadius: '8px !important', boxShadow: 1, '&:before': { display: 'none' }, mb: 0 }}>
                        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ '& .MuiAccordionSummary-content': { my: 1.5 } }}>
                          <Typography sx={{ fontWeight: 600 }}>{service.shortDesc}</Typography>
                        </AccordionSummary>
                        <AccordionDetails sx={{ pt: 0, pb: 2 }}>
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                            {service.varianten?.map((variant, variantIndex) => {
                              const selected = selectedDienstleistung?.shortDesc === `${service.shortDesc} - ${variant.name}`;
                              const description = checkoutInfoText(service, variant);
                              return (
                                <Box key={`${variant.name}-${variantIndex}`} sx={{ display: 'flex', alignItems: 'stretch', gap: 0.5 }}>
                                  <Button variant={selected ? 'contained' : 'outlined'} onClick={() => selectVariant(service, variant)} sx={{ flex: 1, borderRadius: 2, px: 3, py: 1.5, textTransform: 'none', textAlign: 'left', justifyContent: 'space-between', display: 'flex', fontWeight: 500, boxShadow: selected ? 3 : 0, borderColor: '#bdbdbd', bgcolor: selected ? '#1976d2' : '#fff', color: selected ? '#fff' : '#222', '&:hover': { bgcolor: selected ? '#1565c0' : '#f5f5f5', boxShadow: 2 } }}>
                                    <span>{variant.name}</span><span style={{ fontWeight: 700 }}>{variant.preis}€</span>
                                  </Button>
                                  {description && <IconButton aria-label={`Informationen zu ${variant.name}`} title="Weitere Informationen" onClick={() => setInfoDialog({ title: `${service.shortDesc} – ${variant.name}`, description, service, variant })} sx={{ alignSelf: 'center' }}><InfoOutlinedIcon /></IconButton>}
                                </Box>
                              );
                            })}
                          </Box>
                        </AccordionDetails>
                      </Accordion>
                    ) : (
                      <Box key={`${service.shortDesc}-${index}`} sx={{ display: 'flex', alignItems: 'stretch', gap: 0.5 }}>
                        <Button variant={selectedDienstleistung?.shortDesc === service.shortDesc ? 'contained' : 'outlined'} onClick={() => selectService(service)} sx={{ flex: 1, borderRadius: 2, px: 3, py: 2, textTransform: 'none', textAlign: 'left', justifyContent: 'space-between', display: 'flex', fontWeight: 600, width: '100%', minWidth: 220, boxShadow: selectedDienstleistung?.shortDesc === service.shortDesc ? 4 : 1, borderColor: '#bdbdbd', bgcolor: selectedDienstleistung?.shortDesc === service.shortDesc ? '#e3f2fd' : '#fff', color: '#222', '&:hover': { bgcolor: '#f5f5f5', boxShadow: 3 } }}>
                          <span>{service.shortDesc}</span><span style={{ fontWeight: 700 }}>{service.price}€</span>
                        </Button>
                        {checkoutInfoText(service) && <IconButton aria-label={`Informationen zu ${service.shortDesc}`} title="Weitere Informationen" onClick={() => setInfoDialog({ title: service.shortDesc, description: checkoutInfoText(service), service })} sx={{ alignSelf: 'center' }}><InfoOutlinedIcon /></IconButton>}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}

              {!hasWertGutschein && !hasDienstleistungGutschein && <Typography variant="body2" color="text.secondary">Es sind aktuell keine Gutscheine verfügbar.</Typography>}
              <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-start' }}>
                <Button variant="contained" size="large" onClick={continueToPayment} disabled={(gutscheinType === 'wert' && (!betrag || betrag <= 0)) || (gutscheinType === 'dienstleistung' && !selectedDienstleistung)} sx={{ borderRadius: 2, px: 4, py: 1.5, fontWeight: 600, boxShadow: 2, textTransform: 'none', bgcolor: '#1976d2', '&:hover': { bgcolor: '#1565c0' } }}>
                  {isDemoShop ? 'Demo-Zahlung fortsetzen' : 'Jetzt zahlen'}
                </Button>
              </Box>
            </Box>
          )}

              {showPaymentForm && !checkoutData.isDemo && (
                <>
                  <Box sx={{ mb: 2, p: 2, border: '1px solid #e0e0e0', borderRadius: 2, bgcolor: '#f8f9fb' }}>
                    <Typography variant="body2" sx={{ color: 'grey.700', mb: 0.5 }}>Ausgewählter Gutschein</Typography>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: 'grey.900' }}>{selectedLabel || 'Wertgutschein'}</Typography>
                    <Typography sx={{ fontWeight: 600, color: '#1976d2' }}>{betrag ? `${betrag}€` : '-'}</Typography>
                  </Box>
                  <PaymentForm
                    betrag={betrag}
                    onPaymentSuccess={handlePaymentSuccess}
                    stripeAccountId={checkoutData.StripeAccountId}
                    provision={checkoutData.Provision || 0.08}
                    slug={checkoutData.slug}
                    purchaseType={activeDienstleistung ? 'service' : 'custom'}
                    voucherTitle={activeDienstleistung?.shortDesc || 'Freier Betrag'}
                  />
                </>
              )}

              {showPaymentForm && checkoutData.isDemo && (
                <Box component="form" onSubmit={(event: FormEvent<HTMLFormElement>) => void handleDemoPaymentSkip(event)} sx={{ mt: 2, textAlign: 'left' }}>
                  <Box sx={{ mb: 2, p: 2, border: '1px solid #e0e0e0', borderRadius: 2, bgcolor: '#f8f9fb' }}>
                    <Typography variant="body2" sx={{ color: 'grey.700', mb: 0.5 }}>Ausgewählter Demo-Gutschein</Typography>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: 'grey.900' }}>{selectedLabel || 'Wertgutschein'}</Typography>
                    <Typography sx={{ fontWeight: 600, color: '#1976d2' }}>{betrag ? `${betrag}€` : '-'}</Typography>
                  </Box>
                  <Stack spacing={2}>
                    <TextField
                      label="E-Mail für den Demo-Gutschein"
                      type="email"
                      autoComplete="email"
                      required
                      fullWidth
                      value={demoEmail}
                      onChange={(event) => setDemoEmail(event.target.value)}
                    />
                    <TextField
                      label="Kontoinhaber"
                      autoComplete="off"
                      required
                      fullWidth
                      value={demoAccountHolder}
                      onChange={(event) => setDemoAccountHolder(event.target.value)}
                    />
                    <TextField
                      label="IBAN (nur Demo)"
                      autoComplete="off"
                      required
                      fullWidth
                      value={demoIban}
                      slotProps={{ htmlInput: { readOnly: true } }}
                      helperText="Demo-Testwert; wird weder übertragen noch gespeichert."
                    />
                    {demoPaymentError && <Alert severity="error">{demoPaymentError}</Alert>}
                    <Button type="submit" variant="contained" size="large" disabled={demoPaymentSending}>
                      {demoPaymentSending ? 'Demo-Gutschein wird gesendet …' : 'Demo-Zahlung überspringen und Gutschein senden'}
                    </Button>
                  </Stack>
                </Box>
              )}
            </>
          )}
        </Box>
      </Box>

      <Box sx={{ width: { xs: '100%', md: '50%' }, position: { xs: 'relative', md: 'fixed' }, right: { md: 0 }, top: { md: 0 }, height: { xs: 300, md: '100vh' }, backgroundImage: checkoutData.bildURL ? `url(${checkoutData.bildURL})` : 'none', backgroundSize: 'cover', backgroundPosition: 'center', bgcolor: '#222', zIndex: 1 }} />

      <Dialog open={Boolean(infoDialog)} onClose={() => setInfoDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{infoDialog?.title}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body1" sx={{ whiteSpace: 'pre-line' }}>{infoDialog?.description}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInfoDialog(null)}>Schließen</Button>
          {!checkoutData.isDemo && <Button variant="contained" onClick={buyInfoGutschein}>Gutschein kaufen</Button>}
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function gutscheinDescription(type: 'wert' | 'dienstleistung') {
  return type === 'wert'
    ? 'Geben Sie einen beliebigen Betrag für Ihren Wertgutschein ein. Für alle Angebote möglich.'
    : 'Verschenken Sie eine spezifische Dienstleistung - der perfekte Gutschein für jeden Anlass.';
}