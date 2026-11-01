'use client';

import { Alert, Box, Button, CircularProgress, TextField, Typography, Paper, Snackbar } from '@mui/material';
import { useState, useEffect } from 'react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import CheckCircle from '@mui/icons-material/CheckCircle';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Launch from '@mui/icons-material/Launch';
import ImageIcon from '@mui/icons-material/Image';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import { auth, db } from '../../firebase';
import PageContainer from '../_components/PageContainer';
import { uploadImageToStorage } from '../_lib/saveToFirebase';
import useProfileViewContext from '../_lib/useProfileViewContext';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (
  process.env.NODE_ENV === 'development' ? 'http://localhost:8080' : 'https://gutschein-backend.fly.dev'
);

export default function GutscheinEditorPage() {
  const { effectiveUserId, loading: previewLoading, isReadonlyView } = useProfileViewContext();
  const [checkoutLink, setCheckoutLink] = useState('');
  const [imageURL, setImageURL] = useState('');
  const [voucherImageURL, setVoucherImageURL] = useState('');
  const [voucherPreviewError, setVoucherPreviewError] = useState(false);
  const [downloadingVoucher, setDownloadingVoucher] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingImage, setSavingImage] = useState(false);
  const [imageError, setImageError] = useState('');
  const [copied, setCopied] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  useEffect(() => {
    let active = true;
    const fetchUserData = async () => {
      setCheckoutLink('');
      setImageURL('');
      setVoucherImageURL('');
      setVoucherPreviewError(false);
      setDownloadError('');
      setImageError('');
      if (!effectiveUserId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const userSnap = await getDoc(doc(db, 'users', effectiveUserId));
        if (!active) return;
        if (!userSnap.exists()) throw new Error('Shop nicht gefunden.');
        const data = userSnap.data();
        if (data.slug) setCheckoutLink(`https://gutscheinery.de/checkout/${data.slug}`);
        setImageURL(data.Checkout?.BildURL || '');
        setVoucherImageURL(data.Checkout?.GutscheinDesignURL || '');
      } catch (error) {
        console.error('Fehler beim Laden des Checkout-Bildes:', error);
        if (active) setImageError('Checkout-Bild konnte nicht geladen werden.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchUserData();
    return () => { active = false; };
  }, [effectiveUserId]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(checkoutLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      showSnackbar('Link kopiert!');
    } catch (err) {
      console.error('Fehler beim Kopieren:', err);
      showSnackbar('Fehler beim Kopieren');
    }
  };

  const handleTestLink = () => {
    if (checkoutLink) {
      window.open(checkoutLink, '_blank');
    }
  };

  const handleDownloadTestVoucher = async () => {
    if (downloadingVoucher) return;
    setDownloadingVoucher(true);
    setDownloadError('');
    let objectURL: string | undefined;
    try {
      if (!auth.currentUser || !effectiveUserId) throw new Error('Bitte melden Sie sich erneut an.');
      const token = await auth.currentUser.getIdToken();
      const response = await fetch(`${API_BASE}/api/gutscheine/shop-preview-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ shopId: effectiveUserId }),
      });
      if (!response.ok) {
        const message = `Testgutschein konnte nicht heruntergeladen werden (HTTP ${response.status}).`;
        if (response.headers.get('content-type')?.includes('application/json')) {
          const data = await response.json();
          throw new Error(typeof data.error === 'string' ? data.error : message);
        }
        throw new Error(message);
      }
      if (!response.headers.get('content-type')?.includes('application/pdf')) {
        throw new Error('Der Server hat keine Gutschein-PDF zurückgegeben.');
      }
      objectURL = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = objectURL;
      link.download = 'Testgutschein.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      showSnackbar('Testgutschein erstellt – Download gestartet.');
    } catch (error) {
      console.error('Fehler beim Herunterladen des Testgutscheins:', error);
      setDownloadError(error instanceof Error ? error.message : 'Testgutschein konnte nicht heruntergeladen werden.');
    } finally {
      if (objectURL) {
        const downloadURL = objectURL;
        setTimeout(() => URL.revokeObjectURL(downloadURL), 1000);
      }
      setDownloadingVoucher(false);
    }
  };

  const handleChangeImage = async (file: File) => {
    if (isReadonlyView || savingImage || !effectiveUserId) return;
    if (!file.type.startsWith('image/')) {
      setImageError('Bitte eine Bilddatei auswählen.');
      return;
    }
    if (!checkoutLink) {
      showSnackbar('Kein gültiger Checkout-Link vorhanden');
      return;
    }

    const slug = checkoutLink.split('/').pop();
    if (!slug) {
      showSnackbar('Fehler beim Extrahieren des Slugs');
      return;
    }

    setSavingImage(true);
    setImageError('');
    try {
      const newImagePath = `seiten/${slug}/company-image`;
      const newImageURL = await uploadImageToStorage(file, newImagePath);
      await updateDoc(doc(db, 'users', effectiveUserId), { 'Checkout.BildURL': newImageURL });
      setImageURL(newImageURL);
      showSnackbar('Bild erfolgreich aktualisiert!');
    } catch (error) {
      console.error('Fehler beim Aktualisieren des Bildes:', error);
      setImageError('Bild konnte nicht aktualisiert werden.');
    } finally {
      setSavingImage(false);
    }
  };

  const showSnackbar = (message: string) => {
    setSnackbarMessage(message);
    setSnackbarOpen(true);
  };

  return (
    <PageContainer title="Gutschein Editor">
      {isReadonlyView && <Alert severity="info" sx={{ mb: 2 }}>Dev-Preview: Bearbeiten ist deaktiviert.</Alert>}
      {imageError && <Alert severity="error" sx={{ mb: 2 }}>{imageError}</Alert>}
      {checkoutLink && (
        <Paper elevation={2} sx={{ padding: '1.5rem', borderRadius: '1rem', mb: 3, backgroundColor: '#f8f9fa' }}>
          <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
            Ihr Checkout-Link
          </Typography>

          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
            <TextField
              value={checkoutLink}
              fullWidth
              variant="outlined"
              size="small"
              slotProps={{ input: { readOnly: true, sx: { fontFamily: 'monospace', fontSize: '0.9rem' } } }}
            />
            <Button
              variant="contained"
              onClick={handleCopyLink}
              startIcon={copied ? <CheckCircle /> : <ContentCopy />}
              sx={{
                backgroundColor: copied ? '#4CAF50' : '#607D8B',
                minWidth: '120px',
                '&:hover': { backgroundColor: copied ? '#45a049' : '#546E7A' },
              }}
            >
              {copied ? 'Kopiert!' : 'Kopieren'}
            </Button>
          </Box>

          <Button
            variant="outlined"
            onClick={handleTestLink}
            startIcon={<Launch />}
            size="small"
            sx={{ color: '#607D8B', borderColor: '#607D8B' }}
          >
            Link testen
          </Button>
        </Paper>
      )}

      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, mb: 3, borderRadius: 3, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <ImageIcon sx={{ color: '#607D8B', mb: 1 }} />
        <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>
          Ihr Auftritt im Checkout
        </Typography>
        <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary', textAlign: 'center', maxWidth: 400 }}>
          Ändern Sie das Bild, das Ihren Kunden beim Gutscheinkauf angezeigt wird.
        </Typography>
        {loading || previewLoading ? <CircularProgress sx={{ mb: 2 }} /> : imageURL ? (
          <Box
            component="img"
            src={imageURL}
            alt="Aktuelles Bild für den Gutscheinkauf"
            onError={() => setImageError('Die Bildvorschau konnte nicht geladen werden.')}
            sx={{ width: '100%', maxWidth: 600, maxHeight: 360, objectFit: 'contain', borderRadius: 2, mb: 3 }}
          />
        ) : <Typography color="text.secondary" sx={{ mb: 2 }}>Noch kein Checkout-Bild hinterlegt.</Typography>}
        <Button
          variant="contained"
          component="label"
          startIcon={<ImageIcon />}
          disabled={isReadonlyView || loading || previewLoading || savingImage || !checkoutLink}
          sx={{
            backgroundColor: '#607D8B',
            minWidth: '180px',
            fontWeight: 600,
            fontSize: '1rem',
            py: 1.2,
            borderRadius: '0.7rem',
            boxShadow: 2,
            '&:hover': { backgroundColor: '#546E7A' },
          }}
        >
          {savingImage ? 'Bild wird gespeichert …' : 'Bild ändern'}
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleChangeImage(e.target.files[0]);
              }
              e.target.value = '';
            }}
          />
        </Button>
      </Paper>

      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, mb: 3, borderRadius: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <ConfirmationNumberOutlinedIcon sx={{ color: '#607D8B' }} />
          <Typography variant="h6" sx={{ fontWeight: 700 }}>Ihr Gutschein zum Verschenken</Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Dieses gespeicherte Motiv wird für den Gutschein verwendet, den Ihre Kunden nach dem Kauf als PDF erhalten.
          Betrag oder Behandlung, Gutscheincode und gegebenenfalls Ausstellungsdatum werden beim Erstellen ergänzt.
        </Typography>
        {loading || previewLoading ? (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}><CircularProgress /></Box>
        ) : voucherImageURL ? (
          <>
            <Box sx={{ bgcolor: '#f1f5f9', borderRadius: 2, p: { xs: 2, md: 4 }, display: 'flex', justifyContent: 'center', mb: 2 }}>
              {voucherPreviewError ? (
                <Alert severity="warning">
                  Das Gutscheinmotiv kann hier nicht als Bild angezeigt werden. Öffnen Sie die hinterlegte Vorlage über den Link darunter.
                </Alert>
              ) : (
                <Box
                  component="img"
                  src={voucherImageURL}
                  alt="Gespeichertes Motiv für den versendeten Gutschein"
                  onError={() => setVoucherPreviewError(true)}
                  sx={{ display: 'block', width: 'auto', maxWidth: '100%', maxHeight: 720, objectFit: 'contain', boxShadow: '0 12px 32px rgba(15,23,42,.15)' }}
                />
              )}
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="caption" color="text.secondary">Motivvorschau – ohne individuelle Kaufdaten.</Typography>
              <Button variant="outlined" href={voucherImageURL} target="_blank" rel="noopener noreferrer" startIcon={<Launch />}>
                Gutscheinmotiv öffnen
              </Button>
            </Box>
          </>
        ) : (
          <Alert severity="info">
            Noch kein eigenes Gutscheinmotiv hinterlegt. Beim Versand wird die Standardvorlage verwendet.
          </Alert>
        )}
        <Box sx={{ mt: 3, pt: 3, borderTop: 1, borderColor: 'divider' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Den fertigen Gutschein ausprobieren</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Laden Sie eine PDF mit dem aktuellen Design, 50 € Beispielwert und dem Code TEST-VORSCHAU herunter.
            Sie wird mit derselben PDF-Erzeugung wie beim Kundenkauf erstellt – ohne Zahlung, E-Mail oder Verkauf.
            Der Testgutschein ist nicht einlösbar.
          </Typography>
          {downloadError && <Alert severity="error" sx={{ mb: 2 }}>{downloadError}</Alert>}
          <Button
            variant="contained"
            onClick={handleDownloadTestVoucher}
            disabled={loading || previewLoading || downloadingVoucher || !effectiveUserId}
            startIcon={downloadingVoucher ? <CircularProgress size={18} color="inherit" /> : <DownloadIcon />}
          >
            {downloadingVoucher ? 'Testgutschein wird erstellt …' : 'Testgutschein herunterladen'}
          </Button>
        </Box>
      </Paper>

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={3000}
        onClose={() => setSnackbarOpen(false)}
        message={snackbarMessage}
      />
    </PageContainer>
  );
}
