import type { Metadata } from 'next';
import Link from 'next/link';
import { HomeFooter } from '../../HomeContent';
import styles from './article.module.css';

const articlePath = '/blog/gutscheine-umsatzsteuer';
const articleUrl = `https://gutscheinery.de${articlePath}`;
const title = 'Gutscheine und Umsatzsteuer: Einzweck oder Mehrzweck?';
const description = 'Wann fällt Umsatzsteuer auf Gutscheine an? Einzweck- und Mehrzweckgutscheine verständlich erklärt, mit Beispielen für Restaurant, Hotel und Einzelhandel.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: articlePath },
  openGraph: {
    type: 'article',
    title,
    description,
    url: articlePath,
    images: [{ url: '/logo.png', alt: 'Gutscheinery' }],
  },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BlogPosting',
      '@id': `${articleUrl}#article`,
      headline: title,
      description,
      mainEntityOfPage: { '@type': 'WebPage', '@id': articleUrl },
      author: { '@type': 'Organization', name: 'Gutscheinery', url: 'https://gutscheinery.de' },
      publisher: { '@type': 'Organization', name: 'Gutscheinery', logo: { '@type': 'ImageObject', url: 'https://gutscheinery.de/logo.png' } },
      inLanguage: 'de-DE',
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Startseite', item: 'https://gutscheinery.de' },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gutscheinery.de/blog' },
        { '@type': 'ListItem', position: 3, name: title, item: articleUrl },
      ],
    },
  ],
};

export default function VoucherVatArticle() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
      <main className={styles.page}>
        <article className={styles.article}>
          <nav className={styles.breadcrumbs} aria-label="Brotkrumennavigation">
            <Link href="/">Startseite</Link><span aria-hidden="true">/</span>
            <Link href="/blog">Blog</Link><span aria-hidden="true">/</span>
            <span aria-current="page">Gutscheine und Umsatzsteuer</span>
          </nav>
          <header className={styles.header}>
            <p className={styles.eyebrow}>GUTSCHEINE · RATGEBER</p>
            <h1>Gutscheine und Umsatzsteuer: Was Unternehmen wissen müssen</h1>
            <p className={styles.lead}>Wann wird beim Gutscheinverkauf Umsatzsteuer fällig – und wann erst bei der Einlösung? Der Unterschied zwischen Einzweck- und Mehrzweckgutscheinen ist entscheidend. Hier erfahren Sie, worauf es ankommt und wie Sie typische Angebote einordnen.</p>
            <p className={styles.meta}>Stand: <time dateTime="2026-11-25">25. November 2026</time> · Für Unternehmen in Deutschland · Ca. 7 Minuten Lesezeit</p>
          </header>

          <aside className={styles.highlight}>
            <h2>Das Wichtigste in Kürze</h2>
            <ul>
              <li><strong>Einzweckgutschein:</strong> Leistungsort und geschuldete Umsatzsteuer stehen bereits bei der Ausstellung fest. Die Übertragung gilt als Leistung; beim Verkauf im eigenen Namen ist sie grundsätzlich schon zu versteuern.</li>
              <li><strong>Mehrzweckgutschein:</strong> Mindestens eine dieser Angaben steht bei der Ausstellung noch nicht fest. Der Gutscheinverkauf selbst ist grundsätzlich nicht umsatzsteuerbar; die tatsächliche Leistung bei Einlösung ist zu versteuern.</li>
              <li>Ob ein Gutschein ein bestimmtes Produkt oder einen Geldbetrag nennt, entscheidet die Einordnung nicht allein.</li>
            </ul>
            <p>Dieser Artikel bietet allgemeine Orientierung, keine individuelle Steuerberatung. Stimmen Sie Gutscheinbedingungen, Belege und Buchungen vor dem Verkauf mit Ihrer Steuerberatung ab.</p>
          </aside>

          <nav className={styles.contents} aria-label="Inhaltsverzeichnis">
            <h2>In diesem Artikel</h2>
            <ol>
              <li><a href="#unterschied">Einzweck- und Mehrzweckgutscheine unterscheiden</a></li>
              <li><a href="#beispiele">Beispiele für Restaurant, Hotel und Einzelhandel</a></li>
              <li><a href="#belege">Belege, Einlösung und Verfall</a></li>
              <li><a href="#praxis">Checkliste für die Praxis</a></li>
              <li><a href="#fragen">Häufige Fragen</a></li>
              <li><a href="#quellen">Quellen</a></li>
            </ol>
          </nav>

          <section id="unterschied" className={styles.section}>
            <h2>Wann fällt auf einen Gutschein Umsatzsteuer an?</h2>
            <p>Für die umsatzsteuerliche Einordnung kommt es auf die Situation <strong>bei Ausstellung</strong> an: Stehen der Ort der späteren Leistung und die dafür geschuldete Steuer bereits fest? Dann liegt ein Einzweckgutschein vor. Wenn nicht, handelt es sich um einen Mehrzweckgutschein. Die Grundlage ist <a href="https://www.gesetze-im-internet.de/ustg_1980/__3.html">§ 3 Abs. 13–15 Umsatzsteuergesetz (UStG)</a>.</p>
            <p>Gemeint sind hier entgeltlich verkaufte Gutscheine, die als vollständige oder teilweise Gegenleistung für Waren oder Dienstleistungen eingelöst werden können. Ein reiner Rabattcode, der lediglich den Preis senkt, ist umsatzsteuerlich anders zu behandeln.</p>
            <div className={styles.tableWrap}>
              <table>
                <caption>Einzweck und Mehrzweck im Überblick</caption>
                <thead><tr><th scope="col">Frage</th><th scope="col">Einzweckgutschein</th><th scope="col">Mehrzweckgutschein</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Was steht bei Ausstellung fest?</th><td>Leistungsort und geschuldete Steuer</td><td>Leistungsort oder geschuldete Steuer noch nicht</td></tr>
                  <tr><th scope="row">Verkauf im eigenen Namen</th><td>Übertragung gilt als Leistung und ist grundsätzlich zu versteuern</td><td>Gutscheinverkauf selbst grundsätzlich nicht umsatzsteuerbar</td></tr>
                  <tr><th scope="row">Einlösung</th><td>Keine erneute Besteuerung des bereits versteuerten Gutscheinanteils</td><td>Tatsächliche Leistung ist nach den für sie geltenden Regeln zu versteuern</td></tr>
                </tbody>
              </table>
            </div>
            <p>Bei der zeitlichen Zuordnung sind die Besteuerung nach vereinbarten oder vereinnahmten Entgelten sowie Zahlung und Übertragung zu berücksichtigen. Die Details regelt unter anderem <a href="https://www.gesetze-im-internet.de/ustg_1980/__13.html">§ 13 UStG</a>. Die Tabelle beschreibt den üblichen Verkauf durch das eigene Unternehmen, nicht jede Vertriebskette.</p>
          </section>

          <section id="beispiele" className={styles.section}>
            <h2>Einzweck oder Mehrzweck? Drei Praxisbeispiele</h2>
            <p>Die Beispiele gehen von einem in Deutschland ansässigen, regelbesteuerten Unternehmen und einem Verkauf zum Gutschein-Nennwert aus. Entscheidend sind immer das tatsächlich einlösbare Angebot und die Bedingungen bei Ausstellung.</p>
            <h3>Einzelhandel: Gutschein für eine klar abgegrenzte Warengruppe</h3>
            <p>Eine Parfümerie verkauft für 100 € einen Gutschein, der ausschließlich für Parfümartikel in ihren deutschen Filialen gilt. Für die bezeichnete Warengruppe steht die Steuer bei Ausstellung fest: Das kann ein Einzweckgutschein sein. Die Finanzverwaltung führt ein entsprechendes Beispiel in <a href="https://usth.bundesfinanzministerium.de/usth/2022/A-Umsatzsteuergesetz/I-Steuergegenstand-und-Geltungsbereich/Paragraf-3/ae-3-17.html">Abschnitt 3.17 UStAE</a> an.</p>
            <p>Bei 100 € brutto und 19 % Umsatzsteuer entfallen rechnerisch <strong>84,03 € auf das Nettoentgelt und 15,97 € auf die Umsatzsteuer</strong> (100 € × 19 / 119, auf Cent gerundet). Der bereits versteuerte Gutscheinanteil wird bei der Einlösung nicht noch einmal besteuert.</p>
            <h3>Restaurant: Wertgutschein für Speisen und Getränke</h3>
            <p>Ein Restaurant verkauft einen Wertgutschein über 100 €, der für das gesamte Angebot gilt. Erst beim Besuch entscheidet die beschenkte Person, welche Speisen und Getränke sie bestellt. Können damit Leistungen mit unterschiedlichen Steuersätzen bezahlt werden, steht die geschuldete Steuer bei Ausstellung nicht fest: Der Gutschein ist dann ein Mehrzweckgutschein.</p>
            <p>Seit dem 1. Januar 2026 gilt für Restaurant- und Verpflegungsdienstleistungen grundsätzlich der ermäßigte Satz von 7 %, ausgenommen die Abgabe von Getränken. Für Getränke gilt regelmäßig 19 %; Ausnahmen sind möglich. Grundlage ist <a href="https://www.gesetze-im-internet.de/ustg_1980/__12.html">§ 12 Abs. 2 Nr. 15 UStG</a>. Bei Einlösung kommt es auf die tatsächlich erbrachten Leistungen an.</p>
            <h3>Hotel: Wertgutschein für verschiedene Leistungen</h3>
            <p>Ein Hotel verkauft einen Gutschein über 150 €, der wahlweise für Übernachtung, Restaurant oder andere Angebote eingesetzt werden kann. Sind darunter Leistungen mit unterschiedlichen Steuersätzen und steht bei Ausstellung nicht fest, wofür der Gutschein eingesetzt wird, ist er regelmäßig ein Mehrzweckgutschein. Die tatsächliche Leistung wird bei Einlösung nach den für sie geltenden Regeln versteuert.</p>
            <p>Ein Gutschein, der nur eine genau abgegrenzte Übernachtungsleistung umfasst, kann dagegen ein Einzweckgutschein sein, wenn Leistungsort und Steuer feststehen. Gerade bei Paketen mit Frühstück oder weiteren Leistungen muss geprüft werden, welche Leistungen enthalten sind und wie sie steuerlich zu behandeln sind.</p>
            <div className={styles.highlight}><p><strong>Wichtig:</strong> Ein Wertgutschein ist nicht automatisch ein Mehrzweckgutschein. Auch ein Gutschein mit festem Geldbetrag kann ein Einzweckgutschein sein, wenn die einlösbaren Leistungen und ihre steuerliche Behandlung hinreichend bestimmt sind.</p></div>
          </section>

          <section id="belege" className={styles.section}>
            <h2>Umsatzsteuer auf dem Gutschein oder Beleg ausweisen?</h2>
            <p>Bei einem Mehrzweckgutschein wird der spätere steuerpflichtige Umsatz erst durch die tatsächliche Leistung ausgelöst. Weisen Sie deshalb auf einem Verkaufsbeleg nicht vorschnell Umsatzsteuer aus, als wäre die Leistung bereits erbracht. Bei einem Einzweckgutschein ist die Übertragung anders zu behandeln; die richtige Rechnungsstellung hängt vom konkreten Sachverhalt ab.</p>
            <p>Ein unrichtiger oder unberechtigter Steuerausweis kann zusätzliche Steuerschulden auslösen. Besprechen Sie deshalb Gutscheindokumente, Verkaufsbelege und die Rechnung bei Einlösung mit Ihrer Steuerberatung. Siehe <a href="https://www.gesetze-im-internet.de/ustg_1980/__14c.html">§ 14c UStG</a>.</p>
            <h3>Teileinlösung und Zuzahlung</h3>
            <p>Wird nur ein Teil eines Mehrzweckgutscheins eingelöst, ist die tatsächlich erbrachte Leistung nach den für sie geltenden Regeln zu versteuern. Ein Restguthaben sollte nachvollziehbar dokumentiert werden. Bei einem Einzweckgutschein wird der bereits versteuerte Gutscheinanteil nicht erneut versteuert; eine zusätzliche Zahlung für die Leistung ist gesondert zu berücksichtigen.</p>
            <h3>Was passiert bei Verfall oder Erstattung?</h3>
            <p>Wird ein Einzweckgutschein nicht eingelöst, bleibt es laut Finanzverwaltung grundsätzlich bei der Besteuerung der Übertragung. Bei ausnahmsweiser Rückerstattung kann eine Berichtigung erforderlich sein. Bei einem Mehrzweckgutschein ist die vorherige Übertragung grundsätzlich nicht umsatzsteuerbar; bleibt die Einlösung vollständig aus, fehlt die tatsächliche Leistung. Rückerstattungen, Teilbeträge und die Frage, ob ein Anspruch tatsächlich erloschen ist, sollten Sie individuell prüfen lassen.</p>
          </section>

          <section id="praxis" className={styles.section}>
            <h2>Checkliste: Gutscheine steuerlich sauber vorbereiten</h2>
            <ol>
              <li><strong>Angebot festlegen:</strong> Welche Waren oder Leistungen dürfen mit dem Gutschein bezahlt werden? Wo ist er einlösbar?</li>
              <li><strong>Einordnung prüfen:</strong> Stehen Leistungsort und geschuldete Steuer bereits bei Ausstellung fest? Der Betrag oder die Bezeichnung allein genügt nicht.</li>
              <li><strong>Belege abstimmen:</strong> Verkaufsbeleg, Rechnungen und Umsatzsteuerausweis mit der Steuerberatung prüfen.</li>
              <li><strong>Verkäufe und Einlösungen dokumentieren:</strong> Gutscheinart, Verkauf, Einlösung, Restbetrag, Zuzahlungen und Erstattungen nachvollziehbar festhalten.</li>
              <li><strong>Sonderfälle klären:</strong> Kleinunternehmerregelung, Vertrieb über Dritte, grenzüberschreitende Einlösung und gemischte Angebote können eine gesonderte Prüfung erfordern.</li>
            </ol>
            <p>Mit dem <Link href="/gutscheine-erklaert">GutscheinLink von Gutscheinery</Link> können Sie Gutscheine online verkaufen und deren Einlösung verwalten. Die steuerliche Einordnung und Buchung des jeweiligen Angebots ersetzt das System nicht. Mehr zum Einsatz erfahren Sie auf unseren Seiten zum <Link href="/branchen/restaurant">Gutscheinsystem für Restaurants</Link> und zum <Link href="/branchen/hotel">Gutscheinsystem für Hotels</Link>.</p>
          </section>

          <section id="fragen" className={styles.section}>
            <h2>Häufige Fragen zu Gutscheinen und Umsatzsteuer</h2>
            <h3>Sind Gutscheine umsatzsteuerfrei?</h3>
            <p>Nicht pauschal. Die Ausgabe eines Mehrzweckgutscheins ist grundsätzlich nicht umsatzsteuerbar; die spätere Leistung kann steuerpflichtig sein. Bei einem Einzweckgutschein gilt schon die Übertragung als Leistung. „Nicht umsatzsteuerbar“ und „steuerfrei“ sind unterschiedliche Begriffe.</p>
            <h3>Gilt das auch für Kleinunternehmer?</h3>
            <p>Für Unternehmer, die die Kleinunternehmerregelung tatsächlich anwenden, gelten besondere Regeln zur Steuerbefreiung und Rechnungsstellung. Die Einordnung eines Gutscheins sollte trotzdem anhand seines Inhalts geprüft werden. Näheres steht in <a href="https://www.gesetze-im-internet.de/ustg_1980/__19.html">§ 19 UStG</a>; lassen Sie Ihren Fall individuell beurteilen.</p>
            <h3>Ist ein Restaurantgutschein immer ein Mehrzweckgutschein?</h3>
            <p>Nein. Kann er für unterschiedlich besteuerte Speisen und Getränke verwendet werden, ist er häufig ein Mehrzweckgutschein. Ein hinreichend konkret bestimmtes Angebot kann dagegen ein Einzweckgutschein sein, wenn Leistungsort und geschuldete Steuer bei Ausstellung feststehen. Bei festgelegten Leistungspaketen ist die steuerliche Behandlung der einzelnen Bestandteile zu prüfen.</p>
            <h3>Was gilt beim Verkauf über eine Plattform?</h3>
            <p>Es kommt unter anderem darauf an, ob ein Beteiligter im eigenen oder fremden Namen handelt und welche Leistungen und Vergütungen vereinbart sind. Provisionen oder Vermittlungsleistungen können eigenständig umsatzsteuerpflichtig sein. Für bestimmte Vertriebsketten von Mehrzweckgutscheinen hat das BMF seine Verwaltungsauffassung 2026 konkretisiert. Stimmen Sie die konkrete Abrechnung mit Ihrer Steuerberatung ab.</p>
          </section>

          <section id="quellen" className={`${styles.section} ${styles.sources}`}>
            <h2>Quellen und Rechtsgrundlagen</h2>
            <ul>
              <li><a href="https://www.gesetze-im-internet.de/ustg_1980/__3.html">Umsatzsteuergesetz § 3 Abs. 13–15: Einzweck- und Mehrzweckgutscheine</a></li>
              <li><a href="https://www.gesetze-im-internet.de/ustg_1980/__10.html">Umsatzsteuergesetz § 10: Bemessungsgrundlage</a> und <a href="https://www.gesetze-im-internet.de/ustg_1980/__13.html">§ 13: Entstehung der Steuer</a></li>
              <li><a href="https://www.gesetze-im-internet.de/ustg_1980/__12.html">Umsatzsteuergesetz § 12: Steuersätze</a>, <a href="https://www.gesetze-im-internet.de/ustg_1980/__14c.html">§ 14c: unrichtiger Steuerausweis</a> und <a href="https://www.gesetze-im-internet.de/ustg_1980/__19.html">§ 19: Kleinunternehmer</a></li>
              <li><a href="https://usth.bundesfinanzministerium.de/usth/2022/A-Umsatzsteuergesetz/I-Steuergegenstand-und-Geltungsbereich/Paragraf-3/ae-3-17.html">BMF, Umsatzsteuer-Anwendungserlass Abschnitt 3.17: Einzweck- und Mehrzweck-Gutscheine</a> – ältere Handbuchfassung; Steuersätze in historischen Beispielen können vom aktuellen Recht abweichen.</li>
              <li><a href="https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Steuerarten/Umsatzsteuer/Umsatzsteuer-Anwendungserlass/2026-04-29-mehrzweck-gutscheine.pdf?__blob=publicationFile&amp;v=1">BMF-Schreiben vom 29. April 2026: Mittelpersonen in Vertriebsketten für Mehrzweckgutscheine (PDF)</a></li>
            </ul>
            <p>Rechtsstand: 25. November 2026. Gesetze und Verwaltungsauffassungen können sich ändern; dieser Beitrag ersetzt keine auf Ihren Einzelfall bezogene Beratung.</p>
          </section>
          <p className={styles.back}><Link href="/blog">← Zurück zum Blog</Link></p>
        </article>
      </main>
      <HomeFooter interactive={false} />
    </>
  );
}
