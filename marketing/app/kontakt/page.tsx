import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  alternates: { canonical: '/kontakt' },
  title: 'Kontakt',
  description:
    'Kontaktieren Sie Gutscheinery für digitale Gutscheinlösungen. Telefon: 015776394652 | E-Mail: gutscheinfabrik@gmail.com. Kostenlose Beratung!',
};

export default function KontaktPage() {
  redirect('/?contact=true');
}
