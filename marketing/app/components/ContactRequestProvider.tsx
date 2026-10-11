'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import type { ButtonProps } from '@mui/material/Button';
import Link from 'next/link';

type ContactRequestContextValue = { openContactRequest: (source?: string) => void };
type ContactRequestButtonProps = Omit<ButtonProps, 'onClick'> & { source?: string };
type ContactRequestLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { source?: string };

const ContactRequestContext = createContext<ContactRequestContextValue | null>(null);

export function useContactRequest() {
  const context = useContext(ContactRequestContext);
  if (!context) throw new Error('useContactRequest muss innerhalb von ContactRequestProvider verwendet werden.');
  return context;
}

export function ContactRequestButton({ source = 'Website', ...props }: ContactRequestButtonProps) {
  const { openContactRequest } = useContactRequest();
  return <Button {...props} onClick={() => openContactRequest(source)} />;
}

export function ContactRequestLink({ source = 'Website', onClick, ...props }: ContactRequestLinkProps) {
  const { openContactRequest } = useContactRequest();
  return (
    <Link
      {...props}
      href="/kontakt"
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        openContactRequest(source);
      }}
    />
  );
}

export default function ContactRequestProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState('Website');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const openContactRequest = useCallback((requestSource = 'Website') => {
    setSource(requestSource);
    setOpen(true);
  }, []);
  const contextValue = useMemo(() => ({ openContactRequest }), [openContactRequest]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('contact') !== 'true') return;
    const timer = window.setTimeout(() => {
      openContactRequest('Direktaufruf');
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [openContactRequest]);

  const close = () => {
    if (sending) return;
    setOpen(false);
    setEmail('');
    setWebsite('');
    setSuccess(false);
    setError('');
  };

  const submit = async () => {
    if (!email.trim() || !website.trim()) {
      setError('Bitte E-Mail und Website ausfüllen.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Bitte eine gültige E-Mail-Adresse eingeben.');
      return;
    }

    setSending(true);
    setError('');
    try {
      const [{ addDoc, collection }, { db }] = await Promise.all([
        import('firebase/firestore'),
        import('../firebase'),
      ]);
      await addDoc(collection(db, 'analyseAnfragen'), {
        email: email.trim(),
        website: website.trim(),
        source,
        timestamp: new Date().toISOString(),
        status: 'neu',
      });
      setSuccess(true);
    } catch (submitError) {
      console.error('Fehler beim Senden der Anfrage:', submitError);
      setError('Fehler beim Senden. Bitte versuchen Sie es erneut.');
    } finally {
      setSending(false);
    }
  };

  return (
    <ContactRequestContext.Provider value={contextValue}>
      {children}
      <Dialog
        open={open}
        onClose={close}
        maxWidth="sm"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: '1.5rem', p: 1 } } }}
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: '1.4rem', color: '#111827' }}>
          Kostenlose Analyse anfragen
        </DialogTitle>
        <DialogContent>
          {success ? (
            <Alert severity="success" sx={{ borderRadius: '0.75rem', fontSize: '1rem' }}>
              Vielen Dank! Ihre Anfrage wurde erfolgreich übermittelt. Wir melden uns anschließend persönlich bei Ihnen.
            </Alert>
          ) : (
            <Box sx={{ pt: 0.5 }}>
              <Typography sx={{ color: '#555', mb: 3 }}>
                Wir analysieren kostenlos Ihre Website, relevante Keywords und Ihre Positionen in der Branche. Zusätzlich vergleichen wir die Nachfrage nach Gutscheinen in Ihrer Region und zeigen Ihnen, welches Potenzial für Ihr Unternehmen realistisch ist.
              </Typography>
              {error && <Alert severity="error" sx={{ mb: 2, borderRadius: '0.75rem' }}>{error}</Alert>}
              <TextField
                label="E-Mail *"
                type="email"
                fullWidth
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={sending}
                sx={{ mb: 2.5, '& .MuiOutlinedInput-root': { borderRadius: '0.75rem' } }}
              />
              <TextField
                label="Ihre Website *"
                fullWidth
                placeholder="www.ihre-website.de"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                disabled={sending}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '0.75rem' } }}
              />
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close} disabled={sending} sx={{ textTransform: 'none', color: '#555' }}>
            {success ? 'Schließen' : 'Abbrechen'}
          </Button>
          {!success && (
            <Button
              onClick={() => void submit()}
              variant="contained"
              disabled={sending}
              startIcon={sending ? <CircularProgress size={18} color="inherit" /> : null}
              sx={{ backgroundColor: '#4F46E5', textTransform: 'none', borderRadius: '0.75rem', px: 3, '&:hover': { backgroundColor: '#4333CA' } }}
            >
              Absenden
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </ContactRequestContext.Provider>
  );
}