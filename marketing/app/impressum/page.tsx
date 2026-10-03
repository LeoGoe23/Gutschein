import type { Metadata } from 'next';
import { Container, Typography, Link, Box } from '@mui/material';

export const metadata: Metadata = {
  alternates: { canonical: '/impressum' },
  title: 'Impressum',
};

export default function ImpressumPage() {
  return (
    <Container sx={{ py: 6, px: 2, maxWidth: 800, mx: 'auto' }}>
      <Typography variant="h4" gutterBottom>
        Impressum
      </Typography>
      <Typography variant="body1" sx={{ mb: 2 }}>
        GutscheinFabrik GbR<br />
        Stünzbach 4a<br />
        84172 Buch am Erlbach
      </Typography>
      <Typography variant="h6" gutterBottom>
        Vertreten durch:
      </Typography>
      <Typography variant="body1" sx={{ mb: 2 }}>
        Leonhard Götz<br />
        Konrad Blersch
      </Typography>
      <Typography variant="h6" gutterBottom>
        Kontakt
      </Typography>
      <Typography variant="body1" sx={{ mb: 2 }}>
        Telefon: 015776394652<br />
        E-Mail: <Link href="mailto:gutscheinfabrik@gmail.com">gutscheinfabrik@gmail.com</Link>
      </Typography>
      <Typography variant="h6" gutterBottom>
        Verbraucherstreitbeilegung/Universalschlichtungsstelle
      </Typography>
      <Typography variant="body1" sx={{ mb: 2 }}>
        Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.
      </Typography>
      <Typography variant="h6" gutterBottom>
        Zentrale Kontaktstelle nach dem Digital Services Act - DSA (Verordnung (EU) 2022/265)
      </Typography>
      <Typography variant="body1" sx={{ mb: 2 }}>
        Unsere zentrale Kontaktstelle für Nutzer und Behörden nach Art. 11, 12 DSA erreichen Sie wie folgt:<br />
        E-Mail: <Link href="mailto:gutscheinfabrik@gmail.com">gutscheinfabrik@gmail.com</Link><br />
        Telefon: 015776394652<br />
        Die für den Kontakt zur Verfügung stehenden Sprachen sind: Deutsch, Englisch.
      </Typography>
    </Container>
  );
}
