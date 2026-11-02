This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

The existing homepage remains at `/`. The separate redesign preview is available
at [`/Starttest`](http://localhost:3000/Starttest); its page, styles and animation
components live in `app/Starttest/`. The preview is marked `noindex, nofollow`.
The homepage also reuses its animated purchase demo in a separate section directly
below the first green demo-generator section, headed “So verkaufen Sie mit uns 24/7 Gutscheine:”,
in phone-only mode without floating cards, dashboard or payout.
The enlarged phone sits on the right with the section heading, synchronized four-step progress and explanatory
copy on the left; on mobile these are stacked. Steps can also be selected manually.
The final purchase step shows a simulated incoming email notification with a PDF
attachment; it does not send an actual email.
`/gutscheine-erklaert` uses the identical shared `PurchaseDemoSection` after its
first demo generator, keeping layout, animation and timing in sync with `/`.
Its content is centered at the surrounding sections' 1120px width, with left-aligned copy.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

Unter „Meine Gutscheine“ (`/profil/gutscheine`) werden Angebots- und
Variantenbeschreibungen angezeigt. Mit „Bearbeiten“ lassen sich die Texte ändern;
„Speichern“ übernimmt sie in die Checkout-Konfiguration, „Abbrechen“ verwirft sie.
Die Admin-Dev-Vorschau bleibt schreibgeschützt.

Im Gutschein Editor (`/profil/selbstdesign`) wird das aktuelle Checkout-Bild als
Vorschau angezeigt. „Bild ändern“ speichert das neue Bild unter `Checkout.BildURL`;
das PDF-Gutscheinmotiv bleibt unverändert.
Darunter wird das gespeicherte Motiv aus `Checkout.GutscheinDesignURL` angezeigt,
klar getrennt vom Checkout-Bild und ohne individuelle Kaufdaten. Nicht als Bild
darstellbare Vorlagen können über „Gutscheinmotiv öffnen“ aufgerufen werden.
„Testgutschein herunterladen“ lädt über die authentifizierte Backend-Route
`POST /api/gutscheine/shop-preview-pdf` eine PDF mit 50 € Beispielwert und
`TEST-VORSCHAU`. Inhaber dürfen ihren eigenen Shop, Admins auch andere Shops
prüfen (einschließlich der schreibgeschützten Dev-Vorschau). Die Route nutzt
denselben PDF-Renderer wie der Kundenkauf, ohne Zahlung, Speicherung oder E-Mail.
Der Testcode ist nicht einlösbar; Fehler beim Laden eigener Vorlagen werden
angezeigt, statt unbemerkt ein anderes Motiv zu verwenden.

Im Admin-Design-Editor kann für Betrag/Behandlung, Code und Ausstellungsdatum
jeweils Helvetica, Times, Courier oder Clear Sans gewählt werden. Die Auswahl wird als
`fontFamily` im jeweiligen Feld von `Checkout.DesignConfig` gespeichert.
Editor und lokaler PDF-Export nutzen entsprechende Systemschriften; der
Backend-Renderer bettet die PDF-Standardschriften ein (Betrag und Code fett,
Datum normal). Die Auswahl gilt für eigene Bild- und PDF-Vorlagen sowie
Testdownloads und Kunden-PDFs. Ohne Auswahl bleiben die bisherigen Schriften
erhalten. Bereits im Motiv enthaltene Schrift wird nicht verändert.
Clear Sans Regular und Bold liegen lokal in `public/fonts/clear-sans` und im
Backend unter `assets/fonts/clear-sans`, einschließlich Apache-2.0-Lizenz.
Quelle: Intel Clear Sans, Revision `1993725b24a36af21e7ebaa8977103983b608572`.
Bei Kunden-PDFs werden die benötigten Schriftzeichen aus den TTF-Dateien
eingebettet (auch bei PDF-Vorlagen); Empfänger benötigen keine installierte
Schrift und keine Verbindung zu einem externen Schriftanbieter. Der lokale
Bild-PDF-Export wartet vor dem Rendern auf beide Schriftschnitte.
Bei echten Käufen nutzt der Backend-Renderer für unbekannte, fehlende, defekte
oder nicht ladbare Schriften Helvetica Bold für Betrag/Behandlung, Courier Bold
für den Code und Helvetica für das Datum. Das vorhandene Motiv und die
Textkonfiguration bleiben erhalten; der Fehler wird geloggt. Die gespeicherte
Schriftauswahl wird nicht überschrieben. Testdownloads und strikte
PDF-Regeneration zeigen stattdessen einen Fehler, damit Konfigurations- oder
Deploymentprobleme sichtbar bleiben.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
