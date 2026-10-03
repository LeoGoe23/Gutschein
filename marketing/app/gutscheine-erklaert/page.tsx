import type { Metadata } from 'next';
import GutscheineErklaertContent from './GutscheineErklaertContent';

export const metadata: Metadata = {
  alternates: { canonical: '/gutscheine-erklaert' },
  title: 'Gutscheinsystem für Unternehmen – Gutscheine online verkaufen',
  description:
    'Mit unserem Gutscheinsystem verkaufen Sie Gutscheine online über Ihre Website – gut gemanagte Shops erzielen so bis zu 30% mehr Umsatz. Jetzt kostenlose Analyse anfragen.',
};

export default function GutscheineErklaertPage() {
  return <GutscheineErklaertContent />;
}
