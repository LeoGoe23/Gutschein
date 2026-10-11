'use client';

import { useMemo, useState } from 'react';
import { Box, InputAdornment, TextField, Typography } from '@mui/material';

const currencyFormatter = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

export default function RevenuePotentialCalculator() {
  const [annualRevenue, setAnnualRevenue] = useState('10000');

  const potential = useMemo(() => {
    const amount = Number(annualRevenue.replace(/\D/g, ''));
    return Number.isFinite(amount) ? amount * 0.3 : 0;
  }, [annualRevenue]);

  return (
    <Box component="section" aria-labelledby="revenue-calculator-title" sx={{ my: { xs: 5, md: 7 }, p: { xs: 3, md: 4 }, border: '1px solid #e4e4e4', borderRadius: 2, bgcolor: '#fff' }}>
      <Typography id="revenue-calculator-title" component="h2" sx={{ fontSize: { xs: '1.4rem', md: '1.7rem' }, fontWeight: 700 }}>
        Rechnen Sie Ihr mögliches Potenzial aus
      </Typography>
      <Typography sx={{ mt: 1, color: '#555', lineHeight: 1.65 }}>
        Geben Sie Ihren aktuellen Jahresumsatz ein. Der Rechner zeigt eine unverbindliche Orientierung auf Basis von bis zu 30 %.
      </Typography>
      <Box sx={{ mt: 3, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, alignItems: 'stretch' }}>
        <TextField
          label="Aktueller Jahresumsatz"
          value={annualRevenue}
          onChange={(event) => setAnnualRevenue(event.target.value.replace(/\D/g, ''))}
          slotProps={{
            htmlInput: { inputMode: 'numeric', 'aria-label': 'Aktueller Jahresumsatz in Euro' },
            input: { startAdornment: <InputAdornment position="start">€</InputAdornment> },
          }}
          sx={{ '& .MuiOutlinedInput-root': { borderRadius: 1 } }}
        />
        <Box aria-live="polite" sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', px: 3, py: 2, borderRadius: 1, bgcolor: 'rgba(79,70,229,0.06)' }}>
          <Typography variant="body2" sx={{ color: '#555' }}>Mögliches Potenzial · bis zu 30 %</Typography>
          <Typography sx={{ mt: 0.25, color: '#4f46e5', fontSize: { xs: '1.8rem', md: '2.1rem' }, lineHeight: 1.2, fontWeight: 750 }}>
            {currencyFormatter.format(potential)}
          </Typography>
        </Box>
      </Box>
      <Typography variant="caption" sx={{ display: 'block', mt: 2, color: '#666', lineHeight: 1.6 }}>
        Beispielrechnung, keine Umsatz- oder Gewinngarantie. Das tatsächliche Potenzial hängt unter anderem von Branche, Angebot, Kundschaft und Vermarktung ab.
      </Typography>
    </Box>
  );
}