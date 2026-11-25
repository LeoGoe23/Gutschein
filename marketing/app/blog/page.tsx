import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import { Box, Typography } from '@mui/material';
import { ContactRequestButton } from '../components/ContactRequestProvider';
import { HomeFooter } from '../HomeContent';

export const metadata: Metadata = {
  alternates: { canonical: '/blog' },
  title: 'Blog: Ideen für Gutscheine und lokales Marketing',
  description:
    'Wissen, Ideen und praktische Impulse rund um digitale Gutscheine, Kundenbindung und lokales Marketing für Unternehmen.',
  openGraph: {
    title: 'Der Gutscheinery Blog',
    description: 'Wissen und Ideen rund um Gutscheine und lokales Marketing.',
    url: '/blog',
    images: [{ url: '/logo.png', alt: 'Gutscheinery' }],
  },
};

const articles = [
  {
    readingTime: '7 Min. Lesezeit',
    title: 'Gutscheine und Umsatzsteuer: Einzweck oder Mehrzweck?',
    description: 'Wann wird Umsatzsteuer auf Gutscheine fällig? Die wichtigsten Unterschiede mit Beispielen für Restaurant, Hotel und Einzelhandel.',
    href: '/blog/gutscheine-umsatzsteuer',
    image: '/Gutscheineerklaert.png',
    imageAlt: 'Übergabe eines Gutscheins im lokalen Geschäft',
  },
  {
    readingTime: '3 Min. Lesezeit',
    title: 'Mit Gutscheinen mehr Umsatz generieren',
    description: 'Wie Ihr Unternehmen Gutscheine online verkauft, neue Kundschaft erreicht und zusätzliches Umsatzpotenzial nutzt.',
    href: '/blog/mehr-umsatz-mit-gutscheinen',
    image: '/Gutscheineerklaert.png',
    imageAlt: 'Übergabe eines Gutscheins im lokalen Geschäft',
  },
];

export default function BlogPage() {
  return (
    <>
    <Box component="main" sx={{ flex: 1, bgcolor: '#f4f4f4', color: '#222' }}>
      <Box component="section" sx={{ px: { xs: 2.5, md: '7%' }, pt: { xs: 6, md: 9 }, pb: { xs: 5, md: 7 } }}>
        <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
          <Typography component="h1" sx={{ fontSize: { xs: '2.5rem', md: '3.25rem' }, lineHeight: 1.08, fontWeight: 750 }}>
            Blog
          </Typography>
          <Typography sx={{ mt: 1.5, maxWidth: 820, fontSize: { xs: '1rem', md: '1.05rem' }, lineHeight: 1.7, color: '#555' }}>
            Wir beschäftigen uns ausschließlich mit Gutscheinen und ihrem erfolgreichen Einsatz im lokalen Marketing. In unserem Blog teilen wir unsere Expertise zu digitalen Gutscheinsystemen, Online-Verkauf und Kundenbindung. Wenn Sie Gutscheine für Ihr Unternehmen anbieten möchten, helfen wir Ihnen gerne weiter.
          </Typography>
        </Box>
      </Box>

      <Box component="section" aria-label="Blogartikel" sx={{ px: { xs: 2.5, md: '7%' } }}>
        <Box sx={{ maxWidth: 600, mx: 'auto', display: 'grid', gridTemplateColumns: '1fr', gap: { xs: 3, md: 4 } }}>
          {articles.map((article, index) => (
            <Box key={article.title} component="article" aria-labelledby={`article-${index + 1}`} sx={{ height: '100%', overflow: 'hidden', border: '2px solid #b5b5b5', borderRadius: 2, bgcolor: '#fff' }}>
              <Box sx={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, bgcolor: '#ededed', color: '#888' }}>
                {article.image ? (
                  article.href ? (
                    <Link href={article.href} aria-label={`Artikel öffnen: ${article.title}`} style={{ position: 'absolute', inset: 0, display: 'block' }}>
                      <Image src={article.image} alt={article.imageAlt ?? ''} fill sizes="(max-width: 899px) 100vw, 42vw" style={{ objectFit: 'contain', padding: 8 }} />
                    </Link>
                  ) : (
                    <Image src={article.image} alt={article.imageAlt ?? ''} fill sizes="(max-width: 899px) 100vw, 42vw" style={{ objectFit: 'contain', padding: 8 }} />
                  )
                ) : (
                  <Box role="img" aria-label="Bildplatzhalter" sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                    <ImageOutlinedIcon aria-hidden="true" sx={{ fontSize: 32 }} />
                    <Typography variant="caption" sx={{ color: 'inherit' }}>Bild folgt</Typography>
                  </Box>
                )}
              </Box>
              <Box sx={{ p: { xs: 2.5, md: 3 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2, mb: 1.5 }}>
                  <Typography variant="caption" sx={{ flexShrink: 0, color: '#666' }}>{article.readingTime}</Typography>
                </Box>
                <Typography component="h2" id={`article-${index + 1}`} sx={{ minHeight: { md: 58 }, fontSize: { xs: '1.4rem', md: '1.65rem' }, lineHeight: 1.25, fontWeight: 700 }}>
                  {article.href ? <Link href={article.href} style={{ color: 'inherit', textDecoration: 'none' }}>{article.title}</Link> : article.title}
                </Typography>
                <Typography component="p" sx={{ mt: 1, lineHeight: 1.65, color: '#555' }}>{article.description}</Typography>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>

      <Box component="section" aria-labelledby="blog-contact-title" sx={{ px: { xs: 2.5, md: '7%' }, pt: { xs: 4, md: 5 }, pb: { xs: 6, md: 8 } }}>
        <Box sx={{ maxWidth: 600, mx: 'auto', p: { xs: 3, md: 4 }, border: '2px solid #b5b5b5', borderRadius: 2, bgcolor: '#fff' }}>
          <Typography variant="overline" sx={{ color: '#4f46e5', fontWeight: 700, letterSpacing: 1.2 }}>
            PERSÖNLICHE BERATUNG
          </Typography>
          <Typography component="h2" id="blog-contact-title" sx={{ mt: 0.75, fontSize: { xs: '1.25rem', md: '1.4rem' }, lineHeight: 1.3, fontWeight: 700 }}>
            Fragen zu Gutscheinen für dein Unternehmen?
          </Typography>
          <Typography sx={{ mt: 0.75, mb: 2.5, lineHeight: 1.65, color: '#555' }}>
            Wir helfen dir gern mit unserer Expertise weiter.
          </Typography>
          <ContactRequestButton source="Blog-Abschluss" variant="contained" sx={{ bgcolor: '#4f46e5', px: 2.5, py: 1.1, borderRadius: 1, textTransform: 'none', '&:hover': { bgcolor: '#4333ca' } }}>
            Kontakt aufnehmen
          </ContactRequestButton>
        </Box>
      </Box>
    </Box>
    <HomeFooter interactive={false} />
    </>
  );
}