import { useEffect, useMemo, useState } from 'react';
import {
  Box, Button, Typography, TextField, InputAdornment, Stack,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, CircularProgress
} from '@mui/material';
import { collection, addDoc } from 'firebase/firestore';
import { db } from '../../auth/firebase';
import TopBar from '../../components/home/TopBar';
import LogoTopLeft from '../../components/home/TopLeftLogo';
import Footer from '../../components/home/Footer';
import { Helmet } from 'react-helmet';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

const WHATSAPP_URL = 'https://wa.me/4915776394652';
const WHATSAPP_DISPLAY = '+49 1577 6394652';
const AUTO_POPUP_DELAY_MS = 25000;
const AUTO_POPUP_SESSION_KEY = 'analyseModalShown';

const currencyFormatter = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

interface AnalyseModalProps {
  open: boolean;
  onClose: () => void;
  source: string;
}

function AnalyseModal({ open, onClose, source }: AnalyseModalProps) {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleClose = () => {
    setEmail('');
    setWebsite('');
    setSuccess(false);
    setError('');
    onClose();
  };

  const handleSubmit = async () => {
    if (!email || !website) {
      setError('Bitte E-Mail und Website ausfüllen');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('Bitte gültige E-Mail-Adresse eingeben');
      return;
    }

    setSending(true);
    setError('');

    try {
      await addDoc(collection(db, 'analyseAnfragen'), {
        email,
        website,
        source,
        timestamp: new Date().toISOString(),
        status: 'neu'
      });
      setSuccess(true);
    } catch (err) {
      console.error('Fehler beim Senden der Analyse-Anfrage:', err);
      setError('Fehler beim Senden. Bitte versuchen Sie es erneut.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { borderRadius: '1.5rem', p: 1 } }}
    >
      <DialogTitle sx={{ fontWeight: 700, fontSize: '1.4rem', color: '#111827' }}>
        Kostenlose Analyse anfragen
      </DialogTitle>
      <DialogContent>
        {success ? (
          <Alert severity="success" sx={{ borderRadius: '0.75rem', fontSize: '1rem' }}>
            Vielen Dank! Ihre Anfrage wurde erfolgreich übermittelt. Wir melden uns anschließend persönlich bei Ihnen, sobald die Analyse bearbeitet wird.
          </Alert>
        ) : (
          <Box sx={{ pt: 0.5 }}>
            <Typography sx={{ color: '#555', mb: 3 }}>
              Wir analysieren kostenlos Ihre Website, relevante Keywords und Ihre Positionen in der Branche. Zusätzlich vergleichen wir die Nachfrage nach Gutscheinen in Ihrer Region und zeigen Ihnen, welches Potenzial für Ihr Unternehmen realistisch ist.
            </Typography>
            {error && (
              <Alert severity="error" sx={{ mb: 2, borderRadius: '0.75rem' }}>{error}</Alert>
            )}
            <TextField
              label="E-Mail *"
              type="email"
              fullWidth
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={sending}
              sx={{ mb: 2.5, '& .MuiOutlinedInput-root': { borderRadius: '0.75rem' } }}
            />
            <TextField
              label="Ihre Website *"
              fullWidth
              placeholder="www.ihre-website.de"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              disabled={sending}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: '0.75rem' } }}
            />
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} sx={{ textTransform: 'none', color: '#555' }}>
          {success ? 'Schließen' : 'Abbrechen'}
        </Button>
        {!success && (
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={sending}
            startIcon={sending ? <CircularProgress size={18} color="inherit" /> : null}
            sx={{
              backgroundColor: '#4F46E5',
              textTransform: 'none',
              borderRadius: '0.75rem',
              px: 3,
              '&:hover': { backgroundColor: '#4338CA' },
            }}
          >
            Absenden
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default function GutscheineErklaert() {
  const [umsatz, setUmsatz] = useState('10000');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSource, setModalSource] = useState('Auto-Popup');

  const potenzial = useMemo(() => {
    const value = parseFloat(umsatz.replace(/[^0-9.,]/g, '').replace(',', '.'));
    if (!value || value < 0) return 0;
    return value * 0.3;
  }, [umsatz]);

  const openModal = (source: string) => {
    setModalSource(source);
    setModalOpen(true);
    sessionStorage.setItem(AUTO_POPUP_SESSION_KEY, 'true');
  };

  useEffect(() => {
    if (sessionStorage.getItem(AUTO_POPUP_SESSION_KEY)) return;
    const timer = setTimeout(() => {
      if (!sessionStorage.getItem(AUTO_POPUP_SESSION_KEY)) {
        setModalSource('Auto-Popup');
        setModalOpen(true);
        sessionStorage.setItem(AUTO_POPUP_SESSION_KEY, 'true');
      }
    }, AUTO_POPUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Box sx={{ width: '100%', minHeight: '100vh', overflowX: 'hidden', fontFamily: 'system-ui, sans-serif', backgroundColor: '#f4f4f4' }}>
      <Helmet>
        <title>Gutscheine erklärt – Bis zu 30% mehr Umsatz | Gutscheinery</title>
        <meta name="description" content="Gut gemanagte Shops machen bis zu 30% ihres Umsatzes aus Gutscheinverkäufen. Rechnen Sie Ihr Potenzial aus und fordern Sie eine kostenlose Analyse an." />
      </Helmet>

      <AnalyseModal open={modalOpen} onClose={() => setModalOpen(false)} source={modalSource} />

      {/* Persistent WhatsApp CTA */}
      <Box
        component="a"
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        sx={{
          position: 'fixed',
          bottom: { xs: 20, md: 32 },
          right: { xs: 20, md: 32 },
          zIndex: 1300,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          bgcolor: '#25D366',
          color: 'white',
          textDecoration: 'none',
          fontWeight: 600,
          px: { xs: 2.5, md: 3 },
          py: 1.4,
          borderRadius: '2rem',
          boxShadow: '0 6px 20px rgba(37,211,102,0.45)',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          '&:hover': {
            bgcolor: '#20bd5a',
            transform: 'translateY(-2px)',
            boxShadow: '0 10px 24px rgba(37,211,102,0.55)',
          }
        }}
      >
        <WhatsAppIcon />
        <Box component="span">Schreib mir auf WhatsApp</Box>
      </Box>

      {/* Header - wie Home: relativ positioniert, Logo links, TopBar rechts */}
      <Box sx={{ position: 'relative', width: '100%', minHeight: { xs: 76, md: 92 } }}>
        <LogoTopLeft />
        <Box sx={{ position: 'absolute', top: { xs: '0.5rem', md: '1.5rem' }, right: { xs: '1rem', md: '4rem' }, zIndex: 3 }}>
          <TopBar />
        </Box>
      </Box>

      {/* Hero */}
      <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', padding: { xs: '2rem 1rem 3rem', md: '2.5rem 2rem 4rem' } }}>
        <Box sx={{ width: '100%', maxWidth: 1200, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 0.9fr' }, gap: { xs: 5, md: 8 }, alignItems: 'center', boxSizing: 'border-box' }}>
          <Box sx={{ textAlign: { xs: 'center', md: 'left' } }}>
            <Typography
              variant="h1"
              sx={{ fontWeight: 800, color: '#111827', lineHeight: 1.15, fontSize: { xs: '2rem', md: '3rem' }, mb: 3, letterSpacing: '-0.01em' }}
            >
              Gut gemanagte Shops machen bis zu{' '}
              <Box component="span" sx={{ color: '#4F46E5' }}>30% ihres Umsatzes</Box>{' '}
              aus Gutscheinverkäufen
            </Typography>
            <Typography sx={{ color: '#555', fontSize: { xs: '1rem', md: '1.1rem' }, lineHeight: 1.7, mb: 4 }}>
              Ein sauber aufgesetztes Gutscheinsystem bringt planbar mehr Umsatz – automatisch, ohne Fixkosten und ohne neue Kunden gewinnen zu müssen.
            </Typography>
          </Box>

          <Box sx={{ maxWidth: 560, width: '100%', mx: 'auto', bgcolor: 'white', borderRadius: '1.25rem', boxShadow: '0 8px 30px rgba(17,24,39,0.1)', p: { xs: 3, md: 4 } }}>
            <Typography sx={{ fontWeight: 700, color: '#111827', mb: 0.5, fontSize: '1.2rem' }}>
              Rechnen Sie Ihr Potenzial aus
            </Typography>
            <Typography sx={{ color: '#777', mb: 3, fontSize: '0.95rem' }}>
              Geben Sie Ihren aktuellen Jahresumsatz ein
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                fullWidth
                inputProps={{ 'aria-label': 'Aktueller Jahresumsatz' }}
                value={umsatz}
                onChange={(e) => setUmsatz(e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start">€</InputAdornment> }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '0.75rem', fontSize: '1.15rem' } }}
              />
              <Box sx={{ textAlign: 'center', borderRadius: '0.85rem', bgcolor: 'rgba(79,70,229,0.06)', py: 2.5, px: 2 }}>
                <Typography sx={{ color: '#555', fontSize: '0.85rem', mb: 0.5 }}>
                  Mögliches Potenzial
                </Typography>
                <Typography sx={{ fontWeight: 800, fontSize: { xs: '2rem', md: '2.3rem' }, color: '#4F46E5' }}>
                  {currencyFormatter.format(potenzial)}
                </Typography>
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'center', padding: { xs: '0 1rem 4rem', md: '0 2rem 5rem' } }}>
        <Box sx={{ maxWidth: 620, textAlign: 'center' }}>
          <Typography sx={{ color: '#111827', fontWeight: 700, fontSize: '1.15rem', mb: 0.75 }}>
            Kostenlose Potenzialanalyse für Ihren Gutscheinverkauf
          </Typography>
          <Typography sx={{ color: '#555', fontSize: '0.95rem', lineHeight: 1.6, mb: 1.75 }}>
            Wir prüfen Ihre Website, relevante Gutschein-Keywords und die Nachfrage in Ihrer Region – kostenlos und unverbindlich.
          </Typography>
          <Button
            variant="contained"
            onClick={() => openModal('Hero')}
            sx={{
              backgroundColor: '#4F46E5',
              fontSize: '1.05rem',
              padding: '0.9rem 2.2rem',
              borderRadius: '0.85rem',
              textTransform: 'none',
              boxShadow: '0 6px 14px rgba(0,0,0,0.12)',
              '&:hover': { backgroundColor: '#4338CA' },
            }}
          >
            Kostenlose Analyse anfragen
          </Button>
        </Box>
      </Box>

      {/* Zwei Wege für mehr Gutscheinumsatz */}
      <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', padding: { xs: '0 1rem 4rem', md: '0 2rem 6rem' } }}>
        <Box sx={{ width: '100%', maxWidth: 1200, boxSizing: 'border-box' }}>
          <Typography sx={{ fontWeight: 700, color: '#111827', fontSize: { xs: '1.8rem', md: '2.4rem' }, mb: 4, textAlign: 'center' }}>
            Wir helfen auf zwei Arten
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
            <Box sx={{ flex: 1, bgcolor: 'white', borderRadius: '1.25rem', borderTop: '4px solid #4F46E5', boxShadow: '0 8px 30px rgba(17,24,39,0.07)', p: { xs: 3, md: 4 } }}>
              <Typography sx={{ fontWeight: 700, color: '#111827', fontSize: '1.15rem', mb: 2.5 }}>
                1. Gutscheinlink für Ihre Website
              </Typography>
              <Stack spacing={1.5}>
                {[
                  'Verschicken Sie den Link an Kunden, die einen Gutschein kaufen möchten, aber nicht in den Laden kommen können',
                  'Eigener Gutscheinlink für Ihre Website',
                  'Ihr bestehender Traffic wird zu Gutscheinverkäufen',
                  'Automatischer Verkauf rund um die Uhr',
                ].map((point) => (
                  <Box key={point} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
                    <CheckCircleIcon sx={{ color: '#4F46E5', fontSize: 22, mt: 0.2, flexShrink: 0 }} />
                    <Typography sx={{ color: '#555', fontSize: '1rem', lineHeight: 1.6 }}>{point}</Typography>
                  </Box>
                ))}
              </Stack>
            </Box>
            <Box sx={{ flex: 1, bgcolor: 'white', borderRadius: '1.25rem', borderTop: '4px solid #10B981', boxShadow: '0 8px 30px rgba(17,24,39,0.07)', p: { xs: 3, md: 4 } }}>
              <Typography sx={{ fontWeight: 700, color: '#111827', fontSize: '1.15rem', mb: 2.5 }}>
                2. Vermarktung über unsere Website
              </Typography>
              <Stack spacing={1.5}>
                {[
                  'Wir vermarkten Ihre Gutscheine über unsere Website',
                  'Regionale SEO erreicht Menschen mit konkreter Gutschein-Suche',
                  'Passende Gutscheine Ihres Unternehmens werden sichtbar angeboten',
                ].map((point) => (
                  <Box key={point} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
                    <CheckCircleIcon sx={{ color: '#10B981', fontSize: 22, mt: 0.2, flexShrink: 0 }} />
                    <Typography sx={{ color: '#555', fontSize: '1rem', lineHeight: 1.6 }}>{point}</Typography>
                  </Box>
                ))}
              </Stack>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Partnerbeispiel */}
      <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', padding: { xs: '0 1rem 4rem', md: '0 2rem 5rem' } }}>
        <Box sx={{ width: '100%', maxWidth: 1200, textAlign: 'center', boxSizing: 'border-box', bgcolor: 'rgba(79,70,229,0.08)', border: '1px solid rgba(79,70,229,0.16)', borderRadius: '1rem', px: { xs: 2.5, md: 4 }, py: { xs: 2.5, md: 3 } }}>
          <Typography sx={{ color: '#3730A3', fontSize: { xs: '1.05rem', md: '1.2rem' }, lineHeight: 1.6, fontWeight: 600 }}>
            Am besten lässt sich unser System anhand eines bereits erfolgreichen Partners erklären:{' '}
            <Box
              component="a"
              href="https://recover-club.de"
              target="_blank"
              rel="noopener noreferrer"
              sx={{ color: '#4F46E5', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px', whiteSpace: 'nowrap' }}
            >
              Recover-Club.de ansehen
            </Box>
          </Typography>
        </Box>
      </Box>

      {/* Antworten auf wichtige Fragen */}
      <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', padding: { xs: '0 1rem 4rem', md: '0 2rem 6rem' } }}>
        <Box sx={{ width: '100%', maxWidth: 900, boxSizing: 'border-box' }}>
          {[
            {
              question: 'Womit verdienen wir Geld?',
              answer: 'Es fallen keinerlei Fixkosten an. Wir erhalten eine Provision je verkauftem Gutschein. Insgesamt fallen für Sie pro verkauftem Gutschein auf Ihrer Website ca. 4 % Kosten und über unsere Website ca. 8 % Kosten an.',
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
              question: 'Warum ist unsere Provision bei vermarkteten Gutscheinen höher?',
              answer: 'Bei Gutscheinen, die wir über unsere Website vermarkten, investieren wir unter Umständen zusätzlich in Sichtbarkeit und haben mehr Aufwand. Deshalb fällt die Provision hier höher aus.',
            },
            {
              question: 'Welche weiteren Vorteile gibt es?',
              answer: 'Sie können Ihren persönlichen Gutscheinlink direkt an Kunden weitergeben, die bereits Interesse an einem Kauf gezeigt haben – zum Beispiel per E-Mail, WhatsApp oder im persönlichen Gespräch. So gelangen Interessenten ohne Umwege zum Kauf und Sie können zusätzliche Gutscheinverkäufe unkompliziert erzielen.',
            },
          ].map(({ question, answer }) => (
            <Box key={question} sx={{ mb: { xs: 3.5, md: 4.5 } }}>
              <Typography sx={{ fontWeight: 700, color: '#4F46E5', fontSize: { xs: '1.15rem', md: '1.3rem' }, mb: 1 }}>
                {question}
              </Typography>
              <Typography sx={{ color: '#555', fontSize: '1rem', lineHeight: 1.75 }}>
                {answer}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>

      {/* CTA */}
      <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', padding: { xs: '0 1rem 5rem', md: '0 2rem 7rem' } }}>
        <Box sx={{ width: '100%', maxWidth: 1200, textAlign: 'center', boxSizing: 'border-box' }}>
          <Box sx={{ maxWidth: 620, mx: 'auto' }}>
            <Typography sx={{ fontWeight: 700, color: '#111827', fontSize: { xs: '1.35rem', md: '1.7rem' }, mb: 1.5 }}>
              Lassen Sie uns über Ihren Shop sprechen
            </Typography>
            <Typography sx={{ color: '#555', fontSize: '1rem', mb: 3.5 }}>
              Fordern Sie jetzt Ihre kostenlose Analyse an – wir melden uns persönlich bei Ihnen.
            </Typography>
            <Button
              variant="contained"
              onClick={() => openModal('Abschluss-CTA')}
              sx={{
                backgroundColor: '#4F46E5',
                fontSize: '1.05rem',
                padding: '0.9rem 2.2rem',
                borderRadius: '0.85rem',
                textTransform: 'none',
                boxShadow: '0 6px 14px rgba(0,0,0,0.12)',
                mb: 2,
                '&:hover': { backgroundColor: '#4338CA' },
              }}
            >
              Kostenlose Analyse anfragen
            </Button>
            <Typography sx={{ fontSize: '0.95rem' }}>
              <Box
                component="a"
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ color: '#4F46E5', fontWeight: 600, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
              >
                oder direkt schreiben: {WHATSAPP_DISPLAY}
              </Box>
            </Typography>
          </Box>
        </Box>
      </Box>

      <Footer />
    </Box>
  );
}
