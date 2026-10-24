'use client';

import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControl, IconButton, InputLabel, MenuItem, Paper, Select, Stack,
  TextField, Typography,
  ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { collection, doc, getDoc, getDocs, updateDoc } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { MAX_PRICE_LIST_PDF_BYTES, priceListPdfToDataUrl } from '../priceListUpload';
import PriceDetailLinks from '../PriceDetailLinks';
import PriceListReview, { type PriceListReviewItem } from '../PriceListReview';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (process.env.NODE_ENV === 'development'
  ? 'http://localhost:8080'
  : 'https://gutschein-backend.fly.dev');

type Variante = { name: string; preis: number; beschreibung?: string };
type Gutschein = {
  id: string;
  name: string;
  preis: number;
  betrag: number;
  beschreibung: string;
  aktiv: boolean;
  reihenfolge: number;
  typ: string;
  varianten: Variante[];
};
type Shop = { id: string; unternehmensname: string; email: string };
type EditGutschein = Partial<Gutschein>;
type GutscheinImportGruppe = { name: string; beschreibung: string; varianten: Variante[] };
type GutscheinImportErgebnis = { gruppen: GutscheinImportGruppe[]; fehler: string[] };
type PreisAngebot = { name: string; variantName?: string; description: string; price: number; sourceUrl: string };
type PreisAnalyse = { website: string; services: PreisAngebot[]; scannedPages: Array<{ url: string; title: string; source: string }> };
type PreisZiel = { key: string; gutscheinId: string; variantenIndex: number | null; name: string; variantName?: string; preis: number };
type PreisVorschlag = { angebot: PreisAngebot; zielKey: string };

const euroFormatter = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

function normalizePriceMatch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('de-DE').replace(/[^a-z0-9]+/g, ' ').trim();
}

function getPriceTargets(gutscheine: Gutschein[]): PreisZiel[] {
  return gutscheine
    .filter((gutschein) => gutschein.typ === 'dienstleistung')
    .flatMap<PreisZiel>((gutschein) => gutschein.varianten.length
      ? gutschein.varianten.map((variante, index) => ({
          key: `${gutschein.id}:variant:${index}`,
          gutscheinId: gutschein.id,
          variantenIndex: index,
          name: gutschein.name,
          variantName: variante.name,
          preis: variante.preis,
        }))
      : [{ key: `${gutschein.id}:single`, gutscheinId: gutschein.id, variantenIndex: null, name: gutschein.name, preis: gutschein.preis }]);
}

function getExactPriceTarget(angebot: PreisAngebot, targets: PreisZiel[]) {
  const sourceName = normalizePriceMatch([angebot.name, angebot.variantName].filter(Boolean).join(' '));
  return targets.find((target) => normalizePriceMatch([target.name, target.variantName].filter(Boolean).join(' ')) === sourceName)?.key || '';
}

function parseGutscheinListe(input: string): GutscheinImportErgebnis {
  const gruppen: GutscheinImportGruppe[] = [];
  const fehler: string[] = [];
  let aktuelleGruppe: GutscheinImportGruppe | null = null;
  let aktuellesProdukt: { name: string; preise: Array<{ preis: number; zusatz: string }>; infos: string[] } | null = null;
  let uebersichtIgnorieren = false;

  const bereinigen = (text: string) => text.replace(/\*\*/g, '').replace(/__/g, '').trim();
  const varianteAnlegen = (gruppe: GutscheinImportGruppe, variante: Variante) => {
    const normalizedName = variante.name.trim().toLocaleLowerCase('de');
    const existing = gruppe.varianten.find((item) =>
      item.name.trim().toLocaleLowerCase('de') === normalizedName && item.preis === variante.preis
    );
    if (existing) {
      if (!existing.beschreibung && variante.beschreibung) existing.beschreibung = variante.beschreibung;
      return;
    }
    gruppe.varianten.push(variante);
  };

  const produktUebernehmen = () => {
    const gruppe = aktuelleGruppe;
    const produkt = aktuellesProdukt;
    if (!gruppe || !produkt) return;
    const beschreibung = produkt.infos.join('\n').trim();
    produkt.preise.forEach(({ preis, zusatz }) => {
      varianteAnlegen(gruppe, {
        name: [produkt.name, zusatz].filter(Boolean).join(' – '),
        preis,
        beschreibung,
      });
    });
    aktuellesProdukt = null;
  };

  const gruppeAnlegen = (name: string) => {
    const normalizedName = name.replace(/^\d+[.)]\s*/, '').trim();
    let gruppe = gruppen.find((item) => item.name.toLocaleLowerCase('de') === normalizedName.toLocaleLowerCase('de'));
    if (!gruppe) {
      gruppe = { name: normalizedName, beschreibung: '', varianten: [] };
      gruppen.push(gruppe);
    }
    aktuelleGruppe = gruppe;
  };

  const lines = input.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (uebersichtIgnorieren) return;
    const trimmedLine = line.trim();
    if (!trimmedLine) return;

    const heading = trimmedLine.match(/^(#{1,6})\s+(.+)$/);
    const boldHeading = heading ? null : trimmedLine.match(/^\*\*(.+)\*\*$/);
    const boldLabel = /^(?:Preis|Beschreibung|Inklusive(?: je nach gewählter Variante)?|Hinweis|Wichtiger Hinweis|Wichtig|Zur Auswahl stehen(?: unter anderem)?)\s*:/i;
    const isBoldHeading = Boolean(boldHeading && !boldLabel.test(bereinigen(boldHeading[1])));
    const headingName = bereinigen(heading?.[2] || boldHeading?.[1] || '');
    if ((heading || isBoldHeading) && /übersicht aller gutscheine/i.test(headingName) && gruppen.some((gruppe) => gruppe.varianten.length > 0)) {
      produktUebernehmen();
      uebersichtIgnorieren = true;
      return;
    }
    if (heading || isBoldHeading) {
      produktUebernehmen();
      const name = headingName;
      const level = heading ? heading[1].length : /^\d+[.)]\s+/.test(name) ? 1 : aktuelleGruppe ? 3 : 2;
      if (level === 1) {
        if (/^\d+[.)]\s+/.test(name)) gruppeAnlegen(name);
        else aktuelleGruppe = null;
        return;
      }
      if ((level === 2 && !aktuelleGruppe) || !aktuelleGruppe) {
        gruppeAnlegen(name);
        return;
      }
      aktuellesProdukt = { name, preise: [], infos: [] };
      return;
    }

    if (!heading && /^\d+[.)]\s+/.test(trimmedLine) && !/\d+(?:[.,]\d{1,2})?\s*€/.test(trimmedLine)) {
      produktUebernehmen();
      gruppeAnlegen(bereinigen(trimmedLine));
      return;
    }

    const listMarker = trimmedLine.match(/^(\d+[.)]\s*|[-*]\s+)/);
    const text = bereinigen(listMarker ? trimmedLine.slice(listMarker[0].length) : trimmedLine);
    const labeledPrice = text.match(/^Preis\s*:\s*(\d+(?:[.,]\d{1,2})?)\s*€(?:\s*(?:für|\/)\s*(.+))?$/i);
    const nextContentLine = lines.slice(index + 1).find((nextLine) => nextLine.trim());
    const followedByPrice = Boolean(nextContentLine && /^Preis\s*:/i.test(bereinigen(nextContentLine.trim())));

    if (!heading && !listMarker && /^übersicht aller gutscheine$/i.test(text) && gruppen.some((gruppe) => gruppe.varianten.length > 0)) {
      produktUebernehmen();
      uebersichtIgnorieren = true;
      return;
    }

    const isProductTitle = !listMarker
      && !labeledPrice
      && followedByPrice
      && !/[:.!?]$/.test(text)
      && !/^(?:bei|für|diese|der|die|das|ein|eine|es|bitte|nur|zur|wichtiger hinweis|beschreibung|inklusive|preis)\b/i.test(text);
    if (aktuelleGruppe && isProductTitle) {
      produktUebernehmen();
      aktuellesProdukt = { name: text, preise: [], infos: [] };
      return;
    }

    if (labeledPrice) {
      if (!aktuelleGruppe || !aktuellesProdukt) {
        fehler.push(`Zeile ${index + 1}: Preis steht außerhalb eines Produkts.`);
        return;
      }
      aktuellesProdukt.preise.push({
        preis: Number(labeledPrice[1].replace(',', '.')),
        zusatz: bereinigen(labeledPrice[2] || ''),
      });
      return;
    }

    if (aktuellesProdukt && listMarker?.[1].startsWith('-')) {
      aktuellesProdukt.infos.push(`- ${text}`);
      return;
    }

    const inlinePrice = text.match(/(\d+(?:[.,]\d{1,2})?)\s*€/);
    if (inlinePrice && listMarker) {
      if (!aktuelleGruppe || inlinePrice.index === undefined) {
        fehler.push(`Zeile ${index + 1}: Keine Gutschein-Überschrift gefunden.`);
        return;
      }
      const beforePrice = text.slice(0, inlinePrice.index).trim().replace(/\s*[–—-]\s*$/, '');
      const afterPrice = text.slice(inlinePrice.index + inlinePrice[0].length).trim().replace(/^[/–—-]\s*/, '').replace(/\s*[–—-]\s*$/, '');
      const name = [beforePrice, afterPrice].filter(Boolean).join(' – ');
      if (!name) {
        fehler.push(`Zeile ${index + 1}: Kein Variantenname erkannt.`);
        return;
      }
      varianteAnlegen(aktuelleGruppe, { name, preis: Number(inlinePrice[1].replace(',', '.')), beschreibung: '' });
      return;
    }

    if (aktuellesProdukt) {
      aktuellesProdukt.infos.push(listMarker ? `- ${text}` : text);
      return;
    }

    if (aktuelleGruppe) return;

    if (!listMarker) gruppeAnlegen(text);
    else fehler.push(`Zeile ${index + 1}: Keine Gutschein-Überschrift gefunden.`);
  });

  produktUebernehmen();
  return { gruppen: gruppen.filter((gruppe) => gruppe.varianten.length > 0), fehler };
}

function readGutscheine(value: unknown): Gutschein[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).map(([id, raw], index) => {
    const item = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    const varianten = Array.isArray(item.varianten) ? item.varianten.map((variant) => {
      const data = variant && typeof variant === 'object' ? variant as Record<string, unknown> : {};
      return { name: String(data.name || ''), preis: Number(data.preis) || 0, beschreibung: String(data.beschreibung || '') };
    }) : [];
    const preis = Number(item.preis ?? item.betrag) || 0;
    return {
      id,
      name: String(item.name || ''),
      preis,
      betrag: Number(item.betrag ?? preis) || 0,
      beschreibung: String(item.beschreibung || ''),
      aktiv: item.aktiv !== false,
      reihenfolge: Number(item.reihenfolge ?? index) || 0,
      typ: String(item.typ || 'dienstleistung'),
      varianten,
    };
  }).sort((left, right) => left.reihenfolge - right.reihenfolge);
}

export default function AdminGutscheinVerwaltungPage() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [gutscheine, setGutscheine] = useState<Gutschein[]>([]);
  const [shopsLoading, setShopsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importErgebnis, setImportErgebnis] = useState<GutscheinImportErgebnis | null>(null);
  const [pricePageUrl, setPricePageUrl] = useState('');
  const [priceInputMode, setPriceInputMode] = useState<'url' | 'text' | 'pdf'>('url');
  const [priceListText, setPriceListText] = useState('');
  const [priceListPdf, setPriceListPdf] = useState<File | null>(null);
  const [priceDetailUrls, setPriceDetailUrls] = useState<string[]>(['']);
  const [priceInstructions, setPriceInstructions] = useState('');
  const [priceAnalysis, setPriceAnalysis] = useState<PreisAnalyse | null>(null);
  const [priceProposals, setPriceProposals] = useState<PreisVorschlag[]>([]);
  const [priceAnalysisLoading, setPriceAnalysisLoading] = useState(false);
  const [priceApplyLoading, setPriceApplyLoading] = useState(false);
  const [priceSyncError, setPriceSyncError] = useState('');
  const [priceSyncSuccess, setPriceSyncSuccess] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [hasVarianten, setHasVarianten] = useState(false);
  const [editGutschein, setEditGutschein] = useState<EditGutschein>({});
  const [newVariante, setNewVariante] = useState<Variante>({ name: '', preis: 0, beschreibung: '' });

  useEffect(() => {
    let active = true;
    const loadShops = async () => {
      try {
        const snapshot = await getDocs(collection(db, 'users'));
        if (!active) return;
        const list = snapshot.docs.filter((shopDoc) => shopDoc.data().isDemo !== true).map((shopDoc) => {
          const data = shopDoc.data();
          return {
            id: shopDoc.id,
            unternehmensname: data.Checkout?.Unternehmensname || data.Unternehmensdaten?.Unternehmensname || '',
            email: data.email || '',
          };
        }).sort((left, right) => left.unternehmensname.localeCompare(right.unternehmensname, 'de'));
        setShops(list);
        const preselectedId = new URLSearchParams(window.location.search).get('shopId') || '';
        if (preselectedId && list.some((shop) => shop.id === preselectedId)) {
          setSelectedShopId(preselectedId);
          await loadGutscheine(preselectedId);
        }
      } catch (loadError) {
        console.error('Shops konnten nicht geladen werden:', loadError);
        if (active) setError('Shops konnten nicht geladen werden.');
      } finally {
        if (active) setShopsLoading(false);
      }
    };
    void loadShops();
    return () => { active = false; };
  }, []);

  async function loadGutscheine(shopId: string) {
    setLoading(true);
    setError('');
    try {
      const shopSnapshot = await getDoc(doc(db, 'users', shopId));
      if (!shopSnapshot.exists()) {
        setGutscheine([]);
        setError('Shop nicht gefunden.');
        return;
      }
      setGutscheine(readGutscheine(shopSnapshot.data().Checkout?.Gutscheinarten));
    } catch (loadError) {
      console.error('Gutscheine konnten nicht geladen werden:', loadError);
      setError('Gutscheine konnten nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }

  const analyzePagePrices = async () => {
    if (!selectedShopId) return;
    const textMode = priceInputMode === 'text';
    const pdfMode = priceInputMode === 'pdf';
    if (textMode ? !priceListText.trim() : pdfMode ? !priceListPdf && !pricePageUrl.trim() : !pricePageUrl.trim()) {
      setPriceSyncError(textMode ? 'Bitte füge den Preislistentext ein.' : pdfMode ? 'Bitte wähle ein PDF aus oder gib einen PDF-Link ein.' : 'Bitte gib einen Link zur Preis- oder Angebotsseite ein.');
      return;
    }

    setPriceAnalysisLoading(true);
    setPriceSyncError('');
    setPriceSyncSuccess('');
    setPriceAnalysis(null);
    setPriceProposals([]);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Bitte melde Dich erneut im Admin-Bereich an.');
      const pdfDataUrl = pdfMode && priceListPdf ? await priceListPdfToDataUrl(priceListPdf) : '';
      const response = await fetch(`${API_BASE}/api/admin/gutscheine/analyze-prices`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          website: pricePageUrl.trim(),
          ...(textMode && { text: priceListText.trim() }),
          ...(pdfMode && priceListPdf ? { pdfDataUrl } : pdfMode ? { pdfUrl: pricePageUrl.trim() } : {}),
          detailUrls: priceDetailUrls.map((url) => url.trim()).filter(Boolean),
          instructions: priceInstructions.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Seitenpreise konnten nicht analysiert werden.');

      const analysis = result as PreisAnalyse;
      const services = Array.isArray(analysis.services) ? analysis.services : [];
      const targets = getPriceTargets(gutscheine);
      const assigned = new Set<string>();
      setPriceAnalysis({
        website: analysis.website,
        services,
        scannedPages: Array.isArray(analysis.scannedPages) ? analysis.scannedPages : [],
      });
      setPriceProposals(services.map((angebot) => {
        const exactMatch = getExactPriceTarget(angebot, targets);
        const zielKey = exactMatch && !assigned.has(exactMatch) ? exactMatch : '';
        if (zielKey) assigned.add(zielKey);
        return { angebot, zielKey };
      }));
    } catch (analysisError) {
      setPriceSyncError(analysisError instanceof Error ? analysisError.message : 'Seitenpreise konnten nicht analysiert werden.');
    } finally {
      setPriceAnalysisLoading(false);
    }
  };

  const replaceServiceList = async () => {
    if (!selectedShopId || !priceAnalysis?.services.length) return;
    const confirmed = window.confirm(`Die bisherige Dienstleistungsliste wird durch ${priceAnalysis.services.length} erkannte Preisoption(en) ersetzt. Freie Wertgutscheine bleiben erhalten. Fortfahren?`);
    if (!confirmed) return;

    setPriceApplyLoading(true);
    setPriceSyncError('');
    setPriceSyncSuccess('');
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Bitte melde Dich erneut im Admin-Bereich an.');
      const response = await fetch(`${API_BASE}/api/admin/gutscheine/replace-services`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId: selectedShopId, services: priceAnalysis.services }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Dienstleistungsliste konnte nicht ersetzt werden.');
      await loadGutscheine(selectedShopId);
      setPriceSyncSuccess(`Dienstleistungsliste ersetzt: ${result.replaced} Preisoption(en).`);
      setPriceAnalysis(null);
      setPriceProposals([]);
    } catch (replaceError) {
      setPriceSyncError(replaceError instanceof Error ? replaceError.message : 'Dienstleistungsliste konnte nicht ersetzt werden.');
    } finally {
      setPriceApplyLoading(false);
    }
  };

  const applyPriceProposals = async () => {
    const selected = priceProposals.filter((proposal) => proposal.zielKey);
    if (!selected.length) {
      setPriceSyncError('Ordne mindestens einen erkannten Preis einem bestehenden Gutschein zu.');
      return;
    }
    if (new Set(selected.map((proposal) => proposal.zielKey)).size !== selected.length) {
      setPriceSyncError('Ein Gutschein ist mehrfach zugeordnet. Bitte prüfe die Zuordnung.');
      return;
    }
    if (!window.confirm(`${selected.length} Gutscheinpreis(e) für ${shops.find((shop) => shop.id === selectedShopId)?.unternehmensname || 'diesen Shop'} übernehmen?`)) return;

    setPriceApplyLoading(true);
    setPriceSyncError('');
    setPriceSyncSuccess('');
    try {
      const shopRef = doc(db, 'users', selectedShopId);
      const shopSnapshot = await getDoc(shopRef);
      if (!shopSnapshot.exists()) throw new Error('Shop nicht gefunden.');
      const checkout = shopSnapshot.data().Checkout || {};
      const voucherTypes = { ...(checkout.Gutscheinarten || {}) } as Record<string, Record<string, unknown>>;
      const targets = getPriceTargets(gutscheine);

      selected.forEach((proposal) => {
        const target = targets.find((item) => item.key === proposal.zielKey);
        const voucher = target ? voucherTypes[target.gutscheinId] : null;
        if (!target || !voucher) throw new Error('Ein zugeordneter Gutschein wurde zwischenzeitlich geändert. Bitte lade die Liste neu.');
        if (target.variantenIndex === null) {
          const currentName = String(voucher.name || '');
          const currentPrice = Number(voucher.preis ?? voucher.betrag) || 0;
          if (normalizePriceMatch(currentName) !== normalizePriceMatch(target.name) || currentPrice !== target.preis) {
            throw new Error('Ein zugeordneter Gutschein wurde zwischenzeitlich geändert. Bitte lade die Liste neu.');
          }
          voucherTypes[target.gutscheinId] = {
            ...voucher,
            preis: proposal.angebot.price,
            ...(Object.prototype.hasOwnProperty.call(voucher, 'betrag') && { betrag: proposal.angebot.price }),
          };
          return;
        }

        const variants = Array.isArray(voucher.varianten) ? [...voucher.varianten] : [];
        const rawVariant = variants[target.variantenIndex];
        if (!rawVariant || typeof rawVariant !== 'object') throw new Error('Eine zugeordnete Variante wurde zwischenzeitlich geändert. Bitte lade die Liste neu.');
        const variant = rawVariant as Record<string, unknown>;
        const currentName = `${String(voucher.name || '')} ${String(variant.name || '')}`;
        const currentPrice = Number(variant.preis) || 0;
        if (normalizePriceMatch(currentName) !== normalizePriceMatch([target.name, target.variantName].filter(Boolean).join(' ')) || currentPrice !== target.preis) {
          throw new Error('Eine zugeordnete Variante wurde zwischenzeitlich geändert. Bitte lade die Liste neu.');
        }
        variants[target.variantenIndex] = { ...rawVariant, preis: proposal.angebot.price };
        voucherTypes[target.gutscheinId] = { ...voucher, varianten: variants };
      });

      await updateDoc(shopRef, { 'Checkout.Gutscheinarten': voucherTypes });
      await loadGutscheine(selectedShopId);
      setPriceSyncSuccess(`${selected.length} Gutscheinpreis(e) wurden aktualisiert.`);
      setPriceAnalysis(null);
      setPriceProposals([]);
    } catch (applyError) {
      setPriceSyncError(applyError instanceof Error ? applyError.message : 'Preise konnten nicht übernommen werden.');
    } finally {
      setPriceApplyLoading(false);
    }
  };

  const saveOrder = async (items: Gutschein[]) => {
    const ordered = items.map((item, index) => ({ ...item, reihenfolge: index }));
    setGutscheine(ordered);
    try {
      const shopRef = doc(db, 'users', selectedShopId);
      const shopSnapshot = await getDoc(shopRef);
      if (!shopSnapshot.exists()) return;
      const existing = { ...(shopSnapshot.data().Checkout?.Gutscheinarten || {}) } as Record<string, Record<string, unknown>>;
      ordered.forEach((item) => {
        if (existing[item.id]) existing[item.id].reihenfolge = item.reihenfolge;
      });
      await updateDoc(shopRef, { 'Checkout.Gutscheinarten': existing });
    } catch (saveError) {
      console.error('Reihenfolge konnte nicht gespeichert werden:', saveError);
      setError('Reihenfolge konnte nicht gespeichert werden.');
      void loadGutscheine(selectedShopId);
    }
  };

  const moveItem = (index: number, offset: -1 | 1) => {
    const target = index + offset;
    if (target < 0 || target >= gutscheine.length) return;
    const reordered = [...gutscheine];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    void saveOrder(reordered);
  };

  const deleteGutschein = async (gutscheinId: string) => {
    if (!window.confirm('Gutschein wirklich löschen?')) return;
    try {
      const shopRef = doc(db, 'users', selectedShopId);
      const shopSnapshot = await getDoc(shopRef);
      if (!shopSnapshot.exists()) return;
      const voucherTypes = { ...(shopSnapshot.data().Checkout?.Gutscheinarten || {}) } as Record<string, unknown>;
      delete voucherTypes[gutscheinId];
      await updateDoc(shopRef, { 'Checkout.Gutscheinarten': voucherTypes });
      await loadGutscheine(selectedShopId);
    } catch (deleteError) {
      console.error('Gutschein konnte nicht gelöscht werden:', deleteError);
      setError('Gutschein konnte nicht gelöscht werden.');
    }
  };

  const openNewDialog = () => {
    setIsNew(true);
    setHasVarianten(false);
    setNewVariante({ name: '', preis: 0, beschreibung: '' });
    setEditGutschein({ name: '', betrag: 0, preis: 0, beschreibung: '', aktiv: true, varianten: [], typ: 'dienstleistung' });
    setDialogOpen(true);
  };

  const openEditDialog = (gutschein: Gutschein) => {
    setIsNew(false);
    setHasVarianten(gutschein.varianten.length > 0);
    setNewVariante({ name: '', preis: 0, beschreibung: '' });
    setEditGutschein({ ...gutschein, varianten: [...gutschein.varianten] });
    setDialogOpen(true);
  };

  const saveGutschein = async () => {
    const name = String(editGutschein.name || '').trim();
    const amount = Number(editGutschein.betrag ?? editGutschein.preis) || 0;
    const varianten = editGutschein.varianten || [];
    if (!name) return setError('Name ist erforderlich.');
    if (!hasVarianten && amount <= 0) return setError('Preis ist erforderlich.');
    if (hasVarianten && varianten.length === 0) return setError('Bitte fügen Sie mindestens eine Variante hinzu.');

    setSaving(true);
    setError('');
    try {
      const shopRef = doc(db, 'users', selectedShopId);
      const shopSnapshot = await getDoc(shopRef);
      if (!shopSnapshot.exists()) throw new Error('Shop nicht gefunden.');
      const shopData = shopSnapshot.data();
      const voucherTypes = { ...(shopData.Checkout?.Gutscheinarten || {}) } as Record<string, Record<string, unknown>>;
      let id = String(editGutschein.id || '');
      if (isNew) {
        const indexes = Object.keys(voucherTypes).filter((key) => key.startsWith('service_')).map((key) => Number(key.slice(8))).filter(Number.isFinite);
        id = `service_${indexes.length ? Math.max(...indexes) + 1 : 0}`;
      }

      const order = isNew
        ? (gutscheine.length ? Math.max(...gutscheine.map((item) => item.reihenfolge)) + 1 : 0)
        : Number(editGutschein.reihenfolge) || 0;
      voucherTypes[id] = {
        ...(voucherTypes[id] || {}),
        name,
        preis: hasVarianten ? 0 : amount,
        beschreibung: String(editGutschein.beschreibung || '').trim(),
        aktiv: editGutschein.aktiv ?? true,
        reihenfolge: order,
        typ: String(editGutschein.typ || 'dienstleistung'),
        ...(hasVarianten ? { varianten: varianten.map((item) => ({ ...item, name: item.name.trim(), preis: Number(item.preis) })) } : { varianten: [] }),
      };

      await updateDoc(shopRef, { 'Checkout.Gutscheinarten': voucherTypes });
      setDialogOpen(false);
      await loadGutscheine(selectedShopId);
    } catch (saveError) {
      console.error('Gutschein konnte nicht gespeichert werden:', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Gutschein konnte nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  const addVariante = () => {
    if (!newVariante.name.trim() || newVariante.preis <= 0) return setError('Name und positiver Preis sind für eine Variante erforderlich.');
    setEditGutschein((current) => ({ ...current, varianten: [...(current.varianten || []), { ...newVariante }] }));
    setNewVariante({ name: '', preis: 0, beschreibung: '' });
    setError('');
  };

  const importGutscheine = async () => {
    if (!selectedShopId || !importErgebnis?.gruppen.length) return;
    setSaving(true);
    setError('');
    try {
      const shopRef = doc(db, 'users', selectedShopId);
      const shopSnapshot = await getDoc(shopRef);
      if (!shopSnapshot.exists()) throw new Error('Shop nicht gefunden.');

      const voucherTypes = { ...(shopSnapshot.data().Checkout?.Gutscheinarten || {}) } as Record<string, Record<string, unknown>>;
      let nextIndex = 0;
      while (voucherTypes[`service_${nextIndex}`]) nextIndex += 1;
      let nextOrder = Object.values(voucherTypes).reduce((maxOrder, item, index) => {
        const order = Number(item.reihenfolge ?? index);
        return Math.max(maxOrder, Number.isFinite(order) ? order : -1);
      }, -1) + 1;

      importErgebnis.gruppen.forEach((gruppe) => {
        const normalizedGroupName = gruppe.name.toLocaleLowerCase('de');
        const parentEntry = Object.entries(voucherTypes).find(([, item]) =>
          item.typ === 'dienstleistung' && String(item.name || '').trim().toLocaleLowerCase('de') === normalizedGroupName
        );
        const id = parentEntry?.[0];
        const parent = parentEntry?.[1];
        const varianten = gruppe.varianten.map((variante) => {
          const existingEntry = Object.entries(voucherTypes).find(([entryId, item]) =>
            entryId !== id
            && item.typ === 'dienstleistung'
            && String(item.name || '').trim().toLocaleLowerCase('de') === variante.name.trim().toLocaleLowerCase('de')
            && (!Array.isArray(item.varianten) || item.varianten.length === 0)
          );
          if (existingEntry) delete voucherTypes[existingEntry[0]];
          return {
            ...variante,
            beschreibung: variante.beschreibung || String(existingEntry?.[1].beschreibung || ''),
          };
        });
        let targetId = id;
        if (!targetId) {
          while (voucherTypes[`service_${nextIndex}`]) nextIndex += 1;
          targetId = `service_${nextIndex}`;
          nextIndex += 1;
        }

        voucherTypes[targetId] = {
          ...(parent || {}),
          name: gruppe.name,
          preis: 0,
          beschreibung: gruppe.beschreibung,
          aktiv: parent?.aktiv !== false,
          reihenfolge: Number(parent?.reihenfolge ?? nextOrder),
          typ: 'dienstleistung',
          varianten,
        };
        nextOrder += 1;
      });

      await updateDoc(shopRef, { 'Checkout.Gutscheinarten': voucherTypes });
      setImportDialogOpen(false);
      setImportText('');
      setImportErgebnis(null);
      await loadGutscheine(selectedShopId);
    } catch (importError) {
      console.error('Gutscheine konnten nicht importiert werden:', importError);
      setError(importError instanceof Error ? importError.message : 'Gutscheine konnten nicht importiert werden.');
    } finally {
      setSaving(false);
    }
  };

  const priceTargets = getPriceTargets(gutscheine);
  const currentPriceList: PriceListReviewItem[] = priceTargets.map((target) => ({ name: target.name, variantName: target.variantName, price: target.preis }));

  if (shopsLoading) return <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;

  return (
    <Box sx={{ width: '100%', minHeight: '100vh', bgcolor: '#f4f6f8', py: 3 }}>
      <Box sx={{ maxWidth: 1200, mx: 'auto', px: { xs: 2, md: 3 } }}>
        <Typography component="h1" variant="h4" sx={{ fontWeight: 800, mb: 3 }}>Gutschein-Verwaltung</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8', mb: 2 }}>
          <FormControl fullWidth>
            <InputLabel id="voucher-shop-select-label">Shop auswählen</InputLabel>
            <Select labelId="voucher-shop-select-label" label="Shop auswählen" value={selectedShopId} onChange={(event) => {
              const shopId = event.target.value;
              setSelectedShopId(shopId);
              setGutscheine([]);
              setPriceAnalysis(null);
              setPriceProposals([]);
              setPriceSyncError('');
              setPriceSyncSuccess('');
              if (shopId) void loadGutscheine(shopId);
            }}>
              <MenuItem value="">Bitte Shop wählen</MenuItem>
              {shops.map((shop) => <MenuItem key={shop.id} value={shop.id}>{shop.unternehmensname || shop.email}</MenuItem>)}
            </Select>
          </FormControl>
        </Paper>

        {selectedShopId && (
          <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1.5, mb: 2 }}>
              <Typography component="h2" variant="h6" sx={{ fontWeight: 750 }}>Gutscheine ({gutscheine.length})</Typography>
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" onClick={() => { setImportText(''); setImportErgebnis(null); setImportDialogOpen(true); }}>Liste importieren</Button>
                <Button variant="contained" startIcon={<AddIcon />} onClick={openNewDialog}>Neuen Gutschein hinzufügen</Button>
              </Stack>
            </Stack>
            <Box component="section" aria-labelledby="price-sync-heading" sx={{ mb: 3, pb: 2.5, borderBottom: '1px solid #e0e5eb' }}>
              <Typography id="price-sync-heading" component="h3" variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>Preise abgleichen</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Website-Link analysieren, PDF hochladen oder den Text einer Preisliste einfügen. Für einen vollständigen Austausch nutze „Dienstleistungsliste ersetzen“.
              </Typography>
              <ToggleButtonGroup
                value={priceInputMode}
                exclusive
                size="small"
                aria-label="Eingabeart für die Preisanalyse"
                onChange={(_, mode: 'url' | 'text' | 'pdf' | null) => {
                  if (!mode) return;
                  setPriceInputMode(mode);
                  setPriceSyncError('');
                  setPriceAnalysis(null);
                  setPriceProposals([]);
                }}
                sx={{ mb: 1.5, '& .MuiToggleButton-root': { px: 2, textTransform: 'none' } }}
              >
                <ToggleButton value="url">Website-Link</ToggleButton>
                <ToggleButton value="pdf">PDF hochladen</ToggleButton>
                <ToggleButton value="text">Text einfügen</ToggleButton>
              </ToggleButtonGroup>
              {priceInputMode === 'url' ? (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                  <TextField
                    label="Link zur Preis- oder Angebotsseite"
                    type="url"
                    value={pricePageUrl}
                    onChange={(event) => setPricePageUrl(event.target.value)}
                    placeholder="https://beispiel.de/preise"
                    fullWidth
                    size="small"
                    disabled={priceAnalysisLoading || priceApplyLoading}
                  />
                  <Button variant="outlined" onClick={() => void analyzePagePrices()} disabled={priceAnalysisLoading || priceApplyLoading || !pricePageUrl.trim()} startIcon={priceAnalysisLoading ? <CircularProgress size={18} /> : undefined} sx={{ flexShrink: 0 }}>
                    {priceAnalysisLoading ? 'Analysiere …' : 'Preise analysieren'}
                  </Button>
                </Stack>
              ) : priceInputMode === 'pdf' ? (
                <Stack spacing={1.25}>
                  <TextField
                    label="Quellenlink (optional)"
                    type="url"
                    value={pricePageUrl}
                    onChange={(event) => setPricePageUrl(event.target.value)}
                    placeholder="https://beispiel.de/preisliste.pdf"
                    fullWidth
                    size="small"
                    disabled={priceAnalysisLoading || priceApplyLoading}
                  />
                  <Button component="label" variant="outlined" disabled={priceAnalysisLoading || priceApplyLoading} sx={{ alignSelf: { sm: 'flex-start' }, textTransform: 'none' }}>
                    {priceListPdf ? priceListPdf.name : 'PDF-Datei auswählen'}
                    <input hidden type="file" accept="application/pdf,.pdf" onChange={(event) => setPriceListPdf(event.target.files?.[0] || null)} />
                  </Button>
                  <Typography variant="caption" color="text.secondary">PDF bis {(MAX_PRICE_LIST_PDF_BYTES / (1024 * 1024)).toFixed(0)} MB oder direkt einen öffentlichen PDF-Link verwenden. Textbasierte PDFs werden analysiert; bei Scans bitte den Text einfügen.</Typography>
                  <Button variant="outlined" onClick={() => void analyzePagePrices()} disabled={priceAnalysisLoading || priceApplyLoading || (!priceListPdf && !pricePageUrl.trim())} startIcon={priceAnalysisLoading ? <CircularProgress size={18} /> : undefined} sx={{ alignSelf: { sm: 'flex-start' } }}>
                    {priceAnalysisLoading ? 'Analysiere PDF …' : priceListPdf ? 'Ausgewählte PDF analysieren' : 'PDF-Link analysieren'}
                  </Button>
                </Stack>
              ) : (
                <Stack spacing={1.25}>
                  <TextField
                    label="Quellenlink (optional)"
                    type="url"
                    value={pricePageUrl}
                    onChange={(event) => setPricePageUrl(event.target.value)}
                    placeholder="https://beispiel.de/preisliste.pdf"
                    fullWidth
                    size="small"
                    disabled={priceAnalysisLoading || priceApplyLoading}
                  />
                  <TextField
                    label="Preislistentext"
                    value={priceListText}
                    onChange={(event) => setPriceListText(event.target.value)}
                    placeholder="Kopiere den Text aus der Preisliste hier hinein …"
                    multiline
                    minRows={6}
                    maxRows={16}
                    fullWidth
                    disabled={priceAnalysisLoading || priceApplyLoading}
                    helperText={`${priceListText.length.toLocaleString('de-DE')} / 60.000 Zeichen`}
                  />
                  <Button variant="outlined" onClick={() => void analyzePagePrices()} disabled={priceAnalysisLoading || priceApplyLoading || !priceListText.trim()} startIcon={priceAnalysisLoading ? <CircularProgress size={18} /> : undefined} sx={{ alignSelf: { sm: 'flex-start' } }}>
                    {priceAnalysisLoading ? 'Analysiere Text …' : 'Text analysieren'}
                  </Button>
                </Stack>
              )}
              <PriceDetailLinks value={priceDetailUrls} onChange={setPriceDetailUrls} disabled={priceAnalysisLoading || priceApplyLoading} />
              <TextField
                label="Zusatzanweisungen an die KI (optional)"
                value={priceInstructions}
                onChange={(event) => setPriceInstructions(event.target.value.slice(0, 2000))}
                placeholder="Preise nur aus der Hauptquelle übernehmen; Detailseiten nur für Beschreibungen nutzen."
                multiline
                minRows={2}
                maxRows={5}
                fullWidth
                disabled={priceAnalysisLoading || priceApplyLoading}
                helperText={`${priceInstructions.length.toLocaleString('de-DE')} / 2.000 Zeichen`}
              />
              {priceSyncError && <Alert severity="error" sx={{ mt: 1.5 }}>{priceSyncError}</Alert>}
              {priceSyncSuccess && <Alert severity="success" sx={{ mt: 1.5 }}>{priceSyncSuccess}</Alert>}
              {priceAnalysis && (
                <Stack spacing={1.5} sx={{ mt: 2 }}>
                  <Typography variant="body2" sx={{ fontWeight: 650 }}>
                    {priceAnalysis.services.length} Preisoption(en) erkannt. Wähle je Zeile den Gutschein aus, dessen Preis geändert werden soll. „Nicht übernehmen“ lässt ihn unverändert.
                  </Typography>
                  {priceAnalysis.services.length > 0 && <PriceListReview current={currentPriceList} proposed={priceAnalysis.services} />}
                  {priceAnalysis.services.length === 0 ? (
                    <Alert severity="info">Auf den geprüften Seiten wurden keine eindeutig bepreisten Angebote erkannt.</Alert>
                  ) : (
                    <Stack spacing={1}>
                      {priceProposals.map((proposal, index) => {
                        const target = priceTargets.find((item) => item.key === proposal.zielKey);
                        return (
                          <Box key={`${proposal.angebot.sourceUrl}-${index}`} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(180px, 1fr) minmax(220px, 1.2fr) auto' }, gap: 1.25, alignItems: 'center', p: 1.25, border: '1px solid #e0e5eb', borderRadius: 1 }}>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 650 }}>{proposal.angebot.name}{proposal.angebot.variantName ? ` · ${proposal.angebot.variantName}` : ''}</Typography>
                              <Typography variant="caption" color="text.secondary">Seitenpreis: {euroFormatter.format(proposal.angebot.price)}</Typography>
                            </Box>
                            <TextField
                              select
                              size="small"
                              label="Welcher Gutschein soll diesen Preis erhalten?"
                              value={proposal.zielKey}
                              onChange={(event) => setPriceProposals((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, zielKey: event.target.value } : item))}
                            >
                              <MenuItem value="">Nicht übernehmen</MenuItem>
                              {priceTargets.map((item) => <MenuItem key={item.key} value={item.key}>{item.name}{item.variantName ? ` · ${item.variantName}` : ''} · aktuell {euroFormatter.format(item.preis)}</MenuItem>)}
                            </TextField>
                            <Typography variant="body2" sx={{ whiteSpace: 'nowrap', fontWeight: 650 }}>
                              {target ? `${euroFormatter.format(target.preis)} → ${euroFormatter.format(proposal.angebot.price)}` : 'Bitte Gutschein auswählen'}
                            </Typography>
                            {proposal.angebot.sourceUrl && (
                              <Typography component="a" href={proposal.angebot.sourceUrl} target="_blank" rel="noreferrer" variant="caption" color="primary" sx={{ gridColumn: '1 / -1', overflowWrap: 'anywhere' }}>
                                Quelle: {proposal.angebot.sourceUrl}
                              </Typography>
                            )}
                          </Box>
                        );
                      })}
                    </Stack>
                  )}
                  {priceAnalysis.scannedPages.length > 0 && (
                    <Typography variant="caption" color="text.secondary">
                      Geprüfte Seiten: {priceAnalysis.scannedPages.map((page) => page.title || page.url).join(' · ')}
                    </Typography>
                  )}
                  <Button variant="contained" onClick={() => void applyPriceProposals()} disabled={priceApplyLoading || !priceProposals.some((proposal) => proposal.zielKey)} startIcon={priceApplyLoading ? <CircularProgress size={18} /> : undefined} sx={{ alignSelf: { sm: 'flex-start' } }}>
                    {priceApplyLoading ? 'Preise werden gespeichert …' : `Zugeordnete Preise übernehmen (${priceProposals.filter((proposal) => proposal.zielKey).length})`}
                  </Button>
                  {priceAnalysis.services.length > 0 && <Button variant="outlined" color="warning" onClick={() => void replaceServiceList()} disabled={priceApplyLoading} sx={{ alignSelf: { sm: 'flex-start' } }}>Dienstleistungsliste ersetzen ({priceAnalysis.services.length})</Button>}
                </Stack>
              )}
            </Box>
            {loading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}><CircularProgress /></Box> : gutscheine.length ? (
              <Stack spacing={1.5}>
                {gutscheine.map((gutschein, index) => (
                  <Paper key={gutschein.id} elevation={0} sx={{ p: 1.5, border: '1px solid #e0e5eb' }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
                      <Stack direction="row" sx={{ alignItems: 'center', flexShrink: 0 }}>
                        <IconButton aria-label="Nach oben“ verschieben" size="small" disabled={index === 0 || loading} onClick={() => moveItem(index, -1)}><KeyboardArrowUpIcon /></IconButton>
                        <Typography variant="caption" sx={{ minWidth: 24, textAlign: 'center' }}>{index + 1}</Typography>
                        <IconButton aria-label="Nach unten verschieben" size="small" disabled={index === gutscheine.length - 1 || loading} onClick={() => moveItem(index, 1)}><KeyboardArrowDownIcon /></IconButton>
                      </Stack>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{gutschein.name}</Typography>
                          <Chip label={`${gutschein.varianten.length ? 'Varianten' : (gutschein.preis || gutschein.betrag)} €`} size="small" color="primary" />
                          <Chip label={gutschein.typ || 'dienstleistung'} size="small" variant="outlined" />
                          <Chip label={gutschein.aktiv ? 'Aktiv' : 'Inaktiv'} size="small" color={gutschein.aktiv ? 'success' : 'default'} />
                        </Stack>
                        {gutschein.beschreibung && <Typography variant="body2" color="text.secondary">{gutschein.beschreibung}</Typography>}
                        {gutschein.varianten.length > 0 && <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', mt: 0.75 }}>{gutschein.varianten.map((variant, variantIndex) => <Chip key={`${variant.name}-${variantIndex}`} label={`${variant.name}: ${variant.preis} €`} size="small" variant="outlined" />)}</Stack>}
                      </Box>
                      <Stack direction="row" spacing={0.5}>
                        <IconButton aria-label="Gutschein bearbeiten" color="primary" onClick={() => openEditDialog(gutschein)}><EditIcon /></IconButton>
                        <IconButton aria-label="Gutschein löschen" color="error" onClick={() => void deleteGutschein(gutschein.id)}><DeleteIcon /></IconButton>
                      </Stack>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            ) : <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>Keine Gutscheine gefunden. Fügen Sie den ersten hinzu.</Typography>}
          </Paper>
        )}

        <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>{isNew ? 'Neuen Gutschein hinzufügen' : 'Gutschein bearbeiten'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField autoFocus label="Name" value={editGutschein.name || ''} onChange={(event) => setEditGutschein((current) => ({ ...current, name: event.target.value }))} fullWidth />
              {!hasVarianten && <TextField label="Preis (€)" type="number" value={editGutschein.betrag ?? editGutschein.preis ?? 0} onChange={(event) => setEditGutschein((current) => ({ ...current, betrag: Number(event.target.value) || 0, preis: Number(event.target.value) || 0 }))} fullWidth />}
              <TextField label="Beschreibung (optional)" value={editGutschein.beschreibung || ''} onChange={(event) => setEditGutschein((current) => ({ ...current, beschreibung: event.target.value }))} multiline minRows={3} fullWidth />
              <FormControl fullWidth>
                <InputLabel id="voucher-active-label">Status</InputLabel>
                <Select labelId="voucher-active-label" label="Status" value={editGutschein.aktiv === false ? 'false' : 'true'} onChange={(event) => setEditGutschein((current) => ({ ...current, aktiv: event.target.value === 'true' }))}>
                  <MenuItem value="true">Aktiv</MenuItem><MenuItem value="false">Inaktiv</MenuItem>
                </Select>
              </FormControl>
              <FormControl fullWidth>
                <InputLabel id="voucher-kind-label">Typ</InputLabel>
                <Select labelId="voucher-kind-label" label="Typ" value={editGutschein.typ || 'dienstleistung'} onChange={(event) => setEditGutschein((current) => ({ ...current, typ: event.target.value }))}>
                  <MenuItem value="dienstleistung">Dienstleistung</MenuItem><MenuItem value="frei">Frei</MenuItem>
                </Select>
              </FormControl>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Varianten</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Mehrere Preis- oder Zeitoptionen für eine Dienstleistung.</Typography>
                <Button variant={hasVarianten ? 'contained' : 'outlined'} size="small" onClick={() => {
                  setHasVarianten((enabled) => {
                    if (!enabled) setEditGutschein((current) => ({ ...current, varianten: current.varianten || [] }));
                    return !enabled;
                  });
                }}>{hasVarianten ? 'Varianten aktiviert' : 'Varianten aktivieren'}</Button>
                {hasVarianten && (
                  <Stack spacing={1.5} sx={{ mt: 2 }}>
                    {(editGutschein.varianten || []).map((variant, index) => (
                      <Paper key={`${variant.name}-${index}`} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                          <TextField label="Varianten-Name" value={variant.name} onChange={(event) => setEditGutschein((current) => ({ ...current, varianten: (current.varianten || []).map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item) }))} fullWidth />
                          <TextField label="Preis (€)" type="number" value={variant.preis} onChange={(event) => setEditGutschein((current) => ({ ...current, varianten: (current.varianten || []).map((item, itemIndex) => itemIndex === index ? { ...item, preis: Number(event.target.value) || 0 } : item) }))} sx={{ width: { sm: 130 } }} />
                          <IconButton aria-label="Variante entfernen" color="error" onClick={() => setEditGutschein((current) => ({ ...current, varianten: (current.varianten || []).filter((_, itemIndex) => itemIndex !== index) }))}><DeleteIcon /></IconButton>
                        </Stack>
                        <TextField label="Zusatzbeschreibung" value={variant.beschreibung || ''} onChange={(event) => setEditGutschein((current) => ({ ...current, varianten: (current.varianten || []).map((item, itemIndex) => itemIndex === index ? { ...item, beschreibung: event.target.value } : item) }))} fullWidth sx={{ mt: 1.5 }} />
                      </Paper>
                    ))}
                    <TextField label="Neue Variante" value={newVariante.name} onChange={(event) => setNewVariante((current) => ({ ...current, name: event.target.value }))} fullWidth />
                    <TextField label="Preis (€)" type="number" value={newVariante.preis || ''} onChange={(event) => setNewVariante((current) => ({ ...current, preis: Number(event.target.value) || 0 }))} fullWidth />
                    <TextField label="Beschreibung (optional)" value={newVariante.beschreibung || ''} onChange={(event) => setNewVariante((current) => ({ ...current, beschreibung: event.target.value }))} fullWidth />
                    <Button variant="outlined" onClick={addVariante}>Variante hinzufügen</Button>
                  </Stack>
                )}
              </Paper>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDialogOpen(false)}>Abbrechen</Button>
            <Button variant="contained" onClick={() => void saveGutschein()} disabled={saving}>{saving ? 'Speichert …' : isNew ? 'Hinzufügen' : 'Speichern'}</Button>
          </DialogActions>
        </Dialog>

        <Dialog open={importDialogOpen} onClose={() => !saving && setImportDialogOpen(false)} maxWidth="md" fullWidth>
          <DialogTitle>Gutscheinliste importieren</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Typography variant="body2" color="text.secondary">
                Füge die Liste mit Überschriften und Preisen ein. Kategorien werden zu Gutscheinen, Produkte und Preisoptionen zu Varianten. Bestehende Einzel-Gutscheine mit exakt passenden Namen werden in die Gruppe überführt; andere bleiben erhalten.
              </Typography>
              <TextField
                label="Gutscheinliste"
                value={importText}
                onChange={(event) => { setImportText(event.target.value); setImportErgebnis(null); }}
                multiline
                minRows={10}
                fullWidth
                placeholder={'### Floating\n1. Floating Solo – 60 Minuten – 89 €\n2. Floating für Zwei – 60 Minuten – 129 €'}
              />
              <Button variant="outlined" onClick={() => setImportErgebnis(parseGutscheinListe(importText))} disabled={!importText.trim()} sx={{ alignSelf: 'flex-start' }}>
                Liste auswerten
              </Button>
              {importErgebnis && (
                <Stack spacing={1.5}>
                  <Typography variant="subtitle2">
                    {importErgebnis.gruppen.length} Gutscheine mit {importErgebnis.gruppen.reduce((total, gruppe) => total + gruppe.varianten.length, 0)} Varianten erkannt
                  </Typography>
                  {importErgebnis.gruppen.map((gruppe) => (
                    <Paper key={gruppe.name} variant="outlined" sx={{ p: 1.5 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>{gruppe.name}</Typography>
                      {gruppe.beschreibung && <Typography variant="body2" color="text.secondary" sx={{ mb: 1, whiteSpace: 'pre-line' }}>{gruppe.beschreibung}</Typography>}
                      <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                        {gruppe.varianten.map((variante, index) => (
                          <Chip key={`${variante.name}-${index}`} label={`${variante.name}: ${variante.preis} €${variante.beschreibung ? ' · Info' : ''}`} size="small" variant="outlined" />
                        ))}
                      </Stack>
                    </Paper>
                  ))}
                  {importErgebnis.fehler.length > 0 && (
                    <Alert severity="warning">
                      {importErgebnis.fehler.length} Zeilen wurden übersprungen: {importErgebnis.fehler.join(' ')}
                    </Alert>
                  )}
                  {importErgebnis.gruppen.length === 0 && <Alert severity="error">Es wurden keine importierbaren Gutscheine erkannt. Prüfe Überschriften und Euro-Preise.</Alert>}
                </Stack>
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setImportDialogOpen(false)} disabled={saving}>Abbrechen</Button>
            <Button variant="contained" onClick={() => void importGutscheine()} disabled={saving || !importErgebnis?.gruppen.length}>
              {saving ? 'Importiert …' : `Importieren${importErgebnis?.gruppen.length ? ` (${importErgebnis.gruppen.length})` : ''}`}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Box>
  );
}