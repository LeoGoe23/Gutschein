'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import LocalActivityIcon from '@mui/icons-material/LocalActivity';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import PageContainer from '../_components/PageContainer';
import jsPDF from 'jspdf';

type Redemption = {
  amountCents: number;
  date: string;
};

type DemoVoucher = {
  id: string;
  code: string;
  amountCents: number;
  redeemedCents: number;
  soldAt: string;
  service?: string;
  redemptions: Redemption[];
};

type DemoMonth = {
  month: string;
  sales: number;
  revenueCents: number;
  stripeFeesCents: number;
  commissionCents: number;
};

const formatEuro = (cents: number) => new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
}).format(cents / 100);

const initialVouchers: DemoVoucher[] = [
  {
    id: 'demo-100',
    code: 'GS-DEMO-1001',
    amountCents: 10000,
    redeemedCents: 3000,
    soldAt: '2026-10-21T10:20:00.000Z',
    redemptions: [{ amountCents: 3000, date: '2026-10-22T14:10:00.000Z' }],
  },
  {
    id: 'demo-service-redeemed',
    code: 'GS-DEMO-1002',
    amountCents: 8900,
    redeemedCents: 8900,
    soldAt: '2026-09-16T11:35:00.000Z',
    service: 'Shiatsu 60 Minuten',
    redemptions: [{ amountCents: 8900, date: '2026-10-10T09:00:00.000Z' }],
  },
  {
    id: 'demo-50',
    code: 'GS-DEMO-1003',
    amountCents: 5000,
    redeemedCents: 0,
    soldAt: '2026-10-18T13:45:00.000Z',
    redemptions: [],
  },
  {
    id: 'demo-120',
    code: 'GS-DEMO-1004',
    amountCents: 12000,
    redeemedCents: 4500,
    soldAt: '2026-08-12T08:15:00.000Z',
    redemptions: [{ amountCents: 4500, date: '2026-10-02T16:30:00.000Z' }],
  },
  {
    id: 'demo-service-open',
    code: 'GS-DEMO-1005',
    amountCents: 6500,
    redeemedCents: 0,
    soldAt: '2026-07-29T15:05:00.000Z',
    service: 'Aroma-Massage 45 Minuten',
    redemptions: [],
  },
];
const DEMO_STORAGE_KEY = 'gutscheinery-demo-vouchers-v1';

const demoMonths: DemoMonth[] = [
  { month: '2026-10', sales: 2, revenueCents: 15000, stripeFeesCents: 225, commissionCents: 375 },
  { month: '2026-09', sales: 1, revenueCents: 8900, stripeFeesCents: 134, commissionCents: 223 },
  { month: '2026-08', sales: 1, revenueCents: 12000, stripeFeesCents: 180, commissionCents: 300 },
  { month: '2026-07', sales: 1, revenueCents: 6500, stripeFeesCents: 98, commissionCents: 163 },
];

function formatMonth(month: string) {
  const [year, number] = month.split('-');
  return new Date(Number(year), Number(number) - 1, 1).toLocaleDateString('de-DE', {
    month: 'long',
    year: 'numeric',
  });
}

function downloadDemoReport(month: DemoMonth) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 18;
  const right = pageWidth - margin;
  const [year, monthNumber] = month.month.split('-').map(Number);
  const periodStart = new Date(year, monthNumber - 1, 1).toLocaleDateString('de-DE');
  const periodEnd = new Date(year, monthNumber, 0).toLocaleDateString('de-DE');
  const reportDate = new Date(year, monthNumber, 1).toLocaleDateString('de-DE');
  const invoiceNumber = `DEMO-RE-${month.month}-0001`;
  const retainedCents = month.commissionCents + month.stripeFeesCents;
  const retainedRate = month.revenueCents > 0
    ? `${(retainedCents / month.revenueCents * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} %`
    : '0 %';

  pdf.setTextColor(190, 35, 35);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('DEMO · NICHT BUCHUNGSRELEVANT', pageWidth / 2, 13, { align: 'center' });

  pdf.setTextColor(23, 32, 51);
  pdf.setFontSize(14);
  pdf.text('Gutscheinery.de / DEMO', margin, 28);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(89, 101, 121);
  pdf.text('Demoallee 1 · 12345 Musterstadt', margin, 34);
  pdf.text('Steuernummer: DEMO-000-000-000', margin, 39);

  pdf.setFillColor(243, 246, 250);
  pdf.roundedRect(pageWidth - 82, 20, 64, 26, 2, 2, 'F');
  pdf.setTextColor(89, 101, 121);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7);
  pdf.text('RECHNUNGS-NR.', pageWidth - 78, 26);
  pdf.setTextColor(23, 32, 51);
  pdf.setFontSize(9);
  pdf.text(invoiceNumber, pageWidth - 78, 32);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(89, 101, 121);
  pdf.text(`Datum: ${reportDate}`, pageWidth - 78, 39);

  pdf.setTextColor(23, 32, 51);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(17);
  pdf.text('ABRECHNUNG & RECHNUNG', margin, 58);

  const metaY = 67;
  const metaW = (right - margin - 4) / 2;
  pdf.setFillColor(243, 246, 250);
  pdf.roundedRect(margin, metaY, metaW, 31, 2, 2, 'F');
  pdf.roundedRect(margin + metaW + 4, metaY, metaW, 31, 2, 2, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7);
  pdf.setTextColor(89, 101, 121);
  pdf.text('EMPFÄNGER', margin + 4, metaY + 6);
  pdf.text('ABRECHNUNGSZEITRAUM', margin + metaW + 8, metaY + 6);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(23, 32, 51);
  pdf.text('Beispielbetrieb Musterstadt', margin + 4, metaY + 13);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(89, 101, 121);
  pdf.text('Beispielstraße 2 · 54321 Beispielstadt', margin + 4, metaY + 19);
  pdf.text(`${periodStart} – ${periodEnd}`, margin + metaW + 8, metaY + 15);

  let y = 108;
  const drawRow = (label: string, value: string, options: { bold?: boolean; fill?: number[]; fontSize?: number } = {}) => {
    const rowHeight = 8;
    if (options.fill) {
      pdf.setFillColor(options.fill[0], options.fill[1], options.fill[2]);
      pdf.rect(margin, y, right - margin, rowHeight, 'F');
    }
    pdf.setFont('helvetica', options.bold ? 'bold' : 'normal');
    pdf.setFontSize(options.fontSize || 9);
    pdf.setTextColor(23, 32, 51);
    pdf.text(label, margin + 3, y + 5.2);
    pdf.text(value, right - 3, y + 5.2, { align: 'right' });
    pdf.setDrawColor(221, 226, 234);
    pdf.line(margin, y + rowHeight, right, y + rowHeight);
    y += rowHeight;
  };
  const drawSection = (title: string, subtitle?: string) => {
    y += 8;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(29, 95, 145);
    pdf.text(title.toUpperCase(), margin, y);
    y += 5;
    if (subtitle) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(89, 101, 121);
      const lines = pdf.splitTextToSize(subtitle, right - margin);
      pdf.text(lines, margin, y);
      y += lines.length * 3.5 + 1;
    }
  };

  pdf.setFillColor(234, 242, 248);
  pdf.roundedRect(margin, y, right - margin, 13, 2, 2, 'F');
  drawRow('GUTSCHEINUMSATZ IM ZEITRAUM', formatEuro(month.revenueCents), { bold: true, fill: [234, 242, 248], fontSize: 10 });
  y += 3;

  drawSection('1. Rechnung: Gutscheinery Software- & Vermittlungsprovision');
  drawRow('Plattformprovision Gutscheinery', formatEuro(month.commissionCents));
  drawRow('Rechnungsbetrag Gutscheinery', formatEuro(month.commissionCents), { bold: true, fill: [243, 246, 250] });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(89, 101, 121);
  pdf.text('Demo-Mustertext: Umsatzsteuerbehandlung im Echtbetrieb steuerlich prüfen.', margin, y + 4);
  y += 8;

  drawSection('2. Information: Zahlungsabwicklungsgebühren (Stripe)', 'Beispielwerte. Die offizielle Tax Invoice zu Stripe-Gebühren kommt von Stripe.');
  drawRow('Transaktionsgebühren Stripe', formatEuro(month.stripeFeesCents));
  y += 3;

  drawSection('Gesamtabrechnung der einbehaltenen Beträge');
  drawRow('Gutscheinery-Provision', formatEuro(month.commissionCents));
  drawRow('Stripe-Gebühren', formatEuro(month.stripeFeesCents), { fill: [248, 250, 252] });
  drawRow(`GESAMT EINBEHALTENE GEBÜHREN (${retainedRate})`, formatEuro(retainedCents), { bold: true, fill: [234, 242, 248] });
  drawRow('Rechnerischer Rest nach Gebühren', formatEuro(month.revenueCents - retainedCents), { bold: true, fill: [243, 246, 250] });

  y += 8;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(89, 101, 121);
  pdf.text(pdf.splitTextToSize('Alle Händler-, Kunden-, Rechnungs- und Zahlungsdaten in diesem Dokument sind frei erfunden. Keine echte Rechnung und nicht buchungsrelevant.', right - margin), margin, y);

  pdf.setTextColor(230, 235, 240);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(38);
  pdf.text('DEMO', pageWidth / 2, pageHeight - 16, { align: 'center' });
  pdf.save(`DEMO-Monatsuebersicht-${month.month}.pdf`);
}

export default function DemoDashboardPage() {
  const [vouchers, setVouchers] = useState(initialVouchers);
  const [vouchersLoaded, setVouchersLoaded] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState<DemoVoucher | null>(null);
  const [redemptionAmount, setRedemptionAmount] = useState('');
  const [redemptionError, setRedemptionError] = useState('');

  useEffect(() => {
    try {
      const savedVouchers = sessionStorage.getItem(DEMO_STORAGE_KEY);
      if (savedVouchers) {
        const parsed = JSON.parse(savedVouchers);
        if (Array.isArray(parsed)) setVouchers(parsed);
      }
    } catch (error) {
      console.error('Demo-Zustand konnte nicht geladen werden:', error);
    } finally {
      setVouchersLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!vouchersLoaded) return;
    try {
      sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(vouchers));
    } catch (error) {
      console.error('Demo-Zustand konnte nicht gespeichert werden:', error);
    }
  }, [vouchers, vouchersLoaded]);

  const totalSalesCents = useMemo(() => vouchers.reduce((total, voucher) => total + voucher.amountCents, 0), [vouchers]);
  const remainingCents = (voucher: DemoVoucher) => Math.max(0, voucher.amountCents - voucher.redeemedCents);

  const redeemPart = () => {
    if (!selectedVoucher) return;
    const requestedCents = Math.round(Number(redemptionAmount) * 100);
    const availableCents = remainingCents(selectedVoucher);
    if (!Number.isFinite(requestedCents) || requestedCents <= 0) {
      setRedemptionError('Bitte gib einen gültigen Betrag ein.');
      return;
    }
    if (requestedCents > availableCents) {
      setRedemptionError(`Es sind nur noch ${formatEuro(availableCents)} verfügbar.`);
      return;
    }

    const redemption = { amountCents: requestedCents, date: new Date().toISOString() };
    setVouchers(current => current.map(voucher => voucher.id === selectedVoucher.id
      ? { ...voucher, redeemedCents: voucher.redeemedCents + requestedCents, redemptions: [...voucher.redemptions, redemption] }
      : voucher));
    setSelectedVoucher(null);
    setRedemptionAmount('');
    setRedemptionError('');
  };

  const redeemAll = (voucher: DemoVoucher) => {
    const amountCents = remainingCents(voucher);
    if (amountCents <= 0) return;
    setVouchers(current => current.map(item => item.id === voucher.id
      ? { ...item, redeemedCents: item.amountCents, redemptions: [...item.redemptions, { amountCents, date: new Date().toISOString() }] }
      : item));
  };

  const undoLastRedemption = (voucher: DemoVoucher) => {
    const lastRedemption = voucher.redemptions.at(-1);
    if (!lastRedemption) return;
    setVouchers(current => current.map(item => item.id === voucher.id
      ? {
        ...item,
        redeemedCents: Math.max(0, item.redeemedCents - lastRedemption.amountCents),
        redemptions: item.redemptions.slice(0, -1),
      }
      : item));
  };

  return (
    <PageContainer title="Dashboard-Demo">
      <Alert severity="warning" icon={<LocalActivityIcon />} sx={{ mb: 2, borderRadius: '10px' }}>
        <strong>DEMO-ANSICHT</strong> · Nur zum Ausprobieren. Änderungen werden nicht dauerhaft gespeichert.
      </Alert>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5, mb: 3 }}>
        <DemoMetric label="Gutscheinumsatz" value={formatEuro(totalSalesCents)} icon={<MonetizationOnIcon />} />
        <DemoMetric label="Beispielgutscheine" value={vouchers.length} icon={<LocalActivityIcon />} />
        <DemoMetric label="Noch offen" value={vouchers.filter(voucher => remainingCents(voucher) > 0).length} icon={<LocalActivityIcon />} />
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: '14px', overflow: 'hidden', borderColor: '#e2e8f0', mb: 3 }}>
        <Box sx={{ p: { xs: 2, md: 2.5 }, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700, color: '#0f172a' }}>Monatsübersichten</Typography>
            <Typography sx={{ color: '#64748b', fontSize: '0.88rem' }}>Beispiel-PDFs mit Umsatz, Gebühren und rechnerischem Rest</Typography>
          </Box>
          <Chip label="DEMO · NICHT BUCHUNGSRELEVANT" color="warning" variant="outlined" size="small" />
        </Box>
        <Divider />
        <Box sx={{ p: { xs: 1.5, md: 2 }, display: 'grid', gap: 1 }}>
          {demoMonths.map(month => (
            <Box key={month.month} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap', px: 1.5, py: 1.25, border: '1px solid #e5e7eb', borderRadius: '10px', backgroundColor: '#fff' }}>
              <Box>
                <Typography sx={{ fontWeight: 700, color: '#0f172a', textTransform: 'capitalize' }}>{formatMonth(month.month)}</Typography>
                <Typography sx={{ fontSize: '0.82rem', color: '#64748b' }}>{month.sales} Verkäufe · DEMO</Typography>
              </Box>
              <Typography sx={{ fontWeight: 800, color: '#1d4ed8', fontVariantNumeric: 'tabular-nums', mr: 'auto' }}>{formatEuro(month.revenueCents)}</Typography>
              <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => downloadDemoReport(month)} sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '9px' }}>
                Demo-Übersicht laden
              </Button>
            </Box>
          ))}
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ borderRadius: '14px', overflow: 'hidden', borderColor: '#e2e8f0' }}>
        <Box sx={{ p: { xs: 2, md: 2.5 } }}>
          <Typography variant="h6" sx={{ fontWeight: 700, color: '#0f172a' }}>Beispielgutscheine ({vouchers.length})</Typography>
          <Typography sx={{ color: '#64748b', fontSize: '0.88rem', mt: 0.25 }}>Wertgutscheine können teilweise eingelöst werden; Dienstleistungen werden vollständig eingelöst.</Typography>
        </Box>
        <Divider />
        <Box sx={{ p: { xs: 1.5, md: 2 }, display: 'grid', gap: 1 }}>
          {vouchers.map(voucher => {
            const remaining = remainingCents(voucher);
            const isRedeemed = remaining === 0;
            const isPartial = remaining > 0 && remaining < voucher.amountCents;
            return (
              <Box key={voucher.id} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr auto', md: 'minmax(180px, 1fr) minmax(200px, 1.4fr) auto' }, alignItems: 'center', gap: 1.5, p: 1.5, border: '1px solid #e5e7eb', borderRadius: '10px', backgroundColor: '#fff' }}>
                <Box sx={{ minWidth: 0 }}>
                  <Chip size="small" label={isRedeemed ? 'Eingelöst' : isPartial ? 'Teilweise' : 'Offen'} color={isRedeemed ? 'success' : isPartial ? 'info' : 'warning'} variant={isRedeemed ? 'filled' : 'outlined'} sx={{ mb: 0.75, fontWeight: 600 }} />
                  <Typography sx={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 700, fontSize: '0.88rem', color: '#0f172a', overflowWrap: 'anywhere' }}>{voucher.code}</Typography>
                  <Typography sx={{ fontSize: '0.8rem', color: '#64748b' }}>{new Date(voucher.soldAt).toLocaleDateString('de-DE')}</Typography>
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  {voucher.service && <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.9rem' }}>{voucher.service}</Typography>}
                  <Typography sx={{ fontSize: '0.85rem', color: '#64748b' }}>Ursprungswert: {formatEuro(voucher.amountCents)}</Typography>
                  <Typography sx={{ fontSize: '0.85rem', color: isPartial ? '#0369a1' : '#64748b', fontWeight: isPartial ? 700 : 400 }}>Restguthaben: {formatEuro(remaining)}</Typography>
                  {voucher.redemptions.length > 0 && <Typography sx={{ fontSize: '0.75rem', color: '#64748b' }}>Einlösungen: {voucher.redemptions.length}</Typography>}
                </Box>
                <Stack direction={{ xs: 'column', sm: 'row', md: 'column' }} spacing={0.75} sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, alignItems: 'stretch' }}>
                  {voucher.redemptions.length > 0 && (
                    <Button size="small" variant="text" color="inherit" onClick={() => undoLastRedemption(voucher)} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                      Letzte Einlösung rückgängig
                    </Button>
                  )}
                  {!isRedeemed && !voucher.service && (
                    <Button size="small" variant="outlined" onClick={() => { setSelectedVoucher(voucher); setRedemptionAmount(''); setRedemptionError(''); }} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                      Teil einlösen
                    </Button>
                  )}
                  {!isRedeemed && (
                    <Button size="small" variant="contained" onClick={() => redeemAll(voucher)} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                      Voll einlösen
                    </Button>
                  )}
                </Stack>
              </Box>
            );
          })}
        </Box>
      </Paper>

      <Dialog open={Boolean(selectedVoucher)} onClose={() => setSelectedVoucher(null)} fullWidth maxWidth="xs">
        <DialogTitle>Demo-Teileinlösung</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: '#64748b', mb: 1.5 }}>{selectedVoucher?.code}</Typography>
          <Typography sx={{ mb: 2 }}>Verfügbar: <strong>{formatEuro(selectedVoucher ? remainingCents(selectedVoucher) : 0)}</strong></Typography>
          <TextField
            autoFocus
            fullWidth
            type="number"
            label="Einlösungsbetrag"
            value={redemptionAmount}
            onChange={event => setRedemptionAmount(event.target.value)}
            error={Boolean(redemptionError)}
            helperText={redemptionError || 'Wird nur in dieser Demo angepasst.'}
            slotProps={{ htmlInput: { min: 0.01, max: selectedVoucher ? remainingCents(selectedVoucher) / 100 : 0, step: 0.01 } }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setSelectedVoucher(null)} color="inherit">Abbrechen</Button>
          <Button onClick={redeemPart} variant="contained">Einlösung zeigen</Button>
        </DialogActions>
      </Dialog>
    </PageContainer>
  );
}

function DemoMetric({ label, value, icon }: { label: string; value: string | number; icon: React.ReactElement }) {
  return (
    <Paper variant="outlined" sx={{ width: '100%', minWidth: 0, p: 2, display: 'flex', alignItems: 'center', gap: 1.5, borderRadius: '10px', borderColor: '#e2e8f0' }}>
      <Box sx={{ width: 42, height: 42, borderRadius: '10px', display: 'grid', placeItems: 'center', color: '#2563eb', backgroundColor: '#eff6ff' }}>{icon}</Box>
      <Box>
        <Typography sx={{ fontSize: '0.8rem', color: '#64748b' }}>{label}</Typography>
        <Typography sx={{ fontWeight: 800, fontSize: '1.35rem', color: '#0f172a' }}>{value}</Typography>
      </Box>
    </Paper>
  );
}
