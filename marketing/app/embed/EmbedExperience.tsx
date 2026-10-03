'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';

type WidgetOption = {
  title: string;
  titleEn?: string;
  amount: number;
  category?: string;
  categoryEn?: string;
  description?: string;
  descriptionEn?: string;
  startingAt?: boolean;
  type: 'voucher' | 'contact';
  contactUrl?: string;
  buttonLabel?: string;
  buttonLabelEn?: string;
};

type WidgetCard = {
  key: string;
  title: string;
  titleEn?: string;
  options: Array<{ option: WidgetOption; index: number }>;
};

type WidgetData = {
  options: WidgetOption[];
  displayMode: 'categorized' | 'flat';
  englishEnabled: boolean;
  languageDefault: 'de' | 'en' | 'auto';
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function inferCategory(title: string, description = ''): string | undefined {
  const text = `${title} ${description}`.toLowerCase();
  if (/\b(kurs|workshop|paar|praevention|prävention)\b/.test(text)) return 'Kurse';
  if (/\b(verwoehn|verwöhn|paket)\b/.test(text)) return 'Verwoehn-Massagen';
  if (/\b(aroma|aetherisch|ätherisch|duft|oel|öl)\b/.test(text)) return 'Aroma-Massagen';
  if (/\b(massage|nacken|ruecken|rücken|ganzkoerper|ganzkörper|fuss|fuß|akupressur)\b/.test(text)) return 'Ganzheitliche Massagen';
  return undefined;
}

function normalizeOption(value: unknown): WidgetOption | null {
  const raw = asRecord(value);
  const title = typeof raw.titel === 'string' ? raw.titel.trim() : '';
  const amount = Number(raw.betrag) || 0;
  const type = raw.type === 'contact' ? 'contact' : 'voucher';
  if (!title || (type === 'voucher' && amount <= 0)) return null;

  return {
    title,
    titleEn: typeof raw.titelEn === 'string' ? raw.titelEn : undefined,
    amount,
    category: (typeof raw.kategorie === 'string' ? raw.kategorie : typeof raw.category === 'string' ? raw.category : undefined)
      || inferCategory(title, typeof raw.beschreibung === 'string' ? raw.beschreibung : ''),
    categoryEn: typeof raw.kategorieEn === 'string' ? raw.kategorieEn : undefined,
    description: typeof raw.inhalt === 'string' ? raw.inhalt : typeof raw.beschreibung === 'string' ? raw.beschreibung : undefined,
    descriptionEn: typeof raw.inhaltEn === 'string' ? raw.inhaltEn : typeof raw.beschreibungEn === 'string' ? raw.beschreibungEn : undefined,
    startingAt: Boolean(raw.abPreis),
    type,
    contactUrl: typeof raw.contactUrl === 'string' ? raw.contactUrl : undefined,
    buttonLabel: typeof raw.buttonLabel === 'string' ? raw.buttonLabel : undefined,
    buttonLabelEn: typeof raw.buttonLabelEn === 'string' ? raw.buttonLabelEn : undefined,
  };
}

function buildWidgetData(rawUser: Record<string, unknown>): WidgetData {
  const checkout = asRecord(rawUser.Checkout);
  const config = asRecord(checkout.WidgetConfig);
  const source = config.source === 'custom' ? 'custom' : 'checkout';
  const options: WidgetOption[] = [];

  if (source === 'custom') {
    if (config.customValue) {
      options.push({ title: 'Freier Betrag', amount: 0, description: 'Sie bestimmen den Wert', type: 'voucher' });
    }
    if (Array.isArray(config.customVouchers)) {
      config.customVouchers.forEach((value) => {
        const option = normalizeOption(value);
        if (option && (option.type !== 'contact' || option.contactUrl)) options.push(option);
      });
    }
  } else {
    if (checkout.Freibetrag) {
      options.push({ title: 'Freier Betrag', amount: 0, description: 'Sie bestimmen den Wert', type: 'voucher' });
    }
    const voucherTypes = asRecord(checkout.Gutscheinarten);
    Object.values(voucherTypes)
      .map(asRecord)
      .filter((service) => service.typ === 'dienstleistung')
      .sort((left, right) => (Number(left.reihenfolge) || 0) - (Number(right.reihenfolge) || 0))
      .forEach((service) => {
      const serviceTitle = typeof service.name === 'string' ? service.name : '';
      const serviceDescription = typeof service.beschreibung === 'string' ? service.beschreibung : serviceTitle;
      const explicitCategory = typeof service.kategorie === 'string' ? service.kategorie : typeof service.category === 'string' ? service.category : undefined;
      const variants = Array.isArray(service.varianten) ? service.varianten : [];

      if (variants.length) {
        variants.forEach((variantValue) => {
          const variant = asRecord(variantValue);
          const amount = Number(variant.preis) || 0;
          if (amount <= 0) return;
          const variantName = typeof variant.name === 'string' ? variant.name : '';
          options.push({
            title: `${serviceTitle} - ${variantName}`,
            amount,
            category: explicitCategory || inferCategory(`${serviceTitle} - ${variantName}`, typeof variant.beschreibung === 'string' ? variant.beschreibung : serviceDescription),
            description: typeof variant.beschreibung === 'string' && variant.beschreibung ? variant.beschreibung : serviceDescription,
            type: 'voucher',
          });
        });
      } else {
        const amount = Number(service.preis) || 0;
        if (amount > 0) options.push({ title: serviceTitle, amount, category: explicitCategory || inferCategory(serviceTitle, serviceDescription), description: serviceDescription, type: 'voucher' });
      }
    });
  }

  return {
    options,
    displayMode: config.displayMode === 'flat' ? 'flat' : 'categorized',
    englishEnabled: Boolean(config.enableEnglish),
    languageDefault: config.languageDefault === 'en' || config.languageDefault === 'auto' ? config.languageDefault : 'de',
  };
}

function makeCards(options: WidgetOption[], displayMode: WidgetData['displayMode']): WidgetCard[] {
  const groups = new Map<string, WidgetCard>();
  options.forEach((option, index) => {
    const key = displayMode === 'flat' || option.amount === 0
      ? `option-${index}`
      : option.category?.trim() || `option-${index}`;
    const title = key.startsWith('option-') ? option.title : key;
    const group = groups.get(key) || { key, title, titleEn: option.categoryEn, options: [] };
    group.options.push({ option, index });
    groups.set(key, group);
  });
  return Array.from(groups.values());
}

export default function EmbedExperience({ slug, search }: { slug: string; search: string }) {
  const [data, setData] = useState<WidgetData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState<'de' | 'en'>('de');
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [autoTheme, setAutoTheme] = useState({ font: '', primary: '', text: '', muted: '', surface: '', border: '' });
  const params = new URLSearchParams(search);
  const parentOrigin = useMemo(() => {
    if (typeof document === 'undefined' || !document.referrer) return '*';
    try { return new URL(document.referrer).origin; } catch { return '*'; }
  }, []);
  const primaryColor = params.get('primaryColor') || autoTheme.primary || '#1976d2';
  const backgroundColor = params.get('backgroundColor') || 'transparent';
  const fontFamily = params.get('fontFamily') || autoTheme.font || 'Arial, sans-serif';
  const cards = useMemo(() => data ? makeCards(data.options, data.displayMode) : [], [data]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const snapshot = await getDocs(query(collection(db, 'users'), where('slug', '==', slug)));
        if (!active) return;
        if (snapshot.empty) {
          setError('Gutschein-Daten nicht gefunden.');
          return;
        }
        const user = snapshot.docs[0].data();
        const widgetData = buildWidgetData(user);
        const config = asRecord(asRecord(user.Checkout).WidgetConfig);
        if (config.enabled === false) {
          setError('Das Widget ist für diesen Shop aktuell deaktiviert.');
          return;
        }
        if (!widgetData.options.length) {
          setError('Keine Widget-Gutscheine verfügbar.');
          return;
        }
        setData(widgetData);
        const defaultLanguage = widgetData.languageDefault === 'auto'
          ? (navigator.language.toLowerCase().startsWith('en') ? 'en' : 'de')
          : widgetData.languageDefault;
        setLanguage(widgetData.englishEnabled ? defaultLanguage : 'de');
      } catch (loadError) {
        console.error('Fehler beim Laden des Gutschein-Widgets:', loadError);
        if (active) setError('Fehler beim Laden der Daten.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    const frame = window.frameElement as HTMLIFrameElement | null;
    if (!frame) return;
    const frameId = window.requestAnimationFrame(() => {
      try {
        const host = frame.parentElement || frame;
        const styles = window.parent.getComputedStyle(host);
        const bodyStyles = window.parent.getComputedStyle(frame.ownerDocument.body);
        setAutoTheme({
          font: styles.fontFamily || bodyStyles.fontFamily,
          primary: Array.from(host.querySelectorAll<HTMLElement>('button, [role="button"], a'))
            .map((element) => window.parent.getComputedStyle(element).backgroundColor)
            .find((color) => color && color !== 'rgba(0, 0, 0, 0)' && color !== 'rgba(0, 0, 0, 0.0)') || '',
          text: styles.color || bodyStyles.color,
          muted: '',
          surface: '',
          border: '',
        });
      } catch {
        // Parent styles are unavailable for cross-origin embeds.
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    const previous = {
      background: document.body.style.backgroundColor,
      margin: document.body.style.margin,
      padding: document.body.style.padding,
    };
    document.body.style.backgroundColor = backgroundColor;
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    const sendHeight = () => window.parent.postMessage({ type: 'gutschein-widget-resize', height: document.documentElement.scrollHeight }, parentOrigin);
    const observer = new ResizeObserver(sendHeight);
    observer.observe(document.body);
    window.addEventListener('resize', sendHeight);
    sendHeight();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sendHeight);
      document.body.style.backgroundColor = previous.background;
      document.body.style.margin = previous.margin;
      document.body.style.padding = previous.padding;
    };
  }, [backgroundColor, parentOrigin, cards, language, loading]);

  const choose = (option: WidgetOption, index: number) => {
    if (option.type === 'contact' && option.contactUrl) {
      window.open(option.contactUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const amount = option.amount === 0 ? Number(amounts[index]) : option.amount;
    if (!Number.isFinite(amount) || amount <= 0) return;
    const title = language === 'en' ? option.titleEn?.trim() || (option.title === 'Freier Betrag' ? 'Custom Amount' : option.title) : option.title;
    window.parent.postMessage({ type: 'gutscheinSelected', slug, betrag: amount, titel: title }, parentOrigin);
  };

  const text = language === 'en'
    ? { title: 'Buy Voucher', subtitle: 'Buy now and receive instantly by email', action: 'Get Voucher', amount: 'Custom amount', service: 'Service', contact: 'Contact me', powered: 'powered by Gutscheinery' }
    : { title: 'Gutschein kaufen', subtitle: 'Jetzt kaufen und sofort per E-Mail erhalten', action: 'Zum Gutschein', amount: 'Freier Betrag', service: 'Leistung', contact: 'Jetzt anfragen', powered: 'powered by Gutscheinery' };

  if (loading) return <Box sx={{ minHeight: 200, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} /></Box>;
  if (error) return <Box sx={{ p: 2 }}><Alert severity="info">{error}</Alert></Box>;

  return (
    <Box sx={{ px: { xs: 1, sm: 2 }, py: 2, color: autoTheme.text || '#1f2937', fontFamily, '& *': { fontFamily: `${fontFamily} !important` } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Box>
          {data?.englishEnabled && (
            <Box component="span" sx={{ display: 'inline-flex', border: '1px solid #dbe4ee', borderRadius: 1, overflow: 'hidden' }}>
              {(['de', 'en'] as const).map((value) => <Button key={value} size="small" onClick={() => setLanguage(value)} sx={{ minWidth: 42, borderRadius: 0, bgcolor: language === value ? primaryColor : 'transparent', color: language === value ? '#fff' : 'inherit' }}>{value.toUpperCase()}</Button>)}
            </Box>
          )}
        </Box>
        <Typography component="a" href="https://gutscheinery.de" target="_blank" rel="noreferrer" variant="caption" sx={{ color: '#8b929c', textDecoration: 'none' }}>{text.powered}</Typography>
      </Box>
      <Typography component="h1" variant="h5" align="center" sx={{ fontWeight: 700 }}>{text.title}</Typography>
      <Typography align="center" sx={{ color: autoTheme.muted || '#64748b', mb: 3 }}>{text.subtitle}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(250px, 1fr))' }, gap: 2, maxWidth: 1160, mx: 'auto' }}>
        {cards.map((card) => {
          const selectedIndex = selected[card.key] ?? card.options[0].index;
          const selectedOption = card.options.find((entry) => entry.index === selectedIndex) || card.options[0];
          const option = selectedOption.option;
          const title = language === 'en' ? option.titleEn?.trim() || option.title : option.title;
          const description = language === 'en' ? option.descriptionEn || option.description : option.description;
          const amountsInCard = card.options.map((entry) => entry.option.amount).filter((amount) => amount > 0);
          const minAmount = amountsInCard.length ? Math.min(...amountsInCard) : 0;
          const showStartingAt = option.startingAt || (card.options.length > 1 && selected[card.key] === undefined);
          return (
            <Card key={card.key} variant="outlined" sx={{ borderColor: autoTheme.border || '#dbe4ee', bgcolor: autoTheme.surface || 'rgba(255,255,255,.78)', borderRadius: 1, minWidth: 0 }}>
              <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                <Typography component="h2" variant="h6" sx={{ fontWeight: 650, overflowWrap: 'anywhere' }}>{language === 'en' ? card.titleEn || card.title : card.title}</Typography>
                {card.options.length > 1 ? (
                  <FormControl size="small" fullWidth>
                    <InputLabel>{text.service}</InputLabel>
                    <Select label={text.service} value={selectedIndex} onChange={(event) => setSelected((previous) => ({ ...previous, [card.key]: Number(event.target.value) }))}>
                      {card.options.map((entry) => <MenuItem key={entry.index} value={entry.index}>{language === 'en' ? entry.option.titleEn || entry.option.title : entry.option.title} {entry.option.amount > 0 ? `- ${entry.option.amount} €` : ''}</MenuItem>)}
                    </Select>
                  </FormControl>
                ) : <Typography variant="body2" sx={{ minHeight: 24 }}>{title}</Typography>}
                <Typography variant="body2" sx={{ minHeight: 36, color: autoTheme.muted || '#64748b', overflowWrap: 'anywhere' }}>{description || title}</Typography>
                <Box sx={{ flex: 1 }} />
                <Divider />
                {option.type === 'contact' && option.amount <= 0 ? <Box sx={{ height: 52 }} /> : option.amount === 0 ? (
                  <TextField type="number" size="small" label={text.amount} value={amounts[selectedIndex] || ''} onChange={(event) => setAmounts((previous) => ({ ...previous, [selectedIndex]: event.target.value }))} slotProps={{ htmlInput: { min: 10, step: 5 } }} sx={{ maxWidth: 180, alignSelf: 'center' }} />
                ) : <Typography variant="h4" align="center" sx={{ fontWeight: 700, py: 0.5 }}>{showStartingAt ? `${language === 'en' ? 'from ' : 'ab '}${minAmount}` : option.amount} €</Typography>}
                <Button variant="contained" onClick={() => choose(option, selectedIndex)} sx={{ bgcolor: primaryColor, color: '#fff', textTransform: 'none', '&:hover': { bgcolor: primaryColor, filter: 'brightness(.94)' } }}>
                  {option.type === 'contact' ? language === 'en' ? option.buttonLabelEn || option.buttonLabel || text.contact : option.buttonLabel || text.contact : text.action}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </Box>
    </Box>
  );
}