import styles from './home.module.css';
import Image from 'next/image';
import Link from 'next/link';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import SmartphoneIcon from '@mui/icons-material/Smartphone';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { HomeActionButton } from './HomeExperience';
import { ContactRequestLink } from './components/ContactRequestProvider';

export function HomeHeroCopy() {
  return (
    <>
      <h1 className={`${styles.heroTitle} ${styles.homeHeadline}`}>Ihr Gutscheinsystem.<br /><span>Gutscheine online verkaufen.</span></h1>
      <p className={styles.heroDescription}>Ihr digitales Gutscheinsystem für Verkäufe über Ihre Website. Wir richten alles ein – Ihre Kunden kaufen online, Zahlung und Gutscheinversand laufen automatisch.</p>
    </>
  );
}

export function HomeGeneratorCopy() {
  return (
    <div className={styles.generatorCopy}>
      <p className={styles.eyebrow}>DIREKT AUSPROBIEREN</p>
      <h2 className={styles.generatorTitle}>Direkt sehen, wie es funktioniert</h2>
      <p className={styles.heroDescription}>Website eingeben und in Sekundenschnelle einen persönlichen Gutscheinshop mit Angeboten, Preisen und passendem Bild erhalten.</p>
      <p className={styles.contextLinks}>
        <Link href="/gutscheine-erklaert">So funktioniert unser Gutscheinsystem</Link> – von der Einrichtung bis zum Versand.
        Für lokale Geschäfte zeigen wir konkrete Beispiele zum <Link href="/branchen/einzelhandel">Gutscheinverkauf im Einzelhandel</Link>, für <Link href="/branchen/restaurant">Restaurants</Link> und für <Link href="/branchen/hotel">Hotels</Link>.
      </p>
      <ul className={styles.heroBenefits}>
        {[
          'Angebote und Preise automatisch erkennen',
          'Eigener Gutscheinshop mit passendem Bild',
          'Vorschau-Link sofort zum Teilen',
        ].map((benefit) => (
          <li key={benefit}><CheckCircleIcon /><span>{benefit}</span></li>
        ))}
      </ul>
    </div>
  );
}

export function HomeBenefits() {
  return (
    <section id="vorteile" className={`${styles.section} ${styles.benefits}`}>
      <div className={styles.benefitsInner}>
        <h2>Die smarte Gutschein-Plattform für Ihr Unternehmen</h2>
        <p className={styles.benefitsIntro}>Verkaufen Sie Gutscheine digital – unkompliziert, sicher und mit voller Kontrolle. Keine technischen Vorkenntnisse nötig. Wir kümmern uns um den Rest.</p>
        <div className={styles.benefitGrid}>
          {[
            ['Einfach & zuverlässig', 'Gutscheine erstellen, verwalten und verkaufen – alles zentral an einem Ort.'],
            ['Startbereit in Minuten', 'Keine lange Einrichtung – direkt loslegen und Umsatz steigern.'],
            ['Mehr Umsatz generieren', 'Nutzen Sie das volle Potenzial von digitalen Gutscheinen für Ihr Geschäft.'],
          ].map(([title, description]) => (
            <div key={title} className={styles.benefitItem}>
              <CheckCircleIcon className={styles.benefitIcon} />
              <h3>{title}</h3><p>{description}</p>
            </div>
          ))}
        </div>
        <HomeActionButton action="contact" source="Content-Sektion" className={styles.primaryAction}>Kontakt aufnehmen</HomeActionButton>
      </div>
    </section>
  );
}

export function HomeAppSection() {
  return (
    <section className={`${styles.section} ${styles.appSection}`}>
      <div className={styles.appInner}>
        <div className={styles.appCopy}>
          <p className={styles.eyebrow}>JETZT VERFÜGBAR</p>
          <h2>Gutscheine immer im Griff</h2>
          <p className={styles.appIntro}>Verwalten Sie Ihre Gutscheine professionell – unterwegs, in Echtzeit, von überall.</p>
          <ul className={styles.appFeatures}>
            {['Alle Gutscheine auf einen Blick', 'Einlösungen sofort erfassen', 'Verkaufsstatistiken in Echtzeit', 'QR-Code Scanner integriert'].map((item) => (
              <li key={item}><CheckCircleIcon /><span>{item}</span></li>
            ))}
          </ul>
          <div className={styles.appActions}>
            <a href="https://apps.apple.com/de/app/gutschein-manager/id6757339464" target="_blank" rel="noopener noreferrer" className={styles.appDownload}><SmartphoneIcon />Jetzt herunterladen</a>
            <Link href="/app-info" className={styles.appInfo}>Gutscheine mit dem Gutschein-Manager verwalten</Link>
          </div>
        </div>
        <div className={styles.phoneContainer}>
          <div className={styles.phone}>
            <div className={styles.phoneNotch} />
            <Image src="/image.png" alt="Gutschein-Manager App: Gutscheine und Einlösungen verwalten" width={1206} height={2555} sizes="(max-width: 599px) 232px, 272px" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '36px' }} />
          </div>
        </div>
      </div>
    </section>
  );
}

export function HomeWidgetHeading() {
  return (
    <div className={styles.widgetHeading}>
      <p className={styles.eyebrow}>WIDGET INTEGRATION</p>
      <h2>So sieht es auf Ihrer Website aus</h2>
      <p className={styles.widgetIntro}>Integrieren Sie unser Widget nahtlos in Ihre bestehende Website. Mit nur zwei Zeilen Code – fertig in unter 2 Minuten.</p>
    </div>
  );
}

export function HomeFaq() {
  const items = [
    { question: 'Wie kann ich Gutscheine über eure Plattform verkaufen?', answer: 'Sie erhalten einen individuellen Gutschein-Link oder können diesen direkt in Ihre Website einbinden. Ihre Kunden wählen den Betrag aus, bezahlen online, und erhalten den Gutschein sofort digital – ohne Mehraufwand für Sie.' },
    { question: 'Wie funktioniert die Auszahlung an meinen Shop?', answer: 'Die Einnahmen aus dem Gutscheinverkauf werden automatisch über Stripe an Sie ausgezahlt. Sie sehen jederzeit, wie viele Gutscheine verkauft wurden – transparent und nachvollziehbar.' },
    { question: 'Was kostet mich die Teilnahme?', answer: 'Es gibt keine Einrichtungsgebühr, keine Fixkosten und kein Abo. Wir behalten lediglich eine geringe Provision pro verkauftem Gutschein ein – der Rest gehört Ihnen.' },
    { question: 'Muss ich meine Website umbauen?', answer: 'Nein. Sie können den Gutschein-Link ganz einfach auf Ihrer Website, bei Instagram, Facebook oder Google Business hinterlegen – mit einem Klick buchbar. Alternativ stellen wir Ihnen auf Wunsch auch eine einfache Shop-Seite zur Verfügung.' },
    { question: 'Kann ich meine Gutscheine später anpassen?', answer: 'Ja. Sie können jederzeit den Betrag, das Design oder die Beschreibung ändern – ohne technische Vorkenntnisse. Wir helfen Ihnen gern dabei.' },
    { question: 'Wie schnell erhält der Kunde den Gutschein?', answer: 'Sofort. Der Gutschein wird dem Käufer direkt nach dem Kauf per E-Mail zugestellt – inklusive PDF zum Ausdrucken, falls gewünscht.' },
    { question: 'Ist das rechtlich sicher und steuerlich sauber?', answer: 'Ja. Wir nutzen Stripe als zertifizierten Zahlungsanbieter und stellen dem Kunden eine rechtssichere Rechnung aus. Alle Verkäufe sind in Ihrem Dashboard dokumentiert.' },
  ];
  return (
    <section id="faq" className={`${styles.section} ${styles.faqSection}`}>
      <div className={styles.faqInner}>
        <h2>Häufig gestellte Fragen</h2>
        <div className={styles.faqList}>
          {items.map((item) => (
            <details key={item.question} name="home-faq" className={styles.faqItem}>
              <summary><h3>{item.question}</h3><ExpandMoreIcon /></summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomeFooter({ interactive = true }: { interactive?: boolean }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerGrid}>
        <div className={styles.footerBrand}>
          <h2>GutscheinFabrik</h2>
          <p>Die Plattform für digitale Gutscheine. Einfach. Schnell. Flexibel. Für Unternehmen und Kunden.</p>
        </div>
        <div><h3>Unternehmen</h3><nav aria-label="Unternehmen">{interactive ? <HomeActionButton action="login" className={styles.footerLink}>Für Partner</HomeActionButton> : <Link href="/?login=true">Für Partner</Link>}<Link href="/#vorteile">Vorteile</Link><ContactRequestLink>Kontakt</ContactRequestLink></nav></div>
        <div><h3>Entdecken</h3><nav aria-label="Entdecken"><Link href="/#widget-demo">Demo ansehen</Link><Link href="/branchen">Gutscheinsystem nach Branche</Link><Link href="/app-info">Gutschein-Manager</Link><Link href="/blog">Blog</Link>{interactive ? <HomeActionButton action="cookies" className={styles.footerLink}>Cookie-Einstellungen</HomeActionButton> : <Link href="/?cookie-settings=true">Cookie-Einstellungen</Link>}</nav></div>
        <div><h3>Rechtliches</h3><nav aria-label="Rechtliches"><Link href="/agb">AGB</Link><Link href="/datenschutz">Datenschutz</Link><Link href="/impressum">Impressum</Link></nav></div>
        <div className={styles.footerContact}><h3>Kontakt</h3><p>GutscheinFabrik GbR<br />Leonhard Götz<br />Konrad Blersch<br />Stünzbach 4a<br />Buch am Erlbach</p></div>
      </div>
      <p className={styles.copyright}>© {new Date().getFullYear()} GutscheinFabrik. Alle Rechte vorbehalten.</p>
    </footer>
  );
}