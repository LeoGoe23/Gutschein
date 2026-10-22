'use client';

import { Box, Button, Drawer, IconButton, List, ListItemButton, ListItemText, Typography } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useContactRequest } from './ContactRequestProvider';

const MARKETING_ROUTES = new Set(['/agb', '/app-info', '/blog', '/datenschutz', '/gutscheine-erklaert', '/impressum', '/kontakt', '/']);

export default function Header() {
  const pathname = usePathname();
  const { openContactRequest } = useContactRequest();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const segments = pathname?.split('/').filter(Boolean) || [];
  const isRootExtraRoute = segments.length === 1 && !MARKETING_ROUTES.has(pathname || '');
  if (pathname?.startsWith('/profil') || pathname?.startsWith('/admin') || pathname?.startsWith('/checkout/') || pathname?.startsWith('/extra/') || pathname?.startsWith('/embed/') || isRootExtraRoute || pathname === '/') return null;

  return (
    <>
      <Box component="header" sx={{ position: 'relative', zIndex: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', bgcolor: '#f4f4f4', px: { xs: 2, md: '3%' }, py: { xs: 1.5, md: 2 }, minHeight: { xs: 76, md: 88 }, borderBottom: '1px solid #d9dee8', boxSizing: 'border-box' }}>
        <Box component={Link} href="/" sx={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
          <Image src="/logo.png" alt="" width={60} height={60} />
          <Typography sx={{ ml: 1.5, fontSize: '1.22rem', fontWeight: 800 }}>
            GutscheinFabrik
          </Typography>
        </Box>
        <Box sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 3 }}>
          <Button href="/#vorteile" color="inherit">Vorteile</Button>
          <Button href="/blog" color="inherit">Blog</Button>
          <Button onClick={() => openContactRequest('Hauptnavigation')} color="inherit">Kontakt</Button>
          <Button variant="outlined" href="/?login=true" sx={{ borderRadius: 20, px: 2.5, fontWeight: 750, color: '#4f46e5', borderColor: '#4f46e5' }}>
            Einloggen
          </Button>
        </Box>
        <IconButton aria-label="Navigation öffnen" onClick={() => setDrawerOpen(true)} sx={{ display: { xs: 'inline-flex', md: 'none' } }}>
          <MenuIcon />
        </IconButton>
      </Box>

      <Drawer anchor="left" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <List sx={{ width: 280, pt: 2 }}>
          <ListItemButton component={Link} href="/#vorteile" onClick={() => setDrawerOpen(false)}><ListItemText primary="Vorteile" /></ListItemButton>
          <ListItemButton component={Link} href="/blog" onClick={() => setDrawerOpen(false)}><ListItemText primary="Blog" /></ListItemButton>
          <ListItemButton onClick={() => { setDrawerOpen(false); openContactRequest('Mobile Navigation'); }}><ListItemText primary="Kontakt" /></ListItemButton>
          <ListItemButton component={Link} href="/?login=true" onClick={() => setDrawerOpen(false)}><ListItemText primary="Einloggen" /></ListItemButton>
        </List>
      </Drawer>
    </>
  );
}
