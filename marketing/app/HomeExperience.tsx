'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import {
  Avatar, Box, Button, CircularProgress,
  Dialog, DialogActions, DialogContent, DialogTitle, Drawer, FormControlLabel,
  IconButton, List, ListItemButton, ListItemText, Menu, MenuItem, Stack,
  Switch, Tooltip, Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { signOut } from 'firebase/auth';
import useAuth from './profil/_lib/useAuth';
import { auth } from './firebaseAuth';
import { useContactRequest } from './components/ContactRequestProvider';
import DemoShopGenerator from './components/DemoShopGenerator';
import PurchaseDemoSection from './components/PurchaseDemoSection';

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

type Props = { heroCopy: ReactNode; generatorCopy: ReactNode; benefits: ReactNode; appSection: ReactNode; widgetHeading: ReactNode; faq: ReactNode; footer: ReactNode };

export default function HomeExperience({ heroCopy, generatorCopy, benefits, appSection, widgetHeading, faq, footer }: Props) {
  const router = useRouter();
  const user = useAuth();
  const { openContactRequest } = useContactRequest();
  const [loginOpen, setLoginOpen] = useState(false);
  const [resetPasswordOpen, setResetPasswordOpen] = useState(false);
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
      const loginRequested = params.get('login') === 'true';
      const cookieSettingsRequested = params.get('cookie-settings') === 'true';
      if (resetPassword || loginRequested) {
        setLoginOpen(true);
        if (resetPassword) setResetPasswordOpen(true);
      }
      if (cookieSettingsRequested) setCookieSettingsOpen(true);
      if (resetPassword || loginRequested || cookieSettingsRequested) {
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
    <HomeActionsContext.Provider value={{ openContact: openContactRequest, openLogin: () => setLoginOpen(true), openCookies: () => setCookieSettingsOpen(true) }}>
    <Box sx={{ width: '100%', overflowX: 'hidden', color: '#222' }}>
      <Box component="main">
        <Box component="section" sx={{ position: 'relative', overflow: 'hidden', bgcolor: '#f4f4f4', height: { md: '100svh' } }}>
          <Box component="header" sx={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', bgcolor: '#f4f4f4', px: { xs: 2, md: '3%' }, py: { xs: 1.5, md: 2 }, minHeight: { xs: 76, md: 88 }, borderBottom: '1px solid #d9dee8', boxSizing: 'border-box' }}>
            <Box component="a" href="/" aria-label="Gutscheinery Startseite" sx={{ position: 'relative', zIndex: 3, display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
              <Image src="/logo.png" alt="" width={60} height={60} sizes="60px" loading="eager" style={{ objectFit: 'contain' }} />
              <Typography sx={{ ml: 1.5, fontSize: '1.22rem', fontWeight: 800 }}>GutscheinFabrik</Typography>
            </Box>
            <Stack direction="row" spacing={3} sx={{ position: 'relative', zIndex: 3, display: { xs: 'none', md: 'flex' }, alignItems: 'center' }}>
              <Button onClick={() => scrollTo('gutschein-generator')} color="inherit">GutscheinLink</Button>
              <Button onClick={() => scrollTo('vorteile')} color="inherit">Vorteile</Button>
              <Button href="/blog" color="inherit">Blog</Button>
              <Button onClick={() => openContactRequest('Startseiten-Navigation')} color="inherit">Kontakt</Button>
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
                <Button variant="outlined" onClick={() => setLoginOpen(true)} sx={{ borderRadius: 20, px: 2.5, fontWeight: 750, color: '#4f46e5', borderColor: '#4f46e5' }}>Einloggen</Button>
              )}
            </Stack>
            <IconButton aria-label="Navigation öffnen" onClick={() => setDrawerOpen(true)} sx={{ position: 'relative', zIndex: 3, display: { xs: 'inline-flex', md: 'none' } }}>
              <MenuIcon />
            </IconButton>
          </Box>

          <Drawer anchor="left" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
            <List sx={{ width: 280, pt: 2 }}>
              <ListItemButton onClick={() => scrollTo('gutschein-generator')}><ListItemText primary="GutscheinLink erstellen" /></ListItemButton>
              <ListItemButton onClick={() => scrollTo('vorteile')}><ListItemText primary="Vorteile" /></ListItemButton>
              <ListItemButton component="a" href="/blog" onClick={() => setDrawerOpen(false)}><ListItemText primary="Blog" /></ListItemButton>
              <ListItemButton onClick={() => { setDrawerOpen(false); openContactRequest('Mobile Startseiten-Navigation'); }}><ListItemText primary="Kontakt" /></ListItemButton>
              {user && <ListItemButton component="a" href="/profil" onClick={() => setDrawerOpen(false)}><ListItemText primary="Mein Profil" /></ListItemButton>}
              {user ? (
                <ListItemButton onClick={() => { setDrawerOpen(false); void handleLogout(); }}><ListItemText primary="Abmelden" /></ListItemButton>
              ) : (
                <ListItemButton onClick={() => { setDrawerOpen(false); setLoginOpen(true); }}><ListItemText primary="Einloggen" /></ListItemButton>
              )}
            </List>
          </Drawer>

          <Box sx={{ maxWidth: 1600, mx: 'auto', minHeight: { xs: 'auto', md: 'calc(100svh - 88px)' }, px: { xs: 2.5, md: '7%' }, pt: { xs: 3, md: 0 }, pb: { xs: 2, md: 0 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '0.82fr 1.18fr' }, alignItems: 'center', gap: { xs: 2, md: 0 } }}>
            <Box sx={{ position: 'relative', zIndex: 3, maxWidth: 620, gridColumn: { xs: 1, md: 1 }, gridRow: { xs: 1, md: 1 }, textAlign: { xs: 'center', md: 'left' }, py: { xs: 1, md: 8 } }}>
              <Stack spacing={{ xs: 2, md: 4 }}>
                {heroCopy}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: { xs: 'center', md: 'flex-start' } }}>
                  <Button variant="contained" size="large" startIcon={<AutoAwesomeIcon />} onClick={() => scrollTo('gutschein-generator')} sx={{ bgcolor: '#4f46e5', px: 3, py: 1.4, borderRadius: 2, fontSize: '1rem', textTransform: 'none', boxShadow: '0 6px 14px rgba(0,0,0,0.15)', '&:hover': { bgcolor: '#4338ca', transform: 'translateY(-2px)' } }}>Direkt selbst ausprobieren</Button>
                  <Button variant="outlined" size="large" onClick={() => openContactRequest('Hero-Sektion')} sx={{ px: 3, py: 1.4, borderRadius: 2, fontSize: '1rem', textTransform: 'none', borderColor: '#4f46e5', color: '#4f46e5' }}>Kontakt aufnehmen</Button>
                </Stack>
              </Stack>
            </Box>
            <Box component="picture" sx={{ display: { xs: 'none', md: 'block' }, position: { md: 'absolute' }, top: { md: 0 }, right: { md: 0 }, width: '55%', height: '100%', zIndex: 2, pointerEvents: 'none' }}>
              <source media="(min-width: 900px)" srcSet="/home.svg" />
              <Box component="img" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="Digitale Gutscheine online verkaufen und verwalten" sx={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'top right' }} />
            </Box>
          </Box>
        </Box>

        <Box id="gutschein-generator" component="section" sx={{ bgcolor: '#e8f5f0', py: { xs: 7, md: 10 }, px: { xs: 2.5, md: 6 }, scrollMarginTop: 24 }}>
          <Box sx={{ maxWidth: 1300, mx: 'auto', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, alignItems: 'center', gap: { xs: 4, md: 8 } }}>
            <Box>{generatorCopy}</Box>
            <Box component="section" aria-labelledby="demo-generator-heading" sx={{ width: '100%', maxWidth: 560, justifySelf: { md: 'end' }, p: { xs: 2.5, sm: 3.5, md: 4 }, bgcolor: '#fff', border: '1px solid #d9dee8', borderRadius: 2, boxShadow: '0 24px 64px rgba(24, 32, 56, .12)' }}>
              <DemoShopGenerator />
            </Box>
          </Box>
        </Box>

        <PurchaseDemoSection />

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
