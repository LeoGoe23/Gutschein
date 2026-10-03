'use client';

import { useState } from 'react';
import { Box, Button, Container, TextField, Typography } from '@mui/material';

export default function ContactForm() {
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const sendEmail = async (e: React.FormEvent) => {
    e.preventDefault();

    const response = await fetch('https://formspree.io/f/mnnzdwev', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });

    if (response.ok) {
      setStatus('success');
      setForm({ name: '', email: '', message: '' });
    } else {
      setStatus('error');
    }
  };

  return (
    <Container maxWidth="sm" sx={{ py: 8 }}>
      <Typography variant="h4" gutterBottom>
        Kontaktiere uns
      </Typography>

      <Typography variant="body1" sx={{ mb: 2 }}>
        Telefonnummer: 015776394652<br />
        E-Mail: gutscheinfabrik@gmail.com
      </Typography>

      <Box component="form" onSubmit={sendEmail} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <TextField name="name" label="Name" value={form.name} onChange={handleChange} required />
        <TextField name="email" type="email" label="E-Mail" value={form.email} onChange={handleChange} required />
        <TextField name="message" label="Nachricht" value={form.message} onChange={handleChange} multiline rows={4} required />
        <Button type="submit" variant="contained">Senden</Button>
        {status === 'success' && <Typography color="success.main">Vielen Dank für deine Nachricht!</Typography>}
        {status === 'error' && <Typography color="error.main">Fehler beim Senden. Bitte versuche es erneut.</Typography>}
      </Box>
    </Container>
  );
}
