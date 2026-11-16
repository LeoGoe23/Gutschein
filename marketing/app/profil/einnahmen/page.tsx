'use client';

import React from 'react';
import PageContainer from '../_components/PageContainer';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import { useEffect, useState } from 'react';
import { doc, getDoc, collection, getDocs, query, orderBy, where } from 'firebase/firestore';
import { db } from '../../firebase';
import useProfileViewContext from '../_lib/useProfileViewContext';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import LocalActivityIcon from '@mui/icons-material/LocalActivity';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import FilterListIcon from '@mui/icons-material/FilterList';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PendingIcon from '@mui/icons-material/Pending';
import Paper from '@mui/material/Paper';
import Divider from '@mui/material/Divider';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import SearchIcon from '@mui/icons-material/Search';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import DownloadIcon from '@mui/icons-material/Download';
import { auth } from '../../firebaseAuth';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (
  process.env.NODE_ENV === 'development' ? 'http://localhost:8080' : 'https://gutschein-backend.fly.dev'
);

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2 });

interface SoldVoucher {
  id: string;
  gutscheinCode: string;
  betrag: number;
  kaufdatum: string;
  eingeloest?: boolean;
  eingeloesetAm?: string | null;
  dienstleistung?: string;
  restbetrag?: number | null;
  einloesungen?: Array<{ id?: string; typ: string; betrag: number; datum: string; actorUid?: string; reversesIndex?: number }>;
}

export default function EinnahmenPage() {
  const { effectiveUserId, loading: previewLoading, isReadonlyView } = useProfileViewContext();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [allGutscheine, setAllGutscheine] = useState<SoldVoucher[]>([]);
  const [filter, setFilter] = useState<'alle' | 'eingeloest' | 'offen'>('alle');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [searchTerm, setSearchTerm] = useState('');
  const [stripeFeesByMonth, setStripeFeesByMonth] = useState<Record<string, number>>({});
  const [applicationFeesByMonth, setApplicationFeesByMonth] = useState<Record<string, { gross: number; refunded: number; net: number }>>({});
  const [stripeFeesLoading, setStripeFeesLoading] = useState(false);
  const [stripeFeesError, setStripeFeesError] = useState<string | null>(null);
  const [downloadingMonth, setDownloadingMonth] = useState<string | null>(null);
  const [settlementError, setSettlementError] = useState<string | null>(null);
  const [redemptionGutschein, setRedemptionGutschein] = useState<SoldVoucher | null>(null);
  const [redemptionActionError, setRedemptionActionError] = useState<string | null>(null);
  const [redemptionAmount, setRedemptionAmount] = useState('');
  const [redemptionError, setRedemptionError] = useState<string | null>(null);
  const [savingRedemption, setSavingRedemption] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      if (!effectiveUserId) {
        setLoading(false);
        return;
      }
      const docRef = doc(db, 'users', effectiveUserId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        setData(docSnap.data());
      }
      setLoading(false);
    };

    fetchData();
  }, [effectiveUserId]);

  useEffect(() => {
    const SHOP_ID = data?.slug;
    if (!SHOP_ID) return;

    const fetchGutscheine = async () => {
      const gutscheineRef = collection(db, 'shops', SHOP_ID, 'verkaufte_gutscheine');
      const q = query(gutscheineRef, orderBy('kaufdatum', 'desc'));
      const querySnapshot = await getDocs(q);
      const serviceByCode = new Map<string, string>();
      try {
        const linksQuery = query(collection(db, 'gutscheinLinks'), where('slug', '==', SHOP_ID));
        const linksSnapshot = await getDocs(linksQuery);
        linksSnapshot.docs.forEach(linkDoc => {
          const link = linkDoc.data();
          if (link.gutscheinCode && typeof link.dienstleistung === 'string') {
            serviceByCode.set(link.gutscheinCode, link.dienstleistung);
          }
        });
      } catch (error) {
        console.error('Gutschein-Details konnten nicht geladen werden:', error);
      }

      const gutscheine = querySnapshot.docs.map(gutscheinDoc => {
        const gutschein = gutscheinDoc.data();
        return {
          id: gutscheinDoc.id,
          ...gutschein,
          dienstleistung: gutschein.dienstleistung || serviceByCode.get(gutschein.gutscheinCode) || '',
        } as SoldVoucher;
      });
      setAllGutscheine(gutscheine);
    };

    fetchGutscheine();
  }, [data]);

  const remainingCents = (gutschein: SoldVoucher | null | undefined) => {
    const amountCents = Math.max(0, Math.round(Number(gutschein?.betrag || 0) * 100));
    if (gutschein?.eingeloest) return 0;
    if (gutschein?.restbetrag === undefined || gutschein?.restbetrag === null) return amountCents;
    return Math.max(0, Math.min(amountCents, Math.round(Number(gutschein.restbetrag) * 100)));
  };
  const isPartiallyRedeemed = (gutschein: SoldVoucher) =>
    !gutschein.dienstleistung && !gutschein.eingeloest && remainingCents(gutschein) < Math.round(Number(gutschein.betrag || 0) * 100);

  const sendRedemption = async (gutscheinId: string, action: 'partial' | 'full' | 'undo', amountCents?: number) => {
    const shopSlug = data?.slug;
    const token = await auth.currentUser?.getIdToken();
    if (!shopSlug || !token) throw new Error('Shop oder Anmeldung nicht verfügbar.');

    const response = await fetch(`${API_BASE}/api/gutscheine/shop-redemption`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ shopSlug, voucherId: gutscheinId, action, amountCents, redemptionId: crypto.randomUUID() }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Einlösung konnte nicht gespeichert werden.');
    return result.voucher;
  };

  const toggleEinloesen = async (gutscheinId: string) => {
    if (isReadonlyView) return;
    const current = allGutscheine.find(gutschein => gutschein.id === gutscheinId);
    if (!current) return;

    setRedemptionActionError(null);
    try {
      const updatedGutschein = await sendRedemption(gutscheinId, current.eingeloest ? 'undo' : 'full');
      setAllGutscheine(prev => prev.map(g =>
        g.id === gutscheinId
          ? { ...g, ...updatedGutschein }
          : g
      ));
    } catch (error) {
      console.error('Fehler beim Aktualisieren des Einlösestatus:', error);
      setRedemptionActionError(error instanceof Error ? error.message : 'Einlösung konnte nicht gespeichert werden.');
    }
  };

  const savePartialRedemption = async () => {
    if (!redemptionGutschein || isReadonlyView) return;
    if (redemptionGutschein.dienstleistung) {
      setRedemptionError('Dienstleistungsgutscheine können nur vollständig eingelöst werden.');
      return;
    }
    const amountCents = Math.round(Number(redemptionAmount) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      setRedemptionError('Bitte gib einen gültigen Einlösungsbetrag ein.');
      return;
    }

    setSavingRedemption(true);
    setRedemptionError(null);
    try {
      const updatedGutschein = await sendRedemption(redemptionGutschein.id, 'partial', amountCents);

      setAllGutscheine(prev => prev.map(g =>
        g.id === redemptionGutschein.id ? { ...g, ...updatedGutschein } : g
      ));
      setRedemptionGutschein(null);
      setRedemptionAmount('');
    } catch (error) {
      setRedemptionError(error instanceof Error ? error.message : 'Einlösung konnte nicht gespeichert werden.');
    } finally {
      setSavingRedemption(false);
    }
  };

  const monthlyStats = Object.entries(data?.Einnahmen?.monatlich || {})
    .map(([monat, werte]: any) => ({
      monat,
      umsatz: Number(werte?.gesamtUmsatz || 0),
      anzahl: Number(werte?.anzahlVerkäufe || 0),
    }))
    .sort((a, b) => b.monat.localeCompare(a.monat));
  const feeMonths = monthlyStats.slice(0, 8).map(item => item.monat)
    .filter(month => /^\d{4}-(0[1-9]|1[0-2])$/.test(month));
  const fromMonth = feeMonths[feeMonths.length - 1] || '';

  useEffect(() => {
    if (loading || previewLoading || !effectiveUserId || !fromMonth) return;

    let cancelled = false;
    const loadStripeFees = async () => {
      setStripeFeesLoading(true);
      setStripeFeesError(null);

      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error('Anmeldung erforderlich.');

        const params = new URLSearchParams({ fromMonth });
        if (isReadonlyView) params.set('shopUserId', effectiveUserId);

        const response = await fetch(`${API_BASE}/api/stripe-fees/monthly?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Stripe-Gebühren konnten nicht geladen werden.');
        if (!cancelled) {
          setStripeFeesByMonth(result.feesByMonth || {});
          setApplicationFeesByMonth(result.applicationFeesByMonth || {});
        }
      } catch (error) {
        console.error('Stripe-Gebühren konnten nicht geladen werden:', error);
        if (!cancelled) setStripeFeesError(error instanceof Error ? error.message : 'Stripe-Gebühren konnten nicht geladen werden.');
      } finally {
        if (!cancelled) setStripeFeesLoading(false);
      }
    };

    void loadStripeFees();
    return () => { cancelled = true; };
  }, [effectiveUserId, fromMonth, isReadonlyView, loading, previewLoading]);

  if (loading || previewLoading) return <CircularProgress sx={{ m: 4 }} />;

  const formatMonat = (value: string) => {
    const [year, month] = value.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  };

  const eingeloestCount = allGutscheine.filter(g => g.eingeloest === true).length;
  const offenCount = allGutscheine.filter(g => g.eingeloest !== true).length;
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const downloadMonthlyStats = () => {
    const rows = [
      ['Monat', 'Verkäufe', 'Umsatz (EUR)', 'Stripe-Gebühren (EUR)', 'Provision brutto (EUR)', 'Provisionsrückerstattung (EUR)', 'Provision netto (EUR)', 'Umsatz nach Stripe-Gebühren und Provision (EUR)'],
      ...monthlyStats.slice(0, 8).map(item => {
        const stripeFees = (stripeFeesByMonth[item.monat] || 0) / 100;
        const applicationFees = applicationFeesByMonth[item.monat] || { gross: 0, refunded: 0, net: 0 };
        const commission = applicationFees.net / 100;
        return [
          item.monat,
          String(item.anzahl),
          item.umsatz.toFixed(2).replace('.', ','),
          stripeFees.toFixed(2).replace('.', ','),
          (applicationFees.gross / 100).toFixed(2).replace('.', ','),
          (applicationFees.refunded / 100).toFixed(2).replace('.', ','),
          commission.toFixed(2).replace('.', ','),
          (item.umsatz - stripeFees - commission).toFixed(2).replace('.', ','),
        ];
      }),
    ];
    const csv = `\uFEFF${rows.map(row => row.map(value => `"${value.replace(/"/g, '""')}"`).join(';')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `stripe-abrechnung-${fromMonth}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  const downloadMonthlySettlement = async (month: string) => {
    setDownloadingMonth(month);
    setSettlementError(null);
    const isOpenMonth = month >= new Date().toISOString().slice(0, 7);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Bitte melde dich erneut an.');

      const params = new URLSearchParams({ month });
      if (isReadonlyView && effectiveUserId) params.set('shopUserId', effectiveUserId);
      const response = await fetch(`${API_BASE}/api/stripe-fees/settlement.pdf?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Die Monatsabrechnung konnte nicht erstellt werden.');
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = isOpenMonth ? `gutscheinery-vorlaeufig-${month}.pdf` : `gutscheinery-abrechnung-${month}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      setSettlementError(error instanceof Error ? error.message : 'Die Monatsabrechnung konnte nicht erstellt werden.');
    } finally {
      setDownloadingMonth(null);
    }
  };
  const verkaufteGutscheine = allGutscheine
    .filter(g => filter === 'alle' || (filter === 'eingeloest' ? g.eingeloest === true : g.eingeloest !== true))
    .filter(g => !normalizedSearchTerm || String(g.gutscheinCode || '').toLowerCase().includes(normalizedSearchTerm))
    .sort((a, b) => {
      const dateA = new Date(a.kaufdatum).getTime();
      const dateB = new Date(b.kaufdatum).getTime();
      return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    })
    .slice(0, 50);
  const headCellSx = {
    py: 1.5,
    fontSize: '0.72rem',
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: '#64748b',
    backgroundColor: '#f8fafc',
    borderBottom: '1px solid #e5e7eb',
  } as const;

  return (
    <PageContainer title="Einnahmen">
      {isReadonlyView && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Dev-Preview: Änderungen sind deaktiviert.
        </Alert>
      )}
      {redemptionActionError && (
        <Alert severity="error" onClose={() => setRedemptionActionError(null)} sx={{ mb: 2 }}>
          Einlösen fehlgeschlagen: {redemptionActionError}
        </Alert>
      )}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: { xs: 1.5, md: 2.5 }, mt: 1 }}>
        <StatCard label="Gesamtumsatz" value={euro.format(Number(data?.Einnahmen?.gesamtUmsatz ?? 0))} icon={<MonetizationOnIcon />} color="#2563eb" />
        <StatCard label="Gesamtverkäufe" value={data?.Einnahmen?.anzahlVerkäufe ?? 0} icon={<LocalActivityIcon />} color="#059669" />
      </Box>

      <Paper variant="outlined" sx={{ mt: 3, borderRadius: '16px', overflow: 'hidden', borderColor: '#e5e7eb', backgroundColor: '#fff' }}>
        <Box sx={{ p: { xs: 2, md: 2.5 }, backgroundColor: '#fff' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700, color: '#0f172a', fontSize: { xs: '1.1rem', md: '1.3rem' } }}>
                Verkaufsstatistik nach Monaten
              </Typography>
              <Typography sx={{ color: '#64748b', fontSize: '0.85rem', mt: 0.25 }}>
                Monatsabrechnungen mit Provision und Stripe-Gebühren als PDF
              </Typography>
            </Box>
            <Button
              onClick={downloadMonthlyStats}
              disabled={!monthlyStats.length || stripeFeesLoading || Boolean(stripeFeesError) || !fromMonth}
              startIcon={<DownloadIcon />}
              variant="outlined"
              size="small"
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '9px' }}
            >
              CSV herunterladen
            </Button>
          </Box>
        </Box>
        <Divider />
        <Box sx={{ p: { xs: 2, md: 3 }, display: 'grid', gap: 1.25 }}>
          {settlementError && <Alert severity="error">{settlementError}</Alert>}
          {monthlyStats.length === 0 && (
            <Typography sx={{ color: '#6b7280' }}>
              Noch keine Monatsdaten vorhanden.
            </Typography>
          )}

          {monthlyStats.slice(0, 8).map((item) => {
            const isOpenMonth = item.monat >= new Date().toISOString().slice(0, 7);

            return (
              <Box
                key={item.monat}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr auto', md: 'minmax(0, 1fr) minmax(100px, auto) auto' },
                  alignItems: 'center',
                  columnGap: { xs: 1.5, md: 3 },
                  rowGap: 1.25,
                  p: { xs: 1.5, md: 1.75 },
                  borderRadius: '12px',
                  border: '1px solid #e5e7eb',
                  backgroundColor: '#fff',
                  transition: 'border-color 0.15s ease, background-color 0.15s ease',
                  '&:hover': { borderColor: '#bfdbfe', backgroundColor: '#fafcff' },
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700, color: '#0f172a', textTransform: 'capitalize', fontSize: { xs: '0.95rem', md: '1rem' } }}>
                    {formatMonat(item.monat)}
                  </Typography>
                  <Typography sx={{ color: '#64748b', fontSize: '0.85rem' }}>
                    {item.anzahl} {item.anzahl === 1 ? 'Verkauf' : 'Verkäufe'}{isOpenMonth ? ' · laufender Monat' : ''}
                  </Typography>
                </Box>

                <Typography sx={{ fontWeight: 800, color: '#0f172a', fontSize: { xs: '1.05rem', md: '1.1rem' }, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                  {euro.format(item.umsatz)}
                </Typography>

                <Tooltip title={isOpenMonth ? 'Vorläufige Übersicht des laufenden Monats als PDF' : 'Monatsabrechnung als PDF herunterladen'}>
                  <Box component="span" sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, display: 'block' }}>
                    <Button
                      variant="contained"
                      disableElevation
                      fullWidth
                      startIcon={downloadingMonth === item.monat ? <CircularProgress size={18} color="inherit" /> : <DownloadIcon />}
                      disabled={stripeFeesLoading || Boolean(stripeFeesError) || downloadingMonth !== null}
                      onClick={() => void downloadMonthlySettlement(item.monat)}
                      sx={{
                        minWidth: { md: 200 },
                        minHeight: 42,
                        px: 2,
                        borderRadius: '10px',
                        fontWeight: 700,
                        textTransform: 'none',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {downloadingMonth === item.monat ? 'Erstelle Übersicht …' : 'Übersicht herunterladen'}
                    </Button>
                  </Box>
                </Tooltip>
              </Box>
            );
          })}
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ mt: 3, borderRadius: '16px', overflow: 'hidden', borderColor: '#e5e7eb', backgroundColor: '#fff' }}>
        <Box sx={{ p: { xs: 2, md: 2.5 }, backgroundColor: '#fff' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'stretch', lg: 'center' }, flexWrap: 'wrap', gap: { xs: 1.5, lg: 2 } }}>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#1a1a1a', fontSize: { xs: '1.15rem', md: '1.35rem' }, whiteSpace: 'nowrap' }}>
              Verkaufte Gutscheine ({verkaufteGutscheine.length})
            </Typography>

            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', flex: { xs: '1 1 100%', lg: '0 1 auto' }, justifyContent: { lg: 'flex-end' }, minWidth: 0 }}>
              <TextField
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
                placeholder="Code suchen"
                size="small"
                sx={{
                  width: { xs: '100%', sm: 220 },
                  '& .MuiOutlinedInput-root': { height: 42, backgroundColor: '#fff', borderRadius: '9px' },
                }}
                slotProps={{
                  htmlInput: { 'aria-label': 'Nach Gutscheincode suchen' },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start" sx={{ color: '#64748b' }}>
                        <SearchIcon />
                      </InputAdornment>
                    ),
                  },
                }}
                inputMode="search"
              />
              <ToggleButtonGroup
                value={filter}
                exclusive
                onChange={(_, newFilter) => newFilter && setFilter(newFilter)}
                sx={{
                  flex: { xs: '1 1 100%', sm: '1 1 auto' },
                  minWidth: 0,
                  p: 0.4,
                  gap: 0.35,
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  backgroundColor: '#fff',
                  '& .MuiToggleButton-root': {
                    px: { xs: 0.75, sm: 1.5 },
                    py: 0.8,
                    fontSize: { xs: '0.76rem', sm: '0.86rem' },
                    fontWeight: 600,
                    textTransform: 'none',
                    color: '#64748b',
                    border: '0 !important',
                    borderRadius: '7px !important',
                    flex: '1 1 auto',
                    whiteSpace: 'nowrap',
                    '&.Mui-selected': {
                      backgroundColor: '#1976d2',
                      color: '#fff',
                      '&:hover': { backgroundColor: '#1565c0' },
                    }
                  }
                }}
              >
                <ToggleButton value="alle">
                  <FilterListIcon sx={{ mr: { xs: 0.5, sm: 0.8 }, fontSize: '1.05rem' }} />
                  Alle ({allGutscheine.length})
                </ToggleButton>
                <ToggleButton value="offen">
                  <PendingIcon sx={{ mr: { xs: 0.5, sm: 0.8 }, fontSize: '1.05rem' }} />
                  Offen ({offenCount})
                </ToggleButton>
                <ToggleButton value="eingeloest">
                  <CheckCircleIcon sx={{ mr: { xs: 0.5, sm: 0.8 }, fontSize: '1.05rem' }} />
                  Eingelöst ({eingeloestCount})
                </ToggleButton>
              </ToggleButtonGroup>

              <ToggleButton
                value="sort"
                selected={false}
                onChange={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                sx={{
                  px: 1.4,
                  py: 0.8,
                  minHeight: 42,
                  fontSize: { xs: '0.78rem', sm: '0.86rem' },
                  fontWeight: 600,
                  textTransform: 'none',
                  borderRadius: '9px !important',
                  border: '1px solid #e2e8f0 !important',
                  backgroundColor: '#fff',
                  color: '#475569',
                  whiteSpace: 'nowrap',
                  '&:hover': { backgroundColor: '#f1f5f9' }
                }}
              >
                <SwapVertIcon sx={{ mr: 0.8, fontSize: '1.1rem' }} />
                {sortOrder === 'desc' ? 'Neueste' : 'Älteste'}
              </ToggleButton>
            </Box>
          </Box>
        </Box>

        <Divider />

        {verkaufteGutscheine.length ? (
          <>
            <Box sx={{ display: { xs: 'block', md: 'none' }, p: 1.5 }}>
              {verkaufteGutscheine.map((gutschein: any) => {
                const verkauftAmDate = new Date(gutschein.kaufdatum);
                const eingeloesetAmDate = gutschein.eingeloesetAm ? new Date(gutschein.eingeloesetAm) : null;

                return (
                  <Box
                    key={gutschein.id}
                    sx={{
                      p: 1.5,
                      mb: 1.25,
                      borderRadius: 2,
                      border: '1px solid #e5e7eb',
                      backgroundColor: gutschein.eingeloest ? '#f0f9ff' : '#fff',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
                      <Chip
                        icon={gutschein.eingeloest ? <CheckCircleIcon /> : <PendingIcon />}
                        label={gutschein.eingeloest ? 'Eingelöst' : isPartiallyRedeemed(gutschein) ? 'Teilweise' : 'Offen'}
                        color={gutschein.eingeloest ? 'success' : isPartiallyRedeemed(gutschein) ? 'info' : 'warning'}
                        variant={gutschein.eingeloest ? 'filled' : 'outlined'}
                        sx={{ fontWeight: 700 }}
                      />
                      <Typography sx={{ fontWeight: 800, color: '#047857' }}>{euro.format(Number(gutschein.betrag) || 0)}</Typography>
                    </Box>
                    {isPartiallyRedeemed(gutschein) && (
                      <Typography sx={{ color: '#0369a1', fontSize: '0.82rem', fontWeight: 600, mb: 1 }}>
                        Restguthaben: {euro.format(remainingCents(gutschein) / 100)}
                      </Typography>
                    )}

                    <Typography sx={{ fontSize: '0.78rem', color: '#6b7280', mb: 0.35 }}>Gutschein-Code</Typography>
                    {gutschein.dienstleistung && (
                      <Typography sx={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155', mb: 0.75 }}>
                        {gutschein.dienstleistung}
                      </Typography>
                    )}
                    <Typography
                      sx={{
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        fontSize: '1.15rem',
                        color: '#1f2937',
                        letterSpacing: '0.3px',
                        wordBreak: 'break-all',
                        mb: 1,
                      }}
                    >
                      {gutschein.gutscheinCode}
                    </Typography>

                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                      <Box>
                        <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Verkauft am</Typography>
                        <Typography sx={{ fontSize: '0.9rem', color: '#1f2937', fontWeight: 600 }}>
                          {verkauftAmDate.toLocaleDateString('de-DE')} {verkauftAmDate.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
                        </Typography>
                        {eingeloesetAmDate && (
                          <Typography sx={{ fontSize: '0.78rem', color: '#065f46', mt: 0.35 }}>
                            Eingelöst: {eingeloesetAmDate.toLocaleDateString('de-DE')}
                          </Typography>
                        )}
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        {!gutschein.dienstleistung && !gutschein.eingeloest && (
                          <Button size="small" variant="outlined" disabled={isReadonlyView} onClick={() => { setRedemptionGutschein(gutschein); setRedemptionAmount(''); setRedemptionError(null); }}>
                            Teil einlösen
                          </Button>
                        )}
                        <Checkbox
                          checked={gutschein.eingeloest || false}
                          onChange={() => toggleEinloesen(gutschein.id)}
                          disabled={isReadonlyView}
                          color="success"
                        />
                      </Box>
                    </Box>
                  </Box>
                );
              })}
            </Box>

            <TableContainer sx={{ overflowX: 'auto', display: { xs: 'none', md: 'block' } }}>
              <Table sx={{ minWidth: 650 }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={headCellSx}>Status</TableCell>
                    <TableCell sx={headCellSx}>Gutschein-Code</TableCell>
                    <TableCell sx={headCellSx}>Gutschein / Wert</TableCell>
                    <TableCell sx={headCellSx}>Verkauft am</TableCell>
                    <TableCell sx={headCellSx}>Eingelöst</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {verkaufteGutscheine.map((gutschein: any) => {
                    const verkauftAmDate = new Date(gutschein.kaufdatum);
                    const eingeloesetAmDate = gutschein.eingeloesetAm ? new Date(gutschein.eingeloesetAm) : null;

                    return (
                      <TableRow
                        key={gutschein.id}
                        hover
                        sx={{
                          backgroundColor: gutschein.eingeloest ? '#f6fbff' : '#fff',
                          '&:last-child td': { borderBottom: 0 },
                        }}
                      >
                        <TableCell sx={{ py: 1.25 }}>
                          <Chip
                            size="small"
                            icon={gutschein.eingeloest ? <CheckCircleIcon /> : <PendingIcon />}
                            label={gutschein.eingeloest ? 'Eingelöst' : isPartiallyRedeemed(gutschein) ? 'Teilweise' : 'Offen'}
                            color={gutschein.eingeloest ? 'success' : isPartiallyRedeemed(gutschein) ? 'info' : 'warning'}
                            variant={gutschein.eingeloest ? 'filled' : 'outlined'}
                            sx={{ fontWeight: 600 }}
                          />
                        </TableCell>
                        <TableCell sx={{ py: 1.25 }}>
                          <Box component="span" sx={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 600, fontSize: '0.92rem', color: '#0f172a', letterSpacing: '0.3px', backgroundColor: '#f1f5f9', px: 1, py: 0.4, borderRadius: '6px' }}>
                            {gutschein.gutscheinCode}
                          </Box>
                        </TableCell>
                        <TableCell sx={{ py: 1.25 }}>
                          {gutschein.dienstleistung ? (
                            <Box>
                              <Typography sx={{ fontWeight: 600, fontSize: '0.9rem', color: '#0f172a' }}>
                                {gutschein.dienstleistung}
                              </Typography>
                              <Typography sx={{ fontSize: '0.8rem', color: '#047857', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                                {euro.format(Number(gutschein.betrag) || 0)}
                              </Typography>
                            </Box>
                          ) : (
                            <Box>
                              <Typography sx={{ fontSize: '0.8rem', color: '#64748b' }}>Wertgutschein</Typography>
                              <Typography sx={{ fontWeight: 700, fontSize: '0.98rem', color: '#047857', fontVariantNumeric: 'tabular-nums' }}>
                                {euro.format(Number(gutschein.betrag) || 0)}
                              </Typography>
                              {isPartiallyRedeemed(gutschein) && (
                                <Typography sx={{ fontSize: '0.75rem', color: '#0369a1', fontWeight: 600 }}>
                                  Rest {euro.format(remainingCents(gutschein) / 100)}
                                </Typography>
                              )}
                            </Box>
                          )}
                        </TableCell>
                        <TableCell sx={{ py: 1.25 }}>
                          <Typography sx={{ fontSize: '0.92rem', fontWeight: 500, color: '#1f2937' }}>
                            {verkauftAmDate.toLocaleDateString('de-DE')}
                          </Typography>
                          <Typography sx={{ fontSize: '0.78rem', color: '#64748b' }}>
                            {verkauftAmDate.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ py: 0.75 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                            {!gutschein.dienstleistung && !gutschein.eingeloest && (
                              <Button size="small" variant="outlined" disabled={isReadonlyView} onClick={() => { setRedemptionGutschein(gutschein); setRedemptionAmount(''); setRedemptionError(null); }} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                                Teil einlösen
                              </Button>
                            )}
                            <Checkbox
                              checked={gutschein.eingeloest || false}
                              onChange={() => toggleEinloesen(gutschein.id)}
                              disabled={isReadonlyView}
                              color="success"
                            />
                            {eingeloesetAmDate && (
                              <Typography sx={{ fontSize: '0.8rem', color: '#065f46', fontWeight: 500 }}>
                                {eingeloesetAmDate.toLocaleDateString('de-DE')}
                              </Typography>
                            )}
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        ) : (
          <Box sx={{ p: { xs: 4, md: 6 }, textAlign: 'center' }}>
            <Box sx={{ width: 56, height: 56, mx: 'auto', mb: 2, borderRadius: '50%', backgroundColor: '#f1f5f9', color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {searchTerm.trim() ? <SearchIcon /> : <LocalActivityIcon />}
            </Box>
            <Typography variant="h6" sx={{ color: '#334155', fontSize: '1.05rem', fontWeight: 600, mb: 0.5 }}>
              {searchTerm.trim() ? 'Kein Gutschein mit diesem Code gefunden.' :
               filter === 'alle' ? 'Keine Verkäufe gefunden.' :
               filter === 'eingeloest' ? 'Keine eingelösten Gutscheine gefunden.' :
               'Keine offenen Gutscheine gefunden.'}
            </Typography>
            <Typography variant="body2" sx={{ color: '#9ca3af' }}>
              {searchTerm.trim() ? 'Prüfe den Code oder lösche die Suche.' :
               filter === 'alle' ? 'Verkaufe deinen ersten Gutschein!' : 'Wähle einen anderen Filter aus.'}
            </Typography>
          </Box>
        )}
      </Paper>

      <Dialog
        open={Boolean(redemptionGutschein)}
        onClose={() => { if (!savingRedemption) setRedemptionGutschein(null); }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Wertgutschein teilweise einlösen</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: '#64748b', mb: 1.5 }}>{redemptionGutschein?.gutscheinCode}</Typography>
          <Typography sx={{ mb: 2 }}>
            Noch verfügbar: <strong>{euro.format(remainingCents(redemptionGutschein) / 100)}</strong>
          </Typography>
          <TextField
            autoFocus
            fullWidth
            type="number"
            label="Einlösungsbetrag"
            value={redemptionAmount}
            onChange={event => setRedemptionAmount(event.target.value)}
            error={Boolean(redemptionError)}
            helperText={redemptionError || 'Der Betrag wird cent-genau vom Restguthaben abgezogen.'}
            disabled={savingRedemption}
            slotProps={{ htmlInput: { min: 0.01, max: remainingCents(redemptionGutschein) / 100, step: 0.01 } }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRedemptionGutschein(null)} disabled={savingRedemption} color="inherit">Abbrechen</Button>
          <Button onClick={() => void savePartialRedemption()} disabled={savingRedemption} variant="contained">
            {savingRedemption ? 'Speichert …' : 'Einlösung speichern'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageContainer>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ReactElement;
  color: string;
}

function StatCard({ label, value, icon, color }: StatCardProps) {
  return (
    <Paper
      variant="outlined"
      sx={{
        flex: { xs: '1 1 100%', sm: '1 1 260px' },
        minWidth: { xs: 0, sm: '260px' },
        display: 'flex',
        alignItems: 'center',
        p: { xs: 2, md: 2.5 },
        borderRadius: '16px',
        borderColor: '#e5e7eb',
        backgroundColor: '#fff',
        gap: { xs: 1.5, md: 2 },
      }}
    >
      <Box sx={{ backgroundColor: `${color}14`, borderRadius: '12px', width: { xs: 44, md: 52 }, height: { xs: 44, md: 52 }, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {React.isValidElement(icon)
          ? React.cloneElement(icon as React.ReactElement<any, any>, { sx: { fontSize: { xs: '1.4rem', md: '1.6rem' }, color } })
          : icon}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ color: '#64748b', fontSize: { xs: '0.82rem', md: '0.9rem' }, fontWeight: 500, mb: 0.25 }}>
          {label}
        </Typography>
        <Typography variant="h4" sx={{ fontWeight: 800, color: '#0f172a', fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>
          {value}
        </Typography>
      </Box>
    </Paper>
  );
}
