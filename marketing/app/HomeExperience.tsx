'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import {
  Avatar, Box, Button,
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
import HeroFlow from './Starttest/components/home/HeroFlow';
import { CheckoutLaptop, PurchaseFlow, RecoverClubShowcase, StepExplorer } from './gutscheine-erklaert/GutscheineErklaertContent';
import WhyUs from './gutscheine-erklaert/WhyUs';
import heroStyles from './gutscheine-erklaert/hero.module.css';
import IndustryNavigation from './components/IndustryNavigation';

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

type Props = { heroCopy: ReactNode; generatorCopy: ReactNode; appSection: ReactNode; faq: ReactNode; footer: ReactNode };

export default function HomeExperience({ heroCopy, generatorCopy, appSection, faq, footer }: Props) {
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

  const scrollTo = (sectionId: string) => {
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
    <Box sx={{ '--section-inset': { xs: '20px', md: 'max(48px, calc(25% - 240px))' }, width: '100%', overflowX: 'hidden', color: '#222' }}>
      <Box component="main">
        <Box component="section" sx={{ position: 'relative', overflow: 'hidden', bgcolor: 'var(--marketing-canvas)', minHeight: { md: '100svh' } }}>
          <Box component="header" sx={{ position: 'relative', zIndex: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between', bgcolor: 'transparent', px: { xs: 2, md: '3%' }, py: { xs: 1.5, md: 2 }, minHeight: { xs: 76, md: 88 }, boxSizing: 'border-box' }}>
            <Box component="a" href="/" aria-label="Gutscheinery Startseite" sx={{ position: 'relative', zIndex: 3, display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
              <Image src="/logo.png" alt="" width={60} height={60} sizes="60px" loading="eager" style={{ objectFit: 'contain' }} />
              <Typography sx={{ ml: 1.5, fontSize: '1.22rem', fontWeight: 800 }}>GutscheinFabrik</Typography>
            </Box>
            <Stack direction="row" spacing={3} sx={{ position: 'relative', zIndex: 3, display: { xs: 'none', md: 'flex' }, alignItems: 'center' }}>
              <Button onClick={() => scrollTo('gutschein-generator')} color="inherit">GutscheinLink</Button>
              <IndustryNavigation />
              <Button href="/blog" color="inherit">Blog</Button>
              {user ? (
                <>
                  <Tooltip title="Konto">
                    <IconButton onClick={(event) => setMenuAnchor(event.currentTarget)} aria-label="Konto öffnen">
                      <Avatar sx={{ bgcolor: 'var(--marketing-primary)', width: 38, height: 38 }}>{user.email?.charAt(0).toUpperCase() || 'U'}</Avatar>
                    </IconButton>
                  </Tooltip>
                  <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
                    <MenuItem disabled>{user.email}</MenuItem>
                    <MenuItem component="a" href="/profil">Profil öffnen</MenuItem>
                    <MenuItem onClick={() => void handleLogout()}>Abmelden</MenuItem>
                  </Menu>
                </>
              ) : (
                <Button variant="outlined" onClick={() => setLoginOpen(true)} sx={{ borderRadius: 20, px: 2.5, fontWeight: 750, color: 'var(--marketing-primary)', borderColor: 'var(--marketing-primary)' }}>Einloggen</Button>
              )}
            </Stack>
            <IconButton aria-label="Navigation öffnen" onClick={() => setDrawerOpen(true)} sx={{ position: 'relative', zIndex: 3, display: { xs: 'inline-flex', md: 'none' } }}>
              <MenuIcon />
            </IconButton>
          </Box>

          <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
            <List sx={{ width: 280, pt: 2 }}>
              <ListItemButton onClick={() => scrollTo('gutschein-generator')}><ListItemText primary="GutscheinLink erstellen" /></ListItemButton>
              <IndustryNavigation mobile onNavigate={() => setDrawerOpen(false)} />
              <ListItemButton component="a" href="/blog" onClick={() => setDrawerOpen(false)}><ListItemText primary="Blog" /></ListItemButton>
              {user && <ListItemButton component="a" href="/profil" onClick={() => setDrawerOpen(false)}><ListItemText primary="Mein Profil" /></ListItemButton>}
              {user ? (
                <ListItemButton onClick={() => { setDrawerOpen(false); void handleLogout(); }}><ListItemText primary="Abmelden" /></ListItemButton>
              ) : (
                <ListItemButton onClick={() => { setDrawerOpen(false); setLoginOpen(true); }}><ListItemText primary="Einloggen" /></ListItemButton>
              )}
            </List>
          </Drawer>

          <Box sx={{ maxWidth: 1600, mx: 'auto', minHeight: { xs: 'auto', md: 'calc(100svh - 88px)' }, px: { xs: 2.5, md: '7%' }, pt: { xs: 3, md: 0 }, pb: { xs: 2, md: 0 }, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'center', gap: { xs: 4, md: 6 } }}>
            <Box sx={{ position: 'relative', zIndex: 3, minWidth: 0, maxWidth: { xs: 'none', md: 620 }, gridColumn: { xs: 1, md: 1 }, gridRow: { xs: 1, md: 1 }, textAlign: 'left', py: { xs: 1, md: 8 } }}>
              <Stack spacing={{ xs: 2.5, md: 3.5 }}>
                <Typography sx={{ color: 'var(--marketing-accent)', fontSize: '.8rem', fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase' }}>Ihr Geschäft. Ihr GutscheinLink.</Typography>
                {heroCopy}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'flex-start', alignItems: { xs: 'flex-start', sm: 'center' }, flexWrap: 'wrap' }}>
                  <Button variant="contained" size="large" startIcon={<AutoAwesomeIcon />} onClick={() => scrollTo('gutschein-generator')} sx={{ bgcolor: 'var(--marketing-primary)', px: 3, py: 1.4, borderRadius: 20, fontSize: '1rem', textTransform: 'none', boxShadow: '0 6px 16px rgba(25,103,179,.18)', '&:hover': { bgcolor: 'var(--marketing-primary-hover)' } }}>Kostenlose Demo erstellen</Button>
                  <Button variant="text" size="large" onClick={() => openContactRequest('Hero-Sektion')} sx={{ px: 2, py: 1.4, borderRadius: 20, fontSize: '1rem', textTransform: 'none', color: '#555' }}>Persönlich beraten lassen</Button>
                </Stack>
                <Typography sx={{ color: '#666', fontSize: '.85rem', lineHeight: 1.6 }}>Keine Fixkosten. Kein Abo. Provision nur bei Verkauf.</Typography>
              </Stack>
            </Box>
            <Box sx={{ position: 'relative', zIndex: 2, minWidth: 0, py: 3, gridColumn: { xs: 1, md: 2 }, gridRow: { xs: 2, md: 1 }, '&::before': { content: '""', position: 'absolute', inset: '-16px -8%', background: 'radial-gradient(ellipse at center, var(--marketing-warm) 0%, var(--marketing-warm) 35%, rgba(255,255,255,0) 70%)', zIndex: -1 } }}>
              <HeroFlow phoneOnly compact showcase />
              <Typography sx={{ mt: 1, textAlign: 'center', color: '#6b625a', fontSize: '.8rem', lineHeight: 1.6 }}>So kaufen Ihre Kunden · Automatische Demo</Typography>
            </Box>
          </Box>
        </Box>

        <section id="widget-demo" className={heroStyles.hero} aria-labelledby="home-checkout-heading">
          <div className={heroStyles.copy}>
            <h2 id="home-checkout-heading" className={heroStyles.title}>So kaufen Ihre Kunden.</h2>
            <p className={heroStyles.description}>Betrag oder Dienstleistung wählen, online bezahlen und den Gutschein erhalten. Probieren Sie den ganzen Ablauf direkt aus – ohne echte Zahlung.</p>
            <p className={heroStyles.note}>Ihre eigene Kaufseite. Automatische Zahlung und Gutscheinzustellung.</p>
          </div>
          <CheckoutLaptop />
        </section>

        <Box id="gutschein-generator" component="section" sx={{ bgcolor: 'var(--marketing-soft)', py: { xs: 7, md: 10 }, px: { xs: 2.5, md: 6 }, scrollMarginTop: 24 }}>
          <Box sx={{ maxWidth: 1300, mx: 'auto', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, alignItems: 'center', gap: { xs: 4, md: 8 } }}>
            <Box>{generatorCopy}</Box>
            <Box component="section" aria-labelledby="demo-generator-heading" sx={{ width: '100%', maxWidth: 560, justifySelf: { md: 'end' }, p: { xs: 2.5, sm: 3.5, md: 4 }, bgcolor: '#fff', border: '1px solid #d9dee8', borderRadius: 2, boxShadow: '0 24px 64px rgba(24, 32, 56, .12)', '& button[type="submit"]': { bgcolor: 'var(--marketing-primary)', '&:hover': { bgcolor: 'var(--marketing-primary-hover)' } } }}>
              <DemoShopGenerator />
            </Box>
          </Box>
        </Box>

        <div id="vorteile">
          <WhyUs checkoutDemo={(onClose, returnLabel) => <CheckoutLaptop embedded onClose={onClose} returnLabel={returnLabel} />} />
        </div>
        <RecoverClubShowcase />
        <PurchaseFlow />
        <StepExplorer />
        {appSection}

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
