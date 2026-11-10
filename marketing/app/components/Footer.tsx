'use client';

import { Box, Container, Typography, Link as MuiLink } from '@mui/material';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ContactRequestLink } from './ContactRequestProvider';

const MARKETING_ROUTES = new Set(['/agb', '/app-info', '/blog', '/branchen', '/datenschutz', '/gutscheine-erklaert', '/impressum', '/kontakt', '/']);

export default function Footer() {
  const pathname = usePathname();
  const segments = pathname?.split('/').filter(Boolean) || [];
  const isRootExtraRoute = segments.length === 1 && !MARKETING_ROUTES.has(pathname || '');
  if (pathname?.startsWith('/profil') || pathname?.startsWith('/admin') || pathname?.startsWith('/checkout/') || pathname?.startsWith('/extra/') || pathname?.startsWith('/embed/') || pathname?.startsWith('/blog') || isRootExtraRoute || pathname === '/' || pathname === '/gutscheine-erklaert') return null;

  return (
    <Box component="footer" sx={{ borderTop: '1px solid #eee', py: 4, mt: 'auto' }}>
      <Container maxWidth="lg" sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Typography variant="body2" color="text.secondary">
          © {new Date().getFullYear()} Gutscheinery
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          <MuiLink component={Link} href="/blog" underline="hover" color="text.secondary">Blog</MuiLink>
          <MuiLink component={Link} href="/branchen" underline="hover" color="text.secondary">Branchen</MuiLink>
          <MuiLink component={ContactRequestLink} underline="hover" color="text.secondary">Kontakt</MuiLink>
          <MuiLink component={Link} href="/agb" underline="hover" color="text.secondary">AGB</MuiLink>
          <MuiLink component={Link} href="/datenschutz" underline="hover" color="text.secondary">Datenschutz</MuiLink>
          <MuiLink component={Link} href="/impressum" underline="hover" color="text.secondary">Impressum</MuiLink>
        </Box>
      </Container>
    </Box>
  );
}
