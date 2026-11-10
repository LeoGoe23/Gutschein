import type { Metadata } from 'next';
import GutscheineErklaertContent from './GutscheineErklaertContent';
import { HomeFooter } from '../HomeContent';

export const metadata: Metadata = {
  alternates: { canonical: '/gutscheine-erklaert' },
  title: 'Gutscheinsystem für Unternehmen – Gutscheine online verkaufen',
  description:
    'Gutscheine online verkaufen: Wir erstellen Ihren GutscheinLink und übernehmen Zahlung und Versand. Keine Fixkosten, Provision nur bei Verkauf. Kostenlos ausprobieren.',
};

export default function GutscheineErklaertPage() {
  return (
    <>
      <GutscheineErklaertContent />
      <HomeFooter interactive={false} />
    </>
  );
}
