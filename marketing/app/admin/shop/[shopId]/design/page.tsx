'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Paper, Stack, TextField, Typography,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../../../../firebase';
import { generateGutscheinPDF } from '../../../../checkout/lib/generateGutscheinPDF';

const PDF_WIDTH = 595;
const PDF_HEIGHT = 842;

type DesignTextConfig = { y: number; size: number; width: number; color: string };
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
  const [amountConfig, setAmountConfig] = useState<DesignTextConfig>({ y: 200, size: 32, width: 80, color: '#000000' });
  const [codeConfig, setCodeConfig] = useState<DesignTextConfig>({ y: 250, size: 24, width: 70, color: '#000000' });
  const [dragging, setDragging] = useState<'amount' | 'code' | null>(null);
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
          y: checkoutData.DesignConfig?.betrag?.y || 200,
          size: checkoutData.DesignConfig?.betrag?.size || 32,
          width: checkoutData.DesignConfig?.betrag?.width || 80,
          color: checkoutData.DesignConfig?.betrag?.color || '#000000',
        });
        setCodeConfig({
          y: checkoutData.DesignConfig?.code?.y || 250,
          size: checkoutData.DesignConfig?.code?.size || 24,
          width: checkoutData.DesignConfig?.code?.width || 70,
          color: checkoutData.DesignConfig?.code?.color || '#000000',
        });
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

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!dragging || !previewRef.current) return;
    const bounds = previewRef.current.getBoundingClientRect();
    const scale = bounds.height ? PDF_HEIGHT / bounds.height : 1;
    const y = Math.max(0, Math.min((event.clientY - bounds.top) * scale - dragOffsetY, PDF_HEIGHT - 50));
    if (dragging === 'amount') setAmountConfig((current) => ({ ...current, y }));
    else setCodeConfig((current) => ({ ...current, y }));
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
          betrag: { x: PDF_WIDTH / 2, y: amountConfig.y, size: amountConfig.size, width: amountConfig.width, color: amountConfig.color },
          code: { x: PDF_WIDTH / 2, y: codeConfig.y, size: codeConfig.size, width: codeConfig.width, color: codeConfig.color },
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
          betrag: { x: PDF_WIDTH / 2, y: amountConfig.y, size: amountConfig.size, width: amountConfig.width, color: amountConfig.color },
          code: { x: PDF_WIDTH / 2, y: codeConfig.y, size: codeConfig.size, width: codeConfig.width, color: codeConfig.color },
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
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>PNG, JPEG oder WebP</Typography>
            </Box>

            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2, flexWrap: 'wrap' }}>
                <TextField label="Betrag-Größe (px)" type="number" value={amountConfig.size} onChange={(event) => setAmountConfig((current) => ({ ...current, size: Number(event.target.value) || 8 }))} slotProps={{ htmlInput: { min: 8, max: 72 } }} />
                <TextField label="Code-Größe (px)" type="number" value={codeConfig.size} onChange={(event) => setCodeConfig((current) => ({ ...current, size: Number(event.target.value) || 8 }))} slotProps={{ htmlInput: { min: 8, max: 72 } }} />
                <TextField label="Betrag-Farbe" type="color" value={amountConfig.color} onChange={(event) => setAmountConfig((current) => ({ ...current, color: event.target.value }))} />
                <TextField label="Code-Farbe" type="color" value={codeConfig.color} onChange={(event) => setCodeConfig((current) => ({ ...current, color: event.target.value }))} />
              </Stack>

              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Betrag und Code ziehen, um ihre vertikale Position zu ändern.</Typography>
              <Box ref={previewRef} onMouseMove={handleMouseMove} onMouseUp={() => setDragging(null)} onMouseLeave={() => setDragging(null)} sx={{ position: 'relative', width: '100%', maxWidth: PDF_WIDTH, aspectRatio: `${PDF_WIDTH} / ${PDF_HEIGHT}`, mx: 'auto', overflow: 'hidden', border: previewURL ? 'none' : '2px dashed #bbb', bgcolor: '#f0f0f0' }}>
                {previewURL ? <Box component="img" src={previewURL} alt="Gutschein-Design" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <Typography sx={{ m: 'auto', color: '#888' }}>Laden Sie ein Designbild hoch.</Typography>}
                {previewURL && (
                  <>
                    <Box onMouseDown={(event) => { event.preventDefault(); const bounds = event.currentTarget.getBoundingClientRect(); setDragOffsetY((event.clientY - bounds.top) * (PDF_HEIGHT / bounds.height)); setDragging('amount'); }} sx={{ position: 'absolute', left: '50%', top: `${(amountConfig.y / PDF_HEIGHT) * 100}%`, transform: 'translateX(-50%)', zIndex: 2, border: '1px dashed #d32f2f', bgcolor: 'rgba(255,255,255,.8)', maxWidth: `${amountConfig.width}%`, textAlign: 'center', cursor: 'grab', color: amountConfig.color, fontSize: `clamp(12px, ${(amountConfig.size / PDF_WIDTH) * 100}cqw, ${amountConfig.size}px)`, fontWeight: 700, px: 1, py: 0.5 }}>
                      {formatTextForDisplay('Klassische TouchLife® Massage 60 min.')}
                    </Box>
                    <Box onMouseDown={(event) => { event.preventDefault(); const bounds = event.currentTarget.getBoundingClientRect(); setDragOffsetY((event.clientY - bounds.top) * (PDF_HEIGHT / bounds.height)); setDragging('code'); }} sx={{ position: 'absolute', left: '50%', top: `${(codeConfig.y / PDF_HEIGHT) * 100}%`, transform: 'translateX(-50%)', zIndex: 3, border: '1px dashed #1976d2', bgcolor: 'rgba(255,255,255,.8)', maxWidth: `${codeConfig.width}%`, textAlign: 'center', cursor: 'grab', color: codeConfig.color, fontFamily: 'monospace', fontSize: `clamp(10px, ${(codeConfig.size / PDF_WIDTH) * 100}cqw, ${codeConfig.size}px)`, fontWeight: 700, px: 1, py: 0.5, whiteSpace: 'nowrap' }}>
                      GS-XXXX-XXXX
                    </Box>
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