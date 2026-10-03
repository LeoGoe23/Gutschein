'use client';

import { AppBar, Toolbar, Box, Typography, Button } from '@mui/material';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';

const MARKETING_ROUTES = new Set(['/agb', '/app-info', '/datenschutz', '/gutscheine-erklaert', '/impressum', '/kontakt', '/']);

export default function Header() {
  const pathname = usePathname();
  const segments = pathname?.split('/').filter(Boolean) || [];
  const isRootExtraRoute = segments.length === 1 && !MARKETING_ROUTES.has(pathname || '');
  if (pathname?.startsWith('/profil') || pathname?.startsWith('/admin') || pathname?.startsWith('/checkout/') || pathname?.startsWith('/extra/') || pathname?.startsWith('/embed/') || isRootExtraRoute || pathname === '/') return null;

  return (
    <AppBar position="static" color="transparent" elevation={0} sx={{ borderBottom: '1px solid #eee' }}>
      <Toolbar sx={{ justifyContent: 'space-between' }}>
        <Box component={Link} href="/" sx={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
          <Image src="/logo.png" alt="Gutscheinery Logo" width={40} height={40} />
          <Typography sx={{ ml: 1.5, fontWeight: 'bold', color: '#333' }}>
            Gutscheinery
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button component={Link} href="/gutscheine-erklaert">Für Unternehmen</Button>
          <Button component={Link} href="/kontakt">Kontakt</Button>
          <Button variant="contained" href="/?login=true">
            Login
          </Button>
        </Box>
      </Toolbar>
    </AppBar>
  );
}
