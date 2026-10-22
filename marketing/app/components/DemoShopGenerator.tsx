'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import BoltIcon from '@mui/icons-material/Bolt';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (process.env.NODE_ENV === 'development'
  ? 'http://localhost:8080'
  : 'https://gutschein-backend.fly.dev');

type CreatedDemo = { companyName: string; checkoutUrl: string; serviceCount: number };
type Props = { title?: string; compact?: boolean; hideHeader?: boolean };

export default function DemoShopGenerator({ title = 'Ihre Website eingeben', compact = false, hideHeader = false }: Props) {
  const [website, setWebsite] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [createdDemo, setCreatedDemo] = useState<CreatedDemo | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!createdDemo) return;
    const frame = window.requestAnimationFrame(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [createdDemo]);

  const createDemoLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);
    setError('');
    setCreatedDemo(null);
    setLinkCopied(false);
    try {
      const response = await fetch(`${API_BASE}/api/demo-checkout/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ website: website.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Der GutscheinLink konnte nicht erstellt werden.');
      if (typeof result.slug !== 'string' || !result.slug) throw new Error('Der Demo-Link konnte nicht erstellt werden.');
      setCreatedDemo({
        companyName: typeof result.companyName === 'string' ? result.companyName : 'Ihr Unternehmen',
        checkoutUrl: `${window.location.origin}/checkout/${encodeURIComponent(result.slug)}`,
        serviceCount: Number(result.serviceCount) || 0,
      });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Der GutscheinLink konnte nicht erstellt werden.');
    } finally {
      setCreating(false);
    }
  };

  const copyDemoLink = async () => {
    if (!createdDemo) return;
    try {
      await navigator.clipboard.writeText(createdDemo.checkoutUrl);
      setLinkCopied(true);
    } catch {
      setError('Der Link konnte nicht kopiert werden. Bitte markieren Sie ihn direkt.');
    }
  };

  return (
    <Stack spacing={2.5}>
      {hideHeader ? null : compact ? (
        <Box>
          <Typography component="h2" sx={{ fontSize: { xs: '1.45rem', md: '1.75rem' }, lineHeight: 1.2, fontWeight: 750, color: '#222' }}>
            {title}
          </Typography>
          <Typography sx={{ mt: 1, color: '#5a6270', lineHeight: 1.55 }}>
            Website eingeben und sofort eine persönliche Vorschau erhalten.
          </Typography>
        </Box>
      ) : (
        <Box>
          <Typography component="p" sx={{ color: '#4f46e5', fontSize: '.78rem', fontWeight: 750, letterSpacing: '.08em', textTransform: 'uppercase', mb: 1 }}>
            Kostenlose Vorschau
          </Typography>
          <Typography component="h2" sx={{ fontSize: { xs: '1.45rem', md: '1.75rem' }, lineHeight: 1.2, fontWeight: 750, color: '#222' }}>
            {title}
          </Typography>
          <Typography sx={{ mt: 1, color: '#5a6270', lineHeight: 1.55 }}>
            Website eingeben und einen persönlichen Demo-Shop mit Ihren Angeboten erhalten.
          </Typography>
        </Box>
      )}
      <Box component="form" onSubmit={createDemoLink}>
        <Stack spacing={1.5}>
          <TextField
            label="Website-Adresse"
            required
            fullWidth
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
            placeholder="beispiel.de"
            autoComplete="url"
            slotProps={{ htmlInput: { inputMode: 'url', autoCapitalize: 'none', autoCorrect: 'off' } }}
            disabled={creating}
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={creating}
            startIcon={creating ? <CircularProgress size={18} color="inherit" /> : <AutoAwesomeIcon />}
            sx={{ minHeight: 52, bgcolor: '#4f46e5', borderRadius: 1.5, fontSize: '1rem', fontWeight: 700, textTransform: 'none', '&:hover': { bgcolor: '#4338ca' } }}
          >
            {creating ? 'Wird erstellt …' : compact ? 'Vorschau jetzt erstellen' : 'GutscheinLink erstellen'}
          </Button>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75, color: '#16866a' }}>
            <BoltIcon sx={{ fontSize: 18 }} />
            <Typography variant="body2" sx={{ fontWeight: 600 }}>In Sekundenschnelle erstellt</Typography>
          </Box>
        </Stack>
      </Box>
      {!compact && (
        <Typography variant="caption" sx={{ color: '#687180', lineHeight: 1.5 }}>
          Keine echte Zahlung. Einen Demo-Testgutschein versenden Sie nur ausdrücklich.
        </Typography>
      )}
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {createdDemo && (
        <Box ref={resultRef} aria-live="polite" sx={{ borderTop: '1px solid #e0e4eb', pt: 2 }}>
          <Typography sx={{ fontWeight: 750, color: '#1f2937' }}>Ihr Demo-Link ist bereit</Typography>
          <Typography variant="body2" sx={{ mt: .5, color: '#586171' }}>
            {createdDemo.companyName} · {createdDemo.serviceCount} erkannte Angebote
          </Typography>
          <TextField value={createdDemo.checkoutUrl} fullWidth size="small" label="Ihr GutscheinLink" sx={{ mt: 1.5 }} slotProps={{ input: { readOnly: true } }} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }}>
            <Button component="a" href={createdDemo.checkoutUrl} target="_blank" rel="noreferrer" variant="outlined" endIcon={<OpenInNewIcon />} sx={{ textTransform: 'none' }}>
              Demo öffnen
            </Button>
            <Button onClick={() => void copyDemoLink()} variant="contained" startIcon={<ContentCopyIcon />} sx={{ bgcolor: '#263238', textTransform: 'none', '&:hover': { bgcolor: '#172126' } }}>
              {linkCopied ? 'Link kopiert' : 'Link kopieren'}
            </Button>
          </Stack>
        </Box>
      )}
    </Stack>
  );
}