'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import Image from 'next/image';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import CheckIcon from '@mui/icons-material/Check';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import DownloadIcon from '@mui/icons-material/Download';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import LockIcon from '@mui/icons-material/Lock';
import MailOutlineIcon from '@mui/icons-material/MailOutlined';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import styles from './heroFlow.module.css';

const STEPS = [
  { label: 'Website', duration: 7500 },
  { label: 'Gutschein', duration: 9300 },
  { label: 'Bezahlen', duration: 11500 },
  { label: 'Erhalten', duration: 7000 },
  { label: 'Auszahlung', duration: 7000 },
] as const;

const PURCHASE_STEPS = [
  { title: 'Ihre Website', description: 'Der Kauf beginnt auf Ihrer eigenen Website. Über den Gutschein-Button gelangt Ihr Kunde direkt zu Ihrem persönlichen Gutscheinshop.', summary: 'Ein Klick auf Ihrer Website öffnet Ihren Gutscheinshop.' },
  { title: 'Der Kunde wählt einen Gutschein aus', description: 'Ein Wunschbetrag oder eine Ihrer Dienstleistungen: Ihr Kunde entscheidet, was er verschenken möchte. Hier wählt er eine Massage mit 60 Minuten.', summary: 'Wunschbetrag oder Dienstleistung auswählen.' },
  { title: 'Einfach und sicher bezahlen', description: 'Ihr Kunde gibt seine E-Mail-Adresse ein und bezahlt online. In dieser Demo sehen Sie die Zahlung mit einer zensierten Testkarte.', summary: 'Online bezahlen – sicher über Stripe.' },
  { title: 'Der Gutschein ist sofort da', description: 'Nach dem Kauf wird der Gutschein automatisch per E-Mail verschickt. Ihr Kunde kann ihn auch direkt herunterladen – bereit zum Verschenken.', summary: 'Der Gutschein kommt automatisch per E-Mail.' },
] as const;

const MASSAGE = { title: 'Massage 60 Minuten', price: '75,00 €' };
const MASSAGES = [
  { title: 'Massage 30 Minuten', price: '45,00 €', amount: 45 },
  { ...MASSAGE, amount: 75 },
  { title: 'Massage 90 Minuten', price: '110,00 €', amount: 110 },
];

const CONFETTI = [
  { x: -78, y: -70, r: 160, c: '#4f46e5' },
  { x: -46, y: -96, r: -120, c: '#f59e0b' },
  { x: -8, y: -104, r: 220, c: '#10b981' },
  { x: 34, y: -98, r: -200, c: '#ec4899' },
  { x: 70, y: -76, r: 140, c: '#7c3aed' },
  { x: 92, y: -40, r: -160, c: '#f59e0b' },
  { x: -96, y: -32, r: 200, c: '#10b981' },
  { x: 54, y: -120, r: 90, c: '#4f46e5' },
  { x: -30, y: -128, r: -90, c: '#ec4899' },
  { x: 108, y: -86, r: 260, c: '#10b981' },
];

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const getReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const getServerReducedMotion = () => false;

export default function HeroFlow({ phoneOnly = false, compact = false, integrated = false, hideHeading = false, aligned = false, showcase = false }: { phoneOnly?: boolean; compact?: boolean; integrated?: boolean; hideHeading?: boolean; aligned?: boolean; showcase?: boolean }) {
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);
  const [selection, setSelection] = useState<'value' | 'services' | 'massage'>('value');
  const [massageIndex, setMassageIndex] = useState(1);
  const [inView, setInView] = useState(true);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, getServerReducedMotion);
  const rootRef = useRef<HTMLDivElement>(null);
  const autoplay = inView && !reducedMotion;
  const view = Math.min(step, 3);
  const selectedMassage = MASSAGES[massageIndex];
  const stepCount = phoneOnly ? STEPS.length - 1 : STEPS.length;

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    let visible = true;
    let pageVisible = document.visibilityState === 'visible';
    const sync = () => setInView(visible && pageVisible);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }, { threshold: 0.15 });
    observer.observe(element);
    const handleVisibility = () => {
      pageVisible = document.visibilityState === 'visible';
      sync();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (!autoplay) return;
    const timer = window.setTimeout(() => {
      setSelection('value');
      setStep((current) => (current + 1) % stepCount);
    }, STEPS[step].duration);
    return () => window.clearTimeout(timer);
  }, [step, run, autoplay, stepCount]);

  useEffect(() => {
    if (!autoplay || step !== 1) return;
    const openServices = window.setTimeout(() => setSelection('services'), 2500);
    const chooseMassage = window.setTimeout(() => {
      setMassageIndex(1);
      setSelection('massage');
    }, 5500);
    return () => {
      window.clearTimeout(openServices);
      window.clearTimeout(chooseMassage);
    };
  }, [step, run, autoplay]);

  const selectStep = (index: number) => {
    setSelection('value');
    setStep(index);
    setRun((current) => current + 1);
  };

  const viewState = (index: number) => (index === view ? 'active' : index < view ? 'past' : 'future');

  return (
    <div ref={rootRef} className={`${styles.root} ${phoneOnly ? `${styles.phoneOnly} ${styles.guided}` : ''} ${phoneOnly && compact ? styles.compact : ''} ${phoneOnly && integrated ? styles.integrated : ''} ${aligned ? styles.aligned : ''} ${showcase ? styles.showcase : ''}`} data-step={step} data-animating={inView ? 'true' : 'false'} data-autoplay={autoplay ? 'true' : 'false'}>
      <div className={styles.stageWrap}>
        <div className={styles.stage}>
          {!phoneOnly && <>
          <div className={styles.halo} aria-hidden="true" />
          <div className={styles.orbit} aria-hidden="true" />
          <div className={styles.orbitInner} aria-hidden="true" />

          <div className={styles.giftCard} aria-hidden="true">
            <span className={styles.giftRibbonV} />
            <span className={styles.giftRibbonH} />
            <span className={styles.giftBow}><i /><i /></span>
            <span className={styles.giftLabel}>Gutschein</span>
            <strong className={styles.giftAmount}>{selectedMassage.price}</strong>
            <span className={styles.giftShop}>Studio Lindenblüte</span>
          </div>
          </>}

          <div className={styles.phone}>
            <div className={styles.screen}>
              <div className={styles.statusBar}>
                <span>9:41</span>
                <span className={styles.statusIcons}><i /><i /><i /></span>
              </div>
              <div className={styles.island} />
              {step === 3 && <div key={run} className={styles.mailNotification}>
                <div className={styles.mailNotificationHeader}><MailOutlineIcon /><span>MAIL</span><small>jetzt</small></div>
                <strong>Studio Lindenblüte</strong>
                <b>Ihr Gutschein ist bereit</b>
                <p>Viel Freude beim Verschenken!</p>
                <span className={styles.mailAttachment}><AttachFileIcon />Gutschein.pdf <small>PDF-Anhang</small></span>
              </div>}

              <div className={`${styles.view} ${styles.studioPage}`} data-state={viewState(0)} aria-hidden={view !== 0} inert={view !== 0}>
                <div className={styles.studioImage}>
                  <Image src="/Lindenbluete.png" alt="Studio Lindenblüte: Massage und Wellness" fill priority sizes="260px" />
                </div>
                <div className={styles.studioIntro}>
                  <h3>Studio Lindenblüte</h3>
                  <button className={`${styles.shopCta} ${styles.studioCta}`} type="button" onClick={() => selectStep(1)}>
                    <span>Kaufen Sie einen Gutschein</span><ArrowForwardIcon />
                    <span className={`${styles.tap} ${styles.tapCta}`} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className={styles.view} data-state={viewState(1)} aria-hidden={view !== 1} inert={view !== 1}>
                <div className={styles.brandRow}>
                  <Image src="/logo.png" alt="" width={28} height={28} />
                  <b>GutscheinFabrik</b>
                </div>
                <div className={styles.selectionBody}>
                  <p className={styles.checkoutEyebrow}>Gutschein für</p>
                  <p className={styles.shopName}>Studio Lindenblüte</p>
                  <p className={styles.shopMeta}>{selection === 'value'
                    ? 'Geben Sie einen beliebigen Betrag für Ihren Wertgutschein ein. Für alle Angebote möglich.'
                    : 'Verschenken Sie eine spezifische Dienstleistung – der perfekte Gutschein für jeden Anlass.'}</p>
                  <div className={styles.typeToggle}>
                    <button type="button" aria-pressed={selection === 'value'} onClick={() => setSelection('value')}>Wertgutschein</button>
                    <button type="button" aria-pressed={selection !== 'value'} onClick={() => setSelection('services')}>
                      Dienstleistung
                      {selection === 'value' && <span className={`${styles.tap} ${styles.tapServiceTab}`} aria-hidden="true" />}
                    </button>
                  </div>
                  {selection === 'value' ? (
                    <>
                      <p className={styles.selectionPrompt}>Welchen Betrag möchten Sie schenken?</p>
                      <div className={styles.amountInput}>
                        <span>Betrag eingeben</span>
                        <span className={styles.euroSign}>€</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className={styles.selectionPrompt}>Welche Dienstleistung möchten Sie verschenken?</p>
                      <div className={styles.serviceList}>
                        {MASSAGES.map((massage, index) => (
                          <button key={massage.title} className={styles.serviceOption} type="button" aria-pressed={selection === 'massage' && massageIndex === index} onClick={() => {
                            setMassageIndex(index);
                            setSelection('massage');
                          }}>
                            <span>{massage.title}</span><b>{massage.price}</b>
                            {selection === 'services' && index === 1 && <span className={`${styles.tap} ${styles.tapServiceOption}`} aria-hidden="true" />}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <button className={`${styles.shopCta} ${styles.selectionCta}`} type="button" disabled={selection !== 'massage'} onClick={() => selectStep(2)}>
                    <span>Jetzt zahlen</span>
                    {selection === 'massage' && <span className={`${styles.tap} ${styles.tapServiceBuy}`} aria-hidden="true" />}
                  </button>
                </div>
                <div className={`${styles.checkoutImage} ${styles.selectionImage}`}>
                  <Image src="/Lindenbluete.png" alt="Massage im Studio Lindenblüte" fill sizes="260px" />
                </div>
              </div>

              <div className={styles.view} data-state={viewState(2)} aria-hidden={view !== 2} inert={view !== 2}>
                <div className={styles.brandRow}>
                  <Image src="/logo.png" alt="" width={28} height={28} />
                  <b>GutscheinFabrik</b>
                </div>
                <div className={styles.checkoutBody}>
                  <p className={styles.checkoutEyebrow}>Gutschein für</p>
                  <p className={styles.shopName}>Studio Lindenblüte</p>
                  <div className={styles.summary}>
                    <span className={styles.summaryText}><small>Ausgewählter Gutschein</small><b>{selectedMassage.title}</b></span>
                    <span className={styles.summaryPrice}>{selectedMassage.price}</span>
                  </div>
                  <span className={styles.fieldLabel}>E-Mail-Adresse</span>
                  <div className={`${styles.field} ${styles.fieldFocus}`}><span className={styles.typing}>anna@example.de</span></div>
                  <span className={styles.paymentTitle}>Zahlungsmethode wählen</span>
                  <div className={styles.methods}>
                    <span className={styles.methodActive}><CreditCardIcon />Karte</span>
                    <span><AccountBalanceIcon />SEPA</span>
                    <span>Apple Pay</span>
                  </div>
                  <div className={styles.cardField}>
                    <span>Kartennummer · Testkarte</span>
                    <small><span className={styles.cardNumber}>•••• •••• •••• 4242</span></small>
                  </div>
                  <div className={styles.cardDetails}>
                    <span>Ablaufdatum <small><span className={styles.cardExpiry}>12 / 29</span></small></span>
                    <span>Sicherheitscode <small><span className={styles.cardCvc}>•••</span></small></span>
                  </div>
                </div>
                <div className={styles.payArea}>
                  <button className={styles.payButton} type="button" onClick={() => selectStep(3)}>
                    <span className={styles.payLabel}>{selectedMassage.price} bezahlen</span>
                    <span className={styles.paySpinner} />
                    <span className={styles.payDone}><CheckIcon />Bezahlt</span>
                    <span className={`${styles.tap} ${styles.tapPay}`} aria-hidden="true" />
                  </button>
                  <div className={styles.confetti}>
                    {CONFETTI.map((piece, index) => (
                      <i key={index} style={{ '--x': `${piece.x}px`, '--y': `${piece.y}px`, '--r': `${piece.r}deg`, '--c': piece.c } as CSSProperties} />
                    ))}
                  </div>
                  <p className={styles.secure}><LockIcon />Sicher bezahlen über Stripe</p>
                </div>
              </div>

              <div className={styles.view} data-state={viewState(3)} aria-hidden={view !== 3} inert={view !== 3}>
                <div className={styles.successPage}>
                  <div className={styles.successBrand}>
                    <Image src="/logo.png" alt="" width={28} height={28} />
                    <b>GutscheinFabrik</b>
                  </div>
                  <div className={styles.successContent}>
                    <h3>Vielen Dank für Ihren Einkauf!</h3>
                    <p className={styles.successVoucher}>{selectedMassage.title} · {selectedMassage.price}</p>
                    <div className={styles.successAlert}>
                      <CheckIcon />
                      <span>Gutschein wurde erstellt und versendet.<br /><b>Gutscheincode: GS-2026-048</b></span>
                    </div>
                    <p className={styles.successHint}>Sie können Ihren Gutschein auch direkt herunterladen:</p>
                    <div className={styles.downloadButton}><DownloadIcon />Gutschein jetzt herunterladen</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {!phoneOnly && <>
          <div className={styles.merchant} aria-hidden="true">
            <div className={styles.merchantHead}>
              <span>Ihr Dashboard</span>
              <span className={styles.live}><i />Live</span>
            </div>
            <div className={styles.merchantStats}>
              <div>
                <small>Verkäufe heute</small>
                <span className={styles.swap}><b>6</b><b>7</b></span>
              </div>
              <div>
                <small>Umsatz heute</small>
                <span className={styles.swap}><b>340 €</b><b>{340 + selectedMassage.amount} €</b></span>
              </div>
            </div>
            <svg className={styles.spark} viewBox="0 0 220 48" preserveAspectRatio="none">
              <defs>
                <linearGradient id="heroSparkFill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity=".28" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M0 40 L30 34 L60 37 L90 26 L120 29 L150 18 L180 21 L220 6 L220 48 L0 48 Z" fill="url(#heroSparkFill)" />
              <path className={styles.sparkLine} d="M0 40 L30 34 L60 37 L90 26 L120 29 L150 18 L180 21 L220 6" fill="none" stroke="#6366f1" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <div className={styles.saleRow}>
              <span className={styles.saleIcon}><TrendingUpIcon /></span>
              <span className={styles.saleText}><b>Neuer Verkauf</b><small>{selectedMassage.title} · Anna</small></span>
              <b className={styles.saleAmount}>+{selectedMassage.price}</b>
            </div>
          </div>

          <div className={styles.payout}>
            <span className={styles.payoutIcon}><AccountBalanceIcon /></span>
            <span><b>Auszahlung via Stripe</b><small>automatisch auf Ihr Konto</small></span>
          </div>
          </>}
        </div>
      </div>

      {phoneOnly && !showcase && <div className={styles.guide}>
        {!hideHeading && <h2 id="purchase-demo-heading" className={styles.guideTitle}>{integrated ? 'So kaufen Ihre Kunden.' : <>So verkaufen Sie mit uns<br /><span>24/7 Gutscheine:</span></>}</h2>}
        <div className={styles.guideSteps} role="group" aria-label="Schritte des Gutscheinkaufs">
          {PURCHASE_STEPS.map((item, index) => (
            <button key={item.title} type="button" className={styles.guideStep} aria-label={`${index + 1} ${STEPS[index].label}`} aria-pressed={index === step} data-complete={index < step} onClick={() => selectStep(index)}>
              <span className={styles.guideStepLabel}><span>{index < step ? <CheckIcon /> : index + 1}</span>{STEPS[index].label}</span>
              <span className={styles.guideTrack}>
                {index < step && <span className={styles.guideComplete} />}
                {index === step && <span key={`${step}-${run}-${autoplay}`} className={styles.stepProgress} data-autoplay={autoplay ? 'true' : 'false'} style={{ '--duration': `${STEPS[step].duration}ms` } as CSSProperties} />}
              </span>
            </button>
          ))}
        </div>
        <div className={styles.guideCopy}>
          <p className={styles.guideEyebrow}>Schritt {step + 1} von {PURCHASE_STEPS.length}</p>
          <h3>{PURCHASE_STEPS[step].title}</h3>
          <p>{integrated ? PURCHASE_STEPS[step].summary : PURCHASE_STEPS[step].description}</p>
        </div>
      </div>}

      {!phoneOnly && <div className={styles.steps} role="group" aria-label="Ablauf eines Gutscheinkaufs">
        {STEPS.map((item, index) => (
          <button key={item.label} type="button" className={styles.stepButton} aria-pressed={index === step} onClick={() => selectStep(index)}>
            <span className={styles.stepText}><span className={styles.stepNumber}>{index + 1}</span>{item.label}</span>
            <span className={styles.stepTrack}>
              {index === step && <span key={`${step}-${run}-${autoplay}`} className={styles.stepProgress} data-autoplay={autoplay ? 'true' : 'false'} style={{ '--duration': `${item.duration}ms` } as CSSProperties} />}
            </span>
          </button>
        ))}
      </div>}
    </div>
  );
}
