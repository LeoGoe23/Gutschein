'use client';

import { startTransition, useEffect, useRef, useState } from 'react';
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

const euroFormatter = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

function parseEuroAmount(value: string | undefined) {
  if (!value) return null;
  const normalized = value.trim().replace(/[^\d,.-]/g, '');
  const decimalValue = normalized.includes(',')
    ? normalized.replace(/\./g, '').replace(',', '.')
    : normalized;
  const amount = Number(decimalValue);
  return Number.isFinite(amount) ? amount : null;
}

function formatEuroPrice(value: string | undefined) {
  const amount = parseEuroAmount(value);
  return amount === null ? (value ? `${value} €` : '') : euroFormatter.format(amount);
}

function startingPrice(variants: DienstleistungVariante[]) {
  const prices = variants
    .map((variant) => parseEuroAmount(variant.preis))
    .filter((price): price is number => price !== null && price > 0);
  return prices.length ? `Ab ${euroFormatter.format(Math.min(...prices))}` : '';
}

function serviceOptionRowStyles(selected: boolean) {
  return {
    minHeight: 68,
    display: 'flex',
    alignItems: 'stretch',
    borderRadius: 1.5,
    overflow: 'hidden',
    border: `2px solid ${selected ? '#1976d2' : '#c7cdd2'}`,
    bgcolor: selected ? '#e3f2fd' : '#fff',
    boxShadow: selected ? 2 : 1,
    transition: 'border-color .15s ease, box-shadow .15s ease, background-color .15s ease',
    '&:hover': { borderColor: selected ? '#1976d2' : '#9aa8b3', boxShadow: 2 },
  };
}

function serviceOptionButtonStyles() {
  return {
    flex: 1,
    minHeight: 64,
    minWidth: 0,
    borderRadius: 0,
    px: 2.25,
    py: 1.5,
    textTransform: 'none' as const,
    textAlign: 'left' as const,
    justifyContent: 'space-between' as const,
    display: 'flex',
    gap: 2,
    fontWeight: 600,
    color: '#222',
    bgcolor: 'transparent',
    boxShadow: 'none',
    '&:hover': { bgcolor: 'transparent', boxShadow: 'none' },
  };
}

function checkoutInfoText(service: Dienstleistung, variant?: DienstleistungVariante) {
  const serviceDescription = service.longDesc.trim() === service.shortDesc.trim() ? '' : service.longDesc.trim();
  const normalizeDescription = (description: string) =>
    description.replace(/\s+/g, ' ').replace(/[.,;:!?]+$/g, '').trim().toLocaleLowerCase('de-DE');
  const descriptions = [serviceDescription, variant?.beschreibung?.trim()]
    .filter((description): description is string => Boolean(description))
    .filter((description, index, all) => all.findIndex((candidate) =>
      normalizeDescription(candidate) === normalizeDescription(description)
    ) === index);
  return descriptions.join('\n\n');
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

type CartLine = {
  key: string;
  label: string;
  amountInCents: number;
  purchaseType: 'custom' | 'service';
  voucherTitle: string;
};

const MAX_CART_ITEMS = 10;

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
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [purchasedLines, setPurchasedLines] = useState<CartLine[]>([]);
  const cartKeyRef = useRef(0);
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
          prefilledAmount = parseEuroAmount(matchingVariant.preis);
          hasPrefillSelection = true;
          break;
        }

        if (service.shortDesc.toLowerCase() === normalizedTitle) {
          prefilledService = {
            shortDesc: service.shortDesc,
            longDesc: service.longDesc,
            price: service.price || '',
          };
          prefilledAmount = parseEuroAmount(service.price);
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
  const orderedDienstleistungen = checkoutData.dienstleistungen
    .map((service, index) => ({ service, index }))
    .sort((left, right) => Number(Boolean(right.service.varianten?.length)) - Number(Boolean(left.service.varianten?.length)) || left.index - right.index);
  const hasBoth = hasWertGutschein && hasDienstleistungGutschein;
  const isWidgetFlow = (new URLSearchParams(search).get('source') || '').startsWith('widget-');
  const activeType = !hasWertGutschein && hasDienstleistungGutschein ? 'dienstleistung' : gutscheinType;
  const activeDienstleistung = activeType === 'dienstleistung' ? selectedDienstleistung : null;
  const selectedLabel = activeDienstleistung?.shortDesc || (activeType === 'wert' ? 'Freier Betrag' : prefillTitel);
  const hasCurrentSelection = Boolean(betrag && Number.isFinite(betrag) && betrag > 0 && (activeType === 'wert' || activeDienstleistung));
  const currentLine: CartLine | null = hasCurrentSelection && betrag
    ? {
        key: 'current',
        label: activeDienstleistung?.shortDesc || 'Freier Betrag',
        amountInCents: Math.round(betrag * 100),
        purchaseType: activeDienstleistung ? 'service' : 'custom',
        voucherTitle: activeDienstleistung?.shortDesc || 'Freier Betrag',
      }
    : null;
  const payableLines: CartLine[] = cartLines.length > 0 ? cartLines : currentLine ? [currentLine] : [];
  const payableTotalInCents = payableLines.reduce((sum, line) => sum + line.amountInCents, 0);
  const isCartPayment = payableLines.length > 1;

  const description = hasBoth
    ? gutscheinDescription(gutscheinType)
    : hasWertGutschein
      ? 'Geben Sie einen beliebigen Betrag für Ihren Wertgutschein ein. Kann für alle Produkte und Dienstleistungen verwendet werden.'
      : hasDienstleistungGutschein
        ? 'Verschenken Sie eine spezifische Dienstleistung - der perfekte Gutschein für jeden Anlass.'
        : 'Ihr Gutschein kann direkt nach dem Kauf per E-Mail versendet oder ausgedruckt werden.';

  const continueToPayment = () => {
    if (payableLines.length === 0) {
      window.alert('Bitte wählen Sie einen Betrag oder eine Dienstleistung aus.');
      return;
    }
    if (checkoutData?.isDemo) {
      setShowPaymentForm(true);
      return;
    }
    if (activeDienstleistung) localStorage.setItem('selectedDienstleistung', JSON.stringify(activeDienstleistung));
    else localStorage.removeItem('selectedDienstleistung');
    setShowPaymentForm(true);
  };

  const addCurrentToCart = () => {
    if (!currentLine) return;
    if (cartLines.length >= MAX_CART_ITEMS) {
      window.alert(`Pro Bestellung sind maximal ${MAX_CART_ITEMS} Gutscheine möglich.`);
      return;
    }
    cartKeyRef.current += 1;
    setCartLines([...cartLines, { ...currentLine, key: `cart-${cartKeyRef.current}` }]);
    setBetrag(null);
    setWertBetrag(null);
    setSelectedDienstleistung(null);
  };

  const removeFromCart = (key: string) => {
    setCartLines(cartLines.filter((line) => line.key !== key));
  };

  const selectService = (service: Dienstleistung) => {
    const price = service.price || '';
    setBetrag(parseEuroAmount(price));
    setSelectedDienstleistung({ shortDesc: service.shortDesc, longDesc: service.longDesc, price });
  };

  const selectVariant = (service: Dienstleistung, variant: NonNullable<Dienstleistung['varianten']>[number]) => {
    setBetrag(parseEuroAmount(variant.preis));
    setSelectedDienstleistung({
      shortDesc: `${service.shortDesc} - ${variant.name}`,
      longDesc: checkoutInfoText(service, variant) || service.longDesc,
      price: variant.preis,
      varianteName: variant.name,
    });
  };

  const buyInfoGutschein = () => {
    if (!infoDialog || checkoutData?.isDemo) return;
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
    setBetrag(parseEuroAmount(selected.price));
    setSelectedDienstleistung(selected);
    localStorage.setItem('selectedDienstleistung', JSON.stringify(selected));
    setInfoDialog(null);
    setShowPaymentForm(true);
  };

  const handlePaymentSuccess = (amount: number, _email: string, intentId: string) => {
    setPurchasedLines(payableLines);
    setCartLines([]);
    setPurchasedBetrag(amount);
    setPaymentIntentId(intentId);
    setShowSuccessPage(true);
  };

  const handleDemoPaymentSkip = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!checkoutData?.isDemo) return;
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
      const activeService = activeDienstleistung;
      const amountInCents = Math.round(Number(betrag) * 100);
      const response = await fetch(`${API_BASE}/api/demo-checkout/${encodeURIComponent(slug)}/test-voucher`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: demoEmail.trim(),
          amountInCents,
          purchaseType: activeService ? 'service' : 'custom',
          voucherTitle: activeService?.shortDesc || 'Freier Betrag',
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
          {checkoutData?.isDemo && !demoPaymentCompleted && <Alert severity="info" sx={{ mb: 2, textAlign: 'left' }}>Demo-Shop: Es wird nichts abgebucht. Gib hier bitte keine echte IBAN ein.</Alert>}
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
              initialVoucherTitle={purchasedLines.length > 1
                ? `${purchasedLines.length} Gutscheine`
                : purchasedLines[0]?.voucherTitle || activeDienstleistung?.shortDesc || 'Freier Betrag'}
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
                  : selectedDienstleistung ? parseEuroAmount(selectedDienstleistung.price) : null);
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
                      setWertBetrag(amount);
                      setBetrag(amount);
                    }} sx={{ p: 2, borderRadius: 1, border: '1px solid #ccc', width: 250, fontSize: '1.1rem', mr: 1 }} />
                    <Typography sx={{ fontSize: '1.2rem', fontWeight: 600 }}>€</Typography>
                  </Box>
                </Box>
              )}

              {((hasBoth && gutscheinType === 'dienstleistung') || (!hasWertGutschein && hasDienstleistungGutschein)) && (
                <Box>
                  <Typography sx={{ fontWeight: 700, mb: 2 }}>Welche Dienstleistung möchten Sie verschenken?</Typography>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {orderedDienstleistungen.map(({ service, index }) => service.varianten?.length ? (
                      <Accordion key={`${service.shortDesc}-${index}`} expanded={expandedAccordion === `panel${index}`} onChange={(_, expanded) => setExpandedAccordion(expanded ? `panel${index}` : false)} sx={{ borderRadius: '8px !important', boxShadow: 1, border: '1px solid #bdbdbd', '&:before': { display: 'none' }, mb: 0 }}>
                        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ minHeight: 68, px: 2.25, '&.Mui-expanded': { minHeight: 68 }, '& .MuiAccordionSummary-content, & .MuiAccordionSummary-content.Mui-expanded': { my: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, minWidth: 0 } }}>
                          <Typography sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{service.shortDesc}</Typography>
                          <Typography component="span" sx={{ fontWeight: 750, color: '#1976d2', whiteSpace: 'nowrap', flexShrink: 0 }}>
                            {startingPrice(service.varianten || [])}
                          </Typography>
                        </AccordionSummary>
                        <AccordionDetails sx={{ pt: 0, pb: 2 }}>
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                            {service.varianten?.map((variant, variantIndex) => {
                              const selected = selectedDienstleistung?.shortDesc === `${service.shortDesc} - ${variant.name}`;
                              const description = checkoutInfoText(service, variant);
                              return (
                                <Box key={`${variant.name}-${variantIndex}`} sx={serviceOptionRowStyles(selected)}>
                                  <Button variant="text" aria-pressed={selected} onClick={() => selectVariant(service, variant)} sx={serviceOptionButtonStyles()}>
                                    <span style={{ overflowWrap: 'anywhere' }}>{variant.name}</span><span style={{ fontWeight: 750, whiteSpace: 'nowrap' }}>{formatEuroPrice(variant.preis)}</span>
                                  </Button>
                                  {description && <IconButton aria-label={`Informationen zu ${variant.name}`} title="Weitere Informationen" onClick={() => setInfoDialog({ title: `${service.shortDesc} – ${variant.name}`, description, service, variant })} sx={{ width: 52, flexShrink: 0, alignSelf: 'stretch', borderLeft: '1px solid #dce2e8', borderRadius: 0, color: '#68727c', '&:hover': { bgcolor: 'rgba(25, 118, 210, 0.06)' } }}><InfoOutlinedIcon /></IconButton>}
                                </Box>
                              );
                            })}
                          </Box>
                        </AccordionDetails>
                      </Accordion>
                    ) : (
                      <Box key={`${service.shortDesc}-${index}`} sx={serviceOptionRowStyles(selectedDienstleistung?.shortDesc === service.shortDesc)}>
                        <Button variant="text" aria-pressed={selectedDienstleistung?.shortDesc === service.shortDesc} onClick={() => selectService(service)} sx={serviceOptionButtonStyles()}>
                          <span style={{ overflowWrap: 'anywhere' }}>{service.shortDesc}</span><span style={{ fontWeight: 750, whiteSpace: 'nowrap' }}>{formatEuroPrice(service.price)}</span>
                        </Button>
                        {checkoutInfoText(service) && <IconButton aria-label={`Informationen zu ${service.shortDesc}`} title="Weitere Informationen" onClick={() => setInfoDialog({ title: service.shortDesc, description: checkoutInfoText(service), service })} sx={{ width: 52, flexShrink: 0, alignSelf: 'stretch', borderLeft: '1px solid #dce2e8', borderRadius: 0, color: '#68727c', '&:hover': { bgcolor: 'rgba(25, 118, 210, 0.06)' } }}><InfoOutlinedIcon /></IconButton>}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}

              {!hasWertGutschein && !hasDienstleistungGutschein && <Typography variant="body2" color="text.secondary">Es sind aktuell keine Gutscheine verfügbar.</Typography>}
              {!checkoutData.isDemo && cartLines.length > 0 && (
                <Box sx={{ mt: 3, p: 2, border: '1px solid #e0e0e0', borderRadius: 2, bgcolor: '#f8f9fb' }}>
                  <Typography sx={{ fontWeight: 700, mb: 1 }}>Ihr Warenkorb ({cartLines.length} von {MAX_CART_ITEMS})</Typography>
                  {cartLines.map((line) => (
                    <Box key={line.key} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, py: 0.5 }}>
                      <Typography sx={{ overflowWrap: 'anywhere', minWidth: 0 }}>{line.label}</Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                        <Typography sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{euroFormatter.format(line.amountInCents / 100)}</Typography>
                        <Button size="small" onClick={() => removeFromCart(line.key)} aria-label={`${line.label} aus dem Warenkorb entfernen`}>Entfernen</Button>
                      </Box>
                    </Box>
                  ))}
                  <Typography sx={{ mt: 1, fontWeight: 700 }}>Summe: {euroFormatter.format(cartLines.reduce((sum, line) => sum + line.amountInCents, 0) / 100)}</Typography>
                </Box>
              )}
              {!checkoutData.isDemo && cartLines.length > 0 && currentLine && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                  Die ausgewählte Position ist noch nicht im Warenkorb und wird nicht mitbezahlt. Bitte zuerst „In den Warenkorb“ klicken.
                </Typography>
              )}
              <Box sx={{ mt: 3, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 1.5, justifyContent: { xs: 'center', md: 'flex-start' } }}>
                {!checkoutData.isDemo && (
                  <Button variant="outlined" size="large" onClick={addCurrentToCart} disabled={!currentLine || cartLines.length >= MAX_CART_ITEMS} sx={{ borderRadius: 2, px: 4, py: 1.5, fontWeight: 600, textTransform: 'none' }}>
                    In den Warenkorb
                  </Button>
                )}
                <Button variant="contained" size="large" onClick={continueToPayment} disabled={payableLines.length === 0} sx={{ borderRadius: 2, px: 4, py: 1.5, fontWeight: 600, boxShadow: 2, textTransform: 'none', bgcolor: '#1976d2', '&:hover': { bgcolor: '#1565c0' } }}>
                  {checkoutData.isDemo ? 'Demo-Zahlung fortsetzen' : isCartPayment || cartLines.length > 0 ? `Warenkorb bezahlen (${payableLines.length})` : 'Jetzt zahlen'}
                </Button>
              </Box>
            </Box>
          )}

              {showPaymentForm && !checkoutData.isDemo && (
                <>
                  <Box sx={{ mb: 2, p: 2, border: '1px solid #e0e0e0', borderRadius: 2, bgcolor: '#f8f9fb' }}>
                    <Typography variant="body2" sx={{ color: 'grey.700', mb: 0.5 }}>{isCartPayment ? `Ihr Warenkorb (${payableLines.length} Gutscheine)` : 'Ausgewählter Gutschein'}</Typography>
                    {isCartPayment ? (
                      <>
                        {payableLines.map((line) => (
                          <Box key={line.key} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.25 }}>
                            <Typography sx={{ overflowWrap: 'anywhere', minWidth: 0 }}>{line.label}</Typography>
                            <Typography sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{euroFormatter.format(line.amountInCents / 100)}</Typography>
                          </Box>
                        ))}
                        <Typography sx={{ mt: 1, fontWeight: 700, color: '#1976d2' }}>Summe: {euroFormatter.format(payableTotalInCents / 100)}</Typography>
                        <Button size="small" onClick={() => setShowPaymentForm(false)} sx={{ mt: 1, textTransform: 'none' }}>Warenkorb bearbeiten</Button>
                      </>
                    ) : (
                      <>
                        <Typography variant="h6" sx={{ fontWeight: 700, color: 'grey.900' }}>{selectedLabel || 'Wertgutschein'}</Typography>
                        <Typography sx={{ fontWeight: 600, color: '#1976d2' }}>{payableTotalInCents ? `Gutscheinwert: ${payableTotalInCents / 100}€` : '-'}</Typography>
                      </>
                    )}
                  </Box>
                  <PaymentForm
                    betrag={payableTotalInCents / 100}
                    onPaymentSuccess={handlePaymentSuccess}
                    stripeAccountId={checkoutData.StripeAccountId}
                    provision={checkoutData.Provision || 0.08}
                    slug={checkoutData.slug}
                    purchaseType={payableLines[0]?.purchaseType ?? 'custom'}
                    voucherTitle={payableLines[0]?.voucherTitle ?? 'Freier Betrag'}
                    cartItems={isCartPayment ? payableLines.map(({ amountInCents, purchaseType, voucherTitle }) => ({ amountInCents, purchaseType, voucherTitle })) : undefined}
                    allowDiscountCode={checkoutData.slug === 'VIQ3KQ'}
                  />
                </>
              )}

              {showPaymentForm && checkoutData.isDemo && (
                <Box component="form" onSubmit={handleDemoPaymentSkip} sx={{ mt: 2, textAlign: 'left' }}>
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
          {!checkoutData?.isDemo && <Button variant="contained" onClick={buyInfoGutschein}>Gutschein kaufen</Button>}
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