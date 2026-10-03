'use client';

import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import {
  Alert, Avatar, Box, Button, CircularProgress,
  Dialog, DialogActions, DialogContent, DialogTitle, Drawer, FormControlLabel,
  IconButton, List, ListItemButton, ListItemText, Menu, MenuItem, Stack,
  Switch, TextField, Tooltip, Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import { signOut } from 'firebase/auth';
import useAuth from './profil/_lib/useAuth';
import { auth } from './firebaseAuth';

const LoginModal = dynamic(() => import('./profil/_components/LoginModal'), { ssr: false });

type HomeActions = { openContact: (source: string) => void; openLogin: () => void; openCookies: () => void };
const HomeActionsContext = createContext<HomeActions | null>(null);

export function HomeActionButton({ action, source = 'Startseite', className, children }: { action: 'contact' | 'login' | 'cookies'; source?: string; className?: string; children: ReactNode }) {
  const actions = useContext(HomeActionsContext);
  if (!actions) throw new Error('HomeActionButton benötigt den Startseiten-Kontext.');
  return <button type="button" className={className} onClick={() => {
    if (action === 'contact') actions.openContact(source);
    else if (action === 'login') actions.openLogin();
    else actions.openCookies();
  }}>{children}</button>;
}

type Props = { heroCopy: ReactNode; benefits: ReactNode; appSection: ReactNode; widgetHeading: ReactNode; faq: ReactNode; footer: ReactNode };

export default function HomeExperience({ heroCopy, benefits, appSection, widgetHeading, faq, footer }: Props) {
  const router = useRouter();
  const user = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [resetPasswordOpen, setResetPasswordOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactSource, setContactSource] = useState('Startseite');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [cookieDialogOpen, setCookieDialogOpen] = useState(false);
  const [cookieSettingsOpen, setCookieSettingsOpen] = useState(false);
  const [cookiePreferences, setCookiePreferences] = useState({ statistics: true, marketing: true });
  const widgetRef = useRef<HTMLDivElement>(null);
  const [widgetVisible, setWidgetVisible] = useState(false);

  useEffect(() => {
    const target = widgetRef.current;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setWidgetVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '200px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const resetPassword = params.get('reset-password') === 'true';
      if (resetPassword || params.get('login') === 'true') {
        setLoginOpen(true);
        if (resetPassword) setResetPasswordOpen(true);
        window.history.replaceState(window.history.state, '', window.location.pathname);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const consent = document.cookie.split('; ').find((row) => row.startsWith('cookieConsent='));
      if (!consent) setCookieDialogOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const allowedOrigin = window.location.origin;
    const handleWidgetMessage = (event: MessageEvent) => {
      if (event.origin !== allowedOrigin || event.data?.type !== 'gutschein-widget-resize') return;
      const iframe = document.getElementById('gutschein-widget-iframe') as HTMLIFrameElement | null;
      const height = Number(event.data.height);
      if (iframe && Number.isFinite(height) && height > 0) iframe.style.height = `${height}px`;
    };
    window.addEventListener('message', handleWidgetMessage);
    return () => window.removeEventListener('message', handleWidgetMessage);
  }, []);

  const openContact = (source: string) => {
    setContactSource(source);
    setContactOpen(true);
  };

  const scrollTo = (sectionId: string) => {
    if (sectionId === 'widget-demo') setWidgetVisible(true);
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setDrawerOpen(false);
  };

  const acceptCookieConsent = (value: string) => {
    document.cookie = `cookieConsent=${value}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    setCookieDialogOpen(false);
    setCookieSettingsOpen(false);
  };

  const saveCookiePreferences = () => {
    const consent = ['technical'];
    if (cookiePreferences.statistics) consent.push('statistics');
    if (cookiePreferences.marketing) consent.push('marketing');
    acceptCookieConsent(consent.join(','));
  };

  const handleLogout = async () => {
    await signOut(auth);
    setMenuAnchor(null);
    router.push('/');
  };

  return (
    <HomeActionsContext.Provider value={{ openContact, openLogin: () => setLoginOpen(true), openCookies: () => setCookieSettingsOpen(true) }}>
    <Box sx={{ width: '100%', overflowX: 'hidden', color: '#222' }}>
      <Box component="main">
        <Box component="section" sx={{ position: 'relative', overflow: 'hidden', bgcolor: '#f4f4f4', height: { md: '100svh' } }}>
          <Box component="header" sx={{ position: 'absolute', inset: '0 0 auto', zIndex: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: { xs: 2, md: '3%' }, py: 1.5 }}>
            <Box component="a" href="/" aria-label="Gutscheinery Startseite" sx={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
              <Image src="/logo.png" alt="" width={52} height={52} sizes="52px" loading="eager" style={{ objectFit: 'contain' }} />
              <Typography sx={{ ml: 1.5, fontSize: '1.15rem', fontWeight: 800 }}>GutscheinFabrik</Typography>
            </Box>
            <Stack direction="row" spacing={3} sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center' }}>
              <Button onClick={() => scrollTo('vorteile')} color="inherit">Vorteile</Button>
              <Button href="/kontakt" color="inherit">Kontakt</Button>
              {user ? (
                <>
                  <Tooltip title="Konto">
                    <IconButton onClick={(event) => setMenuAnchor(event.currentTarget)} aria-label="Konto öffnen">
                      <Avatar sx={{ bgcolor: '#4f46e5', width: 38, height: 38 }}>{user.email?.charAt(0).toUpperCase() || 'U'}</Avatar>
                    </IconButton>
                  </Tooltip>
                  <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
                    <MenuItem disabled>{user.email}</MenuItem>
                    <MenuItem component="a" href="/profil">Profil öffnen</MenuItem>
                    <MenuItem onClick={() => void handleLogout()}>Abmelden</MenuItem>
                  </Menu>
                </>
              ) : (
                <Button variant="outlined" onClick={() => setLoginOpen(true)} sx={{ borderRadius: 20, px: 2.5, fontWeight: 750 }}>Einloggen</Button>
              )}
            </Stack>
            <IconButton aria-label="Navigation öffnen" onClick={() => setDrawerOpen(true)} sx={{ display: { xs: 'inline-flex', md: 'none' } }}>
              <MenuIcon />
            </IconButton>
          </Box>

          <Drawer anchor="left" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
            <List sx={{ width: 280, pt: 2 }}>
              <ListItemButton onClick={() => scrollTo('vorteile')}><ListItemText primary="Vorteile" /></ListItemButton>
              <ListItemButton component="a" href="/kontakt" onClick={() => setDrawerOpen(false)}><ListItemText primary="Kontakt" /></ListItemButton>
              {user && <ListItemButton component="a" href="/profil" onClick={() => setDrawerOpen(false)}><ListItemText primary="Mein Profil" /></ListItemButton>}
              {user ? (
                <ListItemButton onClick={() => { setDrawerOpen(false); void handleLogout(); }}><ListItemText primary="Abmelden" /></ListItemButton>
              ) : (
                <ListItemButton onClick={() => { setDrawerOpen(false); setLoginOpen(true); }}><ListItemText primary="Einloggen" /></ListItemButton>
              )}
            </List>
          </Drawer>

          <Box sx={{ maxWidth: 1600, mx: 'auto', minHeight: { xs: 'auto', md: '100svh' }, px: { xs: 2.5, md: '7%' }, pt: { xs: 10, md: 0 }, pb: { xs: 2, md: 0 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '0.82fr 1.18fr' }, alignItems: 'center', gap: { xs: 2, md: 0 } }}>
            <Box sx={{ position: 'relative', zIndex: 2, maxWidth: 620, gridColumn: { xs: 1, md: 1 }, gridRow: { xs: 1, md: 1 }, textAlign: { xs: 'center', md: 'left' }, py: { xs: 1, md: 8 } }}>
              <Stack spacing={{ xs: 2, md: 4 }}>
                {heroCopy}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: { xs: 'center', md: 'flex-start' } }}>
                  <Button variant="contained" size="large" onClick={() => scrollTo('widget-demo')} sx={{ bgcolor: '#4f46e5', px: 3, py: 1.4, borderRadius: 2, fontSize: '1rem', textTransform: 'none', boxShadow: '0 6px 14px rgba(0,0,0,0.15)', '&:hover': { bgcolor: '#4338ca', transform: 'translateY(-2px)' } }}>Demo starten</Button>
                  <Button variant="outlined" size="large" onClick={() => openContact('Hero-Sektion')} sx={{ px: 3, py: 1.4, borderRadius: 2, fontSize: '1rem', textTransform: 'none', borderColor: '#4f46e5', color: '#4f46e5' }}>Kontakt aufnehmen</Button>
                </Stack>
              </Stack>
            </Box>
            <Box component="picture" sx={{ display: { xs: 'none', md: 'block' }, position: { md: 'absolute' }, top: { md: 0 }, right: { md: 0 }, width: '55%', height: '100%', pointerEvents: 'none' }}>
              <source media="(min-width: 900px)" srcSet="/home.svg" />
              <Box component="img" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="Digitale Gutscheine online verkaufen und verwalten" sx={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'top right' }} />
            </Box>
          </Box>
        </Box>

        {benefits}
        {appSection}

        <Box id="widget-demo" component="section" sx={{ bgcolor: '#f4f4f4', py: { xs: 8, md: 12 }, px: { xs: 2.5, md: 6 }, scrollMarginTop: 24 }}>
          {widgetHeading}
          <Box ref={widgetRef} sx={{ maxWidth: 1200, mx: 'auto', bgcolor: '#fff', borderRadius: 2, overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0' }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 2.5, py: 1.5, bgcolor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <Stack direction="row" spacing={0.75} aria-hidden="true">
                {['#ff5f56', '#ffbd2e', '#27c93f'].map((color) => <Box key={color} sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: color }} />)}
              </Stack>
              <Box sx={{ flex: 1, ml: 1, px: 2, py: 0.75, bgcolor: '#fff', borderRadius: 1, border: '1px solid #e2e8f0', textAlign: 'left' }}>
                <Typography variant="body2" color="text.secondary">ihre-website.de/gutscheine</Typography>
              </Box>
            </Stack>
            <Box sx={{ p: { xs: 1.5, md: 4 } }}>
              <Typography variant="caption" sx={{ display: 'block', color: '#9aa3af', textTransform: 'uppercase', mb: 1.5 }}>Ihre bisherige Webseite...</Typography>
              {widgetVisible ? (
                <Box component="iframe" id="gutschein-widget-iframe" src="/embed/RR2H80" title="Gutschein-Widget-Demo" loading="lazy" sx={{ width: '100%', minHeight: { xs: 720, md: 640 }, border: 0, display: 'block', bgcolor: 'transparent' }} />
              ) : (
                <Box sx={{ minHeight: { xs: 720, md: 640 }, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><CircularProgress aria-label="Gutschein-Demo wird geladen" /></Box>
              )}
            </Box>
          </Box>
          <Typography sx={{ mt: 3, textAlign: 'center', color: '#64748b', fontSize: '0.95rem' }}><Box component="span" sx={{ color: '#10b981', fontWeight: 700 }}>Einfache Integration:</Box> Widget-Code kopieren, auf Ihrer Website einfügen – fertig in 2 Minuten.</Typography>
        </Box>

        {faq}
      </Box>

      {footer}
      {loginOpen && <LoginModal open={loginOpen} onClose={() => { setLoginOpen(false); setResetPasswordOpen(false); }} openResetPassword={resetPasswordOpen} />}
      <HomeContactDialog open={contactOpen} source={contactSource} onClose={() => setContactOpen(false)} />

      <Dialog open={cookieDialogOpen && !cookieSettingsOpen} onClose={() => acceptCookieConsent('technical')} maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 750 }}>Wir verwenden essenzielle Cookies</DialogTitle>
        <DialogContent><Typography variant="body2" sx={{ lineHeight: 1.6 }}>Wir verwenden Cookies, um unsere Website nutzerfreundlich zu gestalten und fortlaufend zu verbessern. Sie können Ihre Einstellungen jederzeit ändern.</Typography></DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, flexWrap: 'wrap' }}>
          <Button onClick={() => setCookieSettingsOpen(true)} variant="outlined">Cookies verwalten</Button>
          <Button onClick={() => acceptCookieConsent('all')} variant="contained">Akzeptieren</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={cookieSettingsOpen} onClose={() => setCookieSettingsOpen(false)}>
        <DialogTitle sx={{ fontWeight: 750 }}>Cookie-Einstellungen</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1}>
            <FormControlLabel control={<Switch checked disabled />} label="Technisch notwendig (immer aktiv)" />
            <FormControlLabel control={<Switch checked={cookiePreferences.statistics} onChange={(event) => setCookiePreferences((current) => ({ ...current, statistics: event.target.checked }))} />} label="Leistungs-Cookies" />
            <FormControlLabel control={<Switch checked={cookiePreferences.marketing} onChange={(event) => setCookiePreferences((current) => ({ ...current, marketing: event.target.checked }))} />} label="Personalisierungs-Cookies" />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setCookieSettingsOpen(false)}>Abbrechen</Button>
          <Button onClick={saveCookiePreferences} variant="contained">Einstellungen speichern</Button>
        </DialogActions>
      </Dialog>
    </Box>
    </HomeActionsContext.Provider>
  );
}

function HomeContactDialog({ open, onClose, source }: { open: boolean; onClose: () => void; source: string }) {
  const [form, setForm] = useState({ name: '', email: '', telefon: '', nachricht: '' });
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    if (sending) return;
    setForm({ name: '', email: '', telefon: '', nachricht: '' });
    setSuccess(false);
    setError('');
    onClose();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setError('Bitte eine gültige E-Mail-Adresse eingeben.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const [{ addDoc, collection }, { db }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
      await addDoc(collection(db, 'kontaktanfragen'), { ...form, source, timestamp: new Date().toISOString(), status: 'neu' });
      setSuccess(true);
    } catch {
      setError('Fehler beim Senden. Bitte versuchen Sie es erneut.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontSize: '1.5rem', fontWeight: 750 }}>Kontaktieren Sie uns</DialogTitle>
      <DialogContent>
        {success ? (
          <Alert severity="success" sx={{ mt: 1 }}>Vielen Dank! Wir melden uns in Kürze bei Ihnen.</Alert>
        ) : (
          <Box component="form" id="home-contact-form" onSubmit={submit} sx={{ display: 'grid', gap: 2, pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="Name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required disabled={sending} />
            <TextField label="E-Mail" type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} required disabled={sending} />
            <TextField label="Telefon (optional)" value={form.telefon} onChange={(event) => setForm((current) => ({ ...current, telefon: event.target.value }))} disabled={sending} />
            <TextField label="Nachricht (optional)" value={form.nachricht} onChange={(event) => setForm((current) => ({ ...current, nachricht: event.target.value }))} multiline rows={4} disabled={sending} />
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={close} disabled={sending}>Schließen</Button>
        {!success && <Button type="submit" form="home-contact-form" variant="contained" disabled={sending}>{sending ? 'Wird gesendet …' : 'Absenden'}</Button>}
      </DialogActions>
    </Dialog>
  );
}