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
  demoDesign: { valueSlogan: string; valueDescription: string; serviceSlogan: string; website: string };
  showcase: { tagline: string; headline: string };
  benefitVisuals: readonly [
    { label: string; note: string; steps: readonly [string, string, string] },
    { from: string; to: string; headline: readonly [string, string]; text: string },
  ];
  benefits: readonly [
    { heading: string; title: string; text: string },
    { heading: string; title: string; text: string },
  ];
  statistics?: {
    heading: string;
    intro: string;
    items: { value: string; title: string; text: string; sourceLabel: string; sourceUrl: string }[];
    takeaway: string;
    note?: string;
  };
  example: { heading: string; text: string };
  faqs: { question: string; answer: string; link?: { href: string; label: string } }[];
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
      website: 'www.ihr-geschaeft.example',
    },
    showcase: { tagline: 'Ihr Geschäft vor Ort', headline: 'Lieblingsstücke.\nFür Sie.' },
    benefitVisuals: [
      {
        label: 'Zusätzliche Geschenkekäufe für Ihr Geschäft.',
        note: 'Auch nach Ladenschluss. Ohne eigenen Onlineshop.',
        steps: ['Online gekauft', 'Automatisch zugestellt', 'Bei Ihnen eingelöst'],
      },
      {
        from: 'Online verschenkt',
        to: 'Vor Ort eingelöst',
        headline: ['Der Gutschein ist der Anfang.', 'Nicht die Grenze des Einkaufs.'],
        text: 'Lieblingsstücke entdecken und bei Bedarf die Differenz zuzahlen – ohne Rabatt auf Ihr Sortiment.',
      },
    ],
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
      note: 'Marktdaten sind keine Umsatzgarantie für Ihr Geschäft. Quellenstand: November 2026.',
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
  {
    slug: 'restaurant',
    name: 'Restaurants',
    title: 'Gutscheinsystem für Restaurants – Gutscheine online verkaufen',
    description: 'Restaurantgutscheine online verkaufen: Gäste kaufen Wert- oder Menügutscheine auf Ihrer Website, Zahlung und E-Mail-Versand laufen automatisch. Kostenlose Demo erstellen.',
    heading: 'Gutscheinsystem für Ihr Restaurant.',
    intro: 'Ein Essen zu verschenken ist eine der beliebtesten Geschenkideen – aber wer anruft, während Ihre Küche arbeitet? Mit Ihrem GutscheinLink kaufen Gäste Restaurantgutscheine rund um die Uhr online. Sie müssen nichts schreiben, drucken oder verschicken.',
    demoCompany: 'Restaurant Zur Linde',
    demoImage: '/Einzelhandel.png',
    demoServices: [
      { title: 'Brunch für 2 Personen', amount: 49 },
      { title: 'Drei-Gänge-Menü für 2 Personen', amount: 89 },
      { title: 'Genießer-Menü mit Weinbegleitung für 2', amount: 149 },
    ],
    demoDesign: {
      valueSlogan: 'Genuss verschenken.',
      valueDescription: 'Ein Abend an Ihrem Tisch.',
      serviceSlogan: 'Ein Abend\nzum Genießen.',
      website: 'www.ihr-restaurant.example',
    },
    showcase: { tagline: 'Ihr Restaurant vor Ort', headline: 'Genuss.\nZum Verschenken.' },
    benefitVisuals: [
      {
        label: 'Zusätzliche Gutscheinverkäufe für Ihr Restaurant.',
        note: 'Auch außerhalb der Servicezeiten. Ohne Telefon und Papierkram.',
        steps: ['Online gekauft', 'Automatisch zugestellt', 'Bei Ihnen eingelöst'],
      },
      {
        from: 'Online verschenkt',
        to: 'Am Tisch eingelöst',
        headline: ['Der Gutschein bringt einen neuen Gast.', 'Und vielleicht einen Stammgast.'],
        text: 'Der Beschenkte lernt Ihre Küche kennen. Bestellt er mehr, als der Gutschein abdeckt, zahlt er die Differenz selbst – ohne Rabatt von Ihnen.',
      },
    ],
    benefits: [
      { heading: 'Gutscheine verkaufen, auch wenn die Küche voll ist.', title: 'Geschenke kaufen Gäste, wenn sie Zeit haben. Nicht, wenn Sie Zeit haben.', text: 'Im Service bleibt keine Zeit, Gutscheine auszustellen, und am Telefon oder per Nachricht gehen Anfragen schnell unter. Über Ihren GutscheinLink kaufen Gäste selbst: Betrag oder Menü wählen, online bezahlen, den Gutschein per E-Mail erhalten. Die Abwicklung läuft automatisch, Sie schreiben und verschicken nichts per Hand.' },
      { heading: 'Ein Gutschein kann mehr bewegen als seinen Wert.', title: 'Ein Menü verschenkt. Ein neuer Gast gewonnen.', text: 'Beschenkte sind oft Menschen, die Ihr Restaurant noch nicht kennen. Beim Einlösen lernen sie Ihre Küche und Ihr Haus kennen. Bestellen sie mehr als den Gutscheinwert, entsteht zusätzlicher Umsatz, ohne dass Sie dafür einen Rabatt geben. Wie viel davon als Ertrag bleibt, hängt von Ihren Kosten ab.' },
    ],
    statistics: {
      heading: 'Restaurantgutscheine treffen auf Nachfrage.',
      intro: 'Ein gemeinsames Essen ist eine Geschenkidee. Mit einem Online-Gutschein machen Sie Ihr Restaurant auch für Geschenkekäufer im Netz zugänglich.',
      items: [
        {
          value: '25 %',
          title: 'haben schon Restaurantgutscheine verschenkt',
          text: 'In einer YouGov-Umfrage aus dem Jahr 2024 gab ein Viertel der Befragten in Deutschland an, schon einmal einen Restaurantgutschein verschenkt zu haben.',
          sourceLabel: 'YouGov / Statista · 2024',
          sourceUrl: 'https://yougov.com/de-de/artikel/51039-jeder-dritte-deutsche-verschenkt-zu-weihnachten-dieses-jahre-einen-gutschein',
        },
        {
          value: '33 %',
          title: 'planten Gutscheine zu Weihnachten',
          text: 'Ein Drittel der Befragten in Deutschland wollte laut YouGov zu Weihnachten 2024 Geschenkgutscheine verschenken – unabhängig von der Gutscheinart.',
          sourceLabel: 'YouGov / Statista · 2024',
          sourceUrl: 'https://yougov.com/de-de/artikel/51039-jeder-dritte-deutsche-verschenkt-zu-weihnachten-dieses-jahre-einen-gutschein',
        },
        {
          value: '73 %',
          title: 'bestellen Weihnachtsgeschenke online',
          text: 'In einer Bitkom-Umfrage 2025 gaben 73 % der Befragten ab 16 Jahren in Deutschland an, in diesem Jahr Weihnachtsgeschenke online zu bestellen. Die Zahl bezieht sich auf Geschenke allgemein.',
          sourceLabel: 'Bitkom · 2025',
          sourceUrl: 'https://www.bitkom.org/Presse/Presseinformation/Drei-Viertel-besorgen-Weihnachtsgeschenke-online',
        },
      ],
      takeaway: 'Mit einem GutscheinLink machen Sie Ihr Restaurant als Geschenk online verfügbar – vom letzten Moment vor Weihnachten bis zum nächsten Geburtstag.',
    },
    example: {
      heading: 'Ein Abend zu zweit als Geschenk.',
      text: 'Ein Gast möchte seinen Eltern zum Hochzeitstag ein Abendessen schenken. Er öffnet den GutscheinLink auf Ihrer Website, wählt das Drei-Gänge-Menü für zwei Personen und bezahlt online. Der Gutschein kommt per E-Mail und kann ausgedruckt oder digital weitergegeben werden. Die Eltern reservieren später einen Tisch und lösen den Gutschein bei Ihnen ein.',
    },
    faqs: [
      { question: 'Welche Gutscheine kann ich als Restaurant anbieten?', answer: 'Sie können Wertgutscheine mit frei wählbarem Betrag und Leistungsgutscheine anbieten, zum Beispiel ein Menü für zwei Personen oder einen Brunch. Beide Arten lassen sich in Ihrem GutscheinLink kombinieren.' },
      { question: 'Brauche ich dafür einen Onlineshop oder eine eigene Programmierung?', answer: 'Nein. Ihr GutscheinLink führt auf eine eigene Gutschein-Kaufseite, die Sie auf Ihrer bestehenden Website, in Ihren Social-Media-Profilen oder per QR-Code verlinken. Sie müssen keinen Shop und keinen Warenkorb einrichten.' },
      { question: 'Wie kommt der Gutschein zum Gast?', answer: 'Nach bestätigter Zahlung wird der digitale Gutschein automatisch erstellt und per E-Mail zugestellt. Er kann als PDF heruntergeladen und ausgedruckt werden, etwa zum Verschenken am Tisch.' },
      { question: 'Wie wird der Gutschein im Restaurant eingelöst?', answer: 'Gutscheine können im Gutschein-Manager verwaltet und als eingelöst erfasst werden. Wie Ihr Service die Einlösung am Tisch oder an der Kasse organisiert, stimmen wir bei der Einrichtung ab. Eine automatische Anbindung an jedes Kassensystem ist damit nicht zugesagt.' },
      { question: 'Wie erhalte ich die Einnahmen aus dem Gutscheinverkauf?', answer: 'Die Zahlungsabwicklung läuft über Ihr verbundenes Stripe-Konto. Auszahlungen auf Ihr Bankkonto erfolgen nach dem für dieses Konto geltenden Stripe-Auszahlungsplan, nicht zwingend unmittelbar nach dem Kauf.' },
      { question: 'Was kostet das Gutscheinsystem für Restaurants?', answer: 'Es gibt keine Fixkosten und kein Abo. Für Verkäufe über Ihren GutscheinLink fallen ca. 4 % inklusive Zahlungskosten an. Die konkreten Konditionen klären wir vor dem Start mit Ihnen.' },
      { question: 'Wie wird ein Restaurantgutschein steuerlich und buchhalterisch behandelt?', answer: 'Das hängt von der Art des Gutscheins und Ihrer Situation ab, zum Beispiel davon, ob die Leistung bei Ausstellung schon eindeutig feststeht. Das Gutscheinsystem ersetzt keine Steuerberatung. Bitte klären Sie die Behandlung mit Ihrer Steuerberatung, bevor Sie Gutscheine verkaufen.', link: { href: '/blog/gutscheine-umsatzsteuer', label: 'Mehr über Gutscheine und Umsatzsteuer erfahren' } },
    ],
    relatedLinks: [
      { href: '/gutscheine-erklaert', label: 'So funktioniert der GutscheinLink' },
      { href: '/blog/mehr-umsatz-mit-gutscheinen', label: 'Mehr Umsatz mit Gutscheinen: fünf konkrete Ansätze' },
      { href: '/app-info', label: 'Gutscheine im Gutschein-Manager verwalten' },
    ],
  },
  {
    slug: 'hotel',
    name: 'Hotels',
    title: 'Gutscheinsystem für Hotels – Hotelgutscheine online verkaufen',
    description: 'Hotelgutscheine online verkaufen: Wert- und Leistungsgutscheine für Übernachtung, Wellness oder Frühstück. Zahlung und Versand automatisch. Kostenlose Demo erstellen.',
    heading: 'Gutscheinsystem für Ihr Hotel.',
    intro: 'Eine Auszeit zu verschenken ist beliebt – besonders zu Weihnachten, zum Geburtstag oder zum Jubiläum. Mit Ihrem GutscheinLink kaufen Gäste Hotelgutscheine direkt auf Ihrer Website, ohne Anruf und ohne Mailverkehr. Sie müssen nichts schreiben, drucken oder verschicken.',
    demoCompany: 'Hotel Lindenhof',
    demoImage: '/Hotel.png',
    demoServices: [
      { title: 'Frühstück für 2 Personen', amount: 39 },
      { title: 'Wellness-Tag für 2 Personen', amount: 119 },
      { title: 'Übernachtung im Doppelzimmer mit Frühstück', amount: 179 },
    ],
    demoDesign: {
      valueSlogan: 'Eine Auszeit schenken.',
      valueDescription: 'Zeit zum Ankommen.',
      serviceSlogan: 'Zeit zum\nAnkommen.',
      website: 'www.ihr-hotel.example',
    },
    showcase: { tagline: 'Ihr Hotel für Gäste', headline: 'Auszeit.\nZum Verschenken.' },
    benefitVisuals: [
      {
        label: 'Zusätzliche Gutscheinverkäufe für Ihr Hotel.',
        note: 'Rund um die Uhr. Auch ohne Anruf an der Rezeption.',
        steps: ['Online gekauft', 'Automatisch zugestellt', 'Bei Ihnen eingelöst'],
      },
      {
        from: 'Online verschenkt',
        to: 'Im Haus eingelöst',
        headline: ['Der Gutschein bringt einen neuen Gast.', 'Und vielleicht einen Wiederkehrer.'],
        text: 'Der Beschenkte lernt Ihr Haus kennen. Bucht er mehr, als der Gutschein abdeckt, zahlt er die Differenz selbst – ohne Rabatt von Ihnen.',
      },
    ],
    benefits: [
      { heading: 'Geschenke kaufen Gäste, wenn sie Zeit haben.', title: 'Gutscheinverkauf ohne zusätzlichen Aufwand an der Rezeption.', text: 'Gutscheinanfragen kommen per Telefon, E-Mail oder an der Rezeption und kosten jedes Mal Zeit. Über Ihren GutscheinLink kaufen Gäste selbst: Betrag oder Leistung wählen, online bezahlen, den Gutschein per E-Mail erhalten. Zahlung und Zustellung laufen automatisch, das Team muss weder Rechnungen noch Gutscheine von Hand erstellen.' },
      { heading: 'Ein Gutschein kann neue Gäste ins Haus bringen.', title: 'Eine Auszeit verschenkt. Ein neuer Gast gewonnen.', text: 'Beschenkte kennen Ihr Hotel oft noch nicht. Beim Einlösen erleben sie Zimmer, Küche und Service. Bucht ein Gast mehr als den Gutscheinwert, etwa eine zusätzliche Nacht oder Wellnessanwendungen, entsteht zusätzlicher Umsatz ohne Rabatt von Ihnen. Wie viel davon als Ertrag bleibt, hängt von Ihren Kosten ab.' },
    ],
    statistics: {
      heading: 'Gutscheine und Erlebnisse als Geschenk.',
      intro: 'Vom Frühstück bis zur Übernachtung: Ihr Hotel bietet Erlebnisse, die sich auch verschenken lassen.',
      items: [
        {
          value: '23 %',
          title: 'haben Wellness- oder Beautygutscheine verschenkt',
          text: 'In einer YouGov-Umfrage aus dem Jahr 2024 gaben 23 % der Befragten in Deutschland an, schon einmal einen Wellness- oder Beautygutschein verschenkt zu haben. Die Kategorie umfasst zum Beispiel Massagen und Sauna, nicht nur Angebote von Hotels.',
          sourceLabel: 'YouGov / Statista · 2024',
          sourceUrl: 'https://yougov.com/de-de/artikel/51039-jeder-dritte-deutsche-verschenkt-zu-weihnachten-dieses-jahre-einen-gutschein',
        },
        {
          value: '33 %',
          title: 'planten Gutscheine zu Weihnachten',
          text: 'Ein Drittel der Befragten in Deutschland wollte laut YouGov zu Weihnachten 2024 Geschenkgutscheine verschenken – unabhängig von der Gutscheinart.',
          sourceLabel: 'YouGov / Statista · 2024',
          sourceUrl: 'https://yougov.com/de-de/artikel/51039-jeder-dritte-deutsche-verschenkt-zu-weihnachten-dieses-jahre-einen-gutschein',
        },
        {
          value: '73 %',
          title: 'bestellen Weihnachtsgeschenke online',
          text: 'In einer Bitkom-Umfrage 2025 gaben 73 % der Befragten ab 16 Jahren in Deutschland an, in diesem Jahr Weihnachtsgeschenke online zu bestellen. Die Zahl bezieht sich auf Geschenke allgemein.',
          sourceLabel: 'Bitkom · 2025',
          sourceUrl: 'https://www.bitkom.org/Presse/Presseinformation/Drei-Viertel-besorgen-Weihnachtsgeschenke-online',
        },
      ],
      takeaway: 'Mit einem GutscheinLink können Gäste eine Auszeit in Ihrem Haus online verschenken – unabhängig von den Öffnungszeiten Ihrer Rezeption.',
    },
    example: {
      heading: 'Ein Wochenende zu zweit als Geschenk.',
      text: 'Eine Tochter möchte ihren Eltern zum Jubiläum eine Übernachtung schenken. Sie öffnet den GutscheinLink auf Ihrer Website, wählt die Übernachtung im Doppelzimmer mit Frühstück und bezahlt online. Der Gutschein kommt per E-Mail und kann ausgedruckt oder digital weitergegeben werden. Die Eltern melden sich später bei Ihnen, buchen einen Termin und lösen den Gutschein bei der Anreise ein.',
    },
    faqs: [
      { question: 'Welche Gutscheine kann ich als Hotel anbieten?', answer: 'Sie können Wertgutscheine mit frei wählbarem Betrag und Leistungsgutscheine anbieten, zum Beispiel Frühstück, einen Wellness-Tag oder eine Übernachtung. Beide Arten lassen sich in Ihrem GutscheinLink kombinieren.' },
      { question: 'Brauche ich dafür einen Onlineshop oder eine Buchungssoftware?', answer: 'Nein. Ihr GutscheinLink führt auf eine eigene Gutschein-Kaufseite, die Sie auf Ihrer bestehenden Website, in Ihren Social-Media-Profilen oder per QR-Code verlinken. Sie müssen weder einen Shop noch eine neue Buchungssoftware einrichten.' },
      { question: 'Wie kommt der Gutschein zum Gast?', answer: 'Nach bestätigter Zahlung wird der digitale Gutschein automatisch erstellt und per E-Mail zugestellt. Er kann als PDF heruntergeladen und ausgedruckt werden, etwa zum Verschenken unter dem Weihnachtsbaum.' },
      { question: 'Wie wird der Gutschein bei der Buchung eingelöst?', answer: 'Der Gast meldet sich mit seinem Gutschein bei Ihnen und bucht seinen Wunschtermin nach Verfügbarkeit. Gutscheine können im Gutschein-Manager verwaltet und als eingelöst erfasst werden. Wie Sie die Einlösung in Ihrem Haus organisieren, stimmen wir bei der Einrichtung ab. Eine automatische Anbindung an Ihr Buchungs- oder Hotelsystem ist damit nicht zugesagt.' },
      { question: 'Wie erhalte ich die Einnahmen aus dem Gutscheinverkauf?', answer: 'Die Zahlungsabwicklung läuft über Ihr verbundenes Stripe-Konto. Auszahlungen auf Ihr Bankkonto erfolgen nach dem für dieses Konto geltenden Stripe-Auszahlungsplan, nicht zwingend unmittelbar nach dem Kauf.' },
      { question: 'Was kostet das Gutscheinsystem für Hotels?', answer: 'Es gibt keine Fixkosten und kein Abo. Für Verkäufe über Ihren GutscheinLink fallen ca. 4 % inklusive Zahlungskosten an. Die konkreten Konditionen klären wir vor dem Start mit Ihnen.' },
      { question: 'Wie wird ein Hotelgutschein steuerlich und buchhalterisch behandelt?', answer: 'Das hängt von der Art des Gutscheins und Ihrer Situation ab, zum Beispiel davon, ob die Leistung bei Ausstellung schon eindeutig feststeht. Das Gutscheinsystem ersetzt keine Steuerberatung. Bitte klären Sie die Behandlung mit Ihrer Steuerberatung, bevor Sie Gutscheine verkaufen.', link: { href: '/blog/gutscheine-umsatzsteuer', label: 'Mehr über Gutscheine und Umsatzsteuer erfahren' } },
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
