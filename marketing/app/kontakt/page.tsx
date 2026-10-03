import type { Metadata } from 'next';
import ContactForm from './ContactForm';

export const metadata: Metadata = {
  alternates: { canonical: '/kontakt' },
  title: 'Kontakt',
  description:
    'Kontaktieren Sie Gutscheinery für digitale Gutscheinlösungen. Telefon: 015776394652 | E-Mail: gutscheinfabrik@gmail.com. Kostenlose Beratung!',
};

export default function KontaktPage() {
  return <ContactForm />;
}
