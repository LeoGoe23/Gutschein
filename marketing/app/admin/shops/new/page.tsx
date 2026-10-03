'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ImageIcon from '@mui/icons-material/Image';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { auth } from '../../../firebase';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://gutschein-backend.fly.dev';

type CreatedShop = {
  uid: string;
  slug: string;
  email: string;
  passwordResetLink: string;
  imageURL: string;
};

type ShopForm = {
  email: string;
  firstName: string;
  lastName: string;
  companyName: string;
  industry: string;
  phone: string;
  website: string;
  stripeAccountId: string;
  provisionPercent: string;
};

const readFileAsDataUrl = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error('Das Bild konnte nicht gelesen werden.'));
  reader.readAsDataURL(file);
});

export default function AdminShopCreatePage() {
  const [form, setForm] = useState<ShopForm>({
    email: '',
    firstName: '',
    lastName: '',
    companyName: '',
    industry: '',
    phone: '',
    website: '',
    stripeAccountId: '',
    provisionPercent: '8',
  });
  const [companyImage, setCompanyImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const previewUrlRef = useRef<string | null>(null);
  const [createdShop, setCreatedShop] = useState<CreatedShop | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const updateField = (field: keyof ShopForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleImageChange = (file?: File) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Bitte ein PNG-, JPEG- oder WebP-Bild auswählen.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Das Bild darf höchstens 5 MB groß sein.');
      return;
    }
    setError('');
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = URL.createObjectURL(file);
    setImagePreview(previewUrlRef.current);
    setCompanyImage(file);
  };

  const handleCreateShop = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!companyImage) {
      setError('Bitte ein Unternehmensbild auswählen.');
      return;
    }

    setLoading(true);
    setError('');
    setCreatedShop(null);
    setCopied(false);

    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Bitte melden Sie sich erneut im Admin-Bereich an.');

      const response = await fetch(`${API_BASE}/api/admin/shops`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${await user.getIdToken()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...form,
          companyImageDataUrl: await readFileAsDataUrl(companyImage),
          provisionPercent: Number(form.provisionPercent),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Shop konnte nicht angelegt werden.');

      setCreatedShop(result as CreatedShop);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Shop konnte nicht angelegt werden.');
    } finally {
      setLoading(false);
    }
  };

  const copyResetLink = async () => {
    if (!createdShop?.passwordResetLink) return;
    try {
      await navigator.clipboard.writeText(createdShop.passwordResetLink);
      setCopied(true);
    } catch {
      setError('Der Reset-Link konnte nicht kopiert werden.');
    }
  };

  return (
    <Box sx={{ maxWidth: 1040, mx: 'auto', p: { xs: 2, md: 4 } }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1 }}>
        <StorefrontIcon color="primary" />
        <Typography component="h1" variant="h5" sx={{ fontWeight: 750 }}>Shop anlegen</Typography>
      </Stack>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Legt ein Firebase-Konto und ein Shopprofil mit freier Wertangabe an.
      </Typography>

      <Paper component="form" onSubmit={handleCreateShop} elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>Konto und Unternehmen</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
          <TextField label="E-Mail-Adresse" type="email" required fullWidth value={form.email} onChange={(event) => updateField('email', event.target.value)} />
          <TextField label="Branche" required fullWidth value={form.industry} onChange={(event) => updateField('industry', event.target.value)} />
          <TextField label="Vorname" required fullWidth value={form.firstName} onChange={(event) => updateField('firstName', event.target.value)} />
          <TextField label="Nachname" required fullWidth value={form.lastName} onChange={(event) => updateField('lastName', event.target.value)} />
          <TextField label="Unternehmensname" required fullWidth value={form.companyName} onChange={(event) => updateField('companyName', event.target.value)} />
          <TextField label="Telefon" type="tel" fullWidth value={form.phone} onChange={(event) => updateField('phone', event.target.value)} />
          <TextField label="Website" type="url" fullWidth value={form.website} onChange={(event) => updateField('website', event.target.value)} />
          <TextField label="Stripe-Connect-Account-ID" fullWidth value={form.stripeAccountId} onChange={(event) => updateField('stripeAccountId', event.target.value)} />
        </Box>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, mt: 2.5 }}>
          <Button component="label" variant="outlined" startIcon={<ImageIcon />}>
            Unternehmensbild auswählen
            <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => handleImageChange(event.target.files?.[0])} />
          </Button>
          <Typography variant="caption" color="text.secondary">PNG, JPEG oder WebP, maximal 5 MB</Typography>
        </Stack>
        {companyImage && <Typography variant="body2" sx={{ mt: 1 }}>{companyImage.name}</Typography>}
        {imagePreview && <Box component="img" src={imagePreview} alt="Unternehmensbild-Vorschau" sx={{ display: 'block', mt: 1.5, width: 'min(100%, 320px)', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 1 }} />}

        <Divider sx={{ my: 3 }} />
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>Shop-Einstellungen</Typography>
        <TextField
          label="Provision in Prozent"
          type="number"
          required
          slotProps={{ htmlInput: { min: 0, max: 100, step: 0.1 } }}
          value={form.provisionPercent}
          onChange={(event) => updateField('provisionPercent', event.target.value)}
          sx={{ width: { xs: '100%', sm: 260 } }}
        />

        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        <Button type="submit" variant="contained" disabled={loading} sx={{ mt: 3 }}>
          {loading ? 'Shop wird angelegt …' : 'Shop und Konto anlegen'}
        </Button>
      </Paper>

      {createdShop && (
        <Alert severity="success" sx={{ mt: 3 }}>
          <Typography sx={{ fontWeight: 700 }}>Shop wurde angelegt</Typography>
          <Typography variant="body2">Slug: {createdShop.slug}</Typography>
          <Typography variant="body2">Konto: {createdShop.email}</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1 }}>
            <Button size="small" startIcon={<ContentCopyIcon />} onClick={copyResetLink}>
              {copied ? 'Reset-Link kopiert' : 'Passwort-Reset-Link kopieren'}
            </Button>
            <Button size="small" href={`/checkout/${createdShop.slug}`} target="_blank" rel="noreferrer">
              Shop-Vorschau öffnen
            </Button>
          </Stack>
        </Alert>
      )}
    </Box>
  );
}