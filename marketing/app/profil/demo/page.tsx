'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  InputAdornment,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import DownloadIcon from '@mui/icons-material/Download';
import FilterListIcon from '@mui/icons-material/FilterList';
import LocalActivityIcon from '@mui/icons-material/LocalActivity';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import PendingIcon from '@mui/icons-material/Pending';
import SearchIcon from '@mui/icons-material/Search';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import PageContainer from '../_components/PageContainer';
import useProfileViewContext from '../_lib/useProfileViewContext';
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
const dashboardEuro = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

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
  const point = 25.4 / 72;
  const pageWidth = pdf.internal.pageSize.getWidth() / point;
  const left = 48;
  const width = pageWidth - left * 2;
  const right = left + width;
  const colors = {
    ink: '#172033',
    muted: '#596579',
    line: '#d8dee8',
    soft: '#f3f6fa',
    accent: '#1d5f91',
    white: '#ffffff',
    total: '#eaf2f8',
  };
  const [year, monthNumber] = month.month.split('-').map(Number);
  const periodStart = new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString('de-DE', { timeZone: 'UTC' });
  const periodEnd = new Date(Date.UTC(year, monthNumber, 0)).toLocaleDateString('de-DE', { timeZone: 'UTC' });
  const issuedAt = new Date(Date.UTC(year, monthNumber, 1)).toLocaleDateString('de-DE', { timeZone: 'UTC' });
  const invoiceNumber = `DEMO-RE-${month.month}-0001`;
  const money = formatEuro;
  const color = (hex: string) => {
    const rgb = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
    pdf.setTextColor(rgb[0], rgb[1], rgb[2]);
  };
  const fill = (hex: string) => {
    const rgb = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
    pdf.setFillColor(rgb[0], rgb[1], rgb[2]);
  };
  const drawText = (
    text: string | string[],
    x: number,
    y: number,
    options: { fontSize?: number; bold?: boolean; color?: string; align?: 'left' | 'right' | 'center'; width?: number } = {},
  ) => {
    const fontSize = options.fontSize || 10;
    pdf.setFont('helvetica', options.bold ? 'bold' : 'normal');
    pdf.setFontSize(fontSize);
    color(options.color || colors.ink);
    pdf.text(text, x * point, (y + fontSize) * point, {
      align: options.align,
      maxWidth: options.width ? options.width * point : undefined,
    });
  };
  const drawSectionTitle = (y: number, title: string, subtitle?: string) => {
    drawText(title.toUpperCase(), left, y, { fontSize: 10, bold: true, color: colors.accent, width });
    let nextY = y + 17;
    if (subtitle) {
      const lines = pdf.splitTextToSize(subtitle, width * point);
      drawText(lines, left, nextY, { fontSize: 8.5, color: colors.muted, width });
      nextY += lines.length * 10 + 5;
    }
    return nextY + 4;
  };
  const drawTableRow = (
    y: number,
    label: string,
    value: string,
    options: { fontSize?: number; bold?: boolean; color?: string; fill?: string; minHeight?: number; rule?: boolean } = {},
  ) => {
    const fontSize = options.fontSize || 10;
    const innerLeft = left + 12;
    const leftWidth = width * 0.69 - 18;
    const valueWidth = width - leftWidth - 36;
    const labelLines = pdf.splitTextToSize(label, leftWidth * point);
    const valueLines = pdf.splitTextToSize(value, valueWidth * point);
    const rowHeight = Math.max(options.minHeight || 28, Math.max(labelLines.length, valueLines.length) * fontSize * 1.2 + 14);
    if (options.fill) {
      fill(options.fill);
      pdf.rect(left * point, y * point, width * point, rowHeight * point, 'F');
    }
    drawText(labelLines, innerLeft, y + 7, { fontSize, bold: options.bold, color: options.color, width: leftWidth });
    drawText(valueLines, right - 12 - valueWidth, y + 7, { fontSize, bold: options.bold, color: options.color, align: 'right', width: valueWidth });
    if (options.rule !== false) {
      pdf.setDrawColor(216, 222, 232);
      pdf.setLineWidth(0.45 * point);
      pdf.line(left * point, (y + rowHeight) * point, right * point, (y + rowHeight) * point);
    }
    return y + rowHeight;
  };

  const headerRightX = left + width * 0.62;
  const headerRightWidth = width * 0.38;
  drawText('GutscheinFabrik GbR', left, 48, { fontSize: 13, bold: true, width: width * 0.59 });
  drawText('Stünzbach 4a · 84172 Buch am Erlbach', left, 68, { fontSize: 8.5, color: colors.muted, width: width * 0.59 });
  drawText('Geschäftliche Steuernummer: 244 / 152 / 50130', left, 81, { fontSize: 8.5, color: colors.muted, width: width * 0.59 });

  fill(colors.soft);
  pdf.roundedRect(headerRightX * point, 44 * point, headerRightWidth * point, 62 * point, 5 * point, 5 * point, 'F');
  drawText('RECHNUNGS-NR.', headerRightX + 11, 53, { fontSize: 8, bold: true, color: colors.muted, width: headerRightWidth - 22 });
  drawText(invoiceNumber, headerRightX + 11, 65, { fontSize: 11, bold: true, width: headerRightWidth - 22 });
  drawText(`Ausgestellt am ${issuedAt}`, headerRightX + 11, 84, { fontSize: 8.5, color: colors.muted, width: headerRightWidth - 22 });
  drawText('Abrechnung & Rechnung', left, 126, { fontSize: 19, bold: true, width });

  const metadataY = 158;
  const metadataGap = 12;
  const metadataLeftWidth = width * 0.59;
  const metadataRightX = left + metadataLeftWidth + metadataGap;
  const metadataRightWidth = width - metadataLeftWidth - metadataGap;
  const metadataHeight = 82;
  fill(colors.soft);
  pdf.roundedRect(left * point, metadataY * point, metadataLeftWidth * point, metadataHeight * point, 5 * point, 5 * point, 'F');
  pdf.roundedRect(metadataRightX * point, metadataY * point, metadataRightWidth * point, metadataHeight * point, 5 * point, 5 * point, 'F');
  drawText('EMPFÄNGER', left + 12, metadataY + 10, { fontSize: 8, bold: true, color: colors.muted, width: metadataLeftWidth - 24 });
  drawText('Beispielbetrieb Musterstadt', left + 12, metadataY + 24, { fontSize: 10, bold: true, width: metadataLeftWidth - 24 });
  drawText('Beispielstraße 2\n54321 Beispielstadt\nDE', left + 12, metadataY + 39, { fontSize: 8.5, color: colors.muted, width: metadataLeftWidth - 24 });
  drawText('ABRECHNUNGSZEITRAUM', metadataRightX + 12, metadataY + 10, { fontSize: 8, bold: true, color: colors.muted, width: metadataRightWidth - 24 });
  drawText(`${periodStart} – ${periodEnd}`, metadataRightX + 12, metadataY + 30, { fontSize: 10, bold: true, width: metadataRightWidth - 24 });

  let y = metadataY + metadataHeight + 16;
  fill(colors.total);
  pdf.roundedRect(left * point, y * point, width * point, 43 * point, 5 * point, 5 * point, 'F');
  drawText('Gutscheinumsatz im Zeitraum', left + 12, y + 14, { fontSize: 10, bold: true, width: width * 0.65 });
  drawText(money(month.revenueCents), right - 126, y + 12, { fontSize: 13, bold: true, color: colors.accent, align: 'right', width: 114 });
  y += 58;

  y = drawSectionTitle(y, '1. Rechnung: Gutscheinery Software- & Vermittlungsprovision');
  y = drawTableRow(y, 'Plattformprovision Gutscheinery', money(month.commissionCents), { fill: colors.white });
  y = drawTableRow(y, 'Rechnungsbetrag Gutscheinery', money(month.commissionCents), { bold: true, fill: colors.total, minHeight: 32 });
  drawText('Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.', left, y + 3, { fontSize: 8.5, color: colors.muted, width });
  y += 20;

  y = drawSectionTitle(y, '2. Information: Zahlungsabwicklungsgebühren (Stripe)');
  y = drawTableRow(y, 'Transaktionsgebühren Stripe', money(month.stripeFeesCents), { fill: colors.white });
  y += 3;
  const stripeNote = 'Die offizielle Tax Invoice zu den Stripe-Gebühren finden Sie in Ihrem Stripe-Dashboard.';
  const stripeNoteLines = pdf.splitTextToSize(stripeNote, width * point);
  drawText(stripeNoteLines, left, y, { fontSize: 8.5, color: colors.muted, width });
  y += stripeNoteLines.length * 10 + 13;

  y = drawSectionTitle(y, 'Gesamtabrechnung der einbehaltenen Beträge');
  y = drawTableRow(y, 'Gutscheinery-Provision (netto)', money(month.commissionCents), { fill: colors.white });
  y = drawTableRow(y, 'Stripe-Gebühren', money(month.stripeFeesCents), { fill: colors.soft });
  const retainedCents = month.commissionCents + month.stripeFeesCents;
  const retainedRate = month.revenueCents > 0
    ? ` (${new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(retainedCents / month.revenueCents * 100)} %)`
    : '';
  y = drawTableRow(y, `Gesamt einbehaltene Gebühren${retainedRate}`, money(retainedCents), { bold: true, fill: colors.total, minHeight: 32 });
  y = drawTableRow(y, 'Rechnerischer Rest nach Gebühren', money(month.revenueCents - retainedCents), { bold: true, fill: colors.soft, minHeight: 32, rule: false });

  y += 16;
  const closingNote = 'Provision und Stripe-Gebühren wurden mit den Gutscheinverkäufen im Abrechnungszeitraum verrechnet. Eine separate Überweisung ist nicht erforderlich.';
  const closingLines = pdf.splitTextToSize(closingNote, width * point);
  drawText(closingLines, left, y, { fontSize: 8.5, color: colors.muted, width });
  drawText('DEMO · KEINE ECHTEN KUNDENDATEN · NICHT BUCHUNGSRELEVANT', left, 770, { fontSize: 7, bold: true, color: '#8a929f', align: 'center', width });
  pdf.save(`gutscheinery-abrechnung-${month.month}.pdf`);
}

function downloadDemoCsv(months: DemoMonth[]) {
  const rows = [
    ['Monat', 'Verkäufe', 'Umsatz (EUR)', 'Stripe-Gebühren (EUR)', 'Provision brutto (EUR)', 'Provisionsrückerstattung (EUR)', 'Provision netto (EUR)', 'Umsatz nach Stripe-Gebühren und Provision (EUR)'],
    ...months.map(month => {
      const stripeFees = month.stripeFeesCents / 100;
      const commission = month.commissionCents / 100;
      return [
        month.month,
        String(month.sales),
        (month.revenueCents / 100).toFixed(2).replace('.', ','),
        stripeFees.toFixed(2).replace('.', ','),
        commission.toFixed(2).replace('.', ','),
        '0,00',
        commission.toFixed(2).replace('.', ','),
        (month.revenueCents / 100 - stripeFees - commission).toFixed(2).replace('.', ','),
      ];
    }),
  ];
  const csv = `\uFEFF${rows.map(row => row.map(value => `"${value.replace(/"/g, '""')}"`).join(';')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `stripe-abrechnung-${months[months.length - 1]?.month || 'demo'}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function DemoDashboardPage() {
  const { isReadonlyView } = useProfileViewContext();
  const [vouchers, setVouchers] = useState(initialVouchers);
  const [vouchersLoaded, setVouchersLoaded] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState<DemoVoucher | null>(null);
  const [redemptionAmount, setRedemptionAmount] = useState('');
  const [redemptionError, setRedemptionError] = useState('');
  const [voucherFilter, setVoucherFilter] = useState<'alle' | 'offen' | 'eingeloest'>('alle');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [searchTerm, setSearchTerm] = useState('');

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
  const currentMonth = new Date().toISOString().slice(0, 7);
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const openVoucherCount = vouchers.filter(voucher => remainingCents(voucher) > 0).length;
  const redeemedVoucherCount = vouchers.length - openVoucherCount;
  const filteredVouchers = vouchers
    .filter(voucher => voucherFilter === 'alle' || (voucherFilter === 'offen' ? remainingCents(voucher) > 0 : remainingCents(voucher) === 0))
    .filter(voucher => !normalizedSearchTerm || voucher.code.toLowerCase().includes(normalizedSearchTerm))
    .sort((first, second) => {
      const dateDifference = new Date(first.soldAt).getTime() - new Date(second.soldAt).getTime();
      return sortOrder === 'desc' ? -dateDifference : dateDifference;
    });

  const redeemPart = () => {
    if (!selectedVoucher) return;
    const requestedCents = Math.round(Number(redemptionAmount) * 100);
    const availableCents = remainingCents(selectedVoucher);
    if (!Number.isFinite(requestedCents) || requestedCents <= 0) {
      setRedemptionError('Bitte gib einen gültigen Betrag ein.');
      return;
    }
    if (requestedCents > availableCents) {
      setRedemptionError(`Es sind nur noch ${dashboardEuro.format(availableCents / 100)} verfügbar.`);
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
    <PageContainer title="Einnahmen">
      <Alert severity="warning" sx={{ mb: 2 }}>
        <strong>DEMO</strong> · Keine echten Kundendaten. Alle angezeigten Werte sind fest hinterlegte Beispieldaten.
        {isReadonlyView && ' Dev-Preview: Änderungen sind deaktiviert.'}
      </Alert>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: { xs: 1.5, md: 2.5 }, mt: 1 }}>
        <DemoMetric label="Gesamtumsatz" value={dashboardEuro.format(totalSalesCents / 100)} icon={<MonetizationOnIcon />} color="#2563eb" />
        <DemoMetric label="Gesamtverkäufe" value={vouchers.length} icon={<LocalActivityIcon />} color="#059669" />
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
              onClick={() => downloadDemoCsv(demoMonths)}
              disabled={!demoMonths.length}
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
          {demoMonths.map(month => {
            const isOpenMonth = month.month >= currentMonth;
            return <Box key={month.month} sx={{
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
            }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, color: '#0f172a', textTransform: 'capitalize', fontSize: { xs: '0.95rem', md: '1rem' } }}>
                  {formatMonth(month.month)}
                </Typography>
                <Typography sx={{ color: '#64748b', fontSize: '0.85rem' }}>
                  {month.sales} {month.sales === 1 ? 'Verkauf' : 'Verkäufe'}{isOpenMonth ? ' · laufender Monat' : ''}
                </Typography>
              </Box>
              <Typography sx={{ fontWeight: 800, color: '#0f172a', fontSize: { xs: '1.05rem', md: '1.1rem' }, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {dashboardEuro.format(month.revenueCents / 100)}
              </Typography>
              <Tooltip title={isOpenMonth ? 'Nach Monatsende verfügbar' : 'Monatsabrechnung als PDF herunterladen'}>
                <Box component="span" sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, display: 'block' }}>
                  <Button
                    variant="contained"
                    disableElevation
                    fullWidth
                    disabled={isOpenMonth}
                    startIcon={<DownloadIcon />}
                    onClick={() => downloadDemoReport(month)}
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
                    Übersicht herunterladen
                  </Button>
                </Box>
              </Tooltip>
            </Box>
          })}
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ mt: 3, borderRadius: '16px', overflow: 'hidden', borderColor: '#e5e7eb', backgroundColor: '#fff' }}>
        <Box sx={{ p: { xs: 2, md: 2.5 }, backgroundColor: '#fff' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'stretch', lg: 'center' }, flexWrap: 'wrap', gap: { xs: 1.5, lg: 2 } }}>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#1a1a1a', fontSize: { xs: '1.15rem', md: '1.35rem' }, whiteSpace: 'nowrap' }}>
              Verkaufte Gutscheine ({filteredVouchers.length})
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
                value={voucherFilter}
                exclusive
                onChange={(_, newFilter: 'alle' | 'offen' | 'eingeloest' | null) => newFilter && setVoucherFilter(newFilter)}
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
                    },
                  },
                }}
              >
                <ToggleButton value="alle"><FilterListIcon sx={{ mr: { xs: 0.5, sm: 0.8 }, fontSize: '1.05rem' }} />Alle ({vouchers.length})</ToggleButton>
                <ToggleButton value="offen"><PendingIcon sx={{ mr: { xs: 0.5, sm: 0.8 }, fontSize: '1.05rem' }} />Offen ({openVoucherCount})</ToggleButton>
                <ToggleButton value="eingeloest"><CheckCircleIcon sx={{ mr: { xs: 0.5, sm: 0.8 }, fontSize: '1.05rem' }} />Eingelöst ({redeemedVoucherCount})</ToggleButton>
              </ToggleButtonGroup>

              <ToggleButton
                value="sort"
                selected={false}
                onChange={() => setSortOrder(previous => previous === 'desc' ? 'asc' : 'desc')}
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
                  '&:hover': { backgroundColor: '#f1f5f9' },
                }}
              >
                <SwapVertIcon sx={{ mr: 0.8, fontSize: '1.1rem' }} />
                {sortOrder === 'desc' ? 'Neueste' : 'Älteste'}
              </ToggleButton>
            </Box>
          </Box>
        </Box>

        <Divider />

        {filteredVouchers.length ? (
          <>
            <Box sx={{ display: { xs: 'block', md: 'none' }, p: 1.5 }}>
              {filteredVouchers.map(voucher => {
                const remaining = remainingCents(voucher);
                const isRedeemed = remaining === 0;
                const isPartial = remaining > 0 && remaining < voucher.amountCents;
                const soldAt = new Date(voucher.soldAt);
                return (
                  <Box key={voucher.id} sx={{ p: 1.5, mb: 1.25, borderRadius: 2, border: '1px solid #e5e7eb', backgroundColor: isRedeemed ? '#f0f9ff' : '#fff' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
                      <Chip
                        icon={isRedeemed ? <CheckCircleIcon /> : <PendingIcon />}
                        label={isRedeemed ? 'Eingelöst' : isPartial ? 'Teilweise' : 'Offen'}
                        color={isRedeemed ? 'success' : isPartial ? 'info' : 'warning'}
                        variant={isRedeemed ? 'filled' : 'outlined'}
                        sx={{ fontWeight: 700 }}
                      />
                      <Typography sx={{ fontWeight: 800, color: '#047857' }}>{dashboardEuro.format(voucher.amountCents / 100)}</Typography>
                    </Box>
                    {isPartial && <Typography sx={{ color: '#0369a1', fontSize: '0.82rem', fontWeight: 600, mb: 1 }}>Restguthaben: {dashboardEuro.format(remaining / 100)}</Typography>}
                    <Typography sx={{ fontSize: '0.78rem', color: '#6b7280', mb: 0.35 }}>Gutschein-Code</Typography>
                    {voucher.service && <Typography sx={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155', mb: 0.75 }}>{voucher.service}</Typography>}
                    <Typography sx={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '1.15rem', color: '#1f2937', letterSpacing: '0.3px', wordBreak: 'break-all', mb: 1 }}>{voucher.code}</Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                      <Box>
                        <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Verkauft am</Typography>
                        <Typography sx={{ fontSize: '0.9rem', color: '#1f2937', fontWeight: 600 }}>{soldAt.toLocaleDateString('de-DE')} {soldAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</Typography>
                        {voucher.redemptions.length > 0 && <Typography sx={{ fontSize: '0.78rem', color: '#065f46', mt: 0.35 }}>{voucher.redemptions.length} {voucher.redemptions.length === 1 ? 'Einlösung' : 'Einlösungen'}</Typography>}
                      </Box>
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                        {!isRedeemed && !voucher.service && <Button size="small" variant="outlined" disabled={isReadonlyView} onClick={() => { setSelectedVoucher(voucher); setRedemptionAmount(''); setRedemptionError(''); }}>Teil einlösen</Button>}
                        <Checkbox
                          checked={isRedeemed}
                          onChange={() => isRedeemed ? undoLastRedemption(voucher) : redeemAll(voucher)}
                          disabled={isReadonlyView}
                          color="success"
                          slotProps={{ input: { 'aria-label': `${voucher.code} als eingelöst markieren` } }}
                        />
                      </Stack>
                    </Box>
                  </Box>
                );
              })}
            </Box>

            <TableContainer sx={{ overflowX: 'auto', display: { xs: 'none', md: 'block' } }}>
              <Table sx={{ minWidth: 650 }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={demoHeadCellSx}>Status</TableCell>
                    <TableCell sx={demoHeadCellSx}>Gutschein-Code</TableCell>
                    <TableCell sx={demoHeadCellSx}>Gutschein / Wert</TableCell>
                    <TableCell sx={demoHeadCellSx}>Verkauft am</TableCell>
                    <TableCell sx={demoHeadCellSx}>Eingelöst</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredVouchers.map(voucher => {
                    const remaining = remainingCents(voucher);
                    const isRedeemed = remaining === 0;
                    const isPartial = remaining > 0 && remaining < voucher.amountCents;
                    const soldAt = new Date(voucher.soldAt);
                    return (
                      <TableRow key={voucher.id} hover sx={{ backgroundColor: isRedeemed ? '#f6fbff' : '#fff', '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={{ py: 1.25 }}>
                          <Chip size="small" icon={isRedeemed ? <CheckCircleIcon /> : <PendingIcon />} label={isRedeemed ? 'Eingelöst' : isPartial ? 'Teilweise' : 'Offen'} color={isRedeemed ? 'success' : isPartial ? 'info' : 'warning'} variant={isRedeemed ? 'filled' : 'outlined'} sx={{ fontWeight: 600 }} />
                        </TableCell>
                        <TableCell sx={{ py: 1.25 }}>
                          <Box component="span" sx={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 600, fontSize: '0.92rem', color: '#0f172a', letterSpacing: '0.3px', backgroundColor: '#f1f5f9', px: 1, py: 0.4, borderRadius: '6px' }}>{voucher.code}</Box>
                        </TableCell>
                        <TableCell sx={{ py: 1.25 }}>
                          <Typography sx={{ fontSize: '0.8rem', color: '#64748b' }}>{voucher.service || 'Wertgutschein'}</Typography>
                          <Typography sx={{ fontWeight: 700, fontSize: '0.98rem', color: '#047857', fontVariantNumeric: 'tabular-nums' }}>{dashboardEuro.format(voucher.amountCents / 100)}</Typography>
                          {isPartial && <Typography sx={{ fontSize: '0.75rem', color: '#0369a1', fontWeight: 600 }}>Rest {dashboardEuro.format(remaining / 100)}</Typography>}
                        </TableCell>
                        <TableCell sx={{ py: 1.25 }}>
                          <Typography sx={{ fontSize: '0.92rem', fontWeight: 500, color: '#1f2937' }}>{soldAt.toLocaleDateString('de-DE')}</Typography>
                          <Typography sx={{ fontSize: '0.78rem', color: '#64748b' }}>{soldAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</Typography>
                        </TableCell>
                        <TableCell sx={{ py: 0.75 }}>
                          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                            {!isRedeemed && !voucher.service && <Button size="small" variant="outlined" disabled={isReadonlyView} onClick={() => { setSelectedVoucher(voucher); setRedemptionAmount(''); setRedemptionError(''); }} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>Teil einlösen</Button>}
                            <Checkbox
                              checked={isRedeemed}
                              onChange={() => isRedeemed ? undoLastRedemption(voucher) : redeemAll(voucher)}
                              disabled={isReadonlyView}
                              color="success"
                              slotProps={{ input: { 'aria-label': `${voucher.code} als eingelöst markieren` } }}
                            />
                          </Stack>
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
                voucherFilter === 'alle' ? 'Keine Verkäufe gefunden.' :
                  voucherFilter === 'eingeloest' ? 'Keine eingelösten Gutscheine gefunden.' :
                    'Keine offenen Gutscheine gefunden.'}
            </Typography>
            <Typography variant="body2" sx={{ color: '#9ca3af' }}>
              {searchTerm.trim() ? 'Prüfe den Code oder lösche die Suche.' :
                voucherFilter === 'alle' ? 'Verkaufe deinen ersten Gutschein!' : 'Wähle einen anderen Filter aus.'}
            </Typography>
          </Box>
        )}
      </Paper>

      <Dialog open={Boolean(selectedVoucher)} onClose={() => setSelectedVoucher(null)} fullWidth maxWidth="xs">
        <DialogTitle>Wertgutschein teilweise einlösen</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: '#64748b', mb: 1.5 }}>{selectedVoucher?.code}</Typography>
          <Typography sx={{ mb: 2 }}>
            Noch verfügbar: <strong>{dashboardEuro.format((selectedVoucher ? remainingCents(selectedVoucher) : 0) / 100)}</strong>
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
            slotProps={{ htmlInput: { min: 0.01, max: selectedVoucher ? remainingCents(selectedVoucher) / 100 : 0, step: 0.01 } }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setSelectedVoucher(null)} color="inherit">Abbrechen</Button>
          <Button onClick={redeemPart} variant="contained">Einlösung speichern</Button>
        </DialogActions>
      </Dialog>
    </PageContainer>
  );
}

const demoHeadCellSx = {
  py: 1.5,
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: '#64748b',
  backgroundColor: '#f8fafc',
  borderBottom: '1px solid #e5e7eb',
} as const;

function DemoMetric({ label, value, icon, color }: { label: string; value: string | number; icon: React.ReactElement; color: string }) {
  return (
    <Paper variant="outlined" sx={{
      flex: { xs: '1 1 100%', sm: '1 1 260px' },
      minWidth: { xs: 0, sm: '260px' },
      display: 'flex',
      alignItems: 'center',
      p: { xs: 2, md: 2.5 },
      borderRadius: '16px',
      borderColor: '#e5e7eb',
      backgroundColor: '#fff',
      gap: { xs: 1.5, md: 2 },
    }}>
      <Box sx={{ backgroundColor: `${color}14`, borderRadius: '12px', width: { xs: 44, md: 52 }, height: { xs: 44, md: 52 }, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color, fontSize: { xs: '1.4rem', md: '1.6rem' }, '& > svg': { fontSize: 'inherit' } }}>
        {icon}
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
