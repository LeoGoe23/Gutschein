import type { Metadata } from 'next';
import Link from 'next/link';
import { industryPages } from './content';
import styles from './landing.module.css';

export const metadata: Metadata = {
  title: 'Gutscheinsystem nach Branche – Gutscheinverkauf für Ihr Geschäft',
  description: 'Finden Sie das passende Gutscheinsystem für Ihre Branche – für Einzelhandel, Restaurants und Hotels. Entdecken Sie den Online-Gutscheinverkauf und erstellen Sie Ihre kostenlose Demo.',
  alternates: { canonical: '/branchen' },
  openGraph: { title: 'Gutscheinsystem nach Branche', description: 'Online-Gutscheinverkauf für Ihr Geschäft.', url: '/branchen' },
};

export default function IndustriesPage() {
  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.breadcrumbs} aria-label="Brotkrumennavigation">
          <Link href="/">Startseite</Link><span aria-hidden="true">/</span><span aria-current="page">Branchen</span>
        </nav>
        <header className={styles.hubHero}>
          <h1>Ein Gutscheinsystem für Ihre Branche.</h1>
          <p className={styles.intro}>Jedes Geschäft ist anders. Hier sehen Sie, wie der GutscheinLink zu Ihrem Angebot und zum Kaufverhalten Ihrer Kunden passt – mit konkreten Beispielen und einer interaktiven Vorschau.</p>
        </header>
        <section className={styles.section} aria-labelledby="industries-heading">
          <h2 id="industries-heading">Für Ihr Geschäft entdecken.</h2>
          <div className={styles.cards}>
            {industryPages.map((industry) => (
              <article key={industry.slug} className={styles.card}>
                <h3>Gutscheinsystem für {industry.name}</h3>
                <p>{industry.description}</p>
                <Link href={`/branchen/${industry.slug}`} className={styles.cardLink}>Für {industry.name} ansehen →</Link>
              </article>
            ))}
          </div>
        </section>
        <section className={styles.section}>
          <h2>Ihre Branche ist noch nicht dabei?</h2>
          <p className={styles.body}>Der GutscheinLink lässt sich auch für andere Unternehmen einrichten. Wir besprechen persönlich, wie Ihr Angebot online verkauft werden kann.</p>
          <Link className={styles.cardLink} href="/kontakt">Über Ihr Unternehmen sprechen →</Link><br />
          <Link className={styles.cardLink} href="/gutscheine-erklaert">Den GutscheinLink kennenlernen →</Link>
        </section>
      </div>
    </main>
  );
}
