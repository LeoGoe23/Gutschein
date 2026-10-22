import type { Metadata } from 'next';
import HomeExperience from './HomeExperience';
import { HomeAppSection, HomeBenefits, HomeFaq, HomeFooter, HomeGeneratorCopy, HomeHeroCopy, HomeWidgetHeading } from './HomeContent';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Gutscheinsystem für Ihr Unternehmen – Gutscheine online verkaufen',
    description: 'Digitale Gutscheine direkt über Ihre Website verkaufen – automatisch und ohne Fixkosten.',
    url: '/',
    images: [{ url: '/logo.png', alt: 'Gutscheinery' }],
  },
  title: 'Gutscheinsystem für Ihr Unternehmen – Gutscheine online verkaufen',
  description:
    'Gutscheinery ist Ihr Online-Gutscheinsystem: Verkaufen Sie digitale Gutscheine direkt über Ihre Website – automatisch, ohne Fixkosten und ohne Programmieraufwand.',
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: 'Gutscheinery',
              url: 'https://gutscheinery.de',
              description: 'Digitales Gutscheinsystem für Unternehmen. Automatisierte Gutschein-Verwaltung, Online-Verkauf und sofortige Auszahlung.',
            },
            {
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'Gutscheinery',
              url: 'https://gutscheinery.de',
              logo: 'https://gutscheinery.de/logo.png',
              contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', url: 'https://gutscheinery.de/kontakt' },
            },
            {
              '@context': 'https://schema.org',
              '@type': 'Service',
              name: 'Digitales Gutscheinsystem',
              serviceType: 'Gutschein-Management-System',
              provider: { '@type': 'Organization', name: 'Gutscheinery' },
              areaServed: 'DE',
              url: 'https://gutscheinery.de',
            },
          ]),
        }}
      />
      <HomeExperience heroCopy={<HomeHeroCopy />} generatorCopy={<HomeGeneratorCopy />} benefits={<HomeBenefits />} appSection={<HomeAppSection />} widgetHeading={<HomeWidgetHeading />} faq={<HomeFaq />} footer={<HomeFooter />} />
    </>
  );
}
