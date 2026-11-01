'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import QrCodeIcon from '@mui/icons-material/QrCode';
import DeleteIcon from '@mui/icons-material/Delete';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import QRCode from 'qrcode';
import { db, storage } from '../../../../firebase';
import { generateGutscheinPDF, resolveVoucherFont, voucherFontCSS, VOUCHER_FONTS, type VoucherFont } from '../../../../checkout/lib/generateGutscheinPDF';

const PDF_WIDTH = 595;
const PDF_HEIGHT = 842;

type DesignTextConfig = { x: number; y: number; size: number; width: number; color: string; fontFamily?: VoucherFont };
type DesignQrConfig = { x: number; y: number; size: number };
type DesignDateConfig = { x: number; y: number; size: number; color: string; fontFamily?: VoucherFont };
type CheckoutData = {
  unternehmensname: string;
  website: string;
  bildURL: string;
  gutscheinarten: Record<string, unknown>;
};

function formatTextForDisplay(text: string) {
  if (text.length <= 25) return text;
  if (text.includes('®')) {
    const parts = text.split('®');
    if (parts.length === 2) return <>{parts[0]}®<br />{parts[1].trim()}</>;
  }
  if (text.includes('Massage')) {
    const splitIndex = text.indexOf('Massage') + 'Massage'.length;
    const secondLine = text.slice(splitIndex).trim();
    if (secondLine) return <>{text.slice(0, splitIndex)}<br />{secondLine}</>;
  }
  const words = text.split(' ');
  if (words.length >= 3) {
    const midpoint = Math.ceil(words.length / 2);
    return <>{words.slice(0, midpoint).join(' ')}<br />{words.slice(midpoint).join(' ')}</>;
  }
  const midpoint = Math.floor(text.length / 2);
  const splitIndex = text.lastIndexOf(' ', midpoint) || midpoint;
  return <>{text.slice(0, splitIndex)}<br />{text.slice(splitIndex).trim()}</>;
}

export default function GutscheinDesignAdminPage({ params }: { params: Promise<{ shopId: string }> }) {
  const [shopId, setShopId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [checkout, setCheckout] = useState<CheckoutData | null>(null);
  const [designURL, setDesignURL] = useState('');
  const [designFile, setDesignFile] = useState<File | null>(null);
  const [previewURL, setPreviewURL] = useState('');
  const [slug, setSlug] = useState('');
  const [amountConfig, setAmountConfig] = useState<DesignTextConfig>({ x: PDF_WIDTH / 2, y: 200, size: 32, width: 80, color: '#000000' });
  const [codeConfig, setCodeConfig] = useState<DesignTextConfig>({ x: PDF_WIDTH / 2, y: 250, size: 24, width: 70, color: '#000000' });
  const [dateConfig, setDateConfig] = useState<DesignDateConfig>({ x: PDF_WIDTH / 2, y: 740, size: 12, color: '#666666' });
  const [qrConfig, setQrConfig] = useState<DesignQrConfig | null>(null);
  const [qrPreviewURL, setQrPreviewURL] = useState('');
  const [dragging, setDragging] = useState<'amount' | 'code' | 'date' | 'qr' | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const previewObjectURLRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void params.then(({ shopId: routeShopId }) => {
      if (active) setShopId(routeShopId);
    });
    return () => { active = false; };
  }, [params]);

  useEffect(() => {
    if (!shopId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const snapshot = await getDoc(doc(db, 'users', shopId));
        if (!active) return;
        if (!snapshot.exists()) {
          setError('Shop nicht gefunden.');
          setCheckout(null);
          return;
        }
        const data = snapshot.data();
        const checkoutData = data.Checkout || {};
        setCheckout({
          unternehmensname: checkoutData.Unternehmensname || '',
          website: data.Unternehmensdaten?.Website || '',
          bildURL: checkoutData.BildURL || '',
          gutscheinarten: checkoutData.Gutscheinarten || {},
        });
        setDesignURL(checkoutData.GutscheinDesignURL || '');
        setPreviewURL(checkoutData.GutscheinDesignURL || '');
        setSlug(data.slug || shopId);
        setAmountConfig({
          x: Number.isFinite(Number(checkoutData.DesignConfig?.betrag?.x)) ? Number(checkoutData.DesignConfig.betrag.x) : PDF_WIDTH / 2,
          y: checkoutData.DesignConfig?.betrag?.y || 200,
          size: checkoutData.DesignConfig?.betrag?.size || 32,
          width: checkoutData.DesignConfig?.betrag?.width || 80,
          color: checkoutData.DesignConfig?.betrag?.color || '#000000',
          fontFamily: resolveVoucherFont(checkoutData.DesignConfig?.betrag?.fontFamily, 'Helvetica'),
        });
        setCodeConfig({
          x: Number.isFinite(Number(checkoutData.DesignConfig?.code?.x)) ? Number(checkoutData.DesignConfig.code.x) : PDF_WIDTH / 2,
          y: checkoutData.DesignConfig?.code?.y || 250,
          size: checkoutData.DesignConfig?.code?.size || 24,
          width: checkoutData.DesignConfig?.code?.width || 70,
          color: checkoutData.DesignConfig?.code?.color || '#000000',
          fontFamily: resolveVoucherFont(checkoutData.DesignConfig?.code?.fontFamily, 'Courier'),
        });
        setDateConfig({
          x: Number.isFinite(Number(checkoutData.DesignConfig?.ausgestelltAm?.x)) ? Number(checkoutData.DesignConfig.ausgestelltAm.x) : PDF_WIDTH / 2,
          y: Number.isFinite(Number(checkoutData.DesignConfig?.ausgestelltAm?.y)) ? Number(checkoutData.DesignConfig.ausgestelltAm.y) : 740,
          size: checkoutData.DesignConfig?.ausgestelltAm?.size || 12,
          color: checkoutData.DesignConfig?.ausgestelltAm?.color || '#666666',
          fontFamily: resolveVoucherFont(checkoutData.DesignConfig?.ausgestelltAm?.fontFamily, 'Helvetica'),
        });
        const savedQr = checkoutData.DesignConfig?.qr;
        setQrConfig(savedQr && Number.isFinite(Number(savedQr.x)) && Number.isFinite(Number(savedQr.y)) && Number(savedQr.size) > 0
          ? { x: Number(savedQr.x), y: Number(savedQr.y), size: Number(savedQr.size) }
          : null);
      } catch (loadError) {
        console.error('Fehler beim Laden des Gutschein-Designs:', loadError);
        if (active) setError('Design konnte nicht geladen werden.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [shopId]);

  useEffect(() => () => {
    if (previewObjectURLRef.current) URL.revokeObjectURL(previewObjectURLRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL('GS-XXXX-XXXX', { errorCorrectionLevel: 'M', margin: 1, width: 512 })
      .then((dataURL) => { if (active) setQrPreviewURL(dataURL); })
      .catch((qrError: unknown) => console.error('QR-Code-Vorschau konnte nicht erstellt werden:', qrError));
    return () => { active = false; };
  }, []);

  const handleDesignFileChange = (file?: File) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Bitte ein PNG-, JPEG- oder WebP-Design auswählen.');
      return;
    }
    if (previewObjectURLRef.current) URL.revokeObjectURL(previewObjectURLRef.current);
    const objectURL = URL.createObjectURL(file);
    previewObjectURLRef.current = objectURL;
    setDesignFile(file);
    setPreviewURL(objectURL);
    setError('');
  };

  const startDragging = (event: React.PointerEvent<HTMLElement>, target: 'amount' | 'code' | 'date' | 'qr') => {
    const previewBounds = previewRef.current?.getBoundingClientRect();
    if (!previewBounds) return;
    const elementBounds = event.currentTarget.getBoundingClientRect();
    const scaleX = PDF_WIDTH / previewBounds.width;
    const scaleY = PDF_HEIGHT / previewBounds.height;
    const anchorX = target === 'qr' ? elementBounds.left : elementBounds.left + elementBounds.width / 2;
    setDragOffsetX((event.clientX - anchorX) * scaleX);
    setDragOffsetY((event.clientY - elementBounds.top) * scaleY);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(target);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !previewRef.current) return;
    const bounds = previewRef.current.getBoundingClientRect();
    const scaleX = bounds.width ? PDF_WIDTH / bounds.width : 1;
    const scaleY = bounds.height ? PDF_HEIGHT / bounds.height : 1;
    const pointerX = (event.clientX - bounds.left) * scaleX - dragOffsetX;
    const pointerY = (event.clientY - bounds.top) * scaleY - dragOffsetY;
    if (dragging === 'qr') {
      setQrConfig((current) => current ? ({
        ...current,
        x: Math.max(0, Math.min(pointerX, PDF_WIDTH - current.size)),
        y: Math.max(0, Math.min(pointerY, PDF_HEIGHT - current.size)),
      }) : current);
      return;
    }
    if (dragging === 'date') {
      const dateElement = event.currentTarget.querySelector('[data-drag-target="date"]');
      const halfWidth = (dateElement?.getBoundingClientRect().width || 0) * scaleX / 2;
      const elementHeight = (dateElement?.getBoundingClientRect().height || 0) * scaleY;
      setDateConfig((current) => ({
        ...current,
        x: Math.max(halfWidth, Math.min(pointerX, PDF_WIDTH - halfWidth)),
        y: Math.max(0, Math.min(pointerY, PDF_HEIGHT - elementHeight)),
      }));
      return;
    }
    const elementWidth = event.currentTarget.querySelector(`[data-drag-target="${dragging}"]`)?.getBoundingClientRect().width || 0;
    const halfWidth = elementWidth * scaleX / 2;
    const x = Math.max(halfWidth, Math.min(pointerX, PDF_WIDTH - halfWidth));
    const y = Math.max(0, Math.min(pointerY, PDF_HEIGHT - 50));
    if (dragging === 'amount') setAmountConfig((current) => ({ ...current, x, y }));
    else setCodeConfig((current) => ({ ...current, x, y }));
  };

  const handleSave = async () => {
    if (!shopId) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      let imageURL = designURL;
      if (designFile) {
        const extension = designFile.name.split('.').pop() || 'png';
        const storageRef = ref(storage, `seiten/${slug}/voucher-design.${extension}`);
        await uploadBytes(storageRef, designFile);
        imageURL = await getDownloadURL(storageRef);
        if (previewObjectURLRef.current) URL.revokeObjectURL(previewObjectURLRef.current);
        previewObjectURLRef.current = null;
      }
      await updateDoc(doc(db, 'users', shopId), {
        'Checkout.GutscheinDesignURL': imageURL || null,
        'Checkout.DesignConfig': {
          betrag: amountConfig,
          code: codeConfig,
          ausgestelltAm: dateConfig,
          ...(qrConfig && { qr: qrConfig }),
        },
      });
      setDesignURL(imageURL);
      setDesignFile(null);
      setPreviewURL(imageURL);
      setSuccess('Design und Einstellungen gespeichert.');
    } catch (saveError) {
      console.error('Fehler beim Speichern des Gutschein-Designs:', saveError);
      setError('Design konnte nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  const downloadPreviewPDF = async () => {
    if (!previewURL || !checkout) return;
    try {
      const blob = await generateGutscheinPDF({
        unternehmen: checkout.unternehmensname,
        betrag: '50',
        gutscheinCode: 'GS-XXXX-XXXX',
        ausstelltAm: new Date().toLocaleDateString(),
        website: checkout.website,
        bildURL: checkout.bildURL,
        gutscheinDesignURL: previewURL,
        designConfig: {
          betrag: amountConfig,
          code: codeConfig,
          ausgestelltAm: dateConfig,
          ...(qrConfig && { qr: qrConfig }),
        },
      });
      const objectURL = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectURL;
      anchor.download = `gutschein-design-${slug || 'shop'}.pdf`;
      anchor.click();
      URL.revokeObjectURL(objectURL);
    } catch (downloadError) {
      console.error('Fehler beim PDF-Export:', downloadError);
      setError('PDF konnte nicht exportiert werden.');
    }
  };

  if (loading) return <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;
  if (!checkout) return <Box sx={{ p: 3 }}><Alert severity="error">{error || 'Shop nicht gefunden.'}</Alert></Box>;

  const services = Object.values(checkout.gutscheinarten).filter((entry) => entry && typeof entry === 'object') as Array<Record<string, unknown>>;

  return (
    <Box sx={{ width: '100%', minHeight: '100vh', bgcolor: '#f4f6f8', py: 3 }}>
      <Box sx={{ maxWidth: 1200, mx: 'auto', px: { xs: 2, md: 3 } }}>
        <Typography component="h1" variant="h4" sx={{ fontWeight: 800, mb: 2 }}>Gutschein-Design des Shops bearbeiten</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}

        <Paper elevation={0} sx={{ p: 2, border: '1px solid #dce2e8', mb: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Shop-Daten</Typography>
          <Typography variant="body2"><strong>Unternehmen:</strong> {checkout.unternehmensname || 'Nicht angegeben'}</Typography>
          <Typography variant="body2"><strong>Website:</strong> {checkout.website || 'Nicht angegeben'}</Typography>
          {checkout.bildURL && <Box component="img" src={checkout.bildURL} alt="Unternehmensbild" sx={{ mt: 1, maxWidth: '100%', maxHeight: 120, objectFit: 'contain' }} />}
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', mt: 1 }}>
            {services.map((service, index) => <Chip key={`${String(service.name)}-${index}`} label={service.typ === 'dienstleistung' ? `Dienstleistung: ${String(service.name || '')}` : String(service.name || 'Gutschein')} size="small" />)}
          </Stack>
        </Paper>

        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={3}>
            <Box sx={{ width: { xs: '100%', md: 260 }, flexShrink: 0 }}>
              <Button component="label" variant="outlined" fullWidth sx={{ py: 2, mb: 1 }}>
                Gutscheinbild auswählen
                <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { handleDesignFileChange(event.target.files?.[0]); event.target.value = ''; }} />
              </Button>
              {designFile && <Typography variant="caption" sx={{ display: 'block', mb: 1 }}>{designFile.name}</Typography>}
              <Button startIcon={<DownloadIcon />} onClick={() => void downloadPreviewPDF()} disabled={!previewURL || !checkout} fullWidth variant="outlined">PDF-Vorschau laden</Button>
              <Button startIcon={<QrCodeIcon />} onClick={() => setQrConfig({ x: 40, y: 40, size: 100 })} disabled={!previewURL || Boolean(qrConfig)} fullWidth variant="outlined" sx={{ mt: 1 }}>QR-Code hinzufügen</Button>
              {qrConfig && <Button startIcon={<DeleteIcon />} onClick={() => setQrConfig(null)} fullWidth color="error" variant="text">QR-Code entfernen</Button>}
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>PNG, JPEG oder WebP</Typography>
            </Box>

            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2, flexWrap: 'wrap' }}>
                <TextField select label="Betrag / Behandlung – Schriftart" value={amountConfig.fontFamily ?? 'Helvetica'} onChange={(event) => setAmountConfig((current) => ({ ...current, fontFamily: resolveVoucherFont(event.target.value, 'Helvetica') }))}>
                  {VOUCHER_FONTS.map((font) => <MenuItem key={font} value={font} sx={{ fontFamily: voucherFontCSS(font, 'Helvetica') }}>{font}</MenuItem>)}
                </TextField>
                <TextField select label="Code – Schriftart" value={codeConfig.fontFamily ?? 'Courier'} onChange={(event) => setCodeConfig((current) => ({ ...current, fontFamily: resolveVoucherFont(event.target.value, 'Courier') }))}>
                  {VOUCHER_FONTS.map((font) => <MenuItem key={font} value={font} sx={{ fontFamily: voucherFontCSS(font, 'Courier') }}>{font}</MenuItem>)}
                </TextField>
                <TextField select label="Ausgestellt am – Schriftart" value={dateConfig.fontFamily ?? 'Helvetica'} onChange={(event) => setDateConfig((current) => ({ ...current, fontFamily: resolveVoucherFont(event.target.value, 'Helvetica') }))}>
                  {VOUCHER_FONTS.map((font) => <MenuItem key={font} value={font} sx={{ fontFamily: voucherFontCSS(font, 'Helvetica') }}>{font}</MenuItem>)}
                </TextField>
                <TextField label="Betrag-Größe (px)" type="number" value={amountConfig.size} onChange={(event) => setAmountConfig((current) => ({ ...current, size: Number(event.target.value) || 8 }))} slotProps={{ htmlInput: { min: 8, max: 72 } }} />
                <TextField label="Code-Größe (px)" type="number" value={codeConfig.size} onChange={(event) => setCodeConfig((current) => ({ ...current, size: Number(event.target.value) || 8 }))} slotProps={{ htmlInput: { min: 8, max: 72 } }} />
                <TextField label="Ausgestellt-am-Größe (px)" type="number" value={dateConfig.size} onChange={(event) => setDateConfig((current) => ({ ...current, size: Number(event.target.value) || 8 }))} slotProps={{ htmlInput: { min: 8, max: 48 } }} />
                <TextField label="Betrag-Farbe" type="color" value={amountConfig.color} onChange={(event) => setAmountConfig((current) => ({ ...current, color: event.target.value }))} />
                <TextField label="Code-Farbe" type="color" value={codeConfig.color} onChange={(event) => setCodeConfig((current) => ({ ...current, color: event.target.value }))} />
                <TextField label="Ausgestellt-am-Farbe" type="color" value={dateConfig.color} onChange={(event) => setDateConfig((current) => ({ ...current, color: event.target.value }))} />
                <TextField label="QR-Größe (px)" type="number" value={qrConfig?.size ?? 100} disabled={!qrConfig} onChange={(event) => setQrConfig((current) => current ? ({ ...current, size: Math.min(240, Math.max(48, Number(event.target.value) || 100)) }) : current)} slotProps={{ htmlInput: { min: 48, max: 240 } }} />
              </Stack>

              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Betrag, Code, Ausstellungsdatum und QR-Code an die gewünschte Stelle ziehen.</Typography>
              <Box ref={previewRef} onPointerMove={handlePointerMove} onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)} sx={{ position: 'relative', width: '100%', maxWidth: PDF_WIDTH, aspectRatio: `${PDF_WIDTH} / ${PDF_HEIGHT}`, mx: 'auto', overflow: 'hidden', border: previewURL ? 'none' : '2px dashed #bbb', bgcolor: '#f0f0f0', '& [data-drag-target="amount"]': { fontFamily: voucherFontCSS(amountConfig.fontFamily, 'Helvetica') }, '& [data-drag-target="code"]': { fontFamily: voucherFontCSS(codeConfig.fontFamily, 'Courier') }, '& [data-drag-target="date"]': { fontFamily: voucherFontCSS(dateConfig.fontFamily, 'Helvetica') } }}>
                {previewURL ? <Box component="img" src={previewURL} alt="Gutschein-Design" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <Typography sx={{ m: 'auto', color: '#888' }}>Laden Sie ein Designbild hoch.</Typography>}
                {previewURL && (
                  <>
                    <Box data-drag-target="amount" onPointerDown={(event) => { event.preventDefault(); startDragging(event, 'amount'); }} sx={{ position: 'absolute', left: `${(amountConfig.x / PDF_WIDTH) * 100}%`, top: `${(amountConfig.y / PDF_HEIGHT) * 100}%`, transform: 'translateX(-50%)', zIndex: 2, border: '1px dashed #d32f2f', bgcolor: 'rgba(255,255,255,.8)', maxWidth: `${amountConfig.width}%`, textAlign: 'center', cursor: 'grab', touchAction: 'none', userSelect: 'none', color: amountConfig.color, fontSize: `clamp(12px, ${(amountConfig.size / PDF_WIDTH) * 100}cqw, ${amountConfig.size}px)`, fontWeight: 700, px: 1, py: 0.5 }}>
                      {formatTextForDisplay('Klassische TouchLife® Massage 60 min.')}
                    </Box>
                    <Box data-drag-target="code" onPointerDown={(event) => { event.preventDefault(); startDragging(event, 'code'); }} sx={{ position: 'absolute', left: `${(codeConfig.x / PDF_WIDTH) * 100}%`, top: `${(codeConfig.y / PDF_HEIGHT) * 100}%`, transform: 'translateX(-50%)', zIndex: 3, border: '1px dashed #1976d2', bgcolor: 'rgba(255,255,255,.8)', maxWidth: `${codeConfig.width}%`, textAlign: 'center', cursor: 'grab', touchAction: 'none', userSelect: 'none', color: codeConfig.color, fontFamily: 'monospace', fontSize: `clamp(10px, ${(codeConfig.size / PDF_WIDTH) * 100}cqw, ${codeConfig.size}px)`, fontWeight: 700, px: 1, py: 0.5, whiteSpace: 'nowrap' }}>
                      GS-XXXX-XXXX
                    </Box>
                    <Box data-drag-target="date" onPointerDown={(event) => { event.preventDefault(); startDragging(event, 'date'); }} sx={{ position: 'absolute', left: `${(dateConfig.x / PDF_WIDTH) * 100}%`, top: `${(dateConfig.y / PDF_HEIGHT) * 100}%`, transform: 'translateX(-50%)', zIndex: 3, border: '1px dashed #ed6c02', bgcolor: 'rgba(255,255,255,.8)', textAlign: 'center', cursor: 'grab', touchAction: 'none', userSelect: 'none', color: dateConfig.color, fontFamily: 'Arial,sans-serif', fontSize: `clamp(8px, ${(dateConfig.size / PDF_WIDTH) * 100}cqw, ${dateConfig.size}px)`, px: 1, py: 0.5, whiteSpace: 'nowrap' }}>
                      Ausgestellt am: {new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Berlin', year: 'numeric' }).format(new Date())}
                    </Box>
                    {qrConfig && qrPreviewURL && <Box onPointerDown={(event) => { event.preventDefault(); startDragging(event, 'qr'); }} sx={{ position: 'absolute', left: `${(qrConfig.x / PDF_WIDTH) * 100}%`, top: `${(qrConfig.y / PDF_HEIGHT) * 100}%`, width: `${(qrConfig.size / PDF_WIDTH) * 100}%`, aspectRatio: '1', zIndex: 4, border: '1px dashed #2e7d32', bgcolor: '#fff', cursor: 'grab', touchAction: 'none', userSelect: 'none' }}>
                      <Box component="img" src={qrPreviewURL} alt="QR-Code Gutscheincode" draggable={false} sx={{ display: 'block', width: '100%', height: '100%' }} />
                    </Box>}
                  </>
                )}
              </Box>
            </Box>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 3 }}>
            <Button variant="contained" onClick={() => void handleSave()} disabled={saving}>{saving ? 'Speichert …' : 'Design speichern'}</Button>
          </Stack>
        </Paper>
      </Box>
    </Box>
  );
}