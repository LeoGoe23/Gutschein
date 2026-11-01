'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, FormControl, InputLabel, MenuItem, Paper,
  Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { collection, getDocs } from 'firebase/firestore';
import PreviewIcon from '@mui/icons-material/Preview';
import DownloadIcon from '@mui/icons-material/Download';
import { auth, db } from '../../firebase';
import { saveSoldGutscheinToShop } from '../../checkout/lib/checkoutPersistence';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (
  process.env.NODE_ENV === 'development' ? 'http://localhost:8080' : 'https://gutschein-backend.fly.dev'
);

type VoucherKind = 'wert' | 'dienstleistung';
type ServiceOption = { id: string; shortDesc: string; longDesc: string; price: number };
type ShopOption = {
  id: string;
  unternehmensname: string;
  slug: string;
  website: string;
  bildURL: string;
  gutscheinURL: string;
  designConfig?: {
    betrag: { x: number; y: number; size: number; width?: number; color?: string };
    code: { x: number; y: number; size: number; width?: number; color?: string };
  };
  customValue: boolean;
  dienstleistungen: ServiceOption[];
};
type CreateSuccess = { gutscheinCode: string; downloadLink?: string; mode: 'send' | 'print' };
type SoldVoucher = { id: string; code: string; amount: number; remaining: number; soldAt: string; service: string; redeemed: boolean };

function extractServices(value: unknown): ServiceOption[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const services: Array<ServiceOption & { order: number }> = [];
  Object.entries(value as Record<string, unknown>).forEach(([key, raw]) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const item = raw as Record<string, unknown>;
    if (item.typ !== 'dienstleistung' || item.aktiv === false) return;
    const order = Number(item.reihenfolge) || 0;
    if (Array.isArray(item.varianten) && item.varianten.length) {
      item.varianten.forEach((rawVariant, index) => {
        if (!rawVariant || typeof rawVariant !== 'object') return;
        const variant = rawVariant as Record<string, unknown>;
        const price = Number(variant.preis) || 0;
        if (price <= 0) return;
        services.push({
          id: `${key}_variante_${index}`,
          shortDesc: `${String(item.name || '')} - ${String(variant.name || '')}`,
          longDesc: String(variant.beschreibung || item.beschreibung || item.name || ''),
          price,
          order,
        });
      });
      return;
    }
    const price = Number(item.preis) || 0;
    if (price <= 0) return;
    services.push({
      id: key,
      shortDesc: String(item.name || ''),
      longDesc: String(item.beschreibung || item.name || ''),
      price,
      order,
    });
  });
  return services.sort((left, right) => left.order - right.order).map((service) => ({
    id: service.id,
    shortDesc: service.shortDesc,
    longDesc: service.longDesc,
    price: service.price,
  }));
}

function generateVoucherCode() {
  return `GS-${Math.random().toString(36).slice(2, 11).toUpperCase()}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return window.btoa(binary);
}

export default function AdminCreateGutscheinPage() {
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [voucherKind, setVoucherKind] = useState<VoucherKind>('wert');
  const [amount, setAmount] = useState<number | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [loadingShops, setLoadingShops] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<CreateSuccess | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [soldVouchers, setSoldVouchers] = useState<SoldVoucher[]>([]);
  const [loadingSoldVouchers, setLoadingSoldVouchers] = useState(false);
  const [soldVoucherError, setSoldVoucherError] = useState('');
  const [regeneratingVoucherId, setRegeneratingVoucherId] = useState<string | null>(null);
  const [soldVoucherSearch, setSoldVoucherSearch] = useState('');

  useEffect(() => {
    return () => { if (previewUrl) URL.revokeObjectURL(previewUrl); };
  }, [previewUrl]);

  useEffect(() => {
    let active = true;
    const loadShops = async () => {
      try {
        const snapshot = await getDocs(collection(db, 'users'));
        if (!active) return;
        const list = snapshot.docs.filter((shopDoc) => shopDoc.data().isDemo !== true).map((shopDoc) => {
          const data = shopDoc.data();
          const checkout = data.Checkout || {};
          const business = data.Unternehmensdaten || {};
          return {
            id: shopDoc.id,
            unternehmensname: checkout.Unternehmensname || business.Unternehmensname || '',
            slug: String(data.slug || ''),
            website: String(business.Website || ''),
            bildURL: String(checkout.BildURL || ''),
            gutscheinURL: String(checkout.GutscheinDesignURL || ''),
            designConfig: checkout.DesignConfig,
            customValue: Boolean(checkout.Freibetrag),
            dienstleistungen: extractServices(checkout.Gutscheinarten),
          };
        }).filter((shop) => shop.slug && shop.unternehmensname).sort((left, right) => left.unternehmensname.localeCompare(right.unternehmensname, 'de'));
        setShops(list);
        const preselectedId = new URLSearchParams(window.location.search).get('shopId') || '';
        if (preselectedId && list.some((shop) => shop.id === preselectedId)) {
          setSelectedShopId(preselectedId);
          const preselectedShop = list.find((shop) => shop.id === preselectedId);
          setVoucherKind(preselectedShop?.customValue || !preselectedShop?.dienstleistungen.length ? 'wert' : 'dienstleistung');
        }
      } catch (loadError) {
        console.error('Shops konnten nicht geladen werden:', loadError);
        if (active) setError('Shops konnten nicht geladen werden.');
      } finally {
        if (active) setLoadingShops(false);
      }
    };
    void loadShops();
    return () => { active = false; };
  }, []);

  const selectedShop = shops.find((shop) => shop.id === selectedShopId) || null;
  const selectedShopSlug = selectedShop?.slug || '';
  useEffect(() => {
    let active = true;
    if (!selectedShopSlug) return;
    const loadSoldVouchers = async () => {
      setLoadingSoldVouchers(true);
      setSoldVouchers([]);
      setSoldVoucherError('');
      try {
        const snapshot = await getDocs(collection(db, 'shops', selectedShopSlug, 'verkaufte_gutscheine'));
        if (!active) return;
        const vouchers = snapshot.docs.map(voucherDoc => {
          const voucher = voucherDoc.data();
          const soldAt = typeof voucher.kaufdatum === 'string'
            ? voucher.kaufdatum
            : voucher.kaufdatum?.toDate?.().toISOString() || '';
          const amount = Number(voucher.betrag) || 0;
          const remaining = voucher.restbetrag === undefined || voucher.restbetrag === null
            ? amount
            : Number(voucher.restbetrag);
          return {
            id: voucherDoc.id,
            code: String(voucher.gutscheinCode || ''),
            amount,
            remaining: Number.isFinite(remaining) ? Math.max(0, Math.min(amount, remaining)) : amount,
            soldAt,
            service: typeof voucher.dienstleistung === 'string' ? voucher.dienstleistung : '',
            redeemed: voucher.eingeloest === true,
          };
        });
        setSoldVouchers(vouchers.sort((first, second) => second.soldAt.localeCompare(first.soldAt)));
      } catch (loadError) {
        console.error('Verkaufte Gutscheine konnten nicht geladen werden:', loadError);
        if (active) setSoldVoucherError('Verkaufte Gutscheine konnten nicht geladen werden.');
      } finally {
        if (active) setLoadingSoldVouchers(false);
      }
    };
    void loadSoldVouchers();
    return () => { active = false; };
  }, [selectedShopSlug]);

  const regenerateVoucher = async (voucher: SoldVoucher) => {
    if (!selectedShopSlug || regeneratingVoucherId) return;
    if ((voucher.redeemed || voucher.remaining < voucher.amount) && !window.confirm(
      'Dieser Gutschein ist bereits ganz oder teilweise eingelöst. Das PDF zeigt den ursprünglichen Wert; der Einlösestatus bleibt unverändert. PDF trotzdem erstellen?'
    )) return;
    setRegeneratingVoucherId(voucher.id);
    setSoldVoucherError('');
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Bitte melden Sie sich erneut im Admin-Bereich an.');
      const idToken = await currentUser.getIdToken();
      const response = await fetch(`${API_BASE}/api/gutscheine/admin-regenerate-pdf`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: selectedShopSlug, voucherId: voucher.id }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Gutschein-PDF konnte nicht neu generiert werden.');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `Gutschein_${voucher.code}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (regenerationError) {
      console.error('Gutschein konnte nicht neu generiert werden:', regenerationError);
      setSoldVoucherError(regenerationError instanceof Error ? regenerationError.message : 'Gutschein konnte nicht neu generiert werden.');
    } finally {
      setRegeneratingVoucherId(null);
    }
  };

  const selectedService = useMemo(
    () => selectedShop?.dienstleistungen.find((service) => service.id === selectedServiceId) || null,
    [selectedShop, selectedServiceId]
  );
  const selectionValid = Boolean(selectedShop) && (
    (voucherKind === 'wert' && Boolean(amount) && Number(amount) > 0) ||
    (voucherKind === 'dienstleistung' && Boolean(selectedService))
  );

  const handleCreate = async (mode: 'send' | 'print' | 'preview') => {
    if (!selectedShop || !selectionValid) return;
    const normalizedEmail = recipientEmail.trim().toLowerCase();
    if (mode === 'send' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Bitte eine gültige E-Mail-Adresse eingeben.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess(null);
    try {
      const voucherCode = mode === 'preview' ? 'TEST-VORSCHAU' : generateVoucherCode();
      const effectiveAmount = selectedService ? selectedService.price : Number(amount);
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Bitte melden Sie sich erneut im Admin-Bereich an.');
      const idToken = await currentUser.getIdToken();
      const pdfResponse = await fetch(`${API_BASE}/api/gutscheine/admin-pdf`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          slug: selectedShop.slug,
          amountInCents: Math.round(effectiveAmount * 100),
          purchaseType: selectedService ? 'service' : 'custom',
          voucherTitle: selectedService ? selectedService.shortDesc : 'Freier Betrag',
          voucherCode,
        }),
      });
      if (!pdfResponse.ok) {
        const result = await pdfResponse.json().catch(() => ({}));
        throw new Error(result.error || 'Gutschein-PDF konnte nicht erstellt werden.');
      }
      const pdfBlob = await pdfResponse.blob();

      if (mode === 'preview') {
        setPreviewUrl(URL.createObjectURL(pdfBlob));
        return;
      }

      if (mode === 'print') {
        const pdfUrl = URL.createObjectURL(pdfBlob);
        const printWindow = window.open(pdfUrl, '_blank');
        if (!printWindow) {
          URL.revokeObjectURL(pdfUrl);
          throw new Error('Druckfenster konnte nicht geöffnet werden. Bitte Popups erlauben.');
        }
        const revoke = () => URL.revokeObjectURL(pdfUrl);
        printWindow.addEventListener('load', () => {
          try { printWindow.focus(); printWindow.print(); } catch { /* Browser blockiert den automatischen Druckdialog. */ }
        });
        printWindow.addEventListener('beforeunload', revoke);
        window.setTimeout(revoke, 120000);
        await saveSoldGutscheinToShop({
          gutscheinCode: voucherCode,
          betrag: effectiveAmount,
          kaufdatum: new Date().toISOString(),
          empfaengerEmail: normalizedEmail || 'druck@lokal',
          slug: selectedShop.slug,
          provision: 0,
        });
        setSuccess({ gutscheinCode: voucherCode, mode: 'print' });
        setRecipientEmail('');
        setAmount(null);
        setSelectedServiceId('');
        return;
      }

      const pdfBase64 = arrayBufferToBase64(await pdfBlob.arrayBuffer());
      const response = await fetch(`${API_BASE}/api/gutscheine/send-gutschein`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          empfaengerEmail: normalizedEmail,
          unternehmensname: selectedShop.unternehmensname,
          gutscheinCode: voucherCode,
          betrag: effectiveAmount,
          dienstleistung: selectedService ? { shortDesc: selectedService.shortDesc, longDesc: selectedService.longDesc } : undefined,
          pdfBuffer: pdfBase64,
          slug: selectedShop.slug,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'E-Mail konnte nicht versendet werden.');

      await saveSoldGutscheinToShop({
        gutscheinCode: voucherCode,
        betrag: effectiveAmount,
        kaufdatum: new Date().toISOString(),
        empfaengerEmail: normalizedEmail,
        slug: selectedShop.slug,
        provision: 0,
      });
      setSuccess({ gutscheinCode: voucherCode, downloadLink: result.downloadURL, mode: 'send' });
      setRecipientEmail('');
      setAmount(null);
      setSelectedServiceId('');
    } catch (createError) {
      console.error('Manueller Gutschein konnte nicht erstellt werden:', createError);
      setError(createError instanceof Error ? createError.message : 'Gutschein konnte nicht erstellt werden.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingShops) return <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;

  return (
    <Box sx={{ width: '100%', minHeight: '100vh', bgcolor: '#f4f6f8', py: 3 }}>
      <Box sx={{ maxWidth: 900, mx: 'auto', px: { xs: 2, md: 3 } }}>
        <Typography component="h1" variant="h4" sx={{ fontWeight: 800, mb: 3 }}>Gutschein erstellen</Typography>
        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <FormControl fullWidth sx={{ mb: 2.5 }}>
            <InputLabel id="manual-voucher-shop-label">Shop auswählen</InputLabel>
            <Select labelId="manual-voucher-shop-label" label="Shop auswählen" value={selectedShopId} onChange={(event) => {
              setPreviewUrl(null);
              setSoldVoucherSearch('');
              const nextShopId = event.target.value;
              const nextShop = shops.find((shop) => shop.id === nextShopId);
              setSelectedShopId(nextShopId);
              setVoucherKind(nextShop?.customValue || !nextShop?.dienstleistungen.length ? 'wert' : 'dienstleistung');
              setAmount(null);
              setSelectedServiceId('');
              setSuccess(null);
            }}>
              <MenuItem value="">Bitte Shop wählen</MenuItem>
              {shops.map((shop) => <MenuItem key={shop.id} value={shop.id}>{shop.unternehmensname}</MenuItem>)}
            </Select>
          </FormControl>

          {selectedShop && (
            <>
              <ToggleButtonGroup value={voucherKind} exclusive onChange={(_, value: VoucherKind | null) => {
                if (!value) return;
                setPreviewUrl(null);
                setVoucherKind(value);
                setAmount(null);
                setSelectedServiceId('');
              }} sx={{ mb: 2.5 }}>
                <ToggleButton value="wert" disabled={!selectedShop.customValue}>Wertgutschein</ToggleButton>
                <ToggleButton value="dienstleistung" disabled={!selectedShop.dienstleistungen.length}>Dienstleistung</ToggleButton>
              </ToggleButtonGroup>

              {voucherKind === 'wert' && <TextField fullWidth type="number" label="Betrag in €" value={amount ?? ''} onChange={(event) => { setPreviewUrl(null); setAmount(Number(event.target.value)); }} sx={{ mb: 2.5 }} />}
              {voucherKind === 'dienstleistung' && (
                <FormControl fullWidth sx={{ mb: 2.5 }}>
                  <InputLabel id="manual-service-label">Dienstleistung auswählen</InputLabel>
                  <Select labelId="manual-service-label" label="Dienstleistung auswählen" value={selectedServiceId} onChange={(event) => { setPreviewUrl(null); setSelectedServiceId(event.target.value); }}>
                    <MenuItem value="">Bitte wählen</MenuItem>
                    {selectedShop.dienstleistungen.map((service) => <MenuItem key={service.id} value={service.id}>{service.shortDesc} ({service.price}€)</MenuItem>)}
                  </Select>
                </FormControl>
              )}

              <TextField fullWidth type="email" label="Empfänger-E-Mail (nur für Versand nötig)" value={recipientEmail} onChange={(event) => setRecipientEmail(event.target.value)} sx={{ mb: 2.5 }} />
              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
              {success && (
                <Alert severity="success" sx={{ mb: 2 }}>
                  {success.mode === 'send' ? `Gutschein ${success.gutscheinCode} wurde erstellt und versendet.` : `Gutschein ${success.gutscheinCode} wurde erstellt und zum Drucken geöffnet.`}
                  {success.downloadLink && <><br /><a href={success.downloadLink} target="_blank" rel="noreferrer">Download öffnen</a></>}
                </Alert>
              )}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <Button variant="outlined" startIcon={<PreviewIcon />} onClick={() => void handleCreate('preview')} disabled={!selectionValid || submitting}>
                  PDF-Vorschau
                </Button>
                <Button variant="contained" onClick={() => void handleCreate('send')} disabled={!selectionValid || !recipientEmail.trim() || submitting} sx={{ minWidth: 220 }}>
                  {submitting ? 'Wird erstellt …' : 'Erstellen & versenden'}
                </Button>
                <Button variant="outlined" onClick={() => void handleCreate('print')} disabled={!selectionValid || submitting} sx={{ minWidth: 220 }}>
                  {submitting ? 'Wird erstellt …' : 'Erstellen & drucken'}
                </Button>
              </Stack>
              {previewUrl && (
                <Box sx={{ mt: 3 }}>
                  <Button component="a" href={previewUrl} target="_blank" rel="noreferrer" startIcon={<PreviewIcon />} sx={{ mb: 1 }}>PDF öffnen</Button>
                  <Box component="iframe" title="Gutschein-PDF-Vorschau" src={previewUrl} sx={{ width: '100%', height: { xs: 480, sm: 720 }, border: '1px solid #dce2e8' }} />
                </Box>
              )}
            </>
          )}
        </Paper>
        {selectedShop && (
          <Box sx={{ mt: 4 }}>
            <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Verkaufte Gutscheine</Typography>
            <TextField
              label="Gutscheincode suchen"
              size="small"
              value={soldVoucherSearch}
              onChange={event => setSoldVoucherSearch(event.target.value)}
              sx={{ mb: 2, width: { xs: '100%', sm: 300 } }}
            />
            {soldVoucherError && <Alert severity="error" sx={{ mb: 2 }}>{soldVoucherError}</Alert>}
            {loadingSoldVouchers ? <CircularProgress size={24} /> : soldVouchers.length === 0 ? (
              <Typography color="text.secondary">Keine verkauften Gutscheine gefunden.</Typography>
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" sx={{ minWidth: 650 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Gutscheincode</TableCell>
                      <TableCell>Verkauft am</TableCell>
                      <TableCell>Gutschein / Wert</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">PDF</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {soldVouchers.filter(voucher => voucher.code.toLowerCase().includes(soldVoucherSearch.trim().toLowerCase())).map(voucher => (
                      <TableRow key={voucher.id}>
                        <TableCell>{voucher.code}</TableCell>
                        <TableCell>{voucher.soldAt ? new Date(voucher.soldAt).toLocaleDateString('de-DE') : '–'}</TableCell>
                        <TableCell>{voucher.service && <>{voucher.service}<br /></>}{new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(voucher.amount)}</TableCell>
                        <TableCell>{voucher.redeemed ? 'Eingelöst' : voucher.remaining < voucher.amount ? `Teilweise, Rest ${new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(voucher.remaining)}` : 'Offen'}</TableCell>
                        <TableCell align="right">
                          <Button size="small" startIcon={<DownloadIcon />} disabled={Boolean(regeneratingVoucherId)} onClick={() => void regenerateVoucher(voucher)} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                            {regeneratingVoucherId === voucher.id ? 'Wird erstellt …' : 'PDF neu generieren'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}