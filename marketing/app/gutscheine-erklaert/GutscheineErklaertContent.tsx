'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Box, Button, Typography,
  Dialog, DialogActions, DialogContent, DialogTitle,
} from '@mui/material';
import { keyframes } from '@mui/material/styles';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import MailOutlinedIcon from '@mui/icons-material/MailOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined';
import AccountBalanceOutlinedIcon from '@mui/icons-material/AccountBalanceOutlined';
import DemoShopGenerator from '../components/DemoShopGenerator';
import PurchaseDemoSection from '../components/PurchaseDemoSection';
import heroStyles from './hero.module.css';
import WhyUs from './WhyUs';

const WHATSAPP_URL = 'https://wa.me/4915776394652';
const AUTO_POPUP_DELAY_MS = 25000;
const AUTO_POPUP_SESSION_KEY = 'analyseModalShown';

const PRIMARY = 'var(--marketing-primary)';
const TEXT = 'var(--marketing-text)';
const TEXT_MUTED = 'var(--marketing-muted)';
const BORDER = 'var(--marketing-border)';
const PAGE_BG = 'var(--marketing-soft)';
const SECTION_HEADING_SX = {
  color: TEXT,
  fontWeight: 700,
  fontSize: { xs: '2rem', sm: '2.25rem', md: '2.5rem' },
  letterSpacing: '-.04em',
  lineHeight: 1.12,
  textAlign: 'left',
};
const SPLIT_SECTION_SX = {
  width: '100%',
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
  bgcolor: '#fff',
};
const SPLIT_LEFT_SX = {
  minWidth: 0,
  py: { xs: 6, md: 7 },
  px: { xs: 2.5, md: 6 },
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  '& > *': { width: '100%', maxWidth: { xs: 'none', md: 480 } },
};
const SPLIT_RIGHT_SX = {
  minWidth: 0,
  py: { xs: 6, md: 7 },
  px: { xs: 2.5, md: 6 },
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const STEPS = [
  {
    title: 'Einrichtung',
    text: 'Sie verbinden Ihr Stripe-Konto und bauen den GutscheinLink auf Ihrer Website ein. Wir erstellen Ihren GutscheinLink, bauen Ihre Gutscheine ein und wickeln den Gutscheinkauf vollautomatisch ab.',
  },
  {
    title: 'Individuelles Gutscheindesign',
    text: 'Starten Sie mit einer unserer Vorlagen und gestalten Sie Ihren Gutschein ganz nach Ihren Vorstellungen. Das Design haben Sie komplett selbst in der Hand.',
  },
  {
    title: 'Individuelles Dashboard',
    text: 'Verfolgen Sie Ihre Gutscheinverkäufe in Ihrem eigenen Dashboard. Monatsübersichten für Ihre Steuerunterlagen laden Sie direkt herunter.',
  },
  {
    title: 'Persönlicher Support',
    text: 'Bei mir haben Sie immer einen direkten Ansprechpartner. Ich antworte schnell und helfe Ihnen persönlich weiter – ohne Umwege.',
  },
];

export function CheckoutLaptop({
  embedded = false,
  onClose,
  returnLabel = 'Zurück zur Beispiel-Website',
  companyName = 'Studio Lindenblüte',
  valueOnly = false,
  imageSrc = '/Lindenbluete.png',
  services = [
    { title: 'Massage 30 Minuten', amount: 45 },
    { title: 'Massage 60 Minuten', amount: 75 },
    { title: 'Massage 90 Minuten', amount: 110 },
  ],
}: { embedded?: boolean; onClose?: () => void; returnLabel?: string; companyName?: string; valueOnly?: boolean; imageSrc?: string; services?: readonly [{ title: string; amount: number }, ...{ title: string; amount: number }[]] }) {
  const amountId = useId();
  const [step, setStep] = useState<'choose' | 'payment' | 'complete'>('choose');
  const [voucherType, setVoucherType] = useState<'value' | 'service'>('value');
  const [amount, setAmount] = useState('75');
  const [serviceIndex, setServiceIndex] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'sepa'>('card');
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (!embedded) return;
    headingRef.current?.focus({ preventScroll: true });
  }, [embedded]);
  const selectedService = services[serviceIndex];
  const price = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(
    voucherType === 'value' ? Number(amount) : selectedService.amount,
  );

  useEffect(() => {
    if (previousStep.current !== step) {
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.parentElement?.scrollTo({ top: 0 });
    }

    previousStep.current = step;
  }, [step]);

  const downloadVoucher = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError('');
    let objectURL: string | undefined;
    try {
      const { generateGutscheinPDF } = await import('../checkout/lib/generateGutscheinPDF');
      const blob = await generateGutscheinPDF({
        unternehmen: companyName,
        betrag: new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
          voucherType === 'value' ? Number(amount) : selectedService.amount,
        ),
        gutscheinCode: 'DEMO-NICHT-EINLOESBAR',
        ausstelltAm: new Intl.DateTimeFormat('de-DE').format(new Date()),
        website: 'Demo-Gutschein · Nicht einlösbar · Kein Kauf',
        dienstleistung: voucherType === 'service'
          ? { shortDesc: selectedService.title, longDesc: `Beispielwert: ${price} · Nur zur Vorschau, nicht einlösbar.` }
          : undefined,
        isDemoMode: true,
      });
      objectURL = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectURL;
      link.download = valueOnly ? 'Demo-Geschenkgutschein.pdf' : 'Demo-Gutschein-Lindenbluete.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Demo-Gutschein konnte nicht heruntergeladen werden:', error);
      setDownloadError('Der Demo-Gutschein konnte nicht erstellt werden. Bitte versuchen Sie es erneut.');
    } finally {
      if (objectURL) {
        const downloadURL = objectURL;
        setTimeout(() => URL.revokeObjectURL(downloadURL), 1000);
      }
      setDownloading(false);
    }
  };

  return (
    <div className={`${heroStyles.visual} ${embedded ? heroStyles.embedded : ''}`}>
      <figure className={heroStyles.laptop}>
        <div className={heroStyles.lid}>
          <div className={heroStyles.camera} aria-hidden="true" />
          <div className={heroStyles.screen} role="region" aria-label={embedded ? 'Gutschein-Klick-Demo in der Beispiel-Website' : 'Interaktive Gutschein-Klick-Demo'}>
            <div className={heroStyles.browser}>
              {onClose ? (
                <button type="button" className={heroStyles.browserBack} onClick={onClose} aria-label={returnLabel}>←</button>
              ) : (
                <div className={heroStyles.dots} aria-hidden="true"><i /><i /><i /></div>
              )}
              <div className={heroStyles.address}>Klick-Demo · Keine echte Zahlung</div>
            </div>
            <div className={heroStyles.checkout}>
              <div className={heroStyles.form}>
                <div className={heroStyles.brand}><Image src="/logo.png" alt="" width={40} height={40} />GutscheinFabrik</div>
                <p className={heroStyles.label}>{step === 'complete' ? `${companyName} · Demo` : 'Gutschein für'}</p>
                <h2 ref={headingRef} tabIndex={-1} className={`${heroStyles.shop} ${step === 'complete' ? heroStyles.successHeading : ''}`}>
                  {step === 'complete' ? 'Vielen Dank für Ihren Einkauf!' : companyName}
                </h2>
                {step === 'choose' && (
                  <form onSubmit={(event) => { event.preventDefault(); setStep('payment'); }}>
                    <p className={heroStyles.intro}>
                      {embedded
                        ? voucherType === 'value' ? 'Ihr Wunschbetrag. Für alle Angebote einlösbar.' : 'Verschenken Sie eine unserer Dienstleistungen.'
                        : voucherType === 'value' ? 'Geben Sie einen beliebigen Betrag für Ihren Wertgutschein ein. Für alle Angebote möglich.' : 'Verschenken Sie eine spezifische Dienstleistung – der perfekte Gutschein für jeden Anlass.'}
                    </p>
                    {!valueOnly && <div className={heroStyles.tabs} role="group" aria-label="Gutscheinart">
                      <button type="button" aria-pressed={voucherType === 'value'} onClick={() => setVoucherType('value')}>Wertgutschein</button>
                      <button type="button" aria-pressed={voucherType === 'service'} onClick={() => setVoucherType('service')}>Dienstleistung</button>
                    </div>}
                    {voucherType === 'value' ? (
                      <>
                        <label className={heroStyles.amountLabel} htmlFor={amountId}>Welchen Betrag möchten Sie schenken?</label>
                        <div className={heroStyles.amount}>
                          <input id={amountId} type="number" required min="1" max="10000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
                          <span aria-hidden="true">€</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className={heroStyles.services} role="group" aria-label="Welche Dienstleistung möchten Sie verschenken?">
                          <p className={heroStyles.amountLabel}>Welche Dienstleistung möchten Sie verschenken?</p>
                          {services.map((service, index) => (
                            <button type="button" key={service.title} aria-pressed={index === serviceIndex} onClick={() => setServiceIndex(index)}>
                              <span>{service.title}</span><strong>{service.amount} €</strong>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <button type="submit" className={heroStyles.pay}>Jetzt zahlen</button>
                  </form>
                )}
                {step === 'payment' && (
                  <>
                    {!valueOnly && <div className={heroStyles.tabs} role="group" aria-label="Gutscheinart">
                      <button type="button" aria-pressed={voucherType === 'value'} onClick={() => { setVoucherType('value'); setStep('choose'); }}>Wertgutschein</button>
                      <button type="button" aria-pressed={voucherType === 'service'} onClick={() => { setVoucherType('service'); setStep('choose'); }}>Dienstleistung</button>
                    </div>}
                    <div className={heroStyles.selectedVoucher}>
                      <span>Ausgewählter Gutschein</span>
                      <strong>{voucherType === 'value' ? 'Freier Betrag' : selectedService.title}</strong>
                      <b>{price}</b>
                    </div>
                    <label className={heroStyles.demoEmail}>
                      <span>E-Mail-Adresse · Beispiel</span>
                      <input type="email" value="anna@example.de" readOnly autoComplete="off" />
                    </label>
                    <p className={heroStyles.paymentTitle}>Zahlungsmethode wählen</p>
                    <div className={heroStyles.testCard}>
                      <div className={heroStyles.paymentMethods} role="group" aria-label="Zahlungsmethode">
                        <button type="button" aria-pressed={paymentMethod === 'card'} onClick={() => setPaymentMethod('card')}>Karte</button>
                        <button type="button" aria-pressed={paymentMethod === 'sepa'} onClick={() => setPaymentMethod('sepa')}>SEPA-Lastschrift</button>
                      </div>
                      <p className={heroStyles.paymentHint}>Sichere Zahlung · Nur Beispieldaten</p>
                      {paymentMethod === 'card' ? (
                        <>
                          <label className={heroStyles.paymentField}>Kartennummer<input value="4242 4242 4242 4242" readOnly autoComplete="off" /></label>
                          <div className={heroStyles.paymentRow}>
                            <label className={heroStyles.paymentField}>Ablaufdatum<input value="12/30" readOnly autoComplete="off" /></label>
                            <label className={heroStyles.paymentField}>Sicherheitscode<input value="123" readOnly autoComplete="off" /></label>
                          </div>
                        </>
                      ) : (
                        <>
                          <label className={heroStyles.paymentField}>Kontoinhaber<input value="Anna Beispiel" readOnly autoComplete="off" /></label>
                          <label className={heroStyles.paymentField}>IBAN · Beispiel<input value="DE00 0000 0000 0000 0000 00" readOnly autoComplete="off" /></label>
                          <p className={heroStyles.paymentHint}>Demo-Mandat: Es wird keine Lastschrift eingezogen.</p>
                        </>
                      )}
                    </div>
                    <button type="button" className={heroStyles.pay} onClick={() => setStep('complete')}>{price} · Testzahlung simulieren</button>
                    <button type="button" className={heroStyles.back} onClick={() => setStep('choose')}>← Auswahl ändern</button>
                  </>
                )}
                {step === 'complete' && (
                  <>
                    <p className={heroStyles.successSummary}>{voucherType === 'value' ? 'Freier Betrag' : selectedService.title} · {price}</p>
                    <div className={heroStyles.successNotice} role="status">
                      <CheckCircleIcon aria-hidden="true" />
                      <span>Demo-Gutschein wurde erstellt.<br />Gutscheincode: DEMO-NICHT-EINLOESBAR</span>
                    </div>
                    <p className={heroStyles.intro}>Im echten Kauf erhalten Ihre Kunden den Gutschein automatisch per E-Mail.</p>
                    <p className={heroStyles.intro}>Sie können Ihren Demo-Gutschein direkt als PDF herunterladen:</p>
                    {downloadError && <p className={heroStyles.downloadError} role="alert">{downloadError}</p>}
                    <button type="button" className={heroStyles.pay} disabled={downloading} onClick={() => void downloadVoucher()}>
                      {downloading ? 'PDF wird erstellt …' : 'Gutschein jetzt herunterladen'}
                    </button>
                    <button type="button" className={heroStyles.back} disabled={downloading} onClick={() => { setVoucherType('value'); setAmount('75'); setServiceIndex(0); setPaymentMethod('card'); setDownloadError(''); setStep('choose'); }}>Demo erneut starten</button>
                  </>
                )}
                <p className={heroStyles.secure}>Nur eine Demo. Keine Abbuchung, kein E-Mail-Versand.</p>
              </div>
              <div className={heroStyles.photo}>
                <Image src={imageSrc} alt="" fill sizes="(max-width: 899px) 45vw, 30vw" preload />
              </div>
            </div>
          </div>
        </div>
        <div className={heroStyles.base} />
        <figcaption className={heroStyles.caption}>Jetzt durchklicken · {companyName} · Ohne echte Zahlung</figcaption>
      </figure>
    </div>
  );
}

export function IndustryBenefits({ companyName, imageSrc, tagline, headline, services, children }: {
  companyName: string;
  imageSrc: string;
  tagline: string;
  headline: string;
  services: readonly [{ title: string; amount: number }, ...{ title: string; amount: number }[]];
  children: ReactNode;
}) {
  return (
    <WhyUs
      example={{ companyName, imageSrc, tagline, headline }}
      checkoutDemo={(onClose, returnLabel) => (
        <CheckoutLaptop embedded onClose={onClose} returnLabel={returnLabel} companyName={companyName} imageSrc={imageSrc} services={services} />
      )}
    >
      {children}
    </WhyUs>
  );
}

const VISUAL_CARD_SX = {
  bgcolor: '#fff',
  border: `1px solid ${BORDER}`,
  borderRadius: '1rem',
  boxShadow: '0 12px 32px rgba(17,24,39,.07)',
  width: '100%',
  maxWidth: 480,
  overflow: 'hidden',
};

const VISUAL_LABEL_SX = {
  color: TEXT_MUTED,
  fontSize: '.72rem',
  fontWeight: 700,
  letterSpacing: '.09em',
  textTransform: 'uppercase',
};

type VoucherDesignExample = {
  companyName: string;
  imageSrc: string;
  serviceTitle: string;
  serviceAmount: number;
  website: string;
  valueSlogan: string;
  valueDescription: string;
  serviceSlogan: string;
};

function VoucherDesignVisual({ example }: { example?: VoucherDesignExample }) {
  const ink = '#513c21';
  const paper = '#f6f0e7';
  const design = example ?? {
    companyName: 'Studio Lindenblüte',
    imageSrc: '/Lindenbluete.png',
    serviceTitle: 'Massage\n60 Minuten',
    serviceAmount: 75,
    website: 'www.studio-lindenbluete.example',
    valueSlogan: 'Zeit für Sie.',
    valueDescription: 'Eine Auszeit verschenken.',
    serviceSlogan: 'Zeit zum\nLoslassen.',
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2.5 }}>
      <Typography component="h3" sx={{ color: TEXT, fontWeight: 700, fontSize: { xs: '1.35rem', md: '1.6rem' }, lineHeight: 1.3, textAlign: 'center', maxWidth: 420 }}>
        Wir liefern Vorschläge.<br />Sie haben das Design in der Hand.
      </Typography>
      <Box sx={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: { xs: 1.5, sm: 2.5 }, '@media (max-width: 359px)': { gridTemplateColumns: 'minmax(0, 1fr)', maxWidth: 240 } }}>
      {(['value', 'service'] as const).map((type) => (
      <Box key={type} component="figure" aria-label={type === 'value' ? 'Wertgutschein über 75 Euro' : `Dienstleistungsgutschein für ${design.serviceTitle.replace(/\n/g, ' ')} ohne Preis`} sx={{ m: 0, width: '100%', aspectRatio: '1 / 1.414', containerType: 'inline-size', bgcolor: type === 'value' ? paper : '#153f35', position: 'relative', overflow: 'hidden', boxShadow: '0 16px 32px rgba(34,63,48,.13)', color: type === 'value' ? ink : '#f6f0e7' }}>
        {type === 'value' ? <>
        <Box sx={{ position: 'relative', height: '44%', overflow: 'hidden' }}>
          <Box component="img" src={design.imageSrc} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <Box sx={{ position: 'absolute', inset: 0, bgcolor: `${paper}88` }} />
          <Box sx={{ position: 'absolute', inset: 0, p: '7cqw' }}>
            <Typography sx={{ fontSize: '3cqw', letterSpacing: '.17em', textTransform: 'uppercase' }}>{design.companyName}</Typography>
            <Typography sx={{ fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: '14cqw', lineHeight: 1.2, mt: '8cqw' }}>Gutschein</Typography>
            <Typography sx={{ fontSize: '3cqw', letterSpacing: '.2em', textTransform: 'uppercase', mt: '3cqw' }}>{design.valueSlogan}</Typography>
          </Box>
        </Box>
        <Box sx={{ position: 'absolute', top: '44%', bottom: '21%', left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', px: '7cqw', textAlign: 'center', gap: '5cqw' }}>
          <Typography sx={{ fontFamily: 'Georgia, serif', fontSize: '5cqw', fontStyle: 'italic' }}>{design.valueDescription}</Typography>
          <Box sx={{ width: '100%', textAlign: 'center' }}>
            <Typography sx={{ fontFamily: 'Georgia, serif', fontSize: '12cqw', lineHeight: 1.25 }}>
              75 €
            </Typography>
            <Typography sx={{ fontFamily: 'monospace', fontSize: '3cqw', letterSpacing: '.08em', mt: '3cqw' }}>GS-2026-048</Typography>
          </Box>
        </Box>
        </> : <>
          <Box sx={{ position: 'absolute', top: '6%', left: '8%', right: '8%' }}>
            <Typography sx={{ fontSize: '3cqw', letterSpacing: '.16em', textTransform: 'uppercase' }}>{design.companyName}</Typography>
            <Typography sx={{ fontSize: '12cqw', fontWeight: 800, lineHeight: 1.05, letterSpacing: '-.05em', mt: '5cqw', whiteSpace: 'pre-line' }}>{design.serviceSlogan}</Typography>
          </Box>
          <Box sx={{ position: 'absolute', top: '31%', left: '8%', right: '8%', height: '29%', borderRadius: '45cqw 45cqw 0 0', overflow: 'hidden' }}>
            <Box component="img" src={design.imageSrc} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '75% center' }} />
          </Box>
          <Box sx={{ position: 'absolute', top: '61%', bottom: '21%', left: '8%', right: '8%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
            <Typography sx={{ fontSize: '2.7cqw', letterSpacing: '.2em', textTransform: 'uppercase', color: '#c8dbab', mb: '2cqw' }}>Ihr Erlebnisgutschein</Typography>
            <Typography sx={{ fontSize: '7cqw', fontWeight: 700, lineHeight: 1.2, whiteSpace: 'pre-line' }}>{design.serviceTitle}</Typography>
            <Typography sx={{ fontFamily: 'monospace', fontSize: '3cqw', letterSpacing: '.08em', mt: '3cqw' }}>GS-2026-049</Typography>
          </Box>
        </>}
        <Box sx={{ position: 'absolute', bottom: '5%', left: '7%', right: '7%', borderTop: `1px solid ${type === 'value' ? `${ink}44` : '#f6f0e744'}`, pt: '3cqw', textAlign: 'center' }}>
          <Typography sx={{ fontSize: '2.6cqw', fontWeight: 700 }}>{design.website}</Typography>
          <Typography sx={{ fontSize: '2.5cqw', mt: '1cqw' }}>Musterstraße 12 · 12345 Musterstadt</Typography>
          <Typography sx={{ fontSize: '2.5cqw', mt: '.5cqw' }}>Tel. 01234 / 567890</Typography>
        </Box>
      </Box>
      ))}
      </Box>
      <Typography sx={{ color: TEXT_MUTED, fontSize: '.7rem', textAlign: 'center' }}>Beispieldesign mit fiktiven Kontaktdaten · Frei gestaltbar</Typography>
    </Box>
  );
}

function PaymentSetupVisual() {
  const taskGroups = [
    {
      title: 'Zwei Schritte für Sie.',
      label: 'Einmalig zum Start',
      managed: false,
      tasks: [
        { text: 'Stripe-Konto verbinden', detail: 'Damit die Einnahmen direkt bei Ihnen ankommen.' },
        { text: 'GutscheinLink einbauen', detail: 'Auf Ihrer Website verlinken und mit Kunden teilen.' },
      ],
    },
    {
      title: 'Den Rest übernehmen wir.',
      label: 'Für Sie erledigt',
      managed: true,
      tasks: [
        { text: 'Ihr GutscheinLink', detail: 'Von uns erstellt und für Ihr Unternehmen eingerichtet.' },
        { text: 'Ihre Gutscheine', detail: 'Mit Ihren Angeboten und Ihrem Design.' },
        { text: 'Kauf, Zahlung und Versand', detail: 'Vollautomatisch – rund um die Uhr.' },
      ],
    },
  ];
  return (
    <Box sx={{ width: '100%', maxWidth: 480, display: 'grid', gap: 2.5 }}>
      {taskGroups.map((group) => (
        <Box key={group.title} sx={{ p: { xs: 2.5, sm: 3 }, bgcolor: 'var(--marketing-canvas)', border: `1px solid ${BORDER}`, borderRadius: 'var(--marketing-inner-radius)' }}>
          <Typography sx={{ color: TEXT_MUTED, fontSize: '.7rem', fontWeight: 600, mb: 1 }}>
            {group.label}
          </Typography>
          <Typography component="h3" sx={{ color: TEXT, fontSize: { xs: '1.3rem', sm: '1.5rem' }, lineHeight: 1.15, fontWeight: 700, letterSpacing: '-.04em', mb: 2.5 }}>
            {group.title}
          </Typography>
          <Box component={group.managed ? 'ul' : 'ol'} sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 2 }}>
            {group.tasks.map((task, index) => (
              <Box component="li" key={task.text} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                {group.managed ? (
                  <CheckCircleIcon sx={{ color: PRIMARY, fontSize: 22, mt: '2px', flexShrink: 0 }} />
                ) : (
                    <Box component="span" aria-hidden="true" sx={{ display: 'grid', placeItems: 'center', width: 26, height: 26, flexShrink: 0, borderRadius: '50%', bgcolor: 'var(--marketing-layer)', color: PRIMARY, fontSize: '.8rem', fontWeight: 700 }}>
                      {index + 1}
                    </Box>
                )}
                <Box>
                  <Typography sx={{ color: TEXT, fontSize: '.95rem', fontWeight: 600, lineHeight: 1.4 }}>{task.text}</Typography>
                  <Typography sx={{ color: TEXT_MUTED, fontSize: '.8rem', lineHeight: 1.5, mt: .5 }}>{task.detail}</Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

function SalesDashboardVisual({ example }: { example?: VoucherDesignExample }) {
  return (
    <Box sx={{ width: '100%' }}>
      <Box sx={{ ...VISUAL_CARD_SX, maxWidth: 'none', containerType: 'inline-size', display: 'grid', gridTemplateColumns: '21% minmax(0, 1fr)', bgcolor: '#f7f8fa', color: '#0f172a' }}>
        <Box sx={{ bgcolor: '#101827', color: '#fff', py: '5cqw', px: '2.5cqw' }}>
          <Typography sx={{ fontSize: '2.2cqw', fontWeight: 800, mb: '7cqw' }}>Gutscheinfabrik</Typography>
          {['Einnahmen', 'Meine Gutscheine', 'Design', 'Einstellungen'].map((item, index) => (
            <Box key={item} sx={{ display: 'flex', alignItems: 'center', gap: '1cqw', fontSize: '1.7cqw', fontWeight: 600, py: '2.5cqw', color: index === 0 ? '#fff' : '#d5dce7' }}>
              <Box component="span" sx={{ width: '1.4cqw', height: '1.4cqw', borderRadius: index === 0 ? '50%' : '2px', border: '1px solid currentColor', flexShrink: 0 }} />
              {item}
            </Box>
          ))}
        </Box>
        <Box sx={{ p: '3cqw', minWidth: 0 }}>
          <Box sx={{ bgcolor: '#fff', border: `1px solid ${BORDER}`, borderRadius: '2cqw', overflow: 'hidden' }}>
            <Box sx={{ p: '2.5cqw', borderBottom: `1px solid ${BORDER}` }}>
              <Typography sx={{ fontSize: '2.5cqw', fontWeight: 800 }}>Verkaufsstatistik nach Monaten</Typography>
              <Typography sx={{ fontSize: '1.5cqw', color: '#64748b', mt: '1cqw' }}>Monatsabrechnungen mit Provision und Stripe-Gebühren als PDF</Typography>
            </Box>
            <Box sx={{ p: '2cqw', display: 'flex', flexDirection: 'column', gap: '1.5cqw' }}>
              {[
                { month: 'Oktober 2026', count: '2 Verkäufe', total: '150 €' },
                { month: 'September 2026', count: '1 Verkauf', total: '89 €' },
                { month: 'August 2026', count: '1 Verkauf', total: '120 €' },
              ].map((month) => (
                <Box key={month.month} sx={{ display: 'flex', alignItems: 'center', gap: '2cqw', p: '2cqw', border: `1px solid ${BORDER}`, borderRadius: '1.5cqw' }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontSize: '1.9cqw', fontWeight: 700 }}>{month.month}</Typography>
                    <Typography sx={{ fontSize: '1.5cqw', color: '#64748b', mt: '.5cqw' }}>{month.count}</Typography>
                  </Box>
                  <Typography sx={{ fontSize: '2cqw', fontWeight: 700, whiteSpace: 'nowrap' }}>{month.total}</Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '.8cqw', bgcolor: '#1976d2', color: '#fff', borderRadius: '1cqw', p: '1.5cqw', fontSize: '1.5cqw', fontWeight: 700 }}>
                    <DownloadOutlinedIcon sx={{ fontSize: '2.2cqw' }} /> Übersicht
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
          <Box sx={{ mt: '3cqw', bgcolor: '#fff', border: `1px solid ${BORDER}`, borderRadius: '2cqw', overflow: 'hidden' }}>
            <Box sx={{ p: '2.5cqw', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1cqw' }}>
              <Typography sx={{ fontSize: '2.3cqw', fontWeight: 800 }}>Verkaufte Gutscheine (5)</Typography>
              <Box sx={{ bgcolor: '#1976d2', color: '#fff', borderRadius: '1cqw', px: '1.5cqw', py: '1cqw', fontSize: '1.5cqw' }}>Alle (5)</Box>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr 1.2fr', gap: '1cqw', bgcolor: '#f7f8fa', px: '2cqw', py: '1.5cqw', fontSize: '1.4cqw', color: '#64748b', textTransform: 'uppercase' }}>
              <Box>Status</Box><Box>Gutschein-Code</Box><Box>Gutschein / Wert</Box>
            </Box>
            {[
              { status: 'Teilweise', color: '#0284c7', code: 'GS-DEMO-1001', name: 'Wertgutschein', value: '100 €', note: 'Rest 70 €' },
              { status: 'Offen', color: '#ea580c', code: 'GS-DEMO-1003', name: 'Wertgutschein', value: '50 €', note: '' },
              { status: 'Eingelöst', color: '#2e7d32', code: 'GS-DEMO-1002', name: example ? example.serviceTitle.replace(/\n/g, ' ') : 'Shiatsu 60 Minuten', value: example ? `${example.serviceAmount} €` : '89 €', note: '' },
            ].map((sale) => (
              <Box key={sale.code} sx={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr 1.2fr', alignItems: 'center', gap: '1cqw', p: '2cqw', borderTop: `1px solid ${BORDER}`, bgcolor: sale.status === 'Eingelöst' ? '#f5faff' : '#fff' }}>
                <Box component="span" sx={{ justifySelf: 'start', color: sale.color, border: '1px solid currentColor', borderRadius: '999px', px: '1cqw', py: '.5cqw', fontSize: '1.5cqw', fontWeight: 700 }}>{sale.status}</Box>
                <Box component="span" sx={{ fontFamily: 'monospace', fontSize: '1.6cqw', bgcolor: '#f1f5f9', justifySelf: 'start', px: '.5cqw' }}>{sale.code}</Box>
                <Box>
                  <Typography sx={{ fontSize: '1.5cqw', color: '#64748b' }}>{sale.name}</Typography>
                  <Typography sx={{ fontSize: '2cqw', fontWeight: 700, color: '#16866a' }}>{sale.value}</Typography>
                  {sale.note && <Typography sx={{ fontSize: '1.3cqw', color: '#0284c7', fontWeight: 700 }}>{sale.note}</Typography>}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
      <Typography sx={{ fontSize: '.7rem', color: TEXT_MUTED, textAlign: 'center', mt: 2 }}>Dashboard-Vorschau · Beispieldaten</Typography>
    </Box>
  );
}

function PersonalSupportVisual() {
  return (
    <Box sx={VISUAL_CARD_SX}>
      <Box sx={{ p: 2.5, borderBottom: `1px solid ${BORDER}` }}>
        <Typography sx={{ ...VISUAL_LABEL_SX, mb: 2 }}>Ihr direkter Ansprechpartner</Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ width: 56, height: 56, borderRadius: '50%', bgcolor: PAGE_BG, color: PRIMARY, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '1.25rem', flexShrink: 0 }}>LG</Box>
          <Box>
            <Typography sx={{ color: TEXT, fontWeight: 800, fontSize: '1.25rem' }}>Leo Götz</Typography>
            <Typography sx={{ color: TEXT_MUTED, fontSize: '.9rem' }}>GutscheinFabrik</Typography>
          </Box>
        </Box>
      </Box>
      <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 1.75 }}>
        <Typography sx={{ color: TEXT_MUTED, lineHeight: 1.6 }}>Kein Ticketsystem, keine Warteschleife, kein Weiterreichen. Schreiben Sie mir direkt – ich kümmere mich darum.</Typography>
        <Button component="a" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" startIcon={<WhatsAppIcon />} variant="contained" disableElevation sx={{ bgcolor: PRIMARY, textTransform: 'none', fontWeight: 700, borderRadius: '0.75rem', py: 1.25, '&:hover': { bgcolor: 'var(--marketing-primary-hover)' } }}>Leo direkt schreiben</Button>
      </Box>
    </Box>
  );
}

function StepVisual({ index, example }: { index: number; example?: VoucherDesignExample }) {
  switch (index) {
    case 0: return <PaymentSetupVisual />;
    case 1: return <VoucherDesignVisual example={example} />;
    case 2: return <SalesDashboardVisual example={example} />;
    default: return <PersonalSupportVisual />;
  }
}

const stepIn = keyframes`
  from { opacity: 0; transform: translateY(14px) scale(.98); }
  to { opacity: 1; transform: none; }
`;

export function StepExplorer({ example }: { example?: VoucherDesignExample }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const detailId = useId();

  return (
    <Box component="section" sx={SPLIT_SECTION_SX}>
      <Box sx={{ ...SPLIT_LEFT_SX, justifyContent: 'flex-start' }}>
        <Typography component="h2" sx={{ ...SECTION_HEADING_SX, mb: 3 }}>
          Ihr Weg zum GutscheinLink
        </Typography>
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {STEPS.map((step, index) => {
          const isActive = index === activeIndex;
          return (
            <Box component="li" key={step.title} sx={{ borderBottom: `1px solid ${BORDER}` }}>
              <Box
                component="button"
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-pressed={isActive}
                aria-controls={detailId}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '28px minmax(0, 1fr) 20px',
                  columnGap: { xs: 1.5, md: 2 },
                  width: '100%',
                  textAlign: 'left',
                  font: 'inherit',
                  border: 0,
                  bgcolor: 'transparent',
                  px: 0,
                  py: { xs: 3, md: 4 },
                  cursor: 'pointer',
                  color: TEXT,
                  transition: 'background-color .25s',
                  '&:hover': { color: PRIMARY },
                  '&:focus-visible': { outline: `2px solid ${PRIMARY}`, outlineOffset: 4, borderRadius: '0.5rem' },
                }}
              >
                <Typography component="span" sx={{ color: PRIMARY, fontSize: '.9rem', lineHeight: 2 }}>
                  {String(index + 1).padStart(2, '0')}
                </Typography>
                <Typography component="span" sx={{ fontWeight: 500, fontSize: { xs: '1.25rem', md: '1.7rem' }, letterSpacing: '-.025em', lineHeight: 1.25 }}>
                  {step.title}
                </Typography>
                <ArrowForwardIcon sx={{ color: PRIMARY, fontSize: 20, opacity: isActive ? 1 : 0, mt: 0.5 }} />
              </Box>
              {isActive && (
                <Box sx={{ display: 'grid', pb: { xs: 3, md: 4 } }}>
                  {STEPS.map((detail, detailIndex) => (
                    <Typography key={detail.title} aria-hidden={detailIndex !== activeIndex} sx={{ gridArea: '1 / 1', visibility: detailIndex === activeIndex ? 'visible' : 'hidden', color: TEXT_MUTED, fontSize: { xs: '1rem', md: '1.1rem' }, lineHeight: 1.75 }}>
                      {detail.text}
                    </Typography>
                  ))}
                </Box>
              )}
            </Box>
          );
        })}
        </Box>
      </Box>

      <Box sx={{ ...SPLIT_RIGHT_SX, bgcolor: 'var(--marketing-layer)' }}>
        <Box id={detailId} aria-label={STEPS[activeIndex].title} sx={{ width: '100%', maxWidth: 480, display: 'grid' }}>
          {STEPS.map((step, index) => (
            <Box key={step.title} aria-hidden={index !== activeIndex} inert={index !== activeIndex} sx={{ gridArea: '1 / 1', minWidth: 0, display: 'flex', alignItems: 'center', visibility: index === activeIndex ? 'visible' : 'hidden', animation: index === activeIndex ? `${stepIn} .45s ease both` : 'none', '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>
              <StepVisual index={index} example={example} />
            </Box>
          ))}
      </Box>
      </Box>
    </Box>
  );
}

export function PurchaseFlow({
  payoutText = 'Die Einnahmen gehen über Stripe direkt an Ihren Shop.',
}: { payoutText?: string }) {
  const headingId = useId();
  return (
    <section className={heroStyles.purchaseFlow} aria-labelledby={headingId}>
      <div className={heroStyles.flowContainer}>
        <h2 id={headingId}>So einfach läuft ein Gutscheinverkauf.</h2>
        <p className={heroStyles.flowIntro}>Für Ihre Kunden einfach. Für Sie vollautomatisch.</p>
        <ol className={heroStyles.flowSteps}>
          {[
            { Icon: LanguageOutlinedIcon, title: 'Website besuchen', text: 'Ihr Kunde öffnet den GutscheinLink auf Ihrer Website.' },
            { Icon: CardGiftcardOutlinedIcon, title: 'Gutschein kaufen', text: 'Betrag oder Leistung auswählen und online bezahlen.' },
            { Icon: MailOutlinedIcon, title: 'Per E-Mail erhalten', text: 'Der Gutschein wird automatisch per E-Mail zugestellt.' },
            { Icon: AccountBalanceOutlinedIcon, title: 'Sie erhalten das Geld', text: payoutText },
          ].map(({ Icon, title, text }, index) => (
            <li key={title} className={heroStyles.flowStep}>
              <div className={heroStyles.flowIcon}>
                <Icon aria-hidden="true" />
                <span aria-hidden="true">{index + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
              {index < 3 && <ArrowForwardIcon className={heroStyles.flowArrow} aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const RECOVER_CLUB_URL = 'https://recover-club.de';
const RECOVER_CLUB_LOGO = 'https://recover-club.de/wp-content/uploads/recover-club-logo-1.svg';

export function RecoverClubShowcase({ attribution }: { attribution?: string }) {
  return (
    <Box component="section" sx={{ bgcolor: '#fff', px: 'var(--section-inset)' }}>
      <div className={heroStyles.testimonialGrid}>
      <Box sx={{ ...SPLIT_LEFT_SX, px: 0, alignItems: 'flex-start', justifyContent: 'flex-start' }}>
        <Typography component="h2" sx={{ ...SECTION_HEADING_SX, mb: 4 }}>
          Das sagen unsere Kunden
        </Typography>
        <Box component="figure" sx={{ m: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <Typography component="blockquote" id="recover-club-quote" sx={{ ...SECTION_HEADING_SX, m: 0, lineHeight: 1.4, fontSize: { xs: '1.4rem', md: '1.75rem' } }}>
            &bdquo;Mit der GutscheinFabrik können unsere Kunden endlich bequem online Gutscheine kaufen – rund um die Uhr, ohne dass wir uns darum kümmern müssen.&ldquo;
          </Typography>
          <Box component="figcaption" sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 3 }}>
            <Box component="img" src={RECOVER_CLUB_LOGO} alt="Recover Club" sx={{ display: 'block', width: { xs: 64, md: 76 }, height: 'auto', flexShrink: 0 }} />
            <Box sx={{ textAlign: 'left', minWidth: 0 }}>
              <Typography sx={{ color: TEXT, fontWeight: 700, fontSize: { xs: '1.2rem', md: '1.4rem' }, lineHeight: 1.3 }}>Rudolf Hilt</Typography>
              <Typography sx={{ color: TEXT_MUTED, fontSize: { xs: '.95rem', md: '1rem' }, mt: 0.5 }}>
                Inhaber ·{' '}
                <Box component="a" href={RECOVER_CLUB_URL} target="_blank" rel="noopener noreferrer" sx={{ color: PRIMARY, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                  recover-club.de
                </Box>
              </Typography>
            </Box>
          </Box>
          {attribution && (
            <Typography sx={{ color: TEXT_MUTED, fontSize: '.85rem', lineHeight: 1.5, mt: 2 }}>
              {attribution}
            </Typography>
          )}
          <Box component="a" href={RECOVER_CLUB_URL} target="_blank" rel="noopener noreferrer" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, mt: 2.5, color: PRIMARY, fontWeight: 600, fontSize: '1rem', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
            Website & Einbindung ansehen <ArrowForwardIcon sx={{ fontSize: 20 }} />
          </Box>
        </Box>
      </Box>
      <Box sx={{ ...SPLIT_RIGHT_SX, px: 0 }}>
        <Box sx={{ width: '100%', maxWidth: { xs: 'none', md: 480 } }}>
          <Typography component="h2" sx={{ ...SECTION_HEADING_SX, mb: 4, textAlign: { xs: 'left', md: 'center' } }}>
            Eigenen DemoLink erstellen
          </Typography>
          <Box sx={{ '& button[type="submit"]': { bgcolor: PRIMARY, boxShadow: 'none', '&:hover': { bgcolor: 'var(--marketing-primary-hover)', boxShadow: 'none' } } }}>
            <DemoShopGenerator hideHeader compact />
          </Box>
            </Box>
          </Box>
          </div>
    </Box>
  );
}

export default function GutscheineErklaert() {
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(AUTO_POPUP_SESSION_KEY)) return;
    const timer = setTimeout(() => {
      if (!sessionStorage.getItem(AUTO_POPUP_SESSION_KEY)) {
        sessionStorage.setItem(AUTO_POPUP_SESSION_KEY, 'true');
        setDemoModalOpen(true);
      }
    }, AUTO_POPUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Box sx={{ '--section-inset': { xs: '20px', md: 'max(48px, calc(25% - 240px))' }, width: '100%', overflowX: 'clip', fontFamily: 'Roboto, Helvetica, Arial, sans-serif', backgroundColor: '#fff', '& > section + section': { borderTop: `1px solid ${BORDER}` } }}>
      {/* Persistent WhatsApp CTA */}
      <Box
        component="a"
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Auf WhatsApp schreiben"
        title="Auf WhatsApp schreiben"
        sx={{
          position: 'fixed',
          bottom: { xs: 20, md: 32 },
          right: { xs: 20, md: 32 },
          zIndex: 1300,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1,
          bgcolor: PRIMARY,
          color: 'white',
          textDecoration: 'none',
          fontWeight: 600,
          width: 52,
          height: 52,
          borderRadius: '2rem',
          boxShadow: '0 4px 16px rgba(21,63,53,.15)',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          '&:hover': {
            bgcolor: 'var(--marketing-primary-hover)',
            transform: 'translateY(-2px)',
            boxShadow: '0 6px 20px rgba(21,63,53,.2)',
          },
        }}
      >
        <WhatsAppIcon />
      </Box>

      <section aria-labelledby="hero-heading" className={heroStyles.hero}>
          <div className={heroStyles.copy}>
            <h1 id="hero-heading" className={heroStyles.title}>
              Gutscheine verkaufen.<br />Rund um die Uhr.
            </h1>
            <p className={heroStyles.description}>
              Ihr eigener GutscheinLink. Wir übernehmen die Einrichtung, Zahlung und den Versand.
            </p>
              <Button
                onClick={() => setDemoModalOpen(true)}
                endIcon={<ArrowForwardIcon />}
                sx={{ bgcolor: PRIMARY, color: '#fff', textTransform: 'none', fontWeight: 600, fontSize: '1rem', px: 3.5, py: 1.75, borderRadius: '999px', boxShadow: 'none', '&:hover': { bgcolor: 'var(--marketing-primary-hover)', boxShadow: 'none' } }}
              >
                Kostenlose Demo ansehen
              </Button>
            <p className={heroStyles.note}>
              Keine Fixkosten. Provision nur bei Verkauf.
            </p>
            <div className={heroStyles.contacts}>
              <a className={heroStyles.contact} href="mailto:gutscheinfabrik@gmail.com">
                <MailOutlinedIcon sx={{ fontSize: 18 }} /> E-Mail
              </a>
              <a className={heroStyles.contact} href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon sx={{ fontSize: 18 }} /> WhatsApp
              </a>
            </div>
          </div>
          <CheckoutLaptop />
      </section>

      <WhyUs checkoutDemo={(onClose, returnLabel) => <CheckoutLaptop embedded onClose={onClose} returnLabel={returnLabel} />} />

      <RecoverClubShowcase />

      <PurchaseFlow />

      <PurchaseDemoSection compact integrated aligned />

      {/* 2. So funktioniert's */}
      <StepExplorer />

      <section className={heroStyles.closing} aria-labelledby="try-demo-heading">
        <div className={`${heroStyles.testimonialGrid} ${heroStyles.closingGrid}`}>
          <div className={heroStyles.closingCopy}>
            <h2 id="try-demo-heading">Jetzt unverbindlich ausprobieren.</h2>
            <p>So sieht Ihr eigener GutscheinLink aus. Website eingeben und Ihre kostenlose Demo erhalten.</p>
            <p className={heroStyles.contextLinks}>
              Sie betreiben ein Ladengeschäft, Restaurant oder Hotel? Entdecken Sie unser <Link href="/branchen/einzelhandel">Gutscheinsystem für den Einzelhandel</Link>, für <Link href="/branchen/restaurant">Restaurants</Link> oder für <Link href="/branchen/hotel">Hotels</Link>.
              Konkrete Ideen für zusätzliche Verkäufe finden Sie im Ratgeber <Link href="/blog/mehr-umsatz-mit-gutscheinen">Mehr Umsatz mit Gutscheinen</Link>.
            </p>
            <p className={heroStyles.contextLinks}>
              Nach dem Verkauf behalten Sie mit dem <Link href="/app-info">Gutschein-Manager für Verwaltung und Einlösung</Link> den Überblick.
            </p>
            <span>Keine Fixkosten. Kein Abo.</span>
          </div>
          <Box sx={{ width: '100%', maxWidth: 480, justifySelf: 'center', '& button[type="submit"]': { bgcolor: PRIMARY, borderRadius: '999px', boxShadow: 'none', '&:hover': { bgcolor: 'var(--marketing-primary-hover)', boxShadow: 'none' } } }}>
            <DemoShopGenerator hideHeader compact />
          </Box>
        </div>
        <div className={heroStyles.personalContact}>
          <span className={heroStyles.contactAvatar} aria-hidden="true">LG</span>
          <h2>Schreiben Sie mir gerne.</h2>
          <p>Fragen, Ideen oder bereit für Ihren GutscheinLink?<br />Ich freue mich, von Ihnen zu hören.</p>
          <div className={heroStyles.contactActions}>
            <a href="mailto:gutscheinfabrik@gmail.com"><MailOutlinedIcon /> E-Mail schreiben</a>
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /> Auf WhatsApp schreiben</a>
          </div>
          <span className={heroStyles.signature}>Leo Götz <span>· GutscheinFabrik</span></span>
        </div>
      </section>

      <Dialog
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: '1rem', p: { xs: 0.5, sm: 1 } } } }}
      >
        <DialogTitle sx={{ fontWeight: 750, color: TEXT }}>Website eingeben und Demo erhalten</DialogTitle>
        <DialogContent dividers>
          <DemoShopGenerator title="Gutschein-Demo erstellen" />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => setDemoModalOpen(false)} sx={{ textTransform: 'none' }}>Schließen</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
