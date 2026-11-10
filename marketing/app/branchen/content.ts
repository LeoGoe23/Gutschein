export type IndustryPage = {
  slug: string;
  name: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  demoCompany: string;
  demoImage: string;
  demoServices: readonly [{ title: string; amount: number }, ...{ title: string; amount: number }[]];
  demoDesign: { valueSlogan: string; valueDescription: string; serviceSlogan: string };
  benefits: readonly [
    { heading: string; title: string; text: string },
    { heading: string; title: string; text: string },
  ];
  statistics?: {
    heading: string;
    intro: string;
    items: { value: string; title: string; text: string; sourceLabel: string; sourceUrl: string }[];
    takeaway: string;
  };
  example: { heading: string; text: string };
  faqs: { question: string; answer: string }[];
  relatedLinks: { href: string; label: string }[];
};

export const industryPages: readonly IndustryPage[] = [
  {
    slug: 'einzelhandel',
    name: 'Einzelhandel',
    title: 'Gutscheinsystem für den Einzelhandel – Gutscheine online verkaufen',
    description: 'Geschenkgutscheine für Ihr Geschäft online verkaufen – ohne eigenen Onlineshop. GutscheinLink, Zahlung und E-Mail-Versand aus einer Hand. Kostenlose Demo erstellen.',
    heading: 'Gutscheinsystem für den Einzelhandel.',
    intro: 'Steigende Kosten und Konkurrenz im Netz machen den Ladenalltag anspruchsvoll. Lassen Sie Geschenkekäufe nicht an Ihren Öffnungszeiten scheitern: Mit Ihrem GutscheinLink kaufen Kunden online bei Ihrem Geschäft – ohne eigenen Onlineshop.',
    demoCompany: 'Boutique Stadtliebe',
    demoImage: '/Einzelhandel.png',
    demoServices: [
      { title: 'Stilberatung 30 Minuten', amount: 45 },
      { title: 'Personal Shopping 60 Minuten', amount: 75 },
      { title: 'Farbberatung 90 Minuten', amount: 110 },
    ],
    demoDesign: {
      valueSlogan: 'Freude verschenken.',
      valueDescription: 'Lieblingsstücke selbst entdecken.',
      serviceSlogan: 'Ihr neuer\nLieblingslook.',
    },
    benefits: [
      { heading: 'Knappe Margen. Jeder zusätzliche Verkauf zählt.', title: 'Ihre Kosten laufen weiter. Ihr Gutscheinverkauf kann das auch.', text: 'Wareneinkauf, Miete und Personal lassen im Einzelhandel oft wenig Spielraum. Zusätzliche Gutscheinverkäufe können einen echten Unterschied machen: Sie erreichen Geschenkekäufer auch nach Ladenschluss, ohne einen eigenen Onlineshop zu betreiben. Wirklich zusätzlich gewonnene Käufe können zum Ergebnis beitragen – nach Waren-, Zahlungs- und weiteren Kosten.' },
      { heading: 'Ein Gutschein kann mehr als seinen Wert bewegen.', title: '75 € geschenkt. Vielleicht mehr im Einkaufskorb.', text: 'Beim Einlösen entdeckt der Beschenkte Ihr Sortiment und Ihre Beratung. Gefällt ihm mehr, als der Gutschein abdeckt, kann ein zusätzlicher Kauf entstehen – ohne dass Sie dafür einen Rabatt geben müssen. So können Gutscheine neue Kunden und Mehrumsatz bringen. Wie viel davon als Ertrag bleibt, hängt von Ihrer Marge und Ihren Kosten ab.' },
    ],
    statistics: {
      heading: 'Der Einzelhandel steht unter Druck. Geschenke bleiben gefragt.',
      intro: 'Ein GutscheinLink löst nicht alle Herausforderungen Ihres Geschäfts. Er schafft aber einen zusätzlichen Kaufweg: Kunden können Ihr Geschäft auch dann als Geschenk wählen, wenn sie gerade nicht vorbeikommen.',
      items: [
        {
          value: '56 %',
          title: 'erwarten ein schlechteres Weihnachtsgeschäft',
          text: 'Im Nicht-Lebensmittelhandel erwarten 56 % ein schlechteres oder deutlich schlechteres Weihnachtsgeschäft 2026. Grundlage: HDE-Umfrage unter insgesamt 300 Handelsunternehmen. Das ist eine Einschätzung, kein gemessener Umsatzrückgang.',
          sourceLabel: 'HDE · Händlerumfrage, 3. November 2026',
          sourceUrl: 'https://einzelhandel.de/presse/aktuellemeldungen/15420-hde-geht-fuer-november-und-dezember-von-2-umsatzplus-aus-prognose-weihnachtsgeschaeft-im-einzelhandel-trotzt-der-krise',
        },
        {
          value: '262 €',
          title: 'geplante Weihnachtsgeschenkausgaben pro Person',
          text: 'So viel planen Befragte im Durchschnitt für Weihnachtsgeschenke 2026 ein – nahezu unverändert gegenüber 263 € im Vorjahr. Die repräsentative HDE-Verbraucherumfrage umfasst über 2.000 Personen; der Betrag betrifft alle Geschenke, nicht nur Gutscheine.',
          sourceLabel: 'HDE / Handelsblatt Research Institute · 2026',
          sourceUrl: 'https://einzelhandel.de/presse/aktuellemeldungen/15420-hde-geht-fuer-november-und-dezember-von-2-umsatzplus-aus-prognose-weihnachtsgeschaeft-im-einzelhandel-trotzt-der-krise',
        },
        {
          value: '13,5 %',
          title: 'Onlineanteil am Einzelhandelsumsatz',
          text: '2025 entfielen laut HDE 13,5 % des Einzelhandelsumsatzes in Deutschland auf den Onlinehandel. Der Onlineumsatz wuchs um 3,9 %. Die Zahlen beschreiben den gesamten Markt, nicht den Effekt eines Gutscheinsystems.',
          sourceLabel: 'HDE Online-Monitor 2026 · Berichtsjahr 2025',
          sourceUrl: 'https://einzelhandel.de/online-monitor',
        },
      ],
      takeaway: 'Ihr Vorteil: Der Geschenkekauf findet online statt, die Auswahl aus Ihrem Sortiment später im Geschäft. So wird Ihre Website zu einem zusätzlichen Verkaufskanal – mit automatischer Zahlung und Gutscheinzustellung statt zusätzlicher Handarbeit.',
    },
    example: {
      heading: 'Ein Geschenk für die Lieblingsboutique.',
      text: 'Eine Kundin möchte 75 € für Ihre Boutique verschenken. Sie öffnet den GutscheinLink auf Ihrer Website, wählt den Betrag und bezahlt online. Der Gutschein kommt per E-Mail und kann ausgedruckt oder weitergegeben werden. Der Beschenkte besucht später Ihr Geschäft und sucht sich etwas aus Ihrem Sortiment aus.',
    },
    faqs: [
      { question: 'Brauche ich als Einzelhändler einen Onlineshop?', answer: 'Nein. Ihr GutscheinLink führt auf eine eigene Gutschein-Kaufseite. Sie verlinken diese auf Ihrer bestehenden Website. Einen Produktkatalog oder Warenkorb für Ihr Sortiment müssen Sie dafür nicht einrichten.' },
      { question: 'Für welche Geschäfte eignet sich das Gutscheinsystem?', answer: 'Zum Beispiel für Boutiquen, Buchhandlungen, Blumenläden und Geschäfte für Wohnaccessoires. Besonders passend ist ein Wertgutschein, wenn sich der Beschenkte das Produkt später selbst aussuchen soll.' },
      { question: 'Wie kommt der Gutschein beim Kunden an?', answer: 'Nach bestätigter Zahlung wird der digitale Gutschein automatisch erstellt und per E-Mail zugestellt. Er kann als PDF heruntergeladen und ausgedruckt werden.' },
      { question: 'Wie erhalte ich die Einnahmen aus dem Gutscheinverkauf?', answer: 'Die Zahlungsabwicklung läuft über Ihr verbundenes Stripe-Konto. Auszahlungen auf Ihr Bankkonto erfolgen nach dem für dieses Konto geltenden Stripe-Auszahlungsplan, nicht zwingend unmittelbar nach dem Kauf.' },
      { question: 'Wie wird der Gutschein im Geschäft eingelöst?', answer: 'Gutscheine können im Gutschein-Manager verwaltet und als eingelöst erfasst werden. Wie Sie die Einlösung an Ihrer Kasse organisieren, stimmen wir bei der Einrichtung ab. Eine automatische Anbindung an jedes Kassensystem ist damit nicht zugesagt.' },
      { question: 'Was kostet das Gutscheinsystem für Einzelhändler?', answer: 'Es gibt keine Fixkosten und kein Abo. Für Verkäufe über Ihren GutscheinLink fallen ca. 4 % inklusive Zahlungskosten an. Die konkreten Konditionen klären wir vor dem Start mit Ihnen.' },
      { question: 'Sind nicht eingelöste Gutscheine automatisch zusätzlicher Gewinn?', answer: 'Nein. Manche Gutscheine werden später oder gar nicht eingelöst; eine verlässliche Quote für Ihr Geschäft lässt sich daraus nicht ableiten. Bis zur Einlösung oder einer rechtlich wirksamen Beendigung des Anspruchs kann eine Verpflichtung gegenüber dem Gutscheininhaber bestehen. Die steuerliche und buchhalterische Behandlung klären Sie mit Ihrer Steuerberatung. Wir planen den Nutzen nicht mit einer pauschalen Nicht-Einlösungsquote, sondern mit zusätzlichen Kaufmöglichkeiten und automatisierter Abwicklung.' },
    ],
    relatedLinks: [
      { href: '/gutscheine-erklaert', label: 'So funktioniert der GutscheinLink' },
      { href: '/blog/mehr-umsatz-mit-gutscheinen', label: 'Mehr Umsatz mit Gutscheinen: fünf konkrete Ansätze' },
      { href: '/app-info', label: 'Gutscheine im Gutschein-Manager verwalten' },
    ],
  },
];

export function findIndustry(slug: string): IndustryPage | undefined {
  return industryPages.find((industry) => industry.slug === slug);
}
