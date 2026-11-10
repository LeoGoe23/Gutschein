import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import styles from './whyUs.module.css';

export default function WhyUs({ checkoutDemo, example, children }: {
  checkoutDemo: (onClose: () => void, returnLabel?: string) => ReactNode;
  example?: { companyName: string; imageSrc: string; tagline: string; headline: string };
  children?: ReactNode;
}) {
  const [demoOpen, setDemoOpen] = useState(false);
  const [chatDemoOpen, setChatDemoOpen] = useState(false);
  const startRef = useRef<HTMLButtonElement>(null);
  const chatStartRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const chatWasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !demoOpen) startRef.current?.focus({ preventScroll: true });
    wasOpen.current = demoOpen;
  }, [demoOpen]);
  useEffect(() => {
    if (chatWasOpen.current && !chatDemoOpen) chatStartRef.current?.focus({ preventScroll: true });
    chatWasOpen.current = chatDemoOpen;
  }, [chatDemoOpen]);
  return (
    <div className={styles.section}>
      <div className={styles.container}>
        <div className={styles.cards}>
          <section aria-labelledby="why-system-heading">
            <h2 id="why-system-heading" className={styles.heading}>Warum ein Gutscheinsystem?</h2>
            <article className={styles.card}>
              <div className={`${styles.copy} ${styles.systemCopy}`}>
                <h3>Gutscheinverkäufe passen nicht zu Ihrem Ladenalltag.</h3>
                <p className={styles.description}>Ihre Kunden möchten auch nach Feierabend oder von unterwegs Gutscheine kaufen. Ist das nur im Laden möglich, geht Ihnen Umsatz verloren.</p>
              </div>
              <div className={`${styles.visual} ${styles.automatic}`}>
                <div className={styles.websiteMockup} aria-label={`Beispiel-Website von ${example?.companyName ?? 'Studio Lindenblüte'}`}>
                  <div className={styles.websiteWindow}>
                    {demoOpen && (
                      <div className={styles.inlineDemo}>
                        {checkoutDemo(() => setDemoOpen(false))}
                      </div>
                    )}
                    <div className={demoOpen ? styles.hiddenWebsite : undefined} aria-hidden={demoOpen || undefined}>
                    <div className={styles.websiteBrowser}><span>● ● ●</span><span>So könnte der GutscheinLink bei Ihnen eingebaut werden</span></div>
                    <div className={styles.websiteNav}><strong>{example?.companyName ?? 'Lindenblüte'}</strong><span>{example?.tagline ?? 'Studio für Wohlbefinden'}</span></div>
                    <div className={styles.websiteBody}>
                      <div className={styles.websiteCopy}>
                        <strong style={{ whiteSpace: 'pre-line' }}>{example?.headline ?? 'Eine kleine\nAuszeit.'}</strong>
                        <p>Für Sie. Oder als Geschenk.</p>
                        <button ref={startRef} type="button" tabIndex={demoOpen ? -1 : undefined} className={styles.websiteVoucher} onClick={() => setDemoOpen(true)}>Gutscheine online kaufen <span aria-hidden="true">↗</span></button>
                      </div>
                      <div className={styles.websitePhoto}>
                        <Image src={example?.imageSrc ?? '/Lindenbluete.png'} alt="" fill sizes="(max-width: 899px) 35vw, 20vw" />
                      </div>
                    </div>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </section>

          <section aria-labelledby="why-link-heading">
            <h2 id="why-link-heading" className={styles.heading}>Warum ein GutscheinLink?</h2>
          <article className={styles.card}>
            <div className={`${styles.copy} ${styles.systemCopy}`}>
              <h3>Ein GutscheinLink hat zahlreiche Vorteile.</h3>
              <p className={styles.description}>Per WhatsApp, E-Mail oder auf Ihrer Website. Ihr GutscheinLink führt direkt zum Kauf.</p>
            </div>
            <div className={`${styles.visual} ${styles.share}`}>
              <div className={styles.chat} aria-label="Beispiel eines WhatsApp-Chats">
                {chatDemoOpen && (
                  <div className={styles.inlineDemo}>
                    {checkoutDemo(() => setChatDemoOpen(false), 'Zurück zum Beispiel-Chat')}
                  </div>
                )}
                <div className={chatDemoOpen ? styles.hiddenWebsite : undefined} aria-hidden={chatDemoOpen || undefined}>
                <div className={styles.chatHeader}><WhatsAppIcon /><strong>WhatsApp</strong><span>Beispiel-Chat</span></div>
                <div className={styles.messages}>
                  <div className={styles.incoming}>
                    <span className={styles.sender}>Kunde</span>
                    <p>Hallo, ich möchte einen Gutschein kaufen, bin aber nicht in der Stadt.</p>
                    <span className={styles.messageTime}>18:42</span>
                  </div>
                  <div className={styles.outgoing}>
                    <span className={styles.sender}>Sie</span>
                    <p>Kein Problem! Kauf ihn einfach hier:</p>
                    <button ref={chatStartRef} type="button" tabIndex={chatDemoOpen ? -1 : undefined} className={styles.chatLink} onClick={() => setChatDemoOpen(true)}>Ihr GutscheinLink <span aria-hidden="true">↗</span></button>
                    <span className={styles.messageTime}>18:43 <span aria-hidden="true">✓✓</span></span>
                  </div>
                  </div>
                </div>
              </div>
            </div>
          </article>
          </section>

          <section aria-labelledby="why-us-heading">
            <h2 id="why-us-heading" className={styles.heading}>Warum mit uns?</h2>
          <article className={styles.card}>
            <div className={`${styles.copy} ${styles.systemCopy}`}>
              <h3>Keine Fixkosten.<br />Kein Abo.</h3>
              <p className={styles.description}>Wir übernehmen Einrichtung und Abwicklung. Pro Verkauf über Ihren GutscheinLink zahlen Sie ca. 4 % – inklusive Zahlungskosten.</p>
            </div>
            <div className={`${styles.visual} ${styles.fees}`}>
              <div className={styles.pricePreview}>
                <span className={styles.priceLabel}>Ihre Kosten</span>
                <strong className={styles.priceRate}><span>ca.</span> 4 %</strong>
                <p className={styles.priceNote}>pro verkauftem Gutschein<br />inkl. Zahlungsabwicklung</p>
              </div>
            </div>
          </article>
          </section>
          {children}
        </div>
      </div>
    </div>
  );
}
