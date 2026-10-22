'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Container,
  FormControl,
  IconButton,
  InputLabel,
  List,
  ListItem,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import LocalActivityIcon from '@mui/icons-material/LocalActivity';
import StorefrontIcon from '@mui/icons-material/Storefront';
import VisibilityIcon from '@mui/icons-material/Visibility';
import ContactMailIcon from '@mui/icons-material/ContactMail';
import DeleteIcon from '@mui/icons-material/Delete';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { auth, db } from '../firebase';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://gutschein-backend.fly.dev';
const IS_DEV = process.env.NODE_ENV === 'development';

type StatsRecord = { id: string; [key: string]: unknown };
type AdminShop = {
  id: string;
  unternehmensname: string;
  stripeAccountId: string;
  email: string;
};
type AdminRequest = {
  id: string;
  source?: unknown;
  quelle?: unknown;
  timestamp?: unknown;
  erstelltAm?: unknown;
  name?: unknown;
  kontakt?: unknown;
  email?: unknown;
  telefon?: unknown;
  website?: unknown;
  nachricht?: unknown;
  message?: unknown;
  status?: unknown;
};

function text(value: unknown, fallback = ''): string {
  return value === null || value === undefined || value === '' ? fallback : String(value);
}

function formatTimestamp(value: unknown): string {
  if (!value) return 'Keine Zeit';
  const timestamp = value as { toDate?: () => Date };
  const date = typeof timestamp.toDate === 'function' ? timestamp.toDate() : new Date(value as string | number);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
}

function Metric({ label, value, icon, color }: { label: string; value: string | number; icon: React.ReactNode; color: string }) {
  return (
    <Paper elevation={0} sx={{ minHeight: 100, p: 2, border: '1px solid #dce2e8' }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Box sx={{ width: 40, height: 40, display: 'grid', placeItems: 'center', bgcolor: `${color}18`, color, borderRadius: 1 }}>{icon}</Box>
        <Box>
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="h5" sx={{ fontWeight: 750 }}>{value}</Typography>
        </Box>
      </Stack>
    </Paper>
  );
}

function RequestList({
  title,
  requests,
  kind,
  onDelete,
}: {
  title: string;
  requests: AdminRequest[];
  kind: 'contact' | 'analysis';
  onDelete: (request: AdminRequest) => void;
}) {
  return (
    <Paper elevation={0} sx={{ p: 2, border: '1px solid #dce2e8', minWidth: 0 }}>
      <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 750, mb: 1.5 }}>{title}</Typography>
      {requests.length ? (
        <List disablePadding sx={{ maxHeight: 390, overflow: 'auto' }}>
          {requests.map((request) => (
            <ListItem key={request.id} disableGutters divider sx={{ alignItems: 'flex-start', gap: 1 }}>
              <Box sx={{ minWidth: 0, flex: 1, py: 0.5 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.5 }}>
                  <Chip label={text(request.source || request.quelle, kind === 'contact' ? 'Kontakt' : 'Analyse')} size="small" />
                  <Typography variant="caption" color="text.secondary">{formatTimestamp(request.timestamp || request.erstelltAm)}</Typography>
                </Stack>
                <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                  {kind === 'contact' ? text(request.name || request.kontakt, 'Kein Name') : text(request.email, 'Keine E-Mail')}
                </Typography>
                {kind === 'contact' && Boolean(request.email || request.telefon) && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
                    {text(request.email)}{request.email && request.telefon ? ' | ' : ''}{request.telefon ? `Tel: ${text(request.telefon)}` : ''}
                  </Typography>
                )}
                {kind === 'analysis' && Boolean(request.website) && <Typography variant="body2" color="text.secondary">{text(request.website)}</Typography>}
                {Boolean(request.nachricht || request.message) && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                    {text(request.nachricht || request.message)}
                  </Typography>
                )}
                {Boolean(request.status) && <Chip label={text(request.status)} size="small" sx={{ mt: 0.75 }} />}
              </Box>
              <IconButton aria-label={`${title} löschen`} color="error" size="small" onClick={() => onDelete(request)}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </ListItem>
          ))}
        </List>
      ) : (
        <Typography variant="body2" color="text.secondary">Keine Anfragen vorhanden.</Typography>
      )}
    </Paper>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [monatStats, setMonatStats] = useState<StatsRecord[]>([]);
  const [selectedMonat, setSelectedMonat] = useState('');
  const [tagStats, setTagStats] = useState<StatsRecord[]>([]);
  const [selectedTag, setSelectedTag] = useState('');
  const [shops, setShops] = useState<AdminShop[]>([]);
  const [showUnlinkedShops, setShowUnlinkedShops] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [contactRequests, setContactRequests] = useState<AdminRequest[]>([]);
  const [analysisRequests, setAnalysisRequests] = useState<AdminRequest[]>([]);
  const [selectedCustomerShopId, setSelectedCustomerShopId] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [authActionLoading, setAuthActionLoading] = useState(false);
  const [authActionError, setAuthActionError] = useState('');
  const [authActionSuccess, setAuthActionSuccess] = useState('');
  const [generatedResetLink, setGeneratedResetLink] = useState('');
  const [generatedStartPassword, setGeneratedStartPassword] = useState('');

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      const results = await Promise.allSettled([
        getDocs(collection(doc(db, 'admin_stats', 'globalAdmin'), 'Details')),
        getDocs(collection(db, 'users')),
        getDocs(query(collection(db, 'kontaktanfragen'), orderBy('timestamp', 'desc'), limit(10))),
        getDocs(query(collection(db, 'analyseAnfragen'), orderBy('timestamp', 'desc'), limit(10))),
      ]);
      if (!active) return;

      const failures: string[] = [];
      const [statsResult, shopsResult, contactsResult, analysisResult] = results;
      if (statsResult.status === 'fulfilled') {
        setMonatStats(statsResult.value.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() })));
      } else failures.push('Monatsstatistik');
      if (shopsResult.status === 'fulfilled') {
        setShops(shopsResult.value.docs.filter((snapshot) => snapshot.data().isDemo !== true).map((snapshot) => {
          const data = snapshot.data();
          const checkout = data.Checkout || {};
          const business = data.Unternehmensdaten || {};
          return {
            id: snapshot.id,
            unternehmensname: text(checkout.Unternehmensname || business.Unternehmensname),
            stripeAccountId: text(checkout.StripeAccountId),
            email: text(data.email),
          };
        }));
      } else failures.push('Shops');
      if (contactsResult.status === 'fulfilled') {
        setContactRequests(contactsResult.value.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() })));
      } else failures.push('Kontaktanfragen');
      if (analysisResult.status === 'fulfilled') {
        setAnalysisRequests(analysisResult.value.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() })));
      } else failures.push('Analyseanfragen');
      if (failures.length) setLoadError(`Nicht geladen: ${failures.join(', ')}.`);
      setLoading(false);
    };

    void loadData();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!selectedMonat) {
      return () => { active = false; };
    }

    void getDocs(collection(doc(db, 'admin_stats', 'globalAdmin', 'Details', selectedMonat), 'Tage'))
      .then((snapshot) => {
        if (active) setTagStats(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
      })
      .catch(() => {
        if (active) setLoadError('Die Tagesstatistik konnte nicht geladen werden.');
      });
    return () => { active = false; };
  }, [selectedMonat]);

  const linkedShops = useMemo(() => shops.filter((shop) => Boolean(shop.stripeAccountId)), [shops]);
  const unlinkedShops = useMemo(() => shops.filter((shop) => !shop.stripeAccountId), [shops]);
  const customerShops = useMemo(() => shops.filter((shop) => shop.email.trim()), [shops]);
  const selectedMonthStats = monatStats.find((month) => month.id === selectedMonat);
  const selectedDayStats = tagStats.find((day) => day.id === selectedTag);

  const handleSelectCustomerShop = (shopId: string) => {
    setSelectedCustomerShopId(shopId);
    const selectedShop = shops.find((shop) => shop.id === shopId);
    if (selectedShop?.email) setCustomerEmail(selectedShop.email.trim().toLowerCase());
    setAuthActionError('');
    setAuthActionSuccess('');
  };

  const withAdminAuth = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Bitte melden Sie sich erneut im Admin-Bereich an.');
    return { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' };
  };

  const runCustomerAuthAction = async (action: 'reset-link' | 'start-password') => {
    const normalizedEmail = customerEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      setAuthActionError('Bitte eine Kunden-E-Mail eingeben.');
      return;
    }
    if (action === 'start-password' && !window.confirm('Neues Startpasswort für diesen Kunden setzen? Das alte Passwort wird sofort ersetzt.')) return;

    setAuthActionLoading(true);
    setAuthActionError('');
    setAuthActionSuccess('');
    setGeneratedResetLink('');
    setGeneratedStartPassword('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/customer-auth/${action}`, {
        method: 'POST',
        headers: await withAdminAuth(),
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Die Kundenaktion ist fehlgeschlagen.');
      if (action === 'reset-link') setGeneratedResetLink(text(result.resetLink));
      else setGeneratedStartPassword(text(result.temporaryPassword));
      setAuthActionSuccess(action === 'reset-link' ? 'Reset-Link wurde erfolgreich erstellt.' : 'Startpasswort wurde gesetzt. Bitte sicher weitergeben.');
    } catch (error) {
      setAuthActionError(error instanceof Error ? error.message : 'Die Kundenaktion ist fehlgeschlagen.');
    } finally {
      setAuthActionLoading(false);
    }
  };

  const copyToClipboard = async (value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setAuthActionSuccess(successMessage);
    } catch {
      setAuthActionError('Konnte nicht in die Zwischenablage kopieren.');
    }
  };

  const removeRequest = async (request: AdminRequest, kind: 'contact' | 'analysis') => {
    const collectionName = kind === 'contact' ? 'kontaktanfragen' : 'analyseAnfragen';
    const label = kind === 'contact' ? 'Kontaktanfrage' : 'Analyseanfrage';
    if (!window.confirm(`${label} wirklich löschen?`)) return;
    try {
      await deleteDoc(doc(db, collectionName, request.id));
      if (kind === 'contact') setContactRequests((current) => current.filter((item) => item.id !== request.id));
      else setAnalysisRequests((current) => current.filter((item) => item.id !== request.id));
    } catch {
      setLoadError(`${label} konnte nicht gelöscht werden.`);
    }
  };

  const getShopManagementUrl = (shopId: string) => `/admin/shop/${encodeURIComponent(shopId)}/manage`;

  const openCustomerPreview = () => {
    if (!selectedShopId) return;
    const params = new URLSearchParams({ devPreview: '1', asUser: selectedShopId });
    router.push(`/profil/einnahmen?${params.toString()}`);
  };

  if (loading) return <Box sx={{ minHeight: '50vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 4 } }}>
      <Stack spacing={3}>
        <Box>
          <Typography component="h1" variant="h4" sx={{ fontWeight: 800 }}>Übersicht</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>Gutscheinery Administration</Typography>
        </Box>
        {loadError && <Alert severity="warning">{loadError}</Alert>}

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
          <Metric label="Konten und Shops" value={shops.length} icon={<StorefrontIcon />} color="#176b5b" />
          <Metric label="Stripe verknüpft" value={linkedShops.length} icon={<ContactMailIcon />} color="#315f9a" />
          <Metric label="Noch nicht verknüpft" value={unlinkedShops.length} icon={<VisibilityIcon />} color="#9b4d18" />
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2 }}>
          <RequestList title="Kontaktanfragen (letzte 10)" requests={contactRequests} kind="contact" onDelete={(request) => void removeRequest(request, 'contact')} />
          <RequestList title="Analyseanfragen (letzte 10)" requests={analysisRequests} kind="analysis" onDelete={(request) => void removeRequest(request, 'analysis')} />
        </Box>

        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <Typography component="h2" variant="h6" sx={{ fontWeight: 750, mb: 2 }}>Monats- und Tagesstatistik</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
            <FormControl sx={{ minWidth: 190 }}>
              <InputLabel id="admin-month-label">Monat wählen</InputLabel>
              <Select labelId="admin-month-label" label="Monat wählen" value={selectedMonat} onChange={(event) => { setSelectedMonat(event.target.value); setSelectedTag(''); setTagStats([]); }}>
                <MenuItem value="">Alle Monate</MenuItem>
                {monatStats.map((month) => <MenuItem key={month.id} value={month.id}>{month.id}</MenuItem>)}
              </Select>
            </FormControl>
            {selectedMonat && (
              <FormControl sx={{ minWidth: 190 }}>
                <InputLabel id="admin-day-label">Tag wählen</InputLabel>
                <Select labelId="admin-day-label" label="Tag wählen" value={selectedTag} onChange={(event) => setSelectedTag(event.target.value)}>
                  <MenuItem value="">Alle Tage</MenuItem>
                  {tagStats.map((day) => <MenuItem key={day.id} value={day.id}>{day.id}</MenuItem>)}
                </Select>
              </FormControl>
            )}
          </Stack>
          {!monatStats.length && <Typography variant="body2" color="text.secondary">Keine Monatsstatistiken vorhanden.</Typography>}
          {selectedMonthStats && (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, minmax(0, 1fr))' }, gap: 1.5 }}>
              <Metric label="Monatsumsatz" value={`${text(selectedMonthStats.monatsUmsatz, '0')} €`} icon={<MonetizationOnIcon />} color="#176b5b" />
              <Metric label="Monatsgutscheine" value={text(selectedMonthStats.monatsGutscheine, '0')} icon={<LocalActivityIcon />} color="#315f9a" />
              <Metric label="Monatsshops" value={text(selectedMonthStats.monatsShops, '0')} icon={<StorefrontIcon />} color="#9b4d18" />
              <Metric label="Monatshits" value={text(selectedMonthStats.monatsHits, '0')} icon={<VisibilityIcon />} color="#694b91" />
            </Box>
          )}
          {selectedDayStats && (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, minmax(0, 1fr))' }, gap: 1.5, mt: 2 }}>
              <Metric label="Tagesumsatz" value={`${text(selectedDayStats.tagesUmsatz, '0')} €`} icon={<MonetizationOnIcon />} color="#176b5b" />
              <Metric label="Tagesgutscheine" value={text(selectedDayStats.tagesGutscheine, '0')} icon={<LocalActivityIcon />} color="#315f9a" />
              <Metric label="Tagsshops" value={text(selectedDayStats.tagesShops, '0')} icon={<StorefrontIcon />} color="#9b4d18" />
              <Metric label="Tageshits" value={text(selectedDayStats.tagesHits, '0')} icon={<VisibilityIcon />} color="#694b91" />
            </Box>
          )}
        </Paper>

        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <Typography component="h2" variant="h6" sx={{ fontWeight: 750 }}>Kundenzugang verwalten</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
            Reset-Link erstellen oder ein neues Startpasswort setzen.
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(240px, 1fr) minmax(240px, 1fr)' }, gap: 1.5 }}>
            <FormControl fullWidth>
              <InputLabel id="customer-account-label">Bestehenden Account wählen</InputLabel>
              <Select labelId="customer-account-label" label="Bestehenden Account wählen" value={selectedCustomerShopId} onChange={(event) => handleSelectCustomerShop(event.target.value)}>
                <MenuItem value="">Bitte wählen</MenuItem>
                {customerShops.map((shop) => <MenuItem key={shop.id} value={shop.id}>{`${shop.unternehmensname || 'Ohne Unternehmensname'} - ${shop.email}`}</MenuItem>)}
              </Select>
            </FormControl>
            <TextField label="Kunden-E-Mail" type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} fullWidth />
          </Box>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }}>
            <Button variant="contained" disabled={authActionLoading} onClick={() => void runCustomerAuthAction('reset-link')}>Reset-Link erzeugen</Button>
            <Button variant="outlined" color="warning" disabled={authActionLoading} onClick={() => void runCustomerAuthAction('start-password')}>Startpasswort setzen</Button>
          </Stack>
          {authActionLoading && <CircularProgress size={20} sx={{ mt: 1.5 }} />}
          {authActionError && <Alert severity="error" sx={{ mt: 1.5 }}>{authActionError}</Alert>}
          {authActionSuccess && <Alert severity="success" sx={{ mt: 1.5 }}>{authActionSuccess}</Alert>}
          {generatedResetLink && (
            <Paper elevation={0} sx={{ mt: 2, p: 2, bgcolor: '#f4f6f8', border: '1px solid #dce2e8' }}>
              <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Reset-Link</Typography>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{generatedResetLink}</Typography>
              <Button size="small" sx={{ mt: 1 }} onClick={() => void copyToClipboard(generatedResetLink, 'Reset-Link wurde kopiert.')}>Link kopieren</Button>
            </Paper>
          )}
          {generatedStartPassword && (
            <Paper elevation={0} sx={{ mt: 2, p: 2, bgcolor: '#fff7ed', border: '1px solid #fdba74' }}>
              <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Neues Startpasswort</Typography>
              <Typography sx={{ fontWeight: 750, overflowWrap: 'anywhere' }}>{generatedStartPassword}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Nur einmal sicher weitergeben und den Kunden zum Ändern auffordern.</Typography>
              <Button size="small" sx={{ mt: 1 }} onClick={() => void copyToClipboard(generatedStartPassword, 'Startpasswort wurde kopiert.')}>Passwort kopieren</Button>
            </Paper>
          )}
        </Paper>

        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <Typography component="h2" variant="h6" sx={{ fontWeight: 750, mb: 1.5 }}>Shops und Stripe-Verknüpfung</Typography>
          {IS_DEV && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, mb: 2 }}>
              <FormControl sx={{ minWidth: 260, flex: '1 1 260px' }}>
                <InputLabel id="dev-preview-label">Kundensicht testen</InputLabel>
                <Select labelId="dev-preview-label" label="Kundensicht testen" value={selectedShopId} onChange={(event) => setSelectedShopId(event.target.value)}>
                  <MenuItem value="">Bitte wählen</MenuItem>
                  {shops.map((shop) => <MenuItem key={shop.id} value={shop.id}>{shop.unternehmensname || shop.email || shop.id}</MenuItem>)}
                </Select>
              </FormControl>
              <Button variant="outlined" disabled={!selectedShopId} onClick={openCustomerPreview}>Kundensicht öffnen</Button>
            </Stack>
          )}
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>Mit Stripe verknüpft</Typography>
          <ShopList shops={linkedShops} emptyText="Keine Stripe-verknüpften Shops gefunden." getManageUrl={getShopManagementUrl} linked />
          <Button
            aria-expanded={showUnlinkedShops}
            endIcon={<ExpandMoreIcon sx={{ transform: showUnlinkedShops ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />}
            onClick={() => setShowUnlinkedShops((visible) => !visible)}
            sx={{ mt: 1.5, mb: 1, px: 0 }}
          >
            Nicht verknüpft ({unlinkedShops.length})
          </Button>
          <Collapse in={showUnlinkedShops} unmountOnExit>
            <ShopList shops={unlinkedShops} emptyText="Alle Shops sind mit Stripe verknüpft." getManageUrl={getShopManagementUrl} />
          </Collapse>
        </Paper>
      </Stack>
    </Container>
  );
}

function ShopList({
  shops,
  emptyText,
  getManageUrl,
  linked = false,
}: {
  shops: AdminShop[];
  emptyText: string;
  getManageUrl: (shopId: string) => string;
  linked?: boolean;
}) {
  if (!shops.length) return <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>{emptyText}</Typography>;
  return (
    <List disablePadding>
      {shops.map((shop) => (
        <ListItem key={shop.id} divider disableGutters sx={{ gap: 1 }}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{shop.unternehmensname || shop.email || shop.id}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
              {linked ? `StripeAccountId: ${shop.stripeAccountId}` : shop.email || 'Kein Stripe-Konto verknüpft'}
            </Typography>
          </Box>
          <Button size="small" variant="outlined" href={getManageUrl(shop.id)}>Bearbeiten</Button>
        </ListItem>
      ))}
    </List>
  );
}