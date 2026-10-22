'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import AddIcon from '@mui/icons-material/Add';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import StorefrontIcon from '@mui/icons-material/Storefront';
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import { auth } from '../../firebase';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://gutschein-backend.fly.dev';

type DemoAnalysis = {
  website: string;
  companyName: string;
  industry: string;
  phone: string;
  companyImageDataUrl: string;
  selectedImageIndex: number;
  imageCandidates: DemoImageCandidate[];
  services: DemoService[];
  scannedPages: ScannedPage[];
};

type DemoImageCandidate = {
  index: number;
  url: string;
  alt: string;
  kind: string;
  sizeBytes: number;
  dataUrl: string;
  qualityScore?: number;
  qualityReason?: string;
};

type ScannedPage = {
  url: string;
  title: string;
  source: string;
  structuredOfferCount: number;
  offerCount: number;
};

type DemoService = {
  name: string;
  variantName?: string;
  description: string;
  price: number;
  sourceUrl: string;
  selected: boolean;
  manual?: boolean;
};

type CreatedDemo = {
  uid: string;
  slug: string;
  companyName: string;
  testEmail?: string;
  voucherAmount?: number | null;
  serviceCount: number;
  voucherEmailSent: boolean;
  voucherEmailSkipped: boolean;
  voucherCode?: string;
  emailError?: string;
  checkoutUrl: string;
};

type DemoListItem = {
  uid: string;
  slug: string;
  companyName: string;
  website: string;
  createdAt: string;
  serviceCount: number;
  checkoutUrl: string;
};

function groupDemoServices(services: DemoService[]) {
  const groups = new Map<string, { name: string; entries: Array<{ service: DemoService; index: number }> }>();
  services.forEach((service, index) => {
    const normalizedName = service.name.trim().toLocaleLowerCase('de-DE');
    const key = normalizedName || `manual-${index}`;
    if (!groups.has(key)) groups.set(key, { name: service.name.trim(), entries: [] });
    groups.get(key)?.entries.push({ service, index });
  });
  return [...groups.values()];
}

export default function AdminDemosPage() {
  const [website, setWebsite] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [voucherAmount, setVoucherAmount] = useState('25');
  const [analysis, setAnalysis] = useState<DemoAnalysis | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [analyzedInput, setAnalyzedInput] = useState('');
  const [createdDemo, setCreatedDemo] = useState<CreatedDemo | null>(null);
  const [demoShops, setDemoShops] = useState<DemoListItem[]>([]);
  const [demoListLoading, setDemoListLoading] = useState(true);
  const [demoListError, setDemoListError] = useState('');
  const [demoListReload, setDemoListReload] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resending, setResending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copied, setCopied] = useState(false);

  const getHeaders = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Bitte melde Dich erneut im Admin-Bereich an.');
    return {
      Authorization: `Bearer ${await user.getIdToken()}`,
      'Content-Type': 'application/json',
    };
  };

  useEffect(() => {
    let active = true;
    const loadDemos = async () => {
      setDemoListLoading(true);
      setDemoListError('');
      try {
        const user = auth.currentUser;
        if (!user) throw new Error('Bitte melde Dich erneut im Admin-Bereich an.');
        const response = await fetch(`${API_BASE}/api/admin/demos`, {
          headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Demo-Shops konnten nicht geladen werden.');
        if (active) setDemoShops(Array.isArray(result.demos) ? result.demos : []);
      } catch (loadError) {
        if (active) setDemoListError(loadError instanceof Error ? loadError.message : 'Demo-Shops konnten nicht geladen werden.');
      } finally {
        if (active) setDemoListLoading(false);
      }
    };
    void loadDemos();
    return () => { active = false; };
  }, [demoListReload]);

  const handleAnalyze = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAnalyzing(true);
    setError('');
    setSuccess('');
    setCreatedDemo(null);
    setAnalysis(null);
    setImageDimensions(null);

    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/analyze`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ website }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Website konnte nicht analysiert werden.');
      const analyzed = result as DemoAnalysis;
      const imageCandidates = Array.isArray(analyzed.imageCandidates) ? analyzed.imageCandidates : [];
      const selectedImageIndex = Number.isInteger(analyzed.selectedImageIndex) &&
        analyzed.selectedImageIndex >= 0 && analyzed.selectedImageIndex < imageCandidates.length
        ? analyzed.selectedImageIndex
        : 0;
      setAnalysis({
        ...analyzed,
        imageCandidates,
        selectedImageIndex,
        companyImageDataUrl: imageCandidates[selectedImageIndex]?.dataUrl || analyzed.companyImageDataUrl,
        services: (Array.isArray(analyzed.services) ? analyzed.services : []).map((service) => ({ ...service, selected: true })),
        scannedPages: Array.isArray(analyzed.scannedPages) ? analyzed.scannedPages : [],
      });
      setAnalyzedInput(website.trim());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Website konnte nicht analysiert werden.');
    } finally {
      setAnalyzing(false);
    }
  };

  const selectImageCandidate = (index: number) => {
    const candidate = analysis?.imageCandidates[index];
    if (!candidate) return;
    setImageDimensions(null);
    setAnalysis((current) => current ? {
      ...current,
      selectedImageIndex: index,
      companyImageDataUrl: candidate.dataUrl,
    } : current);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!analysis || analyzedInput !== website.trim()) {
      setError('Bitte analysiere die aktuelle Website erneut.');
      return;
    }
    setCreating(true);
    setError('');
    setSuccess('');
    setCreatedDemo(null);
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({
          website: analysis.website,
          companyName: analysis.companyName,
          industry: analysis.industry,
          phone: analysis.phone,
          companyImageDataUrl: analysis.companyImageDataUrl,
          services: analysis.services.filter((service) => service.selected).map(({ selected: _selected, ...service }) => service),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Shop konnte nicht angelegt werden.');
      setCreatedDemo(result as CreatedDemo);
      setDemoListReload((current) => current + 1);
      setSuccess('Demo-Shop wurde erstellt. Es wurde kein Testgutschein versendet.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Demo-Shop konnte nicht angelegt werden.');
    } finally {
      setCreating(false);
    }
  };

  const sendTestVoucher = async () => {
    if (!createdDemo || !testEmail.trim() || !Number.isFinite(Number(voucherAmount))) return;
    setResending(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(createdDemo.uid)}/test-voucher`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ testEmail, amountInCents: Math.round(Number(voucherAmount) * 100) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Testgutschein konnte nicht versandt werden.');
      setCreatedDemo((current) => current ? {
        ...current,
        testEmail: testEmail.trim(),
        voucherAmount: Number(voucherAmount),
        voucherEmailSent: true,
        voucherEmailSkipped: false,
        voucherCode: result.voucherCode,
      } : current);
      setSuccess('Der Testgutschein wurde versandt.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Testgutschein konnte nicht versandt werden.');
    } finally {
      setResending(false);
    }
  };

  const deleteDemo = async (demo: Pick<DemoListItem, 'uid' | 'companyName'>) => {
    if (!window.confirm(`Demo-Shop „${demo.companyName}“ samt Bild wirklich vollständig löschen?`)) return;

    setDeleting(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(demo.uid)}`, {
        method: 'DELETE',
        headers: await getHeaders(),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Shop konnte nicht gelöscht werden.');
      if (createdDemo?.uid === demo.uid) {
        setCreatedDemo(null);
        setAnalysis(null);
      }
      setDemoListReload((current) => current + 1);
      setSuccess(`Demo-Shop „${demo.companyName}“ und Demo-Bild wurden vollständig gelöscht.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Demo-Shop konnte nicht gelöscht werden.');
    } finally {
      setDeleting(false);
    }
  };

  const copyCheckoutUrl = async () => {
    if (!createdDemo) return;
    try {
      await navigator.clipboard.writeText(createdDemo.checkoutUrl);
      setCopied(true);
    } catch {
      setError('Der Demo-Link konnte nicht kopiert werden.');
    }
  };

  const copyDemoUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setSuccess('Demo-Link kopiert.');
    } catch {
      setError('Der Demo-Link konnte nicht kopiert werden.');
    }
  };

  const updateWebsite = (value: string) => {
    setWebsite(value);
    if (value.trim() !== analyzedInput) {
      setAnalysis(null);
    }
  };

  const updateService = (index: number, update: Partial<DemoService>) => {
    setAnalysis((current) => current ? {
      ...current,
      services: current.services.map((service, serviceIndex) => serviceIndex === index ? { ...service, ...update } : service),
    } : current);
  };

    const addManualService = () => {
      setAnalysis((current) => current ? {
        ...current,
        services: [...current.services, {
          name: '',
          variantName: '',
          description: '',
          price: 0,
          sourceUrl: current.website,
          selected: true,
          manual: true,
        }],
      } : current);
    };

    const removeService = (index: number) => {
      setAnalysis((current) => current ? {
        ...current,
        services: current.services.filter((_, serviceIndex) => serviceIndex !== index),
      } : current);
    };

  const serviceGroups = analysis ? groupDemoServices(analysis.services) : [];

  return (
    <Box sx={{ maxWidth: 920, mx: 'auto', p: { xs: 2, md: 4 } }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1 }}>
        <StorefrontIcon color="primary" />
        <Typography component="h1" variant="h5" sx={{ fontWeight: 750 }}>Demo-Shop erstellen</Typography>
      </Stack>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Aus einer öffentlichen Unternehmenswebsite wird ein isolierter Checkout-Demo-Shop erstellt.
      </Typography>

      <Paper component="section" elevation={0} sx={{ mb: 2, p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1.5 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 750 }}>Vorhandene Demo-Shops ({demoShops.length})</Typography>
          <Button onClick={() => setDemoListReload((current) => current + 1)} disabled={demoListLoading}>
            {demoListLoading ? 'Lädt …' : 'Liste aktualisieren'}
          </Button>
        </Stack>
        {demoListError && <Alert severity="error" sx={{ mb: 1.5 }}>{demoListError}</Alert>}
        {demoListLoading ? (
          <CircularProgress size={22} aria-label="Demo-Shops werden geladen" />
        ) : demoShops.length === 0 ? (
          <Typography variant="body2" color="text.secondary">Noch keine Demo-Shops vorhanden.</Typography>
        ) : (
          <Stack divider={<Box sx={{ borderBottom: '1px solid #e2e8f0' }} />}>
            {demoShops.map((demo) => (
              <Box key={demo.uid} sx={{ py: 1.5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
                <Box sx={{ minWidth: 220, flex: '1 1 300px' }}>
                  <Typography variant="body1" sx={{ fontWeight: 700 }}>{demo.companyName}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
                    {demo.slug} · {demo.serviceCount} Gutscheinangebote · {demo.createdAt ? new Date(demo.createdAt).toLocaleString('de-DE') : 'Datum unbekannt'}
                  </Typography>
                  {demo.website && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>{demo.website}</Typography>}
                </Box>
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                  <Button component={Link} href={demo.checkoutUrl} target="_blank" rel="noreferrer" size="small">Checkout öffnen</Button>
                  <Button onClick={() => void copyDemoUrl(demo.checkoutUrl)} size="small">Link kopieren</Button>
                  <Button onClick={() => void deleteDemo(demo)} disabled={deleting} color="error" size="small" startIcon={<DeleteIcon />}>Löschen</Button>
                </Stack>
              </Box>
            ))}
          </Stack>
        )}
      </Paper>

      <Paper component="form" onSubmit={handleAnalyze} elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
        <Stack spacing={2}>
          <TextField
            label="Website des Unternehmens"
            required
            fullWidth
            value={website}
            onChange={(event) => updateWebsite(event.target.value)}
            placeholder="beispiel.de"
            slotProps={{ htmlInput: { inputMode: 'url', autoCapitalize: 'none', autoCorrect: 'off' } }}
          />
          <Button type="submit" variant="outlined" startIcon={analyzing ? <CircularProgress size={18} /> : <AutoAwesomeIcon />} disabled={analyzing} sx={{ alignSelf: { sm: 'flex-start' } }}>
            {analyzing ? 'Website wird analysiert …' : 'Website analysieren'}
          </Button>
        </Stack>
      </Paper>

      {analysis && (
        <Paper component="form" onSubmit={handleCreate} elevation={0} sx={{ mt: 2, p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <Stack spacing={2.5}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>Erkannte Unternehmensdaten</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <TextField label="Unternehmensname" required value={analysis.companyName} onChange={(event) => setAnalysis((current) => current ? { ...current, companyName: event.target.value } : current)} />
              <TextField label="Branche" required value={analysis.industry} onChange={(event) => setAnalysis((current) => current ? { ...current, industry: event.target.value } : current)} />
              <TextField label="Telefon" value={analysis.phone} onChange={(event) => setAnalysis((current) => current ? { ...current, phone: event.target.value } : current)} />
            </Box>

            <Box component="section" aria-labelledby="demo-services-heading">
              <Typography id="demo-services-heading" component="h3" variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                Erkannte Leistungen und Gutscheinpreise
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Bitte Preise und Quellseiten prüfen. Nur ausgewählte Angebote werden als feste Dienstleistungsgutscheine angelegt.
              </Typography>
              {analysis.services.length === 0 ? (
                <Alert severity="info">Es wurde noch kein eindeutiger Gutscheinpreis erkannt. Du kannst unten einen selbst ergänzen; ohne Angebote wird nur der frei wählbare Wertgutschein erstellt.</Alert>
              ) : (
                <Stack spacing={2} divider={<Box sx={{ borderBottom: '1px solid #e2e8f0' }} />}>
                  {serviceGroups.map((group, groupIndex) => (
                    <Box component="section" key={`${group.name}-${groupIndex}`} sx={{ py: 1.5 }}>
                      <Typography component="h4" variant="subtitle2" sx={{ fontWeight: 750, mb: 1 }}>
                        {group.name || 'Neues Gutscheinangebot'}{group.entries.length > 1 ? ` · ${group.entries.length} Varianten` : ''}
                      </Typography>
                      <Stack spacing={1.5}>
                        {group.entries.map(({ service, index }) => (
                          <Box key={`${service.variantName || service.price}-${service.sourceUrl}-${index}`} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(170px, 1fr) minmax(170px, 1fr) 130px auto' }, gap: 1.25, alignItems: 'center' }}>
                            <FormControlLabel
                              sx={{ gridColumn: { xs: 'auto', md: '1 / -1' }, m: 0 }}
                              control={<Checkbox checked={service.selected} onChange={(event) => updateService(index, { selected: event.target.checked })} />}
                              label={service.variantName ? `Variante übernehmen: ${service.variantName}` : service.manual ? 'Manuelles Angebot übernehmen' : `Gutschein übernehmen: ${service.price.toFixed(2)} €`}
                            />
                            <TextField label="Variante / Dauer" value={service.variantName || ''} onChange={(event) => updateService(index, { variantName: event.target.value })} />
                            <TextField label="Beschreibung" value={service.description} onChange={(event) => updateService(index, { description: event.target.value })} />
                            <TextField label="Preis in €" type="number" required={service.selected} value={service.price || ''} onChange={(event) => updateService(index, { price: Number(event.target.value) })} slotProps={{ htmlInput: { min: 0.01, max: 5000, step: 0.01 } }} />
                            <IconButton aria-label="Variante entfernen" title="Variante entfernen" onClick={() => removeService(index)} color="error" size="small">
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                            <Typography component="a" href={service.sourceUrl} target="_blank" rel="noreferrer" variant="caption" color="primary" sx={{ gridColumn: '1 / -1', overflowWrap: 'anywhere' }}>
                              Quelle: {service.sourceUrl}
                            </Typography>
                          </Box>
                        ))}
                      </Stack>
                    </Box>
                  ))}
                </Stack>
              )}
              <Button onClick={addManualService} startIcon={<AddIcon />} sx={{ mt: 1 }}>
                Gutscheinangebot manuell ergänzen
              </Button>
              {analysis.scannedPages.length > 0 && (
                <Box component="details" sx={{ mt: 1.5 }}>
                  <Typography component="summary" variant="body2" sx={{ cursor: 'pointer', fontWeight: 650 }}>
                    Geprüfte Seiten anzeigen ({analysis.scannedPages.length})
                  </Typography>
                  <Stack component="ul" spacing={0.5} sx={{ mt: 1, pl: 2.5 }}>
                    {analysis.scannedPages.map((page) => (
                      <Box component="li" key={page.url}>
                        <Typography component="a" href={page.url} target="_blank" rel="noreferrer" variant="caption" color="primary" sx={{ overflowWrap: 'anywhere' }}>
                          {page.title || page.url} · {page.source} · {page.offerCount} Angebote ({page.structuredOfferCount} strukturiert)
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                </Box>
              )}
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '260px 1fr' }, gap: 2, alignItems: 'center' }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: '36px minmax(0, 1fr) 36px', alignItems: 'center', gap: 0.5 }}>
                <IconButton
                  aria-label="Vorheriges Bild"
                  title="Vorheriges Bild"
                  disabled={analysis.imageCandidates.length < 2}
                  onClick={() => selectImageCandidate((analysis.selectedImageIndex - 1 + analysis.imageCandidates.length) % analysis.imageCandidates.length)}
                  size="small"
                >
                  <ArrowBackIosNewIcon fontSize="small" />
                </IconButton>
                <Box
                  key={analysis.companyImageDataUrl}
                  component="img"
                  src={analysis.companyImageDataUrl}
                  alt={analysis.imageCandidates[analysis.selectedImageIndex]?.alt || `Unternehmensbild für ${analysis.companyName}`}
                  onLoad={(event) => setImageDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
                  sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'contain', bgcolor: '#f3f5f6', borderRadius: 1, border: '1px solid #dce2e8' }}
                />
                <IconButton
                  aria-label="Nächstes Bild"
                  title="Nächstes Bild"
                  disabled={analysis.imageCandidates.length < 2}
                  onClick={() => selectImageCandidate((analysis.selectedImageIndex + 1) % analysis.imageCandidates.length)}
                  size="small"
                >
                  <ArrowForwardIosIcon fontSize="small" />
                </IconButton>
              </Box>
              <Stack spacing={1}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  Bild {analysis.selectedImageIndex + 1} von {Math.max(analysis.imageCandidates.length, 1)}
                  {analysis.imageCandidates[analysis.selectedImageIndex]?.qualityScore
                    ? ` · KI-Qualität ${analysis.imageCandidates[analysis.selectedImageIndex].qualityScore}/5`
                    : ' · keine KI-Bewertung'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Auflösung: {imageDimensions
                    ? `${imageDimensions.width} × ${imageDimensions.height} px (${(imageDimensions.width * imageDimensions.height / 1_000_000).toFixed(1)} MP)`
                    : 'wird ermittelt …'}
                  {analysis.imageCandidates[analysis.selectedImageIndex] &&
                    ` · ${(analysis.imageCandidates[analysis.selectedImageIndex].sizeBytes / 1024).toFixed(0)} KB`}
                </Typography>
                {analysis.imageCandidates[analysis.selectedImageIndex]?.qualityReason && (
                  <Typography variant="body2" color="text.secondary">
                    {analysis.imageCandidates[analysis.selectedImageIndex].qualityReason}
                  </Typography>
                )}
                <Typography component="a" href={analysis.imageCandidates[analysis.selectedImageIndex]?.url || analysis.website} target="_blank" rel="noreferrer" variant="caption" color="primary" sx={{ overflowWrap: 'anywhere' }}>
                  Bildquelle öffnen
                </Typography>
              </Stack>
            </Box>

            {error && <Alert severity="error">{error}</Alert>}
            <Button type="submit" variant="contained" disabled={creating} startIcon={creating ? <CircularProgress size={18} /> : <StorefrontIcon />} sx={{ alignSelf: { sm: 'flex-start' } }}>
              {creating ? 'Demo-Shop wird erstellt …' : 'Demo-Shop erstellen'}
            </Button>
          </Stack>
        </Paper>
      )}

      {error && !analysis && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      {success && <Alert severity={createdDemo?.voucherEmailSent === false && !createdDemo.voucherEmailSkipped ? 'warning' : 'success'} sx={{ mt: 2 }}>{success}</Alert>}
      {createdDemo && (
        <Paper elevation={0} sx={{ mt: 2, p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <Stack spacing={1.5}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>Demo bereit: {createdDemo.companyName}</Typography>
            <Typography variant="body2">Slug: {createdDemo.slug}</Typography>
            {createdDemo.voucherEmailSent && createdDemo.testEmail && createdDemo.voucherAmount !== null && createdDemo.voucherAmount !== undefined
              ? <Typography variant="body2">Testgutschein: {createdDemo.voucherAmount.toFixed(2)} € an {createdDemo.testEmail}</Typography>
              : <Typography variant="body2" color="text.secondary">Kein Testgutschein versendet.</Typography>}
            <Typography variant="body2">Dienstleistungs-Gutscheine: {createdDemo.serviceCount}</Typography>
            {createdDemo.voucherCode && <Typography variant="body2">Democode: {createdDemo.voucherCode}</Typography>}
            {createdDemo.emailError && <Alert severity="warning">{createdDemo.emailError}</Alert>}
            <Box sx={{ borderTop: '1px solid #dce2e8', pt: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>Testgutschein (optional)</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
                <TextField label="Test-E-Mail-Adresse" type="email" required size="small" value={testEmail} onChange={(event) => setTestEmail(event.target.value)} />
                <TextField label="Betrag in €" type="number" required size="small" value={voucherAmount} onChange={(event) => setVoucherAmount(event.target.value)} slotProps={{ htmlInput: { min: 1, max: 500, step: 0.01 } }} />
                <Button onClick={() => void sendTestVoucher()} disabled={resending || !testEmail.trim()} variant="outlined">
                  {resending ? 'Gutschein wird gesendet …' : createdDemo.voucherEmailSent ? 'Testgutschein erneut senden' : 'Testgutschein senden'}
                </Button>
              </Stack>
            </Box>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <Button component={Link} href={createdDemo.checkoutUrl} target="_blank" rel="noreferrer" variant="outlined">Demo-Checkout öffnen</Button>
              <Button onClick={() => void copyCheckoutUrl()} startIcon={<ContentCopyIcon />}>{copied ? 'Link kopiert' : 'Demo-Link kopieren'}</Button>
              <Button onClick={() => void deleteDemo(createdDemo)} disabled={deleting} color="error" variant="outlined" startIcon={deleting ? <CircularProgress size={18} /> : <DeleteIcon />}>
                {deleting ? 'Demo wird gelöscht …' : 'Demo vollständig löschen'}
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}
    </Box>
  );
}