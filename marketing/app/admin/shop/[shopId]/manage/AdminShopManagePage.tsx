'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import {
  Alert, Box, Button, Chip, CircularProgress, Divider, FormControl,
  InputLabel, MenuItem, Paper, Select, Stack, Switch, TextField, Typography,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../../../../firebase';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (
  process.env.NODE_ENV === 'development' ? 'http://localhost:8080' : 'https://gutschein-backend.fly.dev'
);

type VoucherType = 'wert' | 'dienstleistung';
type WidgetVoucherSource = 'checkout' | 'custom';

type ExtraOfferConfig = {
  enabled: boolean; slug: string; pageTitle: string; introText: string; longDescription: string;
  imageURL: string; imageURL2: string; imageURL3: string; externalLink: string; externalLinkLabel: string;
  voucherType: VoucherType; voucherTitle: string; voucherDescription: string; voucherAmount: number;
};

type WidgetVoucherOption = {
  id: string; type: 'gutschein' | 'contact'; titel: string; titelEn: string; betrag: number; abPreis: boolean;
  inhalt: string; inhaltEn: string; beschreibung: string; beschreibungEn: string; contactUrl: string;
  buttonLabel: string; buttonLabelEn: string; kategorie: string; kategorieEn: string;
};

type WidgetConfig = {
  enabled: boolean; source: WidgetVoucherSource; customValue: boolean; displayMode: 'categorized' | 'flat';
  enableEnglish: boolean; languageDefault: 'de' | 'en' | 'auto'; customVouchers: WidgetVoucherOption[];
};

type ShopForm = {
  unternehmensname: string; website: string; bildURL: string; extraOffer: ExtraOfferConfig; widgetConfig: WidgetConfig;
};

const defaultExtraOffer: ExtraOfferConfig = {
  enabled: false, slug: '', pageTitle: 'Zusatzangebot', introText: 'Entdecken Sie unser Zusatzangebot.',
  longDescription: '', imageURL: '', imageURL2: '', imageURL3: '', externalLink: '', externalLinkLabel: 'Mehr erfahren',
  voucherType: 'wert', voucherTitle: 'Gutschein', voucherDescription: '', voucherAmount: 140,
};

function createDefaultWidgetVoucher(): WidgetVoucherOption {
  return {
    id: `voucher-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, type: 'gutschein', titel: '', titelEn: '',
    betrag: 50, abPreis: false, inhalt: '', inhaltEn: '', beschreibung: '', beschreibungEn: '', contactUrl: '',
    buttonLabel: '', buttonLabelEn: '', kategorie: '', kategorieEn: '',
  };
}

const defaultWidgetConfig: WidgetConfig = {
  enabled: true, source: 'checkout', customValue: false, displayMode: 'categorized', enableEnglish: false,
  languageDefault: 'de', customVouchers: [createDefaultWidgetVoucher()],
};

function normalizeWidgetConfig(value: unknown): WidgetConfig {
  const raw = value && typeof value === 'object' ? value as Partial<WidgetConfig> : {};
  const vouchers = (Array.isArray(raw.customVouchers) ? raw.customVouchers : [])
    .filter((item): item is WidgetVoucherOption => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      ...createDefaultWidgetVoucher(), ...item,
      id: typeof item.id === 'string' && item.id.trim() ? item.id : createDefaultWidgetVoucher().id,
      type: item.type === 'contact' ? 'contact' as const : 'gutschein' as const,
      titel: String(item.titel || ''), titelEn: String(item.titelEn || ''), betrag: Number(item.betrag) || 0,
      abPreis: Boolean(item.abPreis), inhalt: String(item.inhalt || ''), inhaltEn: String(item.inhaltEn || ''),
      beschreibung: String(item.beschreibung || ''), beschreibungEn: String(item.beschreibungEn || ''),
      contactUrl: String(item.contactUrl || ''), buttonLabel: String(item.buttonLabel || ''),
      buttonLabelEn: String(item.buttonLabelEn || ''), kategorie: String(item.kategorie || ''),
      kategorieEn: String(item.kategorieEn || ''),
    }));

  return {
    enabled: raw.enabled === undefined ? true : Boolean(raw.enabled),
    source: raw.source === 'custom' ? 'custom' : 'checkout',
    customValue: Boolean(raw.customValue),
    displayMode: raw.displayMode === 'flat' ? 'flat' : 'categorized',
    enableEnglish: Boolean(raw.enableEnglish),
    languageDefault: raw.languageDefault === 'en' || raw.languageDefault === 'auto' ? raw.languageDefault : 'de',
    customVouchers: vouchers.length ? vouchers : [createDefaultWidgetVoucher()],
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Das Bild konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}

export default function AdminShopManagePage({ shopId }: { shopId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [shop, setShop] = useState<{ id: string; slug: string; stripeAccountId: string } | null>(null);
  const [form, setForm] = useState<ShopForm>({
    unternehmensname: '', website: '', bildURL: '', extraOffer: defaultExtraOffer, widgetConfig: defaultWidgetConfig,
  });

  useEffect(() => {
    let active = true;
    const loadShop = async () => {
      try {
        const snapshot = await getDoc(doc(db, 'users', shopId));
        if (!active) return;
        if (!snapshot.exists()) {
          setError('Shop nicht gefunden.');
          return;
        }

        const data = snapshot.data();
        const checkout = data.Checkout || {};
        const extraOffer = { ...defaultExtraOffer, ...(checkout.ExtraOffer || {}) } as ExtraOfferConfig;
        setShop({ id: snapshot.id, slug: String(data.slug || ''), stripeAccountId: String(checkout.StripeAccountId || '') });
        setForm({
          unternehmensname: checkout.Unternehmensname || data.Unternehmensdaten?.Unternehmensname || '',
          website: checkout.Website || data.Unternehmensdaten?.Website || '',
          bildURL: checkout.BildURL || '', extraOffer, widgetConfig: normalizeWidgetConfig(checkout.WidgetConfig),
        });
      } catch (loadError) {
        console.error('Fehler beim Laden des Shops:', loadError);
        if (active) setError('Shop konnte nicht geladen werden.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadShop();
    return () => { active = false; };
  }, [shopId]);

  const updateField = (field: 'unternehmensname' | 'website' | 'bildURL', value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };
  const updateExtraOffer = (field: keyof ExtraOfferConfig, value: string | number | boolean) => {
    setForm((current) => ({ ...current, extraOffer: { ...current.extraOffer, [field]: value } }));
  };
  const updateWidgetField = <K extends keyof WidgetConfig>(field: K, value: WidgetConfig[K]) => {
    setForm((current) => ({ ...current, widgetConfig: { ...current.widgetConfig, [field]: value } }));
  };
  const updateWidgetVoucher = (voucherId: string, field: keyof WidgetVoucherOption, value: string | number | boolean) => {
    setForm((current) => ({
      ...current,
      widgetConfig: {
        ...current.widgetConfig,
        customVouchers: current.widgetConfig.customVouchers.map((voucher) => {
          if (voucher.id !== voucherId) return voucher;
          if (field === 'betrag') return { ...voucher, betrag: Number(value) || 0 };
          if (field === 'abPreis') return { ...voucher, abPreis: Boolean(value) };
          if (field === 'type') return { ...voucher, type: value === 'contact' ? 'contact' : 'gutschein' };
          return { ...voucher, [field]: String(value) };
        }),
      },
    }));
  };

  const uploadShopImage = async (file?: File) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Bitte ein PNG-, JPEG- oder WebP-Bild auswählen.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Das Bild darf höchstens 5 MB groß sein.');
      return;
    }

    setImageUploading(true);
    setError('');
    setSuccess('');
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Bitte melden Sie sich erneut im Admin-Bereich an.');
      const response = await fetch(`${API_BASE}/api/admin/shops/${shopId}/image`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyImageDataUrl: await readFileAsDataUrl(file) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Bild konnte nicht hochgeladen werden.');
      updateField('bildURL', result.imageURL);
      setSuccess('Unternehmensbild wurde hochgeladen.');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Bild konnte nicht hochgeladen werden.');
    } finally {
      setImageUploading(false);
    }
  };

  const updateWidgetVouchers = (vouchers: WidgetVoucherOption[]) => {
    setForm((current) => ({ ...current, widgetConfig: { ...current.widgetConfig, customVouchers: vouchers } }));
  };
  const addWidgetVoucher = () => updateWidgetVouchers([...form.widgetConfig.customVouchers, createDefaultWidgetVoucher()]);
  const removeWidgetVoucher = (voucherId: string) => {
    const vouchers = form.widgetConfig.customVouchers.filter((voucher) => voucher.id !== voucherId);
    updateWidgetVouchers(vouchers.length ? vouchers : [createDefaultWidgetVoucher()]);
  };

  const handleSave = async () => {
    const normalizedSlug = form.extraOffer.slug.trim().toLowerCase();
    if (form.extraOffer.enabled && !normalizedSlug) {
      setError('Bitte einen Slug vergeben, wenn das Zusatzangebot aktiv ist.');
      return;
    }

    const sanitizedWidgetVouchers = form.widgetConfig.customVouchers.map((voucher) => ({
      ...voucher,
      titel: voucher.titel.trim(), titelEn: voucher.titelEn.trim(), betrag: Number(voucher.betrag),
      inhalt: voucher.inhalt.trim(), inhaltEn: voucher.inhaltEn.trim(), beschreibung: voucher.beschreibung.trim(),
      beschreibungEn: voucher.beschreibungEn.trim(), contactUrl: voucher.contactUrl.trim(),
      buttonLabel: voucher.buttonLabel.trim(), buttonLabelEn: voucher.buttonLabelEn.trim(),
      kategorie: voucher.kategorie.trim(), kategorieEn: voucher.kategorieEn.trim(),
    })).filter((voucher) => voucher.titel && (voucher.type === 'contact' ? voucher.contactUrl : voucher.betrag > 0));
    if (form.widgetConfig.enabled && form.widgetConfig.source === 'custom' && !sanitizedWidgetVouchers.length) {
      setError('Bitte mindestens einen gültigen Gutschein oder Kontaktlink hinterlegen.');
      return;
    }

    const normalizedWidgetConfig: WidgetConfig = {
      ...form.widgetConfig,
      languageDefault: form.widgetConfig.enableEnglish ? form.widgetConfig.languageDefault : 'de',
      customVouchers: sanitizedWidgetVouchers,
    };

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await updateDoc(doc(db, 'users', shopId), {
        'Checkout.Unternehmensname': form.unternehmensname.trim(),
        'Unternehmensdaten.Unternehmensname': form.unternehmensname.trim(),
        'Checkout.Website': form.website.trim(),
        'Checkout.BildURL': form.bildURL.trim(),
        'Checkout.ExtraOffer': {
          ...form.extraOffer,
          slug: normalizedSlug,
          pageTitle: form.extraOffer.pageTitle.trim(),
          introText: form.extraOffer.introText.trim(),
          longDescription: form.extraOffer.longDescription.trim(),
          externalLink: form.extraOffer.externalLink.trim(),
          externalLinkLabel: form.extraOffer.externalLinkLabel.trim() || 'Mehr erfahren',
          voucherTitle: form.extraOffer.voucherTitle.trim(),
          voucherDescription: form.extraOffer.voucherDescription.trim(),
        },
        'Checkout.WidgetConfig': normalizedWidgetConfig,
      });
      setSuccess('Shop-Einstellungen erfolgreich gespeichert.');
      setForm((current) => ({ ...current, widgetConfig: normalizedWidgetConfig, extraOffer: { ...current.extraOffer, slug: normalizedSlug } }));
    } catch (saveError) {
      console.error('Fehler beim Speichern des Shops:', saveError);
      setError('Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  const deleteStripeAccount = async () => {
    if (!shop?.stripeAccountId || !window.confirm('Stripe-Konto wirklich löschen?')) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/api/stripeconnect/delete-stripe-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stripeAccountId: shop.stripeAccountId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Stripe-Konto konnte nicht getrennt werden.');
      setShop((current) => current ? { ...current, stripeAccountId: '' } : current);
      setSuccess('Stripe-Konto gelöscht.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Stripe-Konto konnte nicht getrennt werden.');
    } finally {
      setSaving(false);
    }
  };

  const copyWidgetCode = async () => {
    if (!shop?.slug.trim()) {
      setError('Kein Shop-Slug gefunden.');
      return;
    }
    const scriptUrl = typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? 'https://gutscheinery.de/widget.js'
      : `${window.location.origin}/widget.js`;
    const code = `<div id="gutschein-widget" data-slug="${shop.slug.trim()}" data-theme="auto"></div>\n<script src="${scriptUrl}"></script>`;
    try {
      await navigator.clipboard.writeText(code);
      setSuccess('Widget-Code wurde in die Zwischenablage kopiert.');
      setError('');
    } catch {
      setError('Widget-Code konnte nicht kopiert werden.');
    }
  };

  const activeExtraPage = form.extraOffer.enabled && Boolean(form.extraOffer.slug.trim());

  if (loading) return <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;

  return (
    <Box sx={{ width: '100%', minHeight: '100vh', bgcolor: '#f4f6f8', py: 3 }}>
      <Box sx={{ width: '100%', maxWidth: 1200, mx: 'auto', px: { xs: 2, md: 3 } }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { md: 'center' }, mb: 3 }}>
          <Box>
            <Typography component="h1" variant="h4" sx={{ fontWeight: 800 }}>{form.unternehmensname || 'Shop verwalten'}</Typography>
            <Typography variant="body2" color="text.secondary">ID: {shop?.id} · Slug: {shop?.slug || 'nicht gesetzt'}</Typography>
          </Box>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            <Chip label={shop?.stripeAccountId ? 'Stripe verbunden' : 'Kein Stripe'} color={shop?.stripeAccountId ? 'success' : 'default'} />
            {activeExtraPage && <Chip label="Extra-Seite aktiv" color="primary" />}
            {form.widgetConfig.enabled && <Chip label="Widget aktiv" color="info" />}
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}

        <Paper elevation={0} sx={{ p: 2, border: '1px solid #dce2e8', mb: 2 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 750, mb: 1.5 }}>Direktaktionen</Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            <Button component={Link} href={`/admin/shop/${shopId}/design`} variant="contained">Gutschein-Design</Button>
            <Button component={Link} href={`/admin/gutscheine?shopId=${encodeURIComponent(shopId)}`} variant="outlined">Gutscheine verwalten</Button>
            <Button component={Link} href={`/admin/gutschein-erstellen?shopId=${encodeURIComponent(shopId)}`} variant="outlined">Gutschein erstellen</Button>
            <Button component={Link} href={`/admin/extra?shopId=${encodeURIComponent(shopId)}`} variant="outlined">Extra-Slug konfigurieren</Button>
            <Button variant="outlined" onClick={() => void copyWidgetCode()}>Widget-Code kopieren</Button>
            {shop?.stripeAccountId && <Button color="error" variant="outlined" onClick={() => void deleteStripeAccount()} disabled={saving}>Stripe trennen</Button>}
          </Stack>
        </Paper>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '5fr 7fr' }, gap: 2 }}>
          <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
            <Typography component="h2" variant="h6" sx={{ fontWeight: 750, mb: 0.5 }}>Stammdaten</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Basisinformationen des Shops.</Typography>
            <Divider sx={{ mb: 2 }} />
            <Stack spacing={2}>
              <TextField label="Unternehmensname" value={form.unternehmensname} onChange={(event) => updateField('unternehmensname', event.target.value)} fullWidth />
              <TextField label="Website-URL" value={form.website} onChange={(event) => updateField('website', event.target.value)} fullWidth />
              <TextField label="Logo / Bild-URL" value={form.bildURL} onChange={(event) => updateField('bildURL', event.target.value)} multiline maxRows={2} fullWidth />
              <Button component="label" variant="outlined" disabled={imageUploading} startIcon={imageUploading ? <CircularProgress size={18} /> : <CloudUploadIcon />} sx={{ alignSelf: 'flex-start' }}>
                {imageUploading ? 'Bild wird hochgeladen …' : 'Unternehmensbild hochladen'}
                <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(event: ChangeEvent<HTMLInputElement>) => { void uploadShopImage(event.target.files?.[0]); event.target.value = ''; }} />
              </Button>
              {form.bildURL && <Box component="img" src={form.bildURL} alt="Unternehmensbild" sx={{ width: 240, aspectRatio: '16 / 9', objectFit: 'cover', border: '1px solid #e2e8f0' }} />}
            </Stack>
          </Paper>

          <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography component="h2" variant="h6" sx={{ fontWeight: 750 }}>Extra-Aktion</Typography>
              <Switch checked={form.extraOffer.enabled} onChange={(event) => updateExtraOffer('enabled', event.target.checked)} />
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Zusätzliche Landingpage und exklusive Gutschein-Kaufoption.</Typography>
            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField label="Extra-Slug" value={form.extraOffer.slug} onChange={(event) => updateExtraOffer('slug', event.target.value)} helperText={form.extraOffer.slug ? `Erreichbar unter /${form.extraOffer.slug.toLowerCase()}` : 'Kleinbuchstaben und Bindestriche'} />
              <TextField label="Seitentitel" value={form.extraOffer.pageTitle} onChange={(event) => updateExtraOffer('pageTitle', event.target.value)} />
              <TextField label="Button-Beschriftung" value={form.extraOffer.externalLinkLabel} onChange={(event) => updateExtraOffer('externalLinkLabel', event.target.value)} />
              <TextField label="Externer Link" value={form.extraOffer.externalLink} onChange={(event) => updateExtraOffer('externalLink', event.target.value)} />
              <TextField label="Gutscheinwert (€)" type="number" value={form.extraOffer.voucherAmount} onChange={(event) => updateExtraOffer('voucherAmount', Number(event.target.value) || 0)} />
              <TextField label="Gutschein-Titel" value={form.extraOffer.voucherTitle} onChange={(event) => updateExtraOffer('voucherTitle', event.target.value)} />
              <TextField label="Introtext" multiline minRows={2} value={form.extraOffer.introText} onChange={(event) => updateExtraOffer('introText', event.target.value)} sx={{ gridColumn: { sm: 'span 2' } }} />
              <TextField label="Gutscheinbeschreibung" multiline minRows={2} value={form.extraOffer.voucherDescription} onChange={(event) => updateExtraOffer('voucherDescription', event.target.value)} sx={{ gridColumn: { sm: 'span 2' } }} />
            </Box>
          </Paper>
        </Box>

        <WidgetEditor form={form} updateField={updateWidgetField} updateVoucher={updateWidgetVoucher} addVoucher={addWidgetVoucher} removeVoucher={removeWidgetVoucher} />

        <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 3 }}>
          <Button variant="contained" size="large" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Speichert …' : 'Einstellungen speichern'}
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}

function WidgetEditor({
  form,
  updateField,
  updateVoucher,
  addVoucher,
  removeVoucher,
}: {
  form: ShopForm;
  updateField: <K extends keyof WidgetConfig>(field: K, value: WidgetConfig[K]) => void;
  updateVoucher: (voucherId: string, field: keyof WidgetVoucherOption, value: string | number | boolean) => void;
  addVoucher: () => void;
  removeVoucher: (voucherId: string) => void;
}) {
  return (
    <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8', mt: 2 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography component="h2" variant="h6" sx={{ fontWeight: 750 }}>Widget-Einstellungen</Typography>
        <Switch checked={form.widgetConfig.enabled} onChange={(event) => updateField('enabled', event.target.checked)} />
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Gutscheinquelle, Darstellung, Sprache und individuelle Widget-Angebote konfigurieren.</Typography>
      <Divider sx={{ mb: 2 }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5 }}>
        <FormControl fullWidth>
          <InputLabel id="widget-source-label">Gutscheinquelle</InputLabel>
          <Select labelId="widget-source-label" label="Gutscheinquelle" value={form.widgetConfig.source} disabled={!form.widgetConfig.enabled} onChange={(event) => updateField('source', event.target.value as WidgetVoucherSource)}>
            <MenuItem value="checkout">Aktuelle Gutscheine verwenden</MenuItem><MenuItem value="custom">Individuelle Widget-Gutscheine</MenuItem>
          </Select>
        </FormControl>
        <FormControl fullWidth>
          <InputLabel id="widget-custom-value-label">Freier Betrag</InputLabel>
          <Select labelId="widget-custom-value-label" label="Freier Betrag" value={form.widgetConfig.customValue ? 'enabled' : 'disabled'} disabled={!form.widgetConfig.enabled} onChange={(event) => updateField('customValue', event.target.value === 'enabled')}>
            <MenuItem value="enabled">Anzeigen</MenuItem><MenuItem value="disabled">Nicht anzeigen</MenuItem>
          </Select>
        </FormControl>
        <FormControl fullWidth>
          <InputLabel id="widget-display-mode-label">Darstellung</InputLabel>
          <Select labelId="widget-display-mode-label" label="Darstellung" value={form.widgetConfig.displayMode} disabled={!form.widgetConfig.enabled} onChange={(event) => updateField('displayMode', event.target.value as WidgetConfig['displayMode'])}>
            <MenuItem value="categorized">Nach Kategorien</MenuItem><MenuItem value="flat">Flach</MenuItem>
          </Select>
        </FormControl>
        <FormControl fullWidth>
          <InputLabel id="widget-language-label">Sprachen</InputLabel>
          <Select labelId="widget-language-label" label="Sprachen" value={form.widgetConfig.enableEnglish ? 'de-en' : 'de-only'} disabled={!form.widgetConfig.enabled} onChange={(event) => updateField('enableEnglish', event.target.value === 'de-en')}>
            <MenuItem value="de-only">Nur Deutsch</MenuItem><MenuItem value="de-en">Deutsch + Englisch</MenuItem>
          </Select>
        </FormControl>
        <FormControl fullWidth>
          <InputLabel id="widget-default-language-label">Standard-Sprache</InputLabel>
          <Select labelId="widget-default-language-label" label="Standard-Sprache" value={form.widgetConfig.languageDefault} disabled={!form.widgetConfig.enabled || !form.widgetConfig.enableEnglish} onChange={(event) => updateField('languageDefault', event.target.value as WidgetConfig['languageDefault'])}>
            <MenuItem value="auto">Automatisch</MenuItem><MenuItem value="de">Deutsch</MenuItem><MenuItem value="en">Englisch</MenuItem>
          </Select>
        </FormControl>
      </Box>

      {form.widgetConfig.enabled && form.widgetConfig.source === 'custom' && (
        <Stack spacing={2} sx={{ mt: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Individuelle Widget-Gutscheine</Typography>
          {form.widgetConfig.customVouchers.map((voucher) => (
            <Paper key={voucher.id} variant="outlined" sx={{ p: 2, bgcolor: '#f8fafc' }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1fr auto' }, gap: 1.5 }}>
                <TextField label="Titel" value={voucher.titel} onChange={(event) => updateVoucher(voucher.id, 'titel', event.target.value)} />
                {form.widgetConfig.enableEnglish && <TextField label="Title (EN)" value={voucher.titelEn} onChange={(event) => updateVoucher(voucher.id, 'titelEn', event.target.value)} />}
                <FormControl fullWidth>
                  <InputLabel id={`widget-voucher-type-${voucher.id}`}>Typ</InputLabel>
                  <Select labelId={`widget-voucher-type-${voucher.id}`} label="Typ" value={voucher.type} onChange={(event) => updateVoucher(voucher.id, 'type', event.target.value)}>
                    <MenuItem value="gutschein">Gutschein</MenuItem><MenuItem value="contact">Kontakt / Link</MenuItem>
                  </Select>
                </FormControl>
                <Button color="error" variant="outlined" onClick={() => removeVoucher(voucher.id)}>Entfernen</Button>
              </Box>
              {voucher.type === 'gutschein' ? (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 1.5 }}>
                  <TextField type="number" label={voucher.abPreis ? 'Startpreis ab (€)' : 'Betrag (€)'} value={voucher.betrag} onChange={(event) => updateVoucher(voucher.id, 'betrag', Number(event.target.value))} />
                  <FormControl fullWidth>
                    <InputLabel id={`widget-abpreis-${voucher.id}`}>Preislabel</InputLabel>
                    <Select labelId={`widget-abpreis-${voucher.id}`} label="Preislabel" value={voucher.abPreis ? 'ab' : 'fix'} onChange={(event) => updateVoucher(voucher.id, 'abPreis', event.target.value === 'ab')}>
                      <MenuItem value="fix">Fester Betrag</MenuItem><MenuItem value="ab">„ab X €“</MenuItem>
                    </Select>
                  </FormControl>
                </Stack>
              ) : (
                <Stack spacing={1.5} sx={{ mt: 1.5 }}>
                  <TextField label="Link-URL" value={voucher.contactUrl} onChange={(event) => updateVoucher(voucher.id, 'contactUrl', event.target.value)} />
                  <TextField label="Button-Text" value={voucher.buttonLabel} onChange={(event) => updateVoucher(voucher.id, 'buttonLabel', event.target.value)} />
                  {form.widgetConfig.enableEnglish && <TextField label="Button-Text (EN)" value={voucher.buttonLabelEn} onChange={(event) => updateVoucher(voucher.id, 'buttonLabelEn', event.target.value)} />}
                </Stack>
              )}
              <TextField label="Kategorie" value={voucher.kategorie} onChange={(event) => updateVoucher(voucher.id, 'kategorie', event.target.value)} sx={{ mt: 1.5 }} fullWidth />
              {form.widgetConfig.enableEnglish && <TextField label="Category (EN)" value={voucher.kategorieEn} onChange={(event) => updateVoucher(voucher.id, 'kategorieEn', event.target.value)} sx={{ mt: 1.5 }} fullWidth />}
              <TextField label="Inhalt" value={voucher.inhalt} onChange={(event) => updateVoucher(voucher.id, 'inhalt', event.target.value)} multiline minRows={2} sx={{ mt: 1.5 }} fullWidth />
              {form.widgetConfig.enableEnglish && <TextField label="Content (EN)" value={voucher.inhaltEn} onChange={(event) => updateVoucher(voucher.id, 'inhaltEn', event.target.value)} multiline minRows={2} sx={{ mt: 1.5 }} fullWidth />}
              <TextField label="Beschreibung" value={voucher.beschreibung} onChange={(event) => updateVoucher(voucher.id, 'beschreibung', event.target.value)} multiline minRows={3} sx={{ mt: 1.5 }} fullWidth />
              {form.widgetConfig.enableEnglish && <TextField label="Description (EN)" value={voucher.beschreibungEn} onChange={(event) => updateVoucher(voucher.id, 'beschreibungEn', event.target.value)} multiline minRows={3} sx={{ mt: 1.5 }} fullWidth />}
            </Paper>
          ))}
          <Button variant="outlined" onClick={addVoucher} sx={{ alignSelf: 'flex-start' }}>Gutschein hinzufügen</Button>
        </Stack>
      )}
    </Paper>
  );
}