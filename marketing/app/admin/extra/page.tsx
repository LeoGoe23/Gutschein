'use client';

import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import {
  Alert, Box, Button, CircularProgress, Divider, FormControl, InputLabel, MenuItem,
  Paper, Select, Stack, Switch, TextField, Typography,
} from '@mui/material';
import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../../firebase';

type VoucherType = 'wert' | 'dienstleistung';
type ExtraOfferConfig = {
  enabled: boolean;
  slug: string;
  pageTitle: string;
  introText: string;
  longDescription: string;
  imageURL: string;
  imageURL2: string;
  imageURL3: string;
  externalLink: string;
  externalLinkLabel: string;
  voucherType: VoucherType;
  voucherTitle: string;
  voucherDescription: string;
  voucherAmount: number;
};
type ShopOption = { id: string; unternehmensname: string; extraOffer: ExtraOfferConfig };

const defaultConfig: ExtraOfferConfig = {
  enabled: false,
  slug: '',
  pageTitle: 'Zusätzliches Angebot',
  introText: 'Entdecken Sie unser zusätzliches Angebot.',
  longDescription: '',
  imageURL: '',
  imageURL2: '',
  imageURL3: '',
  externalLink: '',
  externalLinkLabel: 'Mehr erfahren',
  voucherType: 'wert',
  voucherTitle: 'Gutschein',
  voucherDescription: '',
  voucherAmount: 140,
};

const reservedSlugs = new Set([
  'admin', 'kontakt', 'impressum', 'datenschutz', 'agb', 'profil', 'gutschein',
  'checkoutdemo', 'checkout', 'success', 'widget-demo', 'widgetdemo', 'embed', 'demo', 'app-info', 'extra',
]);

function normalizeExtraOffer(value: unknown): ExtraOfferConfig {
  const raw = value && typeof value === 'object' ? value as Partial<ExtraOfferConfig> : {};
  return {
    ...defaultConfig,
    ...raw,
    enabled: Boolean(raw.enabled),
    slug: String(raw.slug || ''),
    pageTitle: String(raw.pageTitle || defaultConfig.pageTitle),
    introText: String(raw.introText || ''),
    longDescription: String(raw.longDescription || ''),
    imageURL: String(raw.imageURL || ''),
    imageURL2: String(raw.imageURL2 || ''),
    imageURL3: String(raw.imageURL3 || ''),
    externalLink: String(raw.externalLink || ''),
    externalLinkLabel: String(raw.externalLinkLabel || defaultConfig.externalLinkLabel),
    voucherType: raw.voucherType === 'dienstleistung' ? 'dienstleistung' : 'wert',
    voucherTitle: String(raw.voucherTitle || ''),
    voucherDescription: String(raw.voucherDescription || ''),
    voucherAmount: Number(raw.voucherAmount) || 0,
  };
}

export default function AdminExtraOfferPage() {
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [config, setConfig] = useState(defaultConfig);
  const [imageFiles, setImageFiles] = useState<Array<File | null>>([null, null, null]);
  const [imagePreviewURLs, setImagePreviewURLs] = useState(['', '', '']);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const configSectionRef = useRef<HTMLDivElement | null>(null);
  const objectURLsRef = useRef(new Set<string>());

  useEffect(() => () => {
    objectURLsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectURLsRef.current.clear();
  }, []);

  useEffect(() => {
    let active = true;
    const loadShops = async () => {
      try {
        const snapshot = await getDocs(collection(db, 'users'));
        if (!active) return;
        const list = snapshot.docs.filter((shopDoc) => shopDoc.data().isDemo !== true).map((shopDoc) => {
          const data = shopDoc.data();
          return {
            id: shopDoc.id,
            unternehmensname: data.Checkout?.Unternehmensname || data.Unternehmensdaten?.Unternehmensname || data.email || shopDoc.id,
            extraOffer: normalizeExtraOffer(data.Checkout?.ExtraOffer),
          };
        }).sort((left, right) => left.unternehmensname.localeCompare(right.unternehmensname, 'de'));
        setShops(list);
        const preselectedId = new URLSearchParams(window.location.search).get('shopId') || '';
        const selected = list.find((shop) => shop.id === preselectedId);
        if (selected) {
          setSelectedShopId(selected.id);
          setConfig(selected.extraOffer);
          setImagePreviewURLs([selected.extraOffer.imageURL, selected.extraOffer.imageURL2, selected.extraOffer.imageURL3]);
        }
      } catch (loadError) {
        console.error('Fehler beim Laden der Shops:', loadError);
        if (active) setError('Shops konnten nicht geladen werden.');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void loadShops();
    return () => { active = false; };
  }, []);

  const activePages = useMemo(() => shops
    .map((shop) => ({ id: shop.id, unternehmensname: shop.unternehmensname, slug: shop.extraOffer.slug.trim(), enabled: shop.extraOffer.enabled }))
    .filter((page) => page.enabled && page.slug), [shops]);

  const selectShop = (shopId: string) => {
    const selected = shops.find((shop) => shop.id === shopId);
    setSelectedShopId(shopId);
    setConfig(selected ? selected.extraOffer : defaultConfig);
    setImageFiles([null, null, null]);
    if (selected) setImagePreviewURLs([selected.extraOffer.imageURL, selected.extraOffer.imageURL2, selected.extraOffer.imageURL3]);
    else setImagePreviewURLs(['', '', '']);
    setError('');
    setSuccess('');
  };

  const setImageFromFile = (slotIndex: number, file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Bitte nur Bilddateien verwenden.');
      return;
    }
    const previousURL = imagePreviewURLs[slotIndex];
    if (previousURL.startsWith('blob:')) {
      URL.revokeObjectURL(previousURL);
      objectURLsRef.current.delete(previousURL);
    }
    const localURL = URL.createObjectURL(file);
    objectURLsRef.current.add(localURL);
    setImageFiles((current) => current.map((item, index) => index === slotIndex ? file : item));
    setImagePreviewURLs((current) => current.map((item, index) => index === slotIndex ? localURL : item));
    setError('');
  };

  const handlePaste = (slotIndex: number, event: ClipboardEvent<HTMLDivElement>) => {
    const clipboardItems = event.clipboardData?.items;
    if (!clipboardItems) return;
    for (const item of Array.from(clipboardItems)) {
      if (!item.type.startsWith('image/')) continue;
      const file = item.getAsFile();
      if (file) {
        setImageFromFile(slotIndex, file);
        event.preventDefault();
      }
      return;
    }
  };

  const handleSave = async () => {
    if (!selectedShopId) return;
    const normalizedSlug = config.slug.trim().toLowerCase();
    if (!normalizedSlug) return setError('Bitte einen Extra-Slug vergeben.');
    if (!/^[a-z0-9-]+$/.test(normalizedSlug)) return setError('Der Slug darf nur Kleinbuchstaben, Zahlen und Bindestriche enthalten.');
    if (reservedSlugs.has(normalizedSlug)) return setError('Dieser Slug ist reserviert. Bitte einen anderen wählen.');
    if (!Number.isFinite(config.voucherAmount) || config.voucherAmount <= 0) return setError('Bitte einen gültigen Gutscheinbetrag angeben.');
    if (shops.some((shop) => shop.id !== selectedShopId && shop.extraOffer.slug.trim().toLowerCase() === normalizedSlug)) {
      return setError('Dieser Extra-Slug wird bereits von einem anderen Shop verwendet.');
    }

    setIsSaving(true);
    setError('');
    setSuccess('');
    try {
      const imageURLs = [config.imageURL.trim(), config.imageURL2.trim(), config.imageURL3.trim()];
      for (let index = 0; index < imageFiles.length; index += 1) {
        const file = imageFiles[index];
        if (!file) continue;
        const extension = (file.name.split('.').pop() || 'png').replace(/[^a-zA-Z0-9]/g, '') || 'png';
        const storageRef = ref(storage, `seiten/${selectedShopId}/extra-offer-${normalizedSlug}-${index + 1}.${extension}`);
        await uploadBytes(storageRef, file);
        imageURLs[index] = await getDownloadURL(storageRef);
      }

      const payload: ExtraOfferConfig = {
        ...config,
        slug: normalizedSlug,
        pageTitle: config.pageTitle.trim(),
        introText: config.introText.trim(),
        longDescription: config.longDescription.trim(),
        imageURL: imageURLs[0] || '',
        imageURL2: imageURLs[1] || '',
        imageURL3: imageURLs[2] || '',
        externalLink: config.externalLink.trim(),
        externalLinkLabel: config.externalLinkLabel.trim() || 'Mehr erfahren',
        voucherTitle: config.voucherTitle.trim(),
        voucherDescription: config.voucherDescription.trim(),
      };

      await updateDoc(doc(db, 'users', selectedShopId), { 'Checkout.ExtraOffer': payload });
      setConfig(payload);
      setImageFiles([null, null, null]);
      setImagePreviewURLs([payload.imageURL, payload.imageURL2, payload.imageURL3]);
      setShops((current) => current.map((shop) => shop.id === selectedShopId ? { ...shop, extraOffer: payload } : shop));
      setSuccess(`Gespeichert. Seite verfügbar unter /${payload.slug}`);
    } catch (saveError) {
      console.error('Fehler beim Speichern des Extra-Angebots:', saveError);
      setError('Speichern fehlgeschlagen.');
    } finally {
      setIsSaving(false);
    }
  };

  const updateConfig = <K extends keyof ExtraOfferConfig>(field: K, value: ExtraOfferConfig[K]) => {
    setConfig((current) => ({ ...current, [field]: value }));
  };

  const editActivePage = (shopId: string) => {
    selectShop(shopId);
    window.requestAnimationFrame(() => configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <Box sx={{ width: '100%', minHeight: '100vh', bgcolor: '#f4f6f8', py: 3 }}>
      <Box sx={{ maxWidth: 980, mx: 'auto', px: { xs: 2, md: 3 } }}>
        <Typography component="h1" variant="h4" sx={{ fontWeight: 800, mb: 3 }}>Extra-Slug Seite konfigurieren</Typography>
        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          {isLoading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}><CircularProgress /></Box> : (
            <>
              <FormControl fullWidth sx={{ mb: 2.5 }}>
                <InputLabel id="extra-shop-select-label">Shop auswählen</InputLabel>
                <Select labelId="extra-shop-select-label" label="Shop auswählen" value={selectedShopId} onChange={(event) => selectShop(event.target.value)}>
                  <MenuItem value="">Bitte wählen</MenuItem>
                  {shops.map((shop) => <MenuItem key={shop.id} value={shop.id}>{shop.unternehmensname}</MenuItem>)}
                </Select>
              </FormControl>

              <Paper variant="outlined" sx={{ p: 2, mb: 2.5, bgcolor: '#fafafa' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Aktive Seiten</Typography>
                {activePages.length ? <Stack spacing={1}>
                  {activePages.map((page) => (
                    <Stack key={page.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
                      <Typography variant="body2">{page.unternehmensname}: /{page.slug}</Typography>
                      <Stack direction="row" spacing={1}>
                        <Button size="small" component="a" href={`/${page.slug}`} target="_blank" rel="noreferrer">Öffnen</Button>
                        <Button size="small" variant="outlined" onClick={() => editActivePage(page.id)}>Bearbeiten</Button>
                      </Stack>
                    </Stack>
                  ))}
                </Stack> : <Typography variant="body2" color="text.secondary">Noch keine aktive Seite vorhanden.</Typography>}
              </Paper>

              {selectedShopId && (
                <Box ref={configSectionRef}>
                  <Stack direction="row" sx={{ alignItems: 'center', mb: 2 }}><Typography sx={{ mr: 1.5 }}>Extra-Seite aktiv</Typography><Switch checked={config.enabled} onChange={(event) => updateConfig('enabled', event.target.checked)} /></Stack>
                  <TextField fullWidth label="Extra-Slug" helperText="Aufruf: /dein-slug" value={config.slug} onChange={(event) => updateConfig('slug', event.target.value)} sx={{ mb: 2 }} />
                  {config.slug.trim() && <Button component="a" href={`/${config.slug.trim().toLowerCase()}`} target="_blank" rel="noreferrer" variant="outlined" sx={{ mb: 2 }}>Vorschau /{config.slug.trim().toLowerCase()} öffnen</Button>}
                  <TextField fullWidth label="Titel auf der Seite" value={config.pageTitle} onChange={(event) => updateConfig('pageTitle', event.target.value)} sx={{ mb: 2 }} />
                  <TextField fullWidth label="Einleitung" value={config.introText} onChange={(event) => updateConfig('introText', event.target.value)} sx={{ mb: 2 }} />
                  <TextField fullWidth multiline minRows={4} label="Längere Beschreibung" value={config.longDescription} onChange={(event) => updateConfig('longDescription', event.target.value)} sx={{ mb: 2 }} />
                  <Divider sx={{ mb: 2 }} />
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Bilder für die Collage</Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mb: 2 }}>
                    {[0, 1, 2].map((slotIndex) => (
                      <Box key={slotIndex} tabIndex={0} onPaste={(event) => handlePaste(slotIndex, event)} sx={{ border: '1px dashed #bbb', borderRadius: 1, p: 2, bgcolor: '#fcfcfc', outline: 'none', '&:focus': { borderColor: '#1976d2', boxShadow: '0 0 0 2px rgba(25,118,210,.15)' } }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Bild {slotIndex + 1}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Bild hier einfügen mit Strg+V oder Datei auswählen.</Typography>
                        <Button component="label" variant="outlined" sx={{ mb: 1.5 }}>
                          Bild wählen
                          <input hidden type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) setImageFromFile(slotIndex, file); event.target.value = ''; }} />
                        </Button>
                        {imageFiles[slotIndex] && <Typography variant="caption" sx={{ display: 'block', mb: 1 }}>{imageFiles[slotIndex]?.name}</Typography>}
                        {imagePreviewURLs[slotIndex] ? <Box component="img" src={imagePreviewURLs[slotIndex]} alt={`Extra-Seite Bild ${slotIndex + 1} Vorschau`} sx={{ width: '100%', height: 160, objectFit: 'cover', border: '1px solid #ddd' }} /> : <Typography variant="body2" color="text.secondary">Kein Bild hinterlegt.</Typography>}
                      </Box>
                    ))}
                  </Box>
                  <TextField fullWidth label="Bild 1 URL (optional)" value={config.imageURL} onChange={(event) => updateConfig('imageURL', event.target.value)} helperText="Ein Upload hat Vorrang vor dieser URL." sx={{ mb: 2 }} />
                  <TextField fullWidth label="Bild 2 URL (optional)" value={config.imageURL2} onChange={(event) => updateConfig('imageURL2', event.target.value)} sx={{ mb: 2 }} />
                  <TextField fullWidth label="Bild 3 URL (optional)" value={config.imageURL3} onChange={(event) => updateConfig('imageURL3', event.target.value)} sx={{ mb: 2 }} />
                  <TextField fullWidth label="Externer Link (optional)" value={config.externalLink} onChange={(event) => updateConfig('externalLink', event.target.value)} sx={{ mb: 2 }} />
                  <TextField fullWidth label="Text für externen Link" value={config.externalLinkLabel} onChange={(event) => updateConfig('externalLinkLabel', event.target.value)} sx={{ mb: 2 }} />
                  <FormControl fullWidth sx={{ mb: 2 }}>
                    <InputLabel id="extra-voucher-type-label">Gutschein-Typ</InputLabel>
                    <Select labelId="extra-voucher-type-label" label="Gutschein-Typ" value={config.voucherType} onChange={(event) => updateConfig('voucherType', event.target.value as VoucherType)}>
                      <MenuItem value="wert">Wertgutschein</MenuItem><MenuItem value="dienstleistung">Dienstleistungsgutschein</MenuItem>
                    </Select>
                  </FormControl>
                  <TextField fullWidth label="Gutschein-Titel" value={config.voucherTitle} onChange={(event) => updateConfig('voucherTitle', event.target.value)} sx={{ mb: 2 }} />
                  <TextField fullWidth multiline minRows={3} label="Gutschein-Beschreibung" value={config.voucherDescription} onChange={(event) => updateConfig('voucherDescription', event.target.value)} sx={{ mb: 2 }} />
                  <TextField fullWidth type="number" label="Gutscheinbetrag in EUR" value={config.voucherAmount} onChange={(event) => updateConfig('voucherAmount', Number(event.target.value) || 0)} sx={{ mb: 2.5 }} />
                </Box>
              )}

              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
              {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
              {selectedShopId && <Button variant="contained" onClick={() => void handleSave()} disabled={isSaving}>{isSaving ? 'Speichert …' : 'Speichern'}</Button>}
            </>
          )}
        </Paper>
      </Box>
    </Box>
  );
}