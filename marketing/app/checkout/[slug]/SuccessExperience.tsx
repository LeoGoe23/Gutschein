'use client';

import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { recordGutscheinDownload } from '../lib/checkoutPersistence';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (
  process.env.NODE_ENV === 'development' ? 'http://localhost:8080' : 'https://gutschein-backend.fly.dev'
);

type Props = {
  paymentIntentId: string;
  initialVoucherTitle: string;
  initialAmount: number;
};

type VoucherResult = {
  voucherCode: string;
  downloadURL: string;
  linkId: string;
  amount: number;
  voucherTitle: string;
};

export default function SuccessExperience({ paymentIntentId, initialVoucherTitle, initialAmount }: Props) {
  const [status, setStatus] = useState<'pending' | 'processing' | 'pending_email' | 'sent'>('pending');
  const [downloadLink, setDownloadLink] = useState('');
  const [downloadLinkId, setDownloadLinkId] = useState('');
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherTitle, setVoucherTitle] = useState(initialVoucherTitle);
  const [amount, setAmount] = useState(initialAmount);
  const [vouchers, setVouchers] = useState<VoucherResult[]>([]);

  useEffect(() => {
    if (!paymentIntentId) return;
    let active = true;
    let timeout: number | undefined;

    const checkStatus = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/gutscheine/payment-status/${encodeURIComponent(paymentIntentId)}`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Zahlungsstatus konnte nicht geladen werden.');
        if (!active) return;

        setStatus(result.status || 'pending');
        if (result.status === 'sent' && Array.isArray(result.vouchers) && result.vouchers.length > 0) {
          setVouchers(result.vouchers.map((voucher: VoucherResult) => ({
            voucherCode: voucher.voucherCode || '',
            downloadURL: voucher.downloadURL || '',
            linkId: voucher.linkId || '',
            amount: Number(voucher.amount) || 0,
            voucherTitle: voucher.voucherTitle || '',
          })));
          return;
        }
        if (result.status === 'sent') {
          setVoucherCode(result.voucherCode || '');
          setVoucherTitle(result.voucherTitle || initialVoucherTitle);
          setAmount(Number(result.amount) || initialAmount);
          setDownloadLink(result.downloadURL || '');
          setDownloadLinkId(result.linkId || '');
          return;
        }
      } catch (error) {
        console.error('Zahlungsstatus konnte nicht geladen werden:', error);
      }

      if (active) timeout = window.setTimeout(checkStatus, 1500);
    };

    void checkStatus();
    return () => {
      active = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, [paymentIntentId, initialVoucherTitle, initialAmount]);

  const handleDownload = (linkId: string) => {
    if (!linkId) return;
    void recordGutscheinDownload(linkId).catch((error) => {
      console.error('Download-Zähler konnte nicht aktualisiert werden:', error);
    });
  };

  const isCartResult = status === 'sent' && vouchers.length > 0;

  return (
    <Box sx={{ mt: 4, textAlign: 'center' }}>
      <Typography variant="h4" sx={{ fontWeight: 700, mb: 2, color: status === 'sent' ? '#4caf50' : 'text.primary' }}>
        {status === 'sent' ? 'Vielen Dank für Ihren Einkauf!' : 'Zahlung erfolgreich!'}
      </Typography>
      <Typography variant="h6" sx={{ mb: 2, color: 'grey.700' }}>{isCartResult ? initialVoucherTitle : voucherTitle}{amount ? ` · ${amount} €` : ''}</Typography>
      {isCartResult ? (
        <Alert severity="success" sx={{ mb: 2 }}>{vouchers.length} Gutscheine wurden erstellt und versendet.</Alert>
      ) : status === 'sent' ? (
        <Alert severity="success" sx={{ mb: 2 }}>Gutschein wurde erstellt und versendet.{voucherCode ? ` Gutscheincode: ${voucherCode}` : ''}</Alert>
      ) : (
        <Alert severity="info" sx={{ mb: 2 }}><Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}><CircularProgress size={18} />Gutschein wird nach bestätigter Zahlung erstellt und versendet…</Box></Alert>
      )}

      {isCartResult && (
        <Box sx={{ mt: 3, display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>
          {vouchers.map((voucher, index) => (
            <Box key={voucher.linkId || voucher.voucherCode || index} sx={{ p: 2, border: '1px solid #e0e0e0', borderRadius: 2, bgcolor: '#f8f9fb' }}>
              <Typography sx={{ fontWeight: 700 }}>{voucher.voucherTitle}{voucher.amount ? ` · ${voucher.amount} €` : ''}</Typography>
              {voucher.voucherCode && <Typography variant="body2" color="text.secondary">Gutscheincode: {voucher.voucherCode}</Typography>}
              {voucher.downloadURL && (
                <Button component="a" href={voucher.downloadURL} target="_blank" rel="noreferrer" variant="outlined" size="small" onClick={() => handleDownload(voucher.linkId)} sx={{ mt: 1, textTransform: 'none' }}>
                  Gutschein herunterladen
                </Button>
              )}
            </Box>
          ))}
        </Box>
      )}

      {status === 'sent' && !isCartResult && downloadLink && (
        <Box sx={{ mt: 3, display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">Sie können Ihren Gutschein auch direkt herunterladen:</Typography>
          <Button component="a" href={downloadLink} target="_blank" rel="noreferrer" variant="contained" size="large" onClick={() => handleDownload(downloadLinkId)} sx={{ borderRadius: 2, px: 4, py: 1.5, fontWeight: 600, textTransform: 'none', bgcolor: '#1976d2', boxShadow: 3, '&:hover': { bgcolor: '#1565c0', boxShadow: 4 } }}>
            Gutschein jetzt herunterladen
          </Button>
        </Box>
      )}
    </Box>
  );
}