import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Box, Button, Typography } from '@mui/material';
import RevenuePotentialCalculator from '../RevenuePotentialCalculator';
import { ContactRequestButton } from '../../components/ContactRequestProvider';
import { HomeFooter } from '../../HomeContent';

export const metadata: Metadata = {
  alternates: { canonical: '/blog/mehr-umsatz-mit-gutscheinen' },
  title: 'Mit Gutscheinen mehr Umsatz generieren: 5 konkrete Ansätze',
  description:
    'Erfahren Sie, wie Sie mit digitalen Gutscheinen mehr Umsatz generieren: mit Online-Verkauf, regionaler Sichtbarkeit, passenden Anlässen und einem einfachen Kaufprozess.',
  openGraph: {
    title: 'Mit Gutscheinen mehr Umsatz generieren',
    description: 'Fünf konkrete Ansätze für mehr Gutscheinverkäufe und Kundenbindung.',
    url: '/blog/mehr-umsatz-mit-gutscheinen',
    images: [{ url: '/Gutscheineerklaert.png', alt: 'Übergabe eines Gutscheins im lokalen Geschäft' }],
  },
};

const articleUrl = 'https://gutscheinery.de/blog/mehr-umsatz-mit-gutscheinen';
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BlogPosting',
      '@id': `${articleUrl}#article`,
      headline: 'Mit Gutscheinen mehr Umsatz generieren',
      description: metadata.description,
      image: ['https://gutscheinery.de/Gutscheineerklaert.png'],
      mainEntityOfPage: { '@type': 'WebPage', '@id': articleUrl },
      author: { '@type': 'Organization', name: 'Gutscheinery', url: 'https://gutscheinery.de' },
      publisher: {
        '@type': 'Organization',
        name: 'Gutscheinery',
        logo: { '@type': 'ImageObject', url: 'https://gutscheinery.de/logo.png' },
      },
      articleSection: 'Gutscheine',
      inLanguage: 'de-DE',
      timeRequired: 'PT3M',
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Startseite', item: 'https://gutscheinery.de' },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gutscheinery.de/blog' },
        { '@type': 'ListItem', position: 3, name: 'Mit Gutscheinen mehr Umsatz generieren', item: articleUrl },
      ],
    },
  ],
};

const strategies = [
  {
    title: '1. Bestehende Website-Besuche nutzen',
    body: 'Ein Gutscheinlink auf Ihrer Website macht aus vorhandenem Interesse eine zusätzliche Kaufmöglichkeit. Kundinnen und Kunden können so auch dann kaufen, wenn Ihr Geschäft geschlossen ist. Der Verkauf und Versand können digital abgewickelt werden, ohne dass Sie jeden Kauf manuell bearbeiten müssen.',
  },
  {
    title: '2. Regional online gefunden werden',
    body: 'Viele Menschen suchen gezielt nach einem Geschenk oder einem Erlebnis in ihrer Nähe. Eine gute Produktbeschreibung mit klaren Angaben zu Wert und Einlösung hilft Interessierten bei der Entscheidung. Ein zusätzlicher Verkaufskanal kann Ihre Gutscheine auch Menschen zeigen, die Ihr Geschäft noch nicht kennen.',
  },
  {
    title: '3. Kaufanlässe frühzeitig aufgreifen',
    body: 'Geburtstage, Feiertage und besondere Termine schaffen konkrete Geschenkanlässe. Erinnern Sie Ihre Kundschaft rechtzeitig an passende Gutscheine und machen Sie deutlich, für wen das Angebot geeignet ist. Ein digitaler Gutschein ist besonders praktisch, wenn ein Geschenk kurzfristig gebraucht wird.',
  },
  {
    title: '4. Das Angebot verständlich präsentieren',
    body: 'Bieten Sie nachvollziehbare Beträge oder klar beschriebene Erlebnisse an. Erklären Sie direkt, wie der Gutschein eingelöst wird, ob eine Terminvereinbarung nötig ist und welche Bedingungen gelten. Je leichter das Angebot zu verstehen ist, desto leichter fällt die Kaufentscheidung.',
  },
  {
    title: '5. Den Weg vom Klick bis zum Gutschein verkürzen',
    body: 'Ein einfacher, mobil nutzbarer Bezahlvorgang und eine schnelle Zustellung nehmen Hürden aus dem Kauf. Wenn Gutscheinverkauf, Zahlung und Versand automatisiert sind, sparen Sie zusätzlich Zeit im Tagesgeschäft.',
  },
];

export default function MoreVoucherRevenueArticle() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}
      />
      <Box component="main" sx={{ flex: 1, bgcolor: '#f4f4f4', color: '#222' }}>
        <Box component="header" sx={{ px: { xs: 2.5, md: '7%' }, pt: { xs: 5, md: 7 }, pb: 4 }}>
          <Box sx={{ maxWidth: 860, mx: 'auto' }}>
            <Typography variant="overline" sx={{ color: '#4f46e5', fontWeight: 700, letterSpacing: 1 }}>GUTSCHEINE · RATGEBER</Typography>
            <Typography component="h1" sx={{ mt: 1, fontSize: { xs: '2.25rem', md: '3.25rem' }, lineHeight: 1.12, fontWeight: 750 }}>
              Mit Gutscheinen mehr Umsatz generieren
            </Typography>
            <Typography sx={{ mt: 2, maxWidth: 760, fontSize: { xs: '1rem', md: '1.1rem' }, lineHeight: 1.7, color: '#555' }}>
              Digitale Gutscheine eröffnen lokalen Unternehmen zusätzliche Wege, ihr Angebot zu verkaufen und neue Kundinnen und Kunden zu erreichen. Entscheidend sind ein passender Verkaufskanal, klare Informationen und ein unkomplizierter Kauf.
            </Typography>
            <Typography sx={{ mt: 2, lineHeight: 1.7 }}>
              Für Boutiquen, Buchhandlungen und andere lokale Geschäfte: <Link href="/branchen/einzelhandel">Gutscheinsystem für den Einzelhandel kennenlernen</Link>.
            </Typography>
            <Box sx={{ position: 'relative', width: '100%', maxWidth: 520, aspectRatio: '16 / 9', mt: 3, overflow: 'hidden', borderRadius: 2, bgcolor: '#ededed' }}>
              <Image src="/Gutscheineerklaert.png" alt="Übergabe eines Gutscheins im lokalen Geschäft" fill sizes="(max-width: 600px) 100vw, 520px" style={{ objectFit: 'contain', padding: 8 }} priority />
            </Box>
            <Typography variant="body2" sx={{ mt: 2, color: '#666' }}>Lesezeit: 3 Minuten</Typography>
          </Box>
        </Box>

        <Box component="article" sx={{ px: { xs: 2.5, md: '7%' }, pb: { xs: 6, md: 9 } }}>
          <Box sx={{ maxWidth: 860, mx: 'auto' }}>
            <Typography component="p" sx={{ lineHeight: 1.8, color: '#444' }}>
              Gutscheine können mehr leisten, als einen einzelnen Verkauf vorzuziehen: Sie machen Ihr Angebot verschenkbar, schaffen einen Anlass für einen Besuch und können Menschen mit Ihrem Unternehmen bekannt machen. Mehr Umsatz entsteht jedoch nicht automatisch. Das Potenzial hängt davon ab, wie gut Ihr Gutscheinangebot zu Ihrer Kundschaft passt und wie einfach es zu finden und zu kaufen ist.
            </Typography>

            <RevenuePotentialCalculator />

            <Typography component="h2" sx={{ mt: 6, mb: 2, fontSize: { xs: '1.7rem', md: '2.1rem' }, lineHeight: 1.2, fontWeight: 700 }}>
              Fünf Ansätze für mehr Gutscheinverkäufe
            </Typography>
            {strategies.map((strategy) => (
              <Box key={strategy.title} component="section" sx={{ mt: 3 }}>
                <Typography component="h3" sx={{ fontSize: '1.2rem', fontWeight: 700 }}>{strategy.title}</Typography>
                <Typography component="p" sx={{ mt: 1, lineHeight: 1.8, color: '#444' }}>{strategy.body}</Typography>
              </Box>
            ))}

            <Box component="section" sx={{ mt: 6, pt: 4, borderTop: '1px solid #c9c9c9' }}>
              <Typography component="h2" sx={{ fontSize: { xs: '1.6rem', md: '2rem' }, lineHeight: 1.25, fontWeight: 700 }}>
                Zwei Wege, Gutscheine online zu verkaufen
              </Typography>
              <Typography component="p" sx={{ mt: 2, lineHeight: 1.8, color: '#444' }}>
                Sie können Gutscheine über einen eigenen Link auf Ihrer Website anbieten oder einen zusätzlichen Verkaufskanal nutzen, der regionale Gutscheinangebote sichtbar macht. Beide Wege können sich ergänzen: Der eigene Link nutzt Ihren bestehenden Website-Traffic, während ein weiterer Kanal neue Interessierte erreichen kann.
              </Typography>
              <Typography component="p" sx={{ mt: 1.5, lineHeight: 1.8, color: '#444' }}>
                Wie ein solches Angebot funktioniert und welche Möglichkeiten ein eigenes Gutscheinsystem bietet, erfahren Sie auf unserer Seite{' '}
                <Link href="/gutscheine-erklaert" style={{ color: '#4f46e5', textUnderlineOffset: '3px' }}>Gutscheine online verkaufen</Link>.
              </Typography>
              <Typography component="p" sx={{ mt: 1.5, lineHeight: 1.8, color: '#444' }}>
                Was Sie bei der steuerlichen Einordnung beachten sollten, lesen Sie im Ratgeber{' '}
                <Link href="/blog/gutscheine-umsatzsteuer" style={{ color: '#4f46e5', textUnderlineOffset: '3px' }}>Gutscheine und Umsatzsteuer</Link>.
              </Typography>
            </Box>

            <Box component="section" sx={{ mt: 5, p: { xs: 3, md: 4 }, border: '1px solid #e4e4e4', borderRadius: 2, bgcolor: '#fff' }}>
              <Typography component="h2" sx={{ fontSize: '1.4rem', fontWeight: 700 }}>Wichtig: Potenzial ist keine Garantie</Typography>
              <Typography component="p" sx={{ mt: 1, lineHeight: 1.75, color: '#555' }}>
                Die Beispielrechnung oben dient der ersten Orientierung und stellt keine Umsatzprognose dar. Tatsächliche Ergebnisse werden unter anderem von Branche, Gutscheinwerten, Nachfrage, Reichweite und Kosten des jeweiligen Verkaufskanals beeinflusst.
              </Typography>
            </Box>

            <Box sx={{ mt: 5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
              <ContactRequestButton source="Umsatz-Artikel" variant="contained" sx={{ bgcolor: '#4f46e5', px: 2.5, py: 1.1, borderRadius: 1, textTransform: 'none', '&:hover': { bgcolor: '#4333ca' } }}>
                Kostenlose Potenzialanalyse anfragen
              </ContactRequestButton>
              <Button href="/blog" variant="text" sx={{ color: '#4f46e5', textTransform: 'none' }}>
                Zurück zum Blog
              </Button>
            </Box>
          </Box>
        </Box>
      </Box>
      <HomeFooter interactive={false} />
    </>
  );
}