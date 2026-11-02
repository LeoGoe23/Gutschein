'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Box, Button, Typography, Stack,
  Dialog, DialogActions, DialogContent, DialogTitle,
} from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DemoShopGenerator from '../components/DemoShopGenerator';
import PurchaseDemoSection from '../components/PurchaseDemoSection';

const WHATSAPP_URL = 'https://wa.me/4915776394652';
const WHATSAPP_DISPLAY = '+49 1577 6394652';
const AUTO_POPUP_DELAY_MS = 25000;
const AUTO_POPUP_SESSION_KEY = 'analyseModalShown';

const PRIMARY = '#4F46E5';
const PRIMARY_DARK = '#4338CA';
const TEXT = '#111827';
const TEXT_MUTED = '#4b5563';
const BORDER = '#e5e7eb';
const SURFACE = '#f8fafc';

const STEPS = [
  {
    title: 'Demo erstellen',
    text: 'Sie geben Ihre Website ein. Wir übernehmen Angebote und Preise und erstellen in Sekunden eine persönliche Vorschau Ihres GutscheinLinks.',
  },
  {
    title: 'Einmalig bei Stripe registrieren',
    text: 'Das ist Ihr einziger Aufwand. Danach läuft die Zahlungsabwicklung automatisch – ganz ohne Fixkosten.',
  },
  {
    title: 'Gutscheine verkaufen',
    text: 'Kunden kaufen rund um die Uhr. Sie erhalten jeden Verkauf per E-Mail und sehen alles im Dashboard. Stripe überweist alle zwei Wochen.',
  },
];

const CHANNELS = [
  {
    label: 'Vorteil 1',
    title: 'Mehr Verkäufe über Ihre Website',
    fee: 'ca. 4 % bei Käufen über Ihre Website',
    color: PRIMARY,
    points: [
      'Eigener Gutscheinlink für Ihre Website',
      'Ihr bestehender Traffic wird zu Gutscheinverkäufen',
      'Ideal zum Versenden per E-Mail oder WhatsApp an Kunden, die nicht vor Ort sein können',
      'Automatischer Verkauf rund um die Uhr',
    ],
  },
  {
    label: 'Vorteil 2',
    title: 'Zusätzliche Verkäufe über unsere Website',
    fee: 'ca. 8 % bei Käufen über unsere Website',
    color: '#0f9f77',
    points: [
      'Wir vermarkten Ihre Gutscheine über unsere Website',
      'Regionale SEO erreicht Menschen mit konkreter Gutschein-Suche',
      'Passende Gutscheine Ihres Unternehmens werden sichtbar angeboten',
      'Zusätzliche Kunden, die Sie bisher nicht erreichen',
    ],
  },
];

const FAQS = [
  {
    question: 'Womit verdienen wir Geld?',
    answer: 'Es fallen keinerlei Fixkosten an. Wir erhalten eine Provision je verkauftem Gutschein. Insgesamt fallen für Sie pro verkauftem Gutschein auf Ihrer Website ca. 4 % Kosten und über unsere Website ca. 8 % Kosten an.',
  },
  {
    question: 'Warum ist die Provision bei vermarkteten Gutscheinen höher?',
    answer: 'Bei Gutscheinen, die wir über unsere Website vermarkten, investieren wir unter Umständen zusätzlich in Sichtbarkeit und haben mehr Aufwand. Deshalb fällt die Provision hier höher aus.',
  },
  {
    question: 'Wo liegen Ihre Risiken?',
    answer: 'Es entsteht lediglich ein einmaliger Registrierungsaufwand: Sie registrieren sich bei unserem Partner Stripe. Danach läuft die Abwicklung automatisch.',
  },
  {
    question: 'Wie funktioniert das System?',
    answer: 'Wir wickeln die Zahlung und den Gutscheinversand ab. Der Kunde erhält den Gutschein sofort per E-Mail, und Sie erhalten eine E-Mail mit allen Informationen zum verkauften Gutschein. Die automatische Abwicklung spart Ihnen Arbeit.',
  },
  {
    question: 'Wie läuft die Auszahlung?',
    answer: 'Das Geld wird Ihnen alle zwei Wochen von Stripe überwiesen.',
  },
  {
    question: 'Gibt es ein Dashboard?',
    answer: 'Ja. In Ihrem Dashboard können Sie alle verkauften Gutscheine zentral verfolgen und jederzeit die wichtigsten Informationen zu Ihren Verkäufen einsehen.',
  },
  {
    question: 'Was passiert mit meinen persönlichen Gutscheinen?',
    answer: 'Ihre persönlichen Gutscheine, die Sie direkt in Ihrem Laden verkaufen, bleiben selbstverständlich unverändert bestehen. Unser System ersetzt diesen Verkauf nicht, sondern ergänzt ihn um einen zusätzlichen digitalen Verkaufskanal über Ihre Website. So können Ihre Kunden Gutscheine auch online kaufen, während Sie Ihre bisherigen Verkäufe im Laden wie gewohnt fortführen und optional alle Gutscheine zentral im Dashboard im Blick behalten.',
  },
  {
    question: 'Welche weiteren Vorteile gibt es?',
    answer: 'Sie können Ihren persönlichen Gutscheinlink direkt an Kunden weitergeben, die bereits Interesse an einem Kauf gezeigt haben – zum Beispiel per E-Mail, WhatsApp oder im persönlichen Gespräch. So gelangen Interessenten ohne Umwege zum Kauf und Sie können zusätzliche Gutscheinverkäufe unkompliziert erzielen.',
  },
  {
    question: 'Darf ich Gutscheine online verkaufen?',
    answer: 'Ja, der Verkauf von Gutscheinen über Ihre eigene Website ist uneingeschränkt erlaubt. Mit unserem Gutscheinsystem bieten Sie Ihren Kunden lediglich einen zusätzlichen, digitalen Kanal, um bestehende Gutscheine zu kaufen – rechtlich ändert sich dadurch nichts an Ihrem bisherigen Gutscheinverkauf.',
  },
];

type SectionProps = {
  eyebrow: string;
  title: string;
  subtitle?: string;
  maxWidth?: number;
  children: ReactNode;
};

function Section({ eyebrow, title, subtitle, maxWidth = 1120, children }: SectionProps) {
  return (
    <Box component="section" sx={{ width: '100%', bgcolor: '#fff', borderTop: `1px solid ${BORDER}`, py: { xs: 7, md: 11 }, px: { xs: 2.5, md: 4 }, boxSizing: 'border-box' }}>
      <Box sx={{ maxWidth, mx: 'auto' }}>
        <Box sx={{ textAlign: 'center', maxWidth: 720, mx: 'auto', mb: { xs: 5, md: 7 } }}>
          <Typography sx={{ color: PRIMARY, fontWeight: 700, fontSize: '.8rem', letterSpacing: '.1em', textTransform: 'uppercase', mb: 1.5 }}>
            {eyebrow}
          </Typography>
          <Typography component="h2" sx={{ fontWeight: 800, color: TEXT, lineHeight: 1.2, fontSize: { xs: '1.75rem', md: '2.4rem' } }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography sx={{ color: TEXT_MUTED, fontSize: { xs: '1rem', md: '1.1rem' }, lineHeight: 1.7, mt: 2 }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {children}
      </Box>
    </Box>
  );
}

type DemoBandProps = { title: string; text: string; heading?: 'h2' | 'h3' };

function DemoBand({ title, text, heading = 'h3' }: DemoBandProps) {
  return (
    <Box sx={{ bgcolor: SURFACE, border: `1px solid ${BORDER}`, borderRadius: '1.25rem', p: { xs: 3, md: 5 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: { xs: 3, md: 6 }, alignItems: 'center', textAlign: 'left' }}>
      <Box>
        <Typography component={heading} sx={{ fontWeight: 800, color: TEXT, lineHeight: 1.2, fontSize: { xs: '1.5rem', md: '1.9rem' }, mb: 1.5 }}>
          {title}
        </Typography>
        <Typography sx={{ color: TEXT_MUTED, lineHeight: 1.7 }}>{text}</Typography>
      </Box>
      <Box sx={{ bgcolor: '#fff', border: `1px solid ${BORDER}`, borderRadius: '1rem', p: { xs: 2.5, md: 3 } }}>
        <DemoShopGenerator hideHeader compact />
      </Box>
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
    <Box sx={{ width: '100%', overflowX: 'hidden', fontFamily: 'system-ui, sans-serif', backgroundColor: '#fff' }}>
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
          bgcolor: '#25D366',
          color: 'white',
          textDecoration: 'none',
          fontWeight: 600,
          width: { xs: 52, md: 'auto' },
          height: { xs: 52, md: 'auto' },
          px: { xs: 0, md: 3 },
          py: { xs: 0, md: 1.4 },
          borderRadius: '2rem',
          boxShadow: '0 6px 20px rgba(37,211,102,0.45)',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          '&:hover': {
            bgcolor: '#20bd5a',
            transform: 'translateY(-2px)',
            boxShadow: '0 10px 24px rgba(37,211,102,0.55)',
          },
        }}
      >
        <WhatsAppIcon />
        <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>Schreib mir auf WhatsApp</Box>
      </Box>

      {/* 1. Hero: Angebot + sofortige Demo */}
      <Box component="section" sx={{ width: '100%', bgcolor: '#fff', py: { xs: 6, md: 10 }, px: { xs: 2.5, md: 4 }, boxSizing: 'border-box' }}>
        <Box sx={{ maxWidth: 1120, mx: 'auto', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.05fr 0.95fr' }, gap: { xs: 5, md: 8 }, alignItems: 'center' }}>
          <Box>
            <Typography sx={{ color: PRIMARY, fontWeight: 700, fontSize: '.8rem', letterSpacing: '.1em', textTransform: 'uppercase', mb: 2 }}>
              Gutscheinsystem für Unternehmen
            </Typography>
            <Typography component="h1" sx={{ fontWeight: 800, color: TEXT, lineHeight: 1.12, fontSize: { xs: '2.1rem', md: '3.2rem' }, mb: 2.5 }}>
              Machen Sie Ihre Website zum Gutscheinshop.
            </Typography>
            <Typography sx={{ color: TEXT_MUTED, fontSize: { xs: '1rem', md: '1.15rem' }, lineHeight: 1.7, mb: 4, maxWidth: 520 }}>
              Wir erkennen passende Angebote und Preise und erstellen sofort eine persönliche Vorschau Ihres GutscheinLinks.
            </Typography>
            <Stack spacing={1.5}>
              {[
                'In Sekundenschnelle erstellt',
                'Ihre Angebote und Preise übernommen',
                'Kostenlos ausprobieren, keine echte Zahlung',
              ].map((benefit) => (
                <Box key={benefit} sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                  <CheckCircleIcon sx={{ color: '#16866a', fontSize: 22, flexShrink: 0 }} />
                  <Typography sx={{ color: '#1f2937', fontSize: '1rem', lineHeight: 1.5 }}>{benefit}</Typography>
                </Box>
              ))}
            </Stack>
          </Box>

          <Box sx={{ width: '100%', maxWidth: 560, justifySelf: { md: 'end' }, mx: { xs: 'auto', md: 0 }, bgcolor: '#fff', borderRadius: '1rem', border: `1px solid ${BORDER}`, boxShadow: '0 20px 50px rgba(17,24,39,0.10)', p: { xs: 2.5, sm: 3.5, md: 4 }, boxSizing: 'border-box' }}>
            <Typography sx={{ color: PRIMARY, fontWeight: 700, fontSize: '.78rem', letterSpacing: '.1em', textTransform: 'uppercase', mb: 1 }}>
              Sofortige Vorschau
            </Typography>
            <DemoShopGenerator title="GutscheinLink in Sekunden" compact />
          </Box>
        </Box>
      </Box>

      <PurchaseDemoSection centered />

      {/* 2. So funktioniert's */}
      <Section
        eyebrow="So funktioniert's"
        title="In drei Schritten zum eigenen Gutscheinverkauf"
        subtitle="Kein Fixpreis, kein Risiko: Sie zahlen nur eine Provision, wenn tatsächlich ein Gutschein verkauft wird."
      >
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: { xs: 3, md: 4 } }}>
          {STEPS.map((step, index) => (
            <Box key={step.title} sx={{ bgcolor: SURFACE, border: `1px solid ${BORDER}`, borderRadius: '1rem', p: { xs: 3, md: 4 } }}>
              <Box sx={{ width: 40, height: 40, borderRadius: '50%', bgcolor: PRIMARY, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, mb: 2.5 }}>
                {index + 1}
              </Box>
              <Typography component="h3" sx={{ fontWeight: 700, color: TEXT, fontSize: '1.2rem', mb: 1.25 }}>
                {step.title}
              </Typography>
              <Typography sx={{ color: TEXT_MUTED, lineHeight: 1.7 }}>{step.text}</Typography>
            </Box>
          ))}
        </Box>
        <Box sx={{ mt: { xs: 4, md: 5 } }}>
          <DemoBand
            title="Schritt 1 direkt ausprobieren"
            text="Website eingeben und sofort eine persönliche Vorschau Ihres GutscheinLinks erhalten – kostenlos und ohne echte Zahlung."
          />
        </Box>
      </Section>

      {/* 3. Zwei Vertriebswege */}
      <Section
        eyebrow="Doppelter Nutzen"
        title="Sie profitieren gleich auf zwei Arten"
        subtitle="Beides läuft automatisch parallel – Sie müssen sich für keinen Weg entscheiden. Die Provision fällt nur an, wenn über den jeweiligen Weg ein Gutschein verkauft wird."
      >
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr' }, gap: { xs: 2, md: 3 }, alignItems: 'stretch' }}>
          {CHANNELS.map((channel, index) => (
            <Fragment key={channel.title}>
              {index === 1 && (
                <Box
                  aria-hidden
                  sx={{ alignSelf: 'center', justifySelf: 'center', width: 40, height: 40, borderRadius: '50%', border: `1px solid ${BORDER}`, bgcolor: SURFACE, color: TEXT_MUTED, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', fontWeight: 500, lineHeight: 1, pb: '2px', boxSizing: 'border-box' }}
                >
                  +
                </Box>
              )}
            <Box sx={{ bgcolor: '#fff', border: `1px solid ${BORDER}`, borderTop: `4px solid ${channel.color}`, borderRadius: '1rem', p: { xs: 3, md: 4 }, display: 'flex', flexDirection: 'column' }}>
              <Typography sx={{ color: channel.color, fontWeight: 700, fontSize: '.8rem', letterSpacing: '.1em', textTransform: 'uppercase', mb: 1 }}>
                {channel.label}
              </Typography>
              <Typography component="h3" sx={{ fontWeight: 700, color: TEXT, fontSize: '1.35rem', mb: 3 }}>
                {channel.title}
              </Typography>
              <Stack spacing={1.75} sx={{ flexGrow: 1 }}>
                {channel.points.map((point) => (
                  <Box key={point} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
                    <CheckCircleIcon sx={{ color: channel.color, fontSize: 22, mt: 0.2, flexShrink: 0 }} />
                    <Typography sx={{ color: TEXT_MUTED, lineHeight: 1.6 }}>{point}</Typography>
                  </Box>
                ))}
              </Stack>
              <Box sx={{ mt: 3.5, pt: 2.5, borderTop: `1px solid ${BORDER}` }}>
                <Typography sx={{ color: TEXT, fontWeight: 700 }}>{channel.fee}</Typography>
                <Typography sx={{ color: TEXT_MUTED, fontSize: '.9rem' }}>Keine Fixkosten, keine Grundgebühr</Typography>
              </Box>
            </Box>
            </Fragment>
          ))}
        </Box>
      </Section>

      {/* 4. Referenz */}
      <Section
        eyebrow="Referenz"
        title="So sieht es bei einem erfolgreichen Partner aus"
        subtitle="Am besten lässt sich unser System an einem bereits aktiven Gutscheinshop erklären."
        maxWidth={760}
      >
        <Box sx={{ textAlign: 'center' }}>
          <Button
            component="a"
            href="https://recover-club.de"
            target="_blank"
            rel="noopener noreferrer"
            variant="outlined"
            sx={{ color: PRIMARY, borderColor: PRIMARY, textTransform: 'none', fontWeight: 600, fontSize: '1rem', px: 3.5, py: 1.2, borderRadius: '0.75rem', '&:hover': { borderColor: PRIMARY_DARK, bgcolor: 'rgba(79,70,229,0.06)' } }}
          >
            Recover-Club.de ansehen
          </Button>
        </Box>
      </Section>

      {/* 5. FAQ */}
      <Section
        eyebrow="Häufige Fragen"
        title="Antworten auf die wichtigsten Fragen"
        maxWidth={820}
      >
        <Stack spacing={1.5}>
          {FAQS.map(({ question, answer }) => (
            <Accordion
              key={question}
              disableGutters
              elevation={0}
              sx={{ border: `1px solid ${BORDER}`, borderRadius: '0.75rem !important', bgcolor: '#fff', '&::before': { display: 'none' }, overflow: 'hidden' }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: { xs: 2, md: 3 }, py: 0.75 }}>
                <Typography component="h3" sx={{ fontWeight: 700, color: TEXT, fontSize: { xs: '1rem', md: '1.1rem' } }}>
                  {question}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: { xs: 2, md: 3 }, pb: 3, pt: 0 }}>
                <Typography sx={{ color: TEXT_MUTED, lineHeight: 1.75 }}>{answer}</Typography>
              </AccordionDetails>
            </Accordion>
          ))}
        </Stack>
      </Section>

      {/* 6. Abschluss-CTA */}
      <Box component="section" sx={{ width: '100%', bgcolor: '#fff', borderTop: `1px solid ${BORDER}`, py: { xs: 7, md: 11 }, px: { xs: 2.5, md: 4 }, boxSizing: 'border-box', textAlign: 'center' }}>
        <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
          <DemoBand
            heading="h2"
            title="Erstellen Sie jetzt Ihren GutscheinLink"
            text="Geben Sie Ihre Website ein und erhalten Sie direkt einen persönlichen Demo-Link."
          />
          <Typography sx={{ mt: 3, fontSize: '.95rem' }}>
            <Box
              component="a"
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ color: PRIMARY, fontWeight: 600, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
            >
              oder direkt schreiben: {WHATSAPP_DISPLAY}
            </Box>
          </Typography>
        </Box>
      </Box>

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
