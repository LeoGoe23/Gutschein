import Link from 'next/link';
import DemoShopGenerator from '../components/DemoShopGenerator';
import { CheckoutLaptop, IndustryBenefits, PurchaseFlow, RecoverClubShowcase, StepExplorer } from '../gutscheine-erklaert/GutscheineErklaertContent';
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import heroStyles from '../gutscheine-erklaert/hero.module.css';
import cardStyles from '../gutscheine-erklaert/whyUs.module.css';
import type { IndustryPage } from './content';
import styles from './landing.module.css';

export default function IndustryLandingPage({ industry }: { industry: IndustryPage }) {
  const url = `https://gutscheinery.de/branchen/${industry.slug}`;
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': url,
        url,
        name: industry.title,
        description: industry.description,
        inLanguage: 'de-DE',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Startseite', item: 'https://gutscheinery.de' },
          { '@type': 'ListItem', position: 2, name: 'Branchen', item: 'https://gutscheinery.de/branchen' },
          { '@type': 'ListItem', position: 3, name: industry.name, item: url },
        ],
      },
    ],
  };

  return (
    <main className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
      <div className={styles.container}>
        <nav aria-label="Brotkrumennavigation" className={styles.breadcrumbs}>
          <Link href="/">Startseite</Link><span aria-hidden="true">/</span>
          <Link href="/branchen">Branchen</Link><span aria-hidden="true">/</span>
          <span aria-current="page">{industry.name}</span>
        </nav>
      </div>
      <section className={heroStyles.hero} aria-labelledby="industry-heading">
        <div className={heroStyles.copy}>
          <p className={styles.eyebrow}>Für Ihr Geschäft. Für Ihre Kunden.</p>
          <h1 id="industry-heading" className={heroStyles.title}>{industry.heading}</h1>
          <p className={heroStyles.description}>{industry.intro}</p>
          <a href="#eigene-demo" className={styles.primary}>Eigenen DemoLink erstellen →</a>
          <p className={styles.note}>Keine Fixkosten. Kein Abo. Provision nur bei Verkauf.</p>
        </div>
        <CheckoutLaptop companyName={industry.demoCompany} imageSrc={industry.demoImage} services={industry.demoServices} />
      </section>
      <IndustryBenefits companyName={industry.demoCompany} imageSrc={industry.demoImage} tagline={industry.showcase.tagline} headline={industry.showcase.headline} services={industry.demoServices}>
        {industry.benefits.map((benefit, index) => (
          <section aria-labelledby={`industry-benefit-${index}`} key={benefit.heading}>
            <h2 id={`industry-benefit-${index}`} className={cardStyles.heading}>{benefit.heading}</h2>
            <article className={cardStyles.card}>
              <div className={`${cardStyles.copy} ${cardStyles.systemCopy}`}>
                <h3>{benefit.title}</h3>
                <p className={cardStyles.description}>{benefit.text}</p>
              </div>
              <div className={`${cardStyles.visual} ${cardStyles.automatic}`}>
                {index === 0 ? (
                  <div className={styles.retailGift}>
                    <CardGiftcardOutlinedIcon aria-hidden="true" />
                    <span>{industry.benefitVisuals[0].label}</span>
                    <strong>75 €</strong>
                    <p>{industry.benefitVisuals[0].note}</p>
                    <div className={styles.assortment}>{industry.benefitVisuals[0].steps.map((step) => <span key={step}>{step}</span>)}</div>
                  </div>
                ) : (
                  <div className={styles.retailVisit}>
                    <div className={styles.retailJourney}>
                      <div><CardGiftcardOutlinedIcon aria-hidden="true" /><span>{industry.benefitVisuals[1].from}</span></div>
                      <ArrowForwardIcon aria-hidden="true" />
                      <div><StorefrontOutlinedIcon aria-hidden="true" /><span>{industry.benefitVisuals[1].to}</span></div>
                    </div>
                    <strong>{industry.benefitVisuals[1].headline[0]}<br />{industry.benefitVisuals[1].headline[1]}</strong>
                    <p>{industry.benefitVisuals[1].text}</p>
                  </div>
                )}
              </div>
            </article>
          </section>
        ))}
      </IndustryBenefits>
      <div className={styles.container}>
        {industry.statistics && (
          <section className={styles.section} aria-labelledby="statistics-heading">
            <h2 id="statistics-heading">{industry.statistics.heading}</h2>
            <p className={styles.body}>{industry.statistics.intro}</p>
            <div className={`${styles.cards} ${styles.statisticsCards}`}>
              {industry.statistics.items.map((statistic) => (
                <article className={`${styles.card} ${styles.statistic}`} key={statistic.title}>
                  <p className={styles.statisticValue}>{statistic.value}</p>
                  <h3>{statistic.title}</h3>
                  <p>{statistic.text}</p>
                  <a className={styles.statisticSource} href={statistic.sourceUrl} target="_blank" rel="noopener noreferrer">{statistic.sourceLabel} ↗</a>
                </article>
              ))}
            </div>
            <p className={styles.statisticsTakeaway}>{industry.statistics.takeaway}</p>
            {industry.statistics.note && <p className={styles.note}>{industry.statistics.note}</p>}
          </section>
        )}
        <section className={styles.section} aria-labelledby="example-heading">
          <div><h2 id="example-heading">{industry.example.heading}</h2><p className={styles.body}>{industry.example.text}</p></div>
        </section>
      </div>
      <RecoverClubShowcase attribution="Kundenstimme aus dem Freizeitbereich." />
      <PurchaseFlow payoutText="Die Einnahmen laufen über Ihr Stripe-Konto. Die Auszahlung erfolgt nach Ihrem Stripe-Auszahlungsplan." />
      <StepExplorer example={{
        companyName: industry.demoCompany,
        imageSrc: industry.demoImage,
        serviceTitle: industry.demoServices[0].title,
        serviceAmount: industry.demoServices[0].amount,
        ...industry.demoDesign,
      }} />
      <div className={styles.container}>
        <section className={styles.section} aria-labelledby="faq-heading">
          <h2 id="faq-heading">Fragen zum Gutscheinsystem für {industry.name}.</h2>
          {industry.faqs.map((faq) => (
            <details key={faq.question} className={styles.faq}>
              <summary>{faq.question}</summary>
              <p>{faq.answer}{faq.link && <> <Link href={faq.link.href}>{faq.link.label} →</Link></>}</p>
            </details>
          ))}
        </section>
        <section id="eigene-demo" className={`${styles.section} ${styles.split} ${styles.generator}`} aria-labelledby="demo-heading">
          <div><h2 id="demo-heading">Eigenen DemoLink erstellen.</h2><p className={styles.body}>Geben Sie Ihre Website ein und sehen Sie, wie Ihr eigener GutscheinLink aussehen kann. Die Vorschau ist kostenlos und unverbindlich.</p></div>
          <div className={styles.generatorForm}><DemoShopGenerator compact hideHeader /></div>
        </section>
        <nav className={styles.section} aria-label="Weiterführende Informationen">
          <h2>Mehr über Ihren Gutscheinverkauf.</h2>
          <ul className={styles.links}>
            {industry.relatedLinks.map((link) => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}
            <li><Link href="/branchen">Alle Branchen ansehen</Link></li>
            <li><Link href="/kontakt">Persönliche Beratung für Ihr Geschäft</Link></li>
          </ul>
        </nav>
      </div>
    </main>
  );
}
