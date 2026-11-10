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

## Industry landing pages

Marketing colors use shared CSS tokens in `app/globals.css`: blue `#1967b3`
for actions, links and statistics (hover `#12518e`), neutral dark `#222222` for
editorial labels, pale blue `#edf4fb` and light apricot `#faf3ec` for surfaces.
The surface model is inspired by [IBM Carbon's color layering](https://carbondesignsystem.com/building-blocks/foundations/color/overview)
and [role-based theme tokens](https://carbondesignsystem.com/building-blocks/foundations/themes/overview).
This is a custom adaptation, not a Carbon component installation: existing
rounded marketing layouts and typography are retained.
White canvas (`--marketing-canvas`) surrounds pale blue-gray illustration layers
(`#f2f6fa`, `--marketing-layer`); their inner cards return to white. Shared borders
use `#dce3eb`; outer/inner card radii are 20px/12px. WhyUs, feature illustrations,
retail cards, FAQ and contact panels use these roles instead of individual
gray/mint backgrounds. Apricot is reserved for the hero's decorative glow,
not structural card surfaces. Merchant artwork and actual product mockups keep
their own visual identity.
The dark homepage footer uses light blue `#9dc9f3` for headings and focus rings,
not the darker action blue. App actions use the same pill styling as the hero;
FAQ cards use white surfaces, subtle borders and blue keyboard focus rings.
App and FAQ copy is left-aligned on mobile with 20px section insets.
Homepage hero copy/actions and demo-generator paragraphs/lists also share a
left edge on mobile. Devices remain centered; demo-internal layouts are unchanged.
Green is reserved
for success/task-completion states or merchant-specific demo artwork.
Homepage, explanation and industry marketing controls share this palette;
real checkout/payment controls and the admin theme are unchanged.

`/branchen` lists published industry pages. The first is
`/branchen/einzelhandel`, targeting the retail voucher-system search intent.
Add a reviewed `IndustryPage` entry in `app/branchen/content.ts` to publish another
industry. The shared server-rendered template, static route generation, overview
links and sitemap all use this registry. Unknown slugs return 404.
The homepage and shared header use a Branchen dropdown in place of Vorteile.
The desktop dropdown uses native details/summary so opening it and following its
links also works before hydration or with JavaScript disabled. Its header is
layered above the decorative hero image. It links to the overview and all published registry entries; mobile navigation
shows the same links in an expandable list.

Every entry requires its own heading, SEO title/description, benefits, example,
FAQs, demo company, voucher-design copy and relevant internal links. Do not publish keyword-only
duplicates or unsupported product promises. Group related search terms on one
useful page per search intent. Add a contextual link from a relevant article when
publishing a new industry; the shared footers link to the industry overview.

Pages include self-canonicals, Open Graph metadata, visible breadcrumbs and
WebPage/BreadcrumbList JSON-LD. All substantive copy and FAQ answers are in the
server HTML. The demo generator, safe checkout simulation and interactive feature
explorer use JavaScript. Industry pages reuse the explanation page's full-width
hero grid, four-step icon flow below the testimonial, and feature explorer with
setup, voucher-design, dashboard and support illustrations. The design and
dashboard examples use the industry's company, image and services; the original
explanation page keeps its existing defaults.
Industry pages also reuse the three original WhyUs cards, including independent
website and WhatsApp checkout overlays, followed by exactly two industry-specific
benefit cards in the same copy/gray-illustration layout. Their copy is supplied by
the registry. Retail examples highlight additional gift sales when margins are
tight and possible purchases beyond the voucher balance, without promising
profit or treating voucher proceeds as pure earnings.
The testimonial reuses the original white two-column Recover Club showcase with
logo, website link and adjacent demo generator. Industry pages explicitly
identify this as a customer from the leisure sector, not a retail testimonial.
The retail demo uses the same desktop laptop/mobile phone frame as the explanation
page, with `public/Einzelhandel.png`, a fictional boutique, value vouchers and
configurable service examples (styling consultation, personal shopping and colour
consultation), with
local non-redeemable PDF downloads; it does not submit payments or send emails.
Optional industry statistics include a visible source link, reporting period and
scope for each figure. Retail currently uses HDE market data and November 2026
Christmas surveys. Survey expectations are not presented as measured declines,
and market trends are not evidence of guaranteed voucher-system returns.
No unverified non-redemption percentage is advertised; the FAQ explains why
unredeemed vouchers are not automatically profit.
The shared checkout's existing marketing-page defaults remain unchanged.

Before release, check the production build, mobile layout, 404s, sitemap and
canonical URLs. Use Search Console to monitor indexing, queries, impressions and
clicks after release; rankings and traffic are not guaranteed.

The existing homepage remains at `/`. The separate redesign preview is available
at [`/Starttest`](http://localhost:3000/Starttest); its page, styles and animation
components live in `app/Starttest/`. The preview is marked `noindex, nofollow`.
Only `/Starttest` includes the experimental before/after section after the demo
generator: lost spontaneous buyers versus instant purchases via the website or a
shared GutscheinLink, plus an interactive revenue example. The example assumes
about 4 % costs for own-website sales and is not a revenue guarantee.
The homepage uses the animated purchase phone on the hero's right, backed by a
soft warm radial background; on mobile it sits below the hero copy. The
headline emphasizes after-hours sales, with a primary free-demo CTA, secondary
personal-advice action and explicit no-subscription pricing note. The hero
keeps the headline accent blue; small editorial labels are neutral dark rather
than orange. The app section has a white background.
Showcase mode omits the separate step guide and loops through the four purchase stages while
visible, respecting reduced-motion preferences. Directly below is the safe
interactive laptop checkout with explanatory copy (a phone frame on mobile).
The old embedded live widget and generic “Die smarte Gutschein-Plattform”
benefit section are no longer mounted. Their existing `#widget-demo` and
`#vorteile` anchors now lead to the local checkout and shared WhyUs cards.
The homepage also reuses the original three WhyUs cards, Recover Club showcase,
four-step flow and feature explorer. Login, cookies, contact actions, demo
generation, app section and FAQ remain available.
The final purchase step shows a simulated incoming email notification with a PDF
attachment; it does not send an actual email.
`/gutscheine-erklaert` uses a minimal white/pale-mint layout with a shared
50/50 desktop grid and 480px content columns; on mobile the columns stack.
The white introduction pairs a large headline and demo CTA on the left with a
responsive, straight-on laptop mockup on the right.
The desktop layout keeps the laptop close to the copy without an extra column gap
and with a right inset; the laptop uses 90% of its column, capped at 820px.
The copy column is capped on wide screens; below 600px the hero switches to a
centered smartphone frame with a full-width checkout column and no side photo.
The laptop contains a safe interactive Studio Lindenbluete checkout demo:
choose a value voucher (1–10,000 EUR) or a massage (30 minutes selected by default), continue to a simulated test
payment, then view a non-redeemable demo voucher.
The visual design follows the real checkout: merchant heading, descriptive copy,
neutral voucher-type toggles, selectable service rows and blue payment buttons.
The payment preview mirrors the checkout's email field and payment-method panel:
card and SEPA are selectable, with prefilled, read-only example fields instead of
real payment inputs. Country and postal-code fields are omitted in this demo.
No personal or payment details are collected.
The completion screen follows the real checkout's thank-you, summary and success
notice. A working PDF download uses the existing voucher generator locally,
without images or backend calls. It includes the chosen amount/service, a DEMO
watermark and an explicitly non-redeemable demo code.
Back navigation preserves the selection; restarting restores the 75 EUR default. No payment, email or API
request is triggered by the laptop. Screen-reader focus follows step changes;
the compact screen scrolls internally when needed, including the GutscheinFabrik
branding so it does not overlap the content. The mobile hero phone uses a 510px
screen and larger controls; inline card demos retain their original display size.
On mobile the hero demo sits below the copy. The CTA opens the existing
demo dialog. A compact gap separates the hero from the three illustrated cards,
each with its own heading:
"Warum ein Gutscheinsystem?" (automatic purchases/delivery), "Warum ein GutscheinLink?"
(sharing the link) and "Warum mit uns?" (managed setup and no fixed fees).
The white cards have rounded corners, a fine border and a subtle shadow to stand
out on the white section background, with neutral charcoal accents,
with brief copy on the left and original
illustrations on the right; on mobile they stack.
The first illustration is a single Studio Lindenbluete demo-website mockup with a
white split layout, a small photo and one underlined voucher-page link. The mockup
has no overlay copy or secondary navigation. Its "Gutscheine online kaufen" button
opens the shared safe checkout demo inside the mockup, without scrolling the page
or changing the independent hero demo. It shares the hero checkout styling but
keeps the original mockup's exact responsive display size throughout every step;
longer checkout content scrolls inside it. A back arrow restores the website without
adding a second header.
Inline displays at least 450px wide use tighter spacing and typography so the
voucher selection and purchase button fit without enlarging the original mockup.
The second card shows a sample WhatsApp conversation: an out-of-town customer
asks to buy a voucher and the merchant replies with their GutscheinLink.
The "Ihr GutscheinLink" button opens the same safe checkout inside the chat's
unchanged display size. The browser-bar back arrow restores the chat and focus.
The third card explains approximately 4% total costs including payment fees for
sales through the merchant's GutscheinLink. Its minimal cost card displays only
"Ihre Kosten", "ca. 4 %" and "pro verkauftem Gutschein, inkl. Zahlungsabwicklung".
A four-step purchase flow follows the customer testimonial: website visit, purchase,
automatic email delivery and shop proceeds via Stripe. Numbered icons and arrows
run left to right on desktop and vertically on mobile, with arrows centered
between the icons.
A short customer quote on the left, paired with a compact "Eigenen DemoLink erstellen"
generator on the right,
the interactive purchase demo, features and
one final demo form follow. The final demo section has a white background on both
sides, separating it from the feature explorer's mint illustration area.
Headings stay in the left column, with supporting
content on the right. The hero CTA opens the existing demo dialog.
`PurchaseDemoSection` uses short explanations and green step accents only in
integrated mode; other callers keep their existing copy and styling.
The marketing page opts into `aligned` mode so the phone shares the horizontal
center of the testimonial's demo form and the benefit-card illustrations.
Below 900px, section headings and copy share the left page inset rather than
independently centered, capped columns. Devices remain centered; the demo heading
and final contact invitation align left on these displays.
The explorer covers setup, voucher design, sales dashboard and personal support.
Its edge-to-edge light-gray right half matches the benefit-card illustrations;
the interactive layout is retained.
The setup illustration separates merchant tasks (connecting Stripe and adding
the GutscheinLink to their website) from our tasks (creating the link, configuring
vouchers and automatically handling purchases).
Two numbered setup steps and three managed tasks use short bold titles with
supporting descriptions, without row dividers or a separate Stripe badge.
Selecting a topic expands its explanation in the white left half and changes the
illustration in the light-gray right half. Overlapping grid panels reserve the
largest illustration and description heights so switching topics does not shift
the section; inactive illustrations are hidden and inert.
The dashboard illustration mirrors the
merchant dashboard's dark sidebar, monthly PDF overviews and voucher-status table.
Design mockups and dashboard figures are labeled as illustrations/examples;
the support action links directly to WhatsApp.
The final white CTA follows the feature explorer with "Jetzt unverbindlich
ausprobieren." and the demo form, aligned to the benefit/testimonial grid.
A rounded neutral closing panel follows with "Schreiben Sie mir gerne.", Leo's
initials/signature and prominent email and WhatsApp actions.
Other `DemoShopGenerator` callers retain their existing layout.
`/gutscheine-erklaert` also reuses the homepage's `HomeFooter`; partner login and
cookie settings link to the corresponding homepage dialogs.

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
