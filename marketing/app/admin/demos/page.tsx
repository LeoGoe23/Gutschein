'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import AddIcon from '@mui/icons-material/Add';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import StorefrontIcon from '@mui/icons-material/Storefront';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import { auth } from '../../firebase';
import PriceListReview, { type PriceListReviewItem } from '../PriceListReview';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://gutschein-backend.fly.dev';

type DemoAnalysis = {
  website: string;
  companyName: string;
  industry: string;
  phone: string;
  companyImageDataUrl: string;
  selectedImageIndex: number;
  imageCandidates: DemoImageCandidate[];
  services: DemoService[];
  scannedPages: ScannedPage[];
};

type DemoImageCandidate = {
  index: number;
  url: string;
  alt: string;
  kind: string;
  sizeBytes: number;
  dataUrl: string;
  qualityScore?: number;
  qualityReason?: string;
};

type ScannedPage = {
  url: string;
  title: string;
  source: string;
  structuredOfferCount: number;
  offerCount: number;
};

type DemoService = {
  name: string;
  variantName?: string;
  description: string;
  price: number;
  sourceUrl: string;
  priceWarning?: string;
  selected: boolean;
  manual?: boolean;
};

type CreatedDemo = {
  uid: string;
  slug: string;
  companyName: string;
  testEmail?: string;
  voucherAmount?: number | null;
  serviceCount: number;
  voucherEmailSent: boolean;
  voucherEmailSkipped: boolean;
  voucherCode?: string;
  emailError?: string;
  checkoutUrl: string;
};

type DemoListItem = {
  uid: string;
  slug: string;
  companyName: string;
  website: string;
  createdAt: string;
  serviceCount: number;
  checkoutUrl: string;
  priceTargets: DemoPriceTarget[];
};

type DemoPriceTarget = {
  voucherId: string;
  variantIndex: number | null;
  name: string;
  variantName?: string;
  description?: string;
  price: number;
  sortOrder: number;
};

type DemoVariantEdit = { name: string; description: string };

type DemoPriceOffer = { name: string; variantName?: string; description: string; price: number; sourceUrl: string; priceWarning?: string };
type DemoPriceAnalysis = { website: string; services: DemoPriceOffer[]; scannedPages: Array<{ url: string; title: string; source: string }> };
type DemoPriceProposal = { offer: DemoPriceOffer; targetKey: string };

const euroFormatter = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

function normalizePriceMatch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('de-DE').replace(/[^a-z0-9]+/g, ' ').trim();
}

function demoPriceTargetKey(target: DemoPriceTarget) {
  return `${target.voucherId}:${target.variantIndex === null ? 'single' : target.variantIndex}`;
}

function demoServiceOrderTargets(targets: DemoPriceTarget[]) {
  const uniqueTargets = new Map<string, DemoPriceTarget>();
  for (const target of targets) {
    if (!uniqueTargets.has(target.voucherId)) uniqueTargets.set(target.voucherId, target);
  }
  return [...uniqueTargets.values()].sort((left, right) => left.sortOrder - right.sortOrder);
}

function exactDemoPriceTarget(offer: DemoPriceOffer, targets: DemoPriceTarget[]) {
  const offerName = normalizePriceMatch([offer.name, offer.variantName].filter(Boolean).join(' '));
  const target = targets.find((item) => normalizePriceMatch([item.name, item.variantName].filter(Boolean).join(' ')) === offerName);
  return target ? demoPriceTargetKey(target) : '';
}

function groupDemoServices(services: DemoService[]) {
  const groups = new Map<string, { name: string; entries: Array<{ service: DemoService; index: number }> }>();
  services.forEach((service, index) => {
    const normalizedName = service.name.trim().toLocaleLowerCase('de-DE');
    const key = normalizedName || `manual-${index}`;
    if (!groups.has(key)) groups.set(key, { name: service.name.trim(), entries: [] });
    groups.get(key)?.entries.push({ service, index });
  });
  return [...groups.values()];
}

export default function AdminDemosPage() {
  const [website, setWebsite] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [voucherAmount, setVoucherAmount] = useState('25');
  const [analysis, setAnalysis] = useState<DemoAnalysis | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [analyzedInput, setAnalyzedInput] = useState('');
  const [createdDemo, setCreatedDemo] = useState<CreatedDemo | null>(null);
  const [demoShops, setDemoShops] = useState<DemoListItem[]>([]);
  const [demoListLoading, setDemoListLoading] = useState(true);
  const [demoListError, setDemoListError] = useState('');
  const [demoListReload, setDemoListReload] = useState(0);
  const [priceSyncDemoId, setPriceSyncDemoId] = useState('');
  const [priceSyncUrl, setPriceSyncUrl] = useState('');
  const [priceSyncAnalysis, setPriceSyncAnalysis] = useState<DemoPriceAnalysis | null>(null);
  const [priceSyncProposals, setPriceSyncProposals] = useState<DemoPriceProposal[]>([]);
  const [priceSyncLoading, setPriceSyncLoading] = useState(false);
  const [priceSyncSaving, setPriceSyncSaving] = useState(false);
  const [priceSyncError, setPriceSyncError] = useState('');
  const [priceSyncSuccess, setPriceSyncSuccess] = useState('');
  const [variantEditDemoId, setVariantEditDemoId] = useState('');
  const [variantEdits, setVariantEdits] = useState<Record<string, DemoVariantEdit>>({});
  const [variantEditSaving, setVariantEditSaving] = useState(false);
  const [variantEditError, setVariantEditError] = useState('');
  const [variantEditSuccess, setVariantEditSuccess] = useState('');
  const [serviceOrder, setServiceOrder] = useState<string[]>([]);
  const [serviceOrderSaving, setServiceOrderSaving] = useState(false);
  const [serviceOrderError, setServiceOrderError] = useState('');
  const [serviceOrderSuccess, setServiceOrderSuccess] = useState('');
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceDescription, setNewServiceDescription] = useState('');
  const [newServicePrice, setNewServicePrice] = useState('');
  const [newServiceSaving, setNewServiceSaving] = useState(false);
  const [newServiceError, setNewServiceError] = useState('');
  const [newServiceSuccess, setNewServiceSuccess] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resending, setResending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copied, setCopied] = useState(false);

  const getHeaders = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Bitte melde Dich erneut im Admin-Bereich an.');
    return {
      Authorization: `Bearer ${await user.getIdToken()}`,
      'Content-Type': 'application/json',
    };
  };

  useEffect(() => {
    let active = true;
    const loadDemos = async () => {
      setDemoListLoading(true);
      setDemoListError('');
      try {
        const user = auth.currentUser;
        if (!user) throw new Error('Bitte melde Dich erneut im Admin-Bereich an.');
        const response = await fetch(`${API_BASE}/api/admin/demos`, {
          headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Demo-Shops konnten nicht geladen werden.');
        if (active) setDemoShops(Array.isArray(result.demos)
          ? result.demos.map((demo: DemoListItem) => ({ ...demo, priceTargets: Array.isArray(demo.priceTargets) ? demo.priceTargets : [] }))
          : []);
      } catch (loadError) {
        if (active) setDemoListError(loadError instanceof Error ? loadError.message : 'Demo-Shops konnten nicht geladen werden.');
      } finally {
        if (active) setDemoListLoading(false);
      }
    };
    void loadDemos();
    return () => { active = false; };
  }, [demoListReload]);

  const openPriceSync = (demo: DemoListItem) => {
    if (priceSyncDemoId === demo.uid) {
      setPriceSyncDemoId('');
      setPriceSyncAnalysis(null);
      setPriceSyncProposals([]);
      setPriceSyncError('');
      return;
    }
    setPriceSyncDemoId(demo.uid);
    setPriceSyncUrl(demo.website);
    setPriceSyncAnalysis(null);
    setPriceSyncProposals([]);
    setPriceSyncError('');
    setPriceSyncSuccess('');
  };

  const openVariantEditor = (demo: DemoListItem) => {
    if (variantEditDemoId === demo.uid) {
      setVariantEditDemoId('');
      setVariantEditError('');
      return;
    }
    setVariantEditDemoId(demo.uid);
    setVariantEditError('');
    setVariantEditSuccess('');
    setServiceOrderError('');
    setServiceOrderSuccess('');
    setServiceOrder(demoServiceOrderTargets(demo.priceTargets).map((target) => target.voucherId));
    setVariantEdits(Object.fromEntries(demo.priceTargets
      .map((target) => [demoPriceTargetKey(target), {
        name: target.variantName || target.name,
        description: target.description || '',
      }])));
  };

  const saveDemoVariants = async () => {
    const demo = demoShops.find((item) => item.uid === variantEditDemoId);
    if (!demo) return;
    const updates = demo.priceTargets
      .flatMap((target) => {
        const key = demoPriceTargetKey(target);
        const edited = variantEdits[key];
        const currentName = target.variantName || target.name;
        if (!edited || (edited.name === currentName && edited.description === (target.description || ''))) return [];
        return [{
          voucherId: target.voucherId,
          variantIndex: target.variantIndex,
          expectedName: currentName,
          expectedDescription: target.description || '',
          name: edited.name,
          description: edited.description,
        }];
      });
    if (!updates.length) {
      setVariantEditError('Es gibt keine Änderungen zum Speichern.');
      return;
    }
    if (!window.confirm(`${updates.length} Angebot(e) bzw. Variante(n) im Demo-Shop „${demo.companyName}“ aktualisieren? Preise und andere Gutscheine bleiben unverändert.`)) return;

    setVariantEditSaving(true);
    setVariantEditError('');
    setVariantEditSuccess('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(demo.uid)}/variants`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ updates }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Varianten konnten nicht aktualisiert werden.');
      setVariantEditSuccess(`${result.updated || updates.length} Angebot(e) bzw. Variante(n) wurden aktualisiert.`);
      setVariantEditDemoId('');
      setDemoListReload((current) => current + 1);
    } catch (saveError) {
      setVariantEditError(saveError instanceof Error ? saveError.message : 'Demo-Varianten konnten nicht aktualisiert werden.');
    } finally {
      setVariantEditSaving(false);
    }
  };

  const moveDemoService = (index: number, direction: -1 | 1) => {
    setServiceOrder((current) => {
      const destination = index + direction;
      if (destination < 0 || destination >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[destination]] = [reordered[destination], reordered[index]];
      return reordered;
    });
  };

  const saveDemoServiceOrder = async () => {
    const demo = demoShops.find((item) => item.uid === variantEditDemoId);
    if (!demo) return;
    const originalOrder = demoServiceOrderTargets(demo.priceTargets).map((target) => target.voucherId);
    if (serviceOrder.length !== originalOrder.length ||
        serviceOrder.every((voucherId, index) => voucherId === originalOrder[index])) {
      setServiceOrderError('Es gibt keine Änderungen an der Reihenfolge.');
      return;
    }
    if (!window.confirm(`Die Reihenfolge der ${serviceOrder.length} Angebote im Demo-Shop „${demo.companyName}“ aktualisieren?`)) return;

    setServiceOrderSaving(true);
    setServiceOrderError('');
    setServiceOrderSuccess('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(demo.uid)}/order`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ orderedVoucherIds: serviceOrder }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Angebotsreihenfolge konnte nicht aktualisiert werden.');
      setServiceOrderSuccess(`${result.updated || serviceOrder.length} Angebote wurden neu sortiert.`);
      setDemoListReload((current) => current + 1);
    } catch (saveError) {
      setServiceOrderError(saveError instanceof Error ? saveError.message : 'Demo-Angebotsreihenfolge konnte nicht aktualisiert werden.');
    } finally {
      setServiceOrderSaving(false);
    }
  };

  const addDemoService = async () => {
    const demo = demoShops.find((item) => item.uid === variantEditDemoId);
    if (!demo) return;
    if (!newServiceName.trim() || !newServiceDescription.trim() || !newServicePrice.trim()) {
      setNewServiceError('Bitte gib Namen, Beschreibung und Preis für das neue Angebot ein.');
      return;
    }
    if (!window.confirm(`Das Angebot „${newServiceName.trim()}“ für ${newServicePrice} € zum Demo-Shop „${demo.companyName}“ hinzufügen?`)) return;

    setNewServiceSaving(true);
    setNewServiceError('');
    setNewServiceSuccess('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(demo.uid)}/services`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({
          name: newServiceName,
          description: newServiceDescription,
          price: Number(newServicePrice.replace(',', '.')),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Angebot konnte nicht hinzugefügt werden.');
      setNewServiceSuccess(`„${newServiceName.trim()}“ wurde als neues Angebot hinzugefügt.`);
      setNewServiceName('');
      setNewServiceDescription('');
      setNewServicePrice('');
      setDemoListReload((current) => current + 1);
    } catch (saveError) {
      setNewServiceError(saveError instanceof Error ? saveError.message : 'Demo-Angebot konnte nicht hinzugefügt werden.');
    } finally {
      setNewServiceSaving(false);
    }
  };

  const analyzeDemoPrices = async () => {
    if (!priceSyncDemoId || !priceSyncUrl.trim()) {
      setPriceSyncError('Bitte gib die Website des Demo-Shops ein.');
      return;
    }
    setPriceSyncLoading(true);
    setPriceSyncError('');
    setPriceSyncSuccess('');
    setPriceSyncAnalysis(null);
    setPriceSyncProposals([]);
    try {
      const response = await fetch(`${API_BASE}/api/admin/gutscheine/analyze-prices`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ website: priceSyncUrl.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Seitenpreise konnten nicht analysiert werden.');
      const analyzed = result as DemoPriceAnalysis;
      const selectedDemo = demoShops.find((demo) => demo.uid === priceSyncDemoId);
      const offers = Array.isArray(analyzed.services) ? analyzed.services : [];
      const assigned = new Set<string>();
      setPriceSyncAnalysis({
        website: analyzed.website,
        services: offers,
        scannedPages: Array.isArray(analyzed.scannedPages) ? analyzed.scannedPages : [],
      });
      setPriceSyncProposals(offers.map((offer) => {
        const matchedTarget = selectedDemo ? exactDemoPriceTarget(offer, selectedDemo.priceTargets) : '';
        const targetKey = matchedTarget && !assigned.has(matchedTarget) ? matchedTarget : '';
        if (targetKey) assigned.add(targetKey);
        return { offer, targetKey };
      }));
    } catch (analysisError) {
      setPriceSyncError(analysisError instanceof Error ? analysisError.message : 'Seitenpreise konnten nicht analysiert werden.');
    } finally {
      setPriceSyncLoading(false);
    }
  };

  const applyDemoPriceProposals = async () => {
    const demo = demoShops.find((item) => item.uid === priceSyncDemoId);
    const selected = priceSyncProposals.filter((proposal) => proposal.targetKey);
    if (!demo || !selected.length) {
      setPriceSyncError('Ordne mindestens einen erkannten Preis einem bestehenden Demo-Gutschein zu.');
      return;
    }
    if (new Set(selected.map((proposal) => proposal.targetKey)).size !== selected.length) {
      setPriceSyncError('Ein Demo-Gutschein ist mehrfach zugeordnet. Bitte prüfe die Zuordnung.');
      return;
    }
    if (!window.confirm(`${selected.length} Gutscheinpreis(e) für die Demo „${demo.companyName}“ übernehmen?`)) return;

    setPriceSyncSaving(true);
    setPriceSyncError('');
    setPriceSyncSuccess('');
    try {
      const updates = selected.map((proposal) => {
        const target = demo.priceTargets.find((item) => demoPriceTargetKey(item) === proposal.targetKey);
        if (!target) throw new Error('Ein Demo-Gutschein wurde zwischenzeitlich geändert. Bitte aktualisiere die Liste.');
        return {
          voucherId: target.voucherId,
          variantIndex: target.variantIndex,
          expectedPrice: target.price,
          price: proposal.offer.price,
        };
      });
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(demo.uid)}/prices`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ updates }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Preise konnten nicht übernommen werden.');
      setPriceSyncSuccess(`${result.updated || updates.length} Demo-Gutscheinpreis(e) wurden aktualisiert.`);
      setPriceSyncAnalysis(null);
      setPriceSyncProposals([]);
      setDemoListReload((current) => current + 1);
    } catch (applyError) {
      setPriceSyncError(applyError instanceof Error ? applyError.message : 'Demo-Preise konnten nicht übernommen werden.');
    } finally {
      setPriceSyncSaving(false);
    }
  };

  const replaceDemoServiceList = async () => {
    const demo = demoShops.find((item) => item.uid === priceSyncDemoId);
    const services = priceSyncAnalysis?.services || [];
    if (!demo || !services.length) return;
    if (!window.confirm(`Die bisherige Dienstleistungsliste der Demo „${demo.companyName}“ wird durch ${services.length} erkannte Preisoption(en) ersetzt. Freie Wertgutscheine bleiben erhalten. Fortfahren?`)) return;

    setPriceSyncSaving(true);
    setPriceSyncError('');
    setPriceSyncSuccess('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(demo.uid)}/replace-services`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ services }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Dienstleistungsliste konnte nicht ersetzt werden.');
      setPriceSyncSuccess(`Demo-Dienstleistungsliste ersetzt: ${result.replaced} Preisoption(en).`);
      setPriceSyncAnalysis(null);
      setPriceSyncProposals([]);
      setDemoListReload((current) => current + 1);
    } catch (replaceError) {
      setPriceSyncError(replaceError instanceof Error ? replaceError.message : 'Demo-Dienstleistungsliste konnte nicht ersetzt werden.');
    } finally {
      setPriceSyncSaving(false);
    }
  };

  const handleAnalyze = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAnalyzing(true);
    setError('');
    setSuccess('');
    setCreatedDemo(null);
    setAnalysis(null);
    setImageDimensions(null);

    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/analyze`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ website }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Website konnte nicht analysiert werden.');
      const analyzed = result as DemoAnalysis;
      const imageCandidates = Array.isArray(analyzed.imageCandidates) ? analyzed.imageCandidates : [];
      const selectedImageIndex = Number.isInteger(analyzed.selectedImageIndex) &&
        analyzed.selectedImageIndex >= 0 && analyzed.selectedImageIndex < imageCandidates.length
        ? analyzed.selectedImageIndex
        : 0;
      setAnalysis({
        ...analyzed,
        imageCandidates,
        selectedImageIndex,
        companyImageDataUrl: imageCandidates[selectedImageIndex]?.dataUrl || analyzed.companyImageDataUrl,
        services: (Array.isArray(analyzed.services) ? analyzed.services : []).map((service) => ({ ...service, selected: true })),
        scannedPages: Array.isArray(analyzed.scannedPages) ? analyzed.scannedPages : [],
      });
      setAnalyzedInput(website.trim());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Website konnte nicht analysiert werden.');
    } finally {
      setAnalyzing(false);
    }
  };

  const selectImageCandidate = (index: number) => {
    const candidate = analysis?.imageCandidates[index];
    if (!candidate) return;
    setImageDimensions(null);
    setAnalysis((current) => current ? {
      ...current,
      selectedImageIndex: index,
      companyImageDataUrl: candidate.dataUrl,
    } : current);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!analysis || analyzedInput !== website.trim()) {
      setError('Bitte analysiere die aktuelle Website erneut.');
      return;
    }
    setCreating(true);
    setError('');
    setSuccess('');
    setCreatedDemo(null);
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({
          website: analysis.website,
          companyName: analysis.companyName,
          industry: analysis.industry,
          phone: analysis.phone,
          companyImageDataUrl: analysis.companyImageDataUrl,
          services: analysis.services.filter((service) => service.selected).map(({ selected: _selected, ...service }) => service),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Shop konnte nicht angelegt werden.');
      setCreatedDemo(result as CreatedDemo);
      setDemoListReload((current) => current + 1);
      setSuccess('Demo-Shop wurde erstellt. Es wurde kein Testgutschein versendet.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Demo-Shop konnte nicht angelegt werden.');
    } finally {
      setCreating(false);
    }
  };

  const sendTestVoucher = async () => {
    if (!createdDemo || !testEmail.trim() || !Number.isFinite(Number(voucherAmount))) return;
    setResending(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(createdDemo.uid)}/test-voucher`, {
        method: 'POST',
        headers: await getHeaders(),
        body: JSON.stringify({ testEmail, amountInCents: Math.round(Number(voucherAmount) * 100) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Testgutschein konnte nicht versandt werden.');
      setCreatedDemo((current) => current ? {
        ...current,
        testEmail: testEmail.trim(),
        voucherAmount: Number(voucherAmount),
        voucherEmailSent: true,
        voucherEmailSkipped: false,
        voucherCode: result.voucherCode,
      } : current);
      setSuccess('Der Testgutschein wurde versandt.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Testgutschein konnte nicht versandt werden.');
    } finally {
      setResending(false);
    }
  };

  const deleteDemo = async (demo: Pick<DemoListItem, 'uid' | 'companyName'>) => {
    if (!window.confirm(`Demo-Shop „${demo.companyName}“ samt Bild wirklich vollständig löschen?`)) return;

    setDeleting(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch(`${API_BASE}/api/admin/demos/${encodeURIComponent(demo.uid)}`, {
        method: 'DELETE',
        headers: await getHeaders(),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Demo-Shop konnte nicht gelöscht werden.');
      if (createdDemo?.uid === demo.uid) {
        setCreatedDemo(null);
        setAnalysis(null);
      }
      setDemoListReload((current) => current + 1);
      setSuccess(`Demo-Shop „${demo.companyName}“ und Demo-Bild wurden vollständig gelöscht.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Demo-Shop konnte nicht gelöscht werden.');
    } finally {
      setDeleting(false);
    }
  };

  const copyCheckoutUrl = async () => {
    if (!createdDemo) return;
    try {
      await navigator.clipboard.writeText(createdDemo.checkoutUrl);
      setCopied(true);
    } catch {
      setError('Der Demo-Link konnte nicht kopiert werden.');
    }
  };

  const copyDemoUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setSuccess('Demo-Link kopiert.');
    } catch {
      setError('Der Demo-Link konnte nicht kopiert werden.');
    }
  };

  const updateWebsite = (value: string) => {
    setWebsite(value);
    if (value.trim() !== analyzedInput) {
      setAnalysis(null);
    }
  };

  const updateService = (index: number, update: Partial<DemoService>) => {
    setAnalysis((current) => current ? {
      ...current,
      services: current.services.map((service, serviceIndex) => serviceIndex === index ? { ...service, ...update } : service),
    } : current);
  };

    const addManualService = () => {
      setAnalysis((current) => current ? {
        ...current,
        services: [...current.services, {
          name: '',
          variantName: '',
          description: '',
          price: 0,
          sourceUrl: current.website,
          selected: true,
          manual: true,
        }],
      } : current);
    };

    const removeService = (index: number) => {
      setAnalysis((current) => current ? {
        ...current,
        services: current.services.filter((_, serviceIndex) => serviceIndex !== index),
      } : current);
    };

  const serviceGroups = analysis ? groupDemoServices(analysis.services) : [];
  const priceSyncDemo = demoShops.find((demo) => demo.uid === priceSyncDemoId) || null;
  const currentDemoPriceList: PriceListReviewItem[] = (priceSyncDemo?.priceTargets || []).map((target) => ({
    name: target.name,
    variantName: target.variantName,
    price: target.price,
  }));

  return (
    <Box sx={{ maxWidth: 920, mx: 'auto', p: { xs: 2, md: 4 } }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1 }}>
        <StorefrontIcon color="primary" />
        <Typography component="h1" variant="h5" sx={{ fontWeight: 750 }}>Demo-Shop erstellen</Typography>
      </Stack>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Aus einer öffentlichen Unternehmenswebsite wird ein isolierter Checkout-Demo-Shop erstellt.
      </Typography>

      <Paper component="section" elevation={0} sx={{ mb: 2, p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1.5 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 750 }}>Vorhandene Demo-Shops ({demoShops.length})</Typography>
          <Button onClick={() => setDemoListReload((current) => current + 1)} disabled={demoListLoading}>
            {demoListLoading ? 'Lädt …' : 'Liste aktualisieren'}
          </Button>
        </Stack>
        {demoListError && <Alert severity="error" sx={{ mb: 1.5 }}>{demoListError}</Alert>}
        {demoListLoading ? (
          <CircularProgress size={22} aria-label="Demo-Shops werden geladen" />
        ) : demoShops.length === 0 ? (
          <Typography variant="body2" color="text.secondary">Noch keine Demo-Shops vorhanden.</Typography>
        ) : (
          <Stack divider={<Box sx={{ borderBottom: '1px solid #e2e8f0' }} />}>
            {demoShops.map((demo) => (
              <Box key={demo.uid} sx={{ py: 1.5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
                <Box sx={{ minWidth: 220, flex: '1 1 300px' }}>
                  <Typography variant="body1" sx={{ fontWeight: 700 }}>{demo.companyName}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
                    {demo.slug} · {demo.serviceCount} Gutscheinangebote · {demo.createdAt ? new Date(demo.createdAt).toLocaleString('de-DE') : 'Datum unbekannt'}
                  </Typography>
                  {demo.website && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>{demo.website}</Typography>}
                </Box>
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                  <Button component={Link} href={demo.checkoutUrl} target="_blank" rel="noreferrer" size="small">Checkout öffnen</Button>
                  <Button onClick={() => void copyDemoUrl(demo.checkoutUrl)} size="small">Link kopieren</Button>
                  <Button onClick={() => openPriceSync(demo)} size="small" variant={priceSyncDemoId === demo.uid ? 'contained' : 'text'} disabled={priceSyncLoading || priceSyncSaving}>Preise abgleichen</Button>
                  <Button onClick={() => openVariantEditor(demo)} size="small" variant={variantEditDemoId === demo.uid ? 'contained' : 'text'} disabled={variantEditSaving}>Varianten bearbeiten</Button>
                  <Button onClick={() => void deleteDemo(demo)} disabled={deleting} color="error" size="small" startIcon={<DeleteIcon />}>Löschen</Button>
                </Stack>
              </Box>
            ))}
          </Stack>
        )}
        {variantEditDemoId && (() => {
          const demo = demoShops.find((item) => item.uid === variantEditDemoId);
          if (!demo) return null;
          const variants = demo.priceTargets;
          const orderTargets = new Map(demoServiceOrderTargets(demo.priceTargets)
            .map((target) => [target.voucherId, target]));
          return (
            <Box component="section" aria-labelledby="demo-variant-edit-heading" sx={{ mt: 2, p: { xs: 1.5, md: 2 }, bgcolor: '#f8fafc', border: '1px solid #dce2e8', borderRadius: 1 }}>
              <Typography id="demo-variant-edit-heading" component="h3" variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                Varianten bearbeiten · {demo.companyName}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Namen und Beschreibungen einzelner Angebote oder Varianten bearbeiten. Preise und andere Gutscheine bleiben unverändert.
              </Typography>
              <Paper variant="outlined" sx={{ mb: 2, p: 1.5 }}>
                <Typography component="h4" variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                  Angebotsreihenfolge
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  Die Reihenfolge entspricht der Anzeige im Checkout. Einzelne Angebote mit den Pfeilen verschieben.
                </Typography>
                <Stack spacing={0.5}>
                  {serviceOrder.map((voucherId, index) => {
                    const target = orderTargets.get(voucherId);
                    if (!target) return null;
                    return (
                      <Stack key={voucherId} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography variant="body2" sx={{ flex: 1 }}>
                          {index + 1}. {target.name} · {euroFormatter.format(target.price)}
                        </Typography>
                        <IconButton
                          aria-label={`${target.name} nach oben`}
                          onClick={() => moveDemoService(index, -1)}
                          disabled={index === 0 || serviceOrderSaving}
                          size="small"
                        >
                          <ArrowUpwardIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          aria-label={`${target.name} nach unten`}
                          onClick={() => moveDemoService(index, 1)}
                          disabled={index === serviceOrder.length - 1 || serviceOrderSaving}
                          size="small"
                        >
                          <ArrowDownwardIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    );
                  })}
                </Stack>
                {serviceOrderError && <Alert severity="error" sx={{ mt: 1 }}>{serviceOrderError}</Alert>}
                {serviceOrderSuccess && <Alert severity="success" sx={{ mt: 1 }}>{serviceOrderSuccess}</Alert>}
                <Button
                  variant="outlined"
                  onClick={() => void saveDemoServiceOrder()}
                  disabled={serviceOrderSaving}
                  sx={{ mt: 1 }}
                >
                  {serviceOrderSaving ? 'Reihenfolge wird gespeichert …' : 'Reihenfolge speichern'}
                </Button>
              </Paper>
              {variants.length === 0 ? (
                <Alert severity="info">Für diesen Demo-Shop wurden keine Dienstleistungsgutscheine gefunden.</Alert>
              ) : (
                <Stack spacing={1.5}>
                  {variants.map((target) => {
                    const key = demoPriceTargetKey(target);
                    const isVariant = target.variantIndex !== null;
                    const currentName = target.variantName || target.name;
                    const edited = variantEdits[key] || { name: currentName, description: target.description || '' };
                    return (
                      <Paper key={key} variant="outlined" sx={{ p: 1.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 650, mb: 1 }}>
                          {isVariant ? `${target.name} · ${target.variantName}` : target.name} · {euroFormatter.format(target.price)}
                        </Typography>
                        <Stack spacing={1}>
                          <TextField
                            label={isVariant ? 'Variantenname' : 'Angebotsname'}
                            value={edited.name}
                            onChange={(event) => setVariantEdits((current) => ({ ...current, [key]: { ...edited, name: event.target.value } }))}
                            size="small"
                            fullWidth
                            disabled={variantEditSaving}
                            slotProps={{ htmlInput: { maxLength: 100 } }}
                          />
                          <TextField
                            label="Beschreibung"
                            value={edited.description}
                            onChange={(event) => setVariantEdits((current) => ({ ...current, [key]: { ...edited, description: event.target.value } }))}
                            size="small"
                            fullWidth
                            multiline
                            minRows={3}
                            disabled={variantEditSaving}
                            slotProps={{ htmlInput: { maxLength: 5000 } }}
                          />
                        </Stack>
                      </Paper>
                    );
                  })}
                  {variantEditError && <Alert severity="error">{variantEditError}</Alert>}
                  <Button variant="contained" onClick={() => void saveDemoVariants()} disabled={variantEditSaving} startIcon={variantEditSaving ? <CircularProgress size={18} /> : undefined} sx={{ alignSelf: { sm: 'flex-start' } }}>
                    {variantEditSaving ? 'Varianten werden gespeichert …' : 'Änderungen speichern'}
                  </Button>
                </Stack>
              )}
              <Paper variant="outlined" sx={{ mt: 2, p: 1.5 }}>
                <Typography component="h4" variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                  Einzelnes Angebot hinzufügen
                </Typography>
                <Stack spacing={1}>
                  <TextField
                    label="Angebotsname"
                    value={newServiceName}
                    onChange={(event) => setNewServiceName(event.target.value)}
                    size="small"
                    fullWidth
                    disabled={newServiceSaving}
                    slotProps={{ htmlInput: { maxLength: 100 } }}
                  />
                  <TextField
                    label="Preis in Euro"
                    value={newServicePrice}
                    onChange={(event) => setNewServicePrice(event.target.value)}
                    size="small"
                    type="number"
                    fullWidth
                    disabled={newServiceSaving}
                    slotProps={{ htmlInput: { min: 0.01, max: 5000, step: 0.01 } }}
                  />
                  <TextField
                    label="Beschreibung"
                    value={newServiceDescription}
                    onChange={(event) => setNewServiceDescription(event.target.value)}
                    size="small"
                    fullWidth
                    multiline
                    minRows={5}
                    disabled={newServiceSaving}
                    slotProps={{ htmlInput: { maxLength: 5000 } }}
                  />
                  {newServiceError && <Alert severity="error">{newServiceError}</Alert>}
                  {newServiceSuccess && <Alert severity="success">{newServiceSuccess}</Alert>}
                  <Button variant="contained" onClick={() => void addDemoService()} disabled={newServiceSaving} startIcon={newServiceSaving ? <CircularProgress size={18} /> : undefined} sx={{ alignSelf: { sm: 'flex-start' } }}>
                    {newServiceSaving ? 'Angebot wird hinzugefügt …' : 'Angebot hinzufügen'}
                  </Button>
                </Stack>
              </Paper>
            </Box>
          );
        })()}
        {variantEditSuccess && <Alert severity="success" sx={{ mt: 1.5 }}>{variantEditSuccess}</Alert>}
        {priceSyncDemo && (
          <Box component="section" aria-labelledby="demo-price-sync-heading" sx={{ mt: 2, p: { xs: 1.5, md: 2 }, bgcolor: '#f8fafc', border: '1px solid #dce2e8', borderRadius: 1 }}>
            <Typography id="demo-price-sync-heading" component="h3" variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
              Preise abgleichen · {priceSyncDemo.companyName}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              Gib die Homepage ein. Preislisten und passende Behandlungsseiten werden automatisch gesucht.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
              <TextField
                label="Website / Homepage"
                type="url"
                value={priceSyncUrl}
                onChange={(event) => setPriceSyncUrl(event.target.value)}
                placeholder="https://beispiel.de"
                fullWidth
                size="small"
                disabled={priceSyncLoading || priceSyncSaving}
              />
              <Button variant="outlined" onClick={() => void analyzeDemoPrices()} disabled={priceSyncLoading || priceSyncSaving || !priceSyncUrl.trim()} startIcon={priceSyncLoading ? <CircularProgress size={18} /> : <AutoAwesomeIcon />} sx={{ flexShrink: 0 }}>
                {priceSyncLoading ? 'Analysiere …' : 'Website analysieren'}
              </Button>
            </Stack>
            {!priceSyncDemo.priceTargets.length && <Alert severity="info" sx={{ mt: 1.5 }}>Für diesen Demo-Shop wurden keine Dienstleistungs-Gutscheine gefunden.</Alert>}
            {priceSyncError && <Alert severity="error" sx={{ mt: 1.5 }}>{priceSyncError}</Alert>}
            {priceSyncSuccess && <Alert severity="success" sx={{ mt: 1.5 }}>{priceSyncSuccess}</Alert>}
            {priceSyncAnalysis && (
              <Stack spacing={1.5} sx={{ mt: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 650 }}>
                  {priceSyncAnalysis.services.length} Preisoption(en) erkannt. Wähle je Zeile den Demo-Gutschein aus, dessen Preis geändert werden soll. „Nicht übernehmen“ lässt ihn unverändert.
                </Typography>
                {priceSyncAnalysis.services.length > 0 && <PriceListReview current={currentDemoPriceList} proposed={priceSyncAnalysis.services} />}
                {priceSyncAnalysis.services.length === 0 ? (
                  <Alert severity="info">Auf den geprüften Seiten wurden keine eindeutig bepreisten Angebote erkannt.</Alert>
                ) : (
                  <Stack spacing={1}>
                    {priceSyncProposals.map((proposal, index) => {
                      const target = priceSyncDemo.priceTargets.find((item) => demoPriceTargetKey(item) === proposal.targetKey);
                      return (
                        <Box key={`${proposal.offer.sourceUrl}-${index}`} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(180px, 1fr) minmax(220px, 1.2fr) auto' }, gap: 1.25, alignItems: 'center', p: 1.25, bgcolor: '#fff', border: '1px solid #e0e5eb', borderRadius: 1 }}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 650 }}>{proposal.offer.name}{proposal.offer.variantName ? ` · ${proposal.offer.variantName}` : ''}</Typography>
                            <Typography variant="caption" color="text.secondary">Seitenpreis: {euroFormatter.format(proposal.offer.price)}</Typography>
                            {proposal.offer.priceWarning && <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>{proposal.offer.priceWarning}</Typography>}
                          </Box>
                          <TextField
                            select
                            size="small"
                            label="Welcher Demo-Gutschein soll diesen Preis erhalten?"
                            value={proposal.targetKey}
                            onChange={(event) => setPriceSyncProposals((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, targetKey: event.target.value } : item))}
                          >
                            <MenuItem value="">Nicht übernehmen</MenuItem>
                            {priceSyncDemo.priceTargets.map((item) => (
                              <MenuItem key={demoPriceTargetKey(item)} value={demoPriceTargetKey(item)}>
                                {item.name}{item.variantName ? ` · ${item.variantName}` : ''} · aktuell {euroFormatter.format(item.price)}
                              </MenuItem>
                            ))}
                          </TextField>
                          <Typography variant="body2" sx={{ whiteSpace: 'nowrap', fontWeight: 650 }}>
                            {target ? `${euroFormatter.format(target.price)} → ${euroFormatter.format(proposal.offer.price)}` : 'Bitte Gutschein auswählen'}
                          </Typography>
                          {proposal.offer.sourceUrl && (
                            <Typography component="a" href={proposal.offer.sourceUrl} target="_blank" rel="noreferrer" variant="caption" color="primary" sx={{ gridColumn: '1 / -1', overflowWrap: 'anywhere' }}>
                              Quelle: {proposal.offer.sourceUrl}
                            </Typography>
                          )}
                        </Box>
                      );
                    })}
                  </Stack>
                )}
                {priceSyncAnalysis.scannedPages.length > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    Geprüfte Seiten: {priceSyncAnalysis.scannedPages.map((page) => page.title || page.url).join(' · ')}
                  </Typography>
                )}
                <Button variant="contained" onClick={() => void applyDemoPriceProposals()} disabled={priceSyncSaving || !priceSyncProposals.some((proposal) => proposal.targetKey)} startIcon={priceSyncSaving ? <CircularProgress size={18} /> : undefined} sx={{ alignSelf: { sm: 'flex-start' } }}>
                  {priceSyncSaving ? 'Preise werden gespeichert …' : `Zugeordnete Preise übernehmen (${priceSyncProposals.filter((proposal) => proposal.targetKey).length})`}
                </Button>
                {priceSyncAnalysis.services.length > 0 && <Button variant="outlined" color="warning" onClick={() => void replaceDemoServiceList()} disabled={priceSyncSaving} sx={{ alignSelf: { sm: 'flex-start' } }}>Dienstleistungsliste ersetzen ({priceSyncAnalysis.services.length})</Button>}
              </Stack>
            )}
          </Box>
        )}
      </Paper>

      <Paper component="form" onSubmit={handleAnalyze} elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
        <Stack spacing={2}>
          <TextField
            label="Website des Unternehmens"
            required
            fullWidth
            value={website}
            onChange={(event) => updateWebsite(event.target.value)}
            placeholder="beispiel.de"
            slotProps={{ htmlInput: { inputMode: 'url', autoCapitalize: 'none', autoCorrect: 'off' } }}
          />
          <Button type="submit" variant="outlined" startIcon={analyzing ? <CircularProgress size={18} /> : <AutoAwesomeIcon />} disabled={analyzing} sx={{ alignSelf: { sm: 'flex-start' } }}>
            {analyzing ? 'Website wird analysiert …' : 'Website analysieren'}
          </Button>
        </Stack>
      </Paper>

      {analysis && (
        <Paper component="form" onSubmit={handleCreate} elevation={0} sx={{ mt: 2, p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <Stack spacing={2.5}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>Erkannte Unternehmensdaten</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <TextField label="Unternehmensname" required value={analysis.companyName} onChange={(event) => setAnalysis((current) => current ? { ...current, companyName: event.target.value } : current)} />
              <TextField label="Branche" required value={analysis.industry} onChange={(event) => setAnalysis((current) => current ? { ...current, industry: event.target.value } : current)} />
              <TextField label="Telefon" value={analysis.phone} onChange={(event) => setAnalysis((current) => current ? { ...current, phone: event.target.value } : current)} />
            </Box>

            <Box component="section" aria-labelledby="demo-services-heading">
              <Typography id="demo-services-heading" component="h3" variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                Erkannte Leistungen und Gutscheinpreise
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Bitte Preise und Quellseiten prüfen. Nur ausgewählte Angebote werden als feste Dienstleistungsgutscheine angelegt.
              </Typography>
              {analysis.services.length === 0 ? (
                <Alert severity="info">Es wurde noch kein eindeutiger Gutscheinpreis erkannt. Du kannst unten einen selbst ergänzen; ohne Angebote wird nur der frei wählbare Wertgutschein erstellt.</Alert>
              ) : (
                <Stack spacing={2} divider={<Box sx={{ borderBottom: '1px solid #e2e8f0' }} />}>
                  {serviceGroups.map((group, groupIndex) => (
                    <Box component="section" key={`${group.name}-${groupIndex}`} sx={{ py: 1.5 }}>
                      <Typography component="h4" variant="subtitle2" sx={{ fontWeight: 750, mb: 1 }}>
                        {group.name || 'Neues Gutscheinangebot'}{group.entries.length > 1 ? ` · ${group.entries.length} Varianten` : ''}
                      </Typography>
                      <Stack spacing={1.5}>
                        {group.entries.map(({ service, index }) => (
                          <Box key={`${service.variantName || service.price}-${service.sourceUrl}-${index}`} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(170px, 1fr) minmax(170px, 1fr) 130px auto' }, gap: 1.25, alignItems: 'center' }}>
                            <FormControlLabel
                              sx={{ gridColumn: { xs: 'auto', md: '1 / -1' }, m: 0 }}
                              control={<Checkbox checked={service.selected} onChange={(event) => updateService(index, { selected: event.target.checked })} />}
                              label={service.variantName ? `Variante übernehmen: ${service.variantName}` : service.manual ? 'Manuelles Angebot übernehmen' : `Gutschein übernehmen: ${service.price.toFixed(2)} €`}
                            />
                            <TextField label="Variante / Dauer" value={service.variantName || ''} onChange={(event) => updateService(index, { variantName: event.target.value })} />
                            <TextField label="Beschreibung" value={service.description} onChange={(event) => updateService(index, { description: event.target.value })} />
                            <TextField label="Preis in €" type="number" required={service.selected} value={service.price || ''} onChange={(event) => updateService(index, { price: Number(event.target.value) })} slotProps={{ htmlInput: { min: 0.01, max: 5000, step: 0.01 } }} />
                            <IconButton aria-label="Variante entfernen" title="Variante entfernen" onClick={() => removeService(index)} color="error" size="small">
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                            <Typography component="a" href={service.sourceUrl} target="_blank" rel="noreferrer" variant="caption" color="primary" sx={{ gridColumn: '1 / -1', overflowWrap: 'anywhere' }}>
                              Quelle: {service.sourceUrl}
                            </Typography>
                            {service.priceWarning && <Alert severity="warning" sx={{ gridColumn: '1 / -1' }}>{service.priceWarning}</Alert>}
                          </Box>
                        ))}
                      </Stack>
                    </Box>
                  ))}
                </Stack>
              )}
              <Button onClick={addManualService} startIcon={<AddIcon />} sx={{ mt: 1 }}>
                Gutscheinangebot manuell ergänzen
              </Button>
              {analysis.scannedPages.length > 0 && (
                <Box component="details" sx={{ mt: 1.5 }}>
                  <Typography component="summary" variant="body2" sx={{ cursor: 'pointer', fontWeight: 650 }}>
                    Geprüfte Seiten anzeigen ({analysis.scannedPages.length})
                  </Typography>
                  <Stack component="ul" spacing={0.5} sx={{ mt: 1, pl: 2.5 }}>
                    {analysis.scannedPages.map((page) => (
                      <Box component="li" key={page.url}>
                        <Typography component="a" href={page.url} target="_blank" rel="noreferrer" variant="caption" color="primary" sx={{ overflowWrap: 'anywhere' }}>
                          {page.title || page.url} · {page.source} · {page.offerCount} Angebote ({page.structuredOfferCount} strukturiert)
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                </Box>
              )}
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '260px 1fr' }, gap: 2, alignItems: 'center' }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: '36px minmax(0, 1fr) 36px', alignItems: 'center', gap: 0.5 }}>
                <IconButton
                  aria-label="Vorheriges Bild"
                  title="Vorheriges Bild"
                  disabled={analysis.imageCandidates.length < 2}
                  onClick={() => selectImageCandidate((analysis.selectedImageIndex - 1 + analysis.imageCandidates.length) % analysis.imageCandidates.length)}
                  size="small"
                >
                  <ArrowBackIosNewIcon fontSize="small" />
                </IconButton>
                <Box
                  key={analysis.companyImageDataUrl}
                  component="img"
                  src={analysis.companyImageDataUrl}
                  alt={analysis.imageCandidates[analysis.selectedImageIndex]?.alt || `Unternehmensbild für ${analysis.companyName}`}
                  onLoad={(event) => setImageDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
                  sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'contain', bgcolor: '#f3f5f6', borderRadius: 1, border: '1px solid #dce2e8' }}
                />
                <IconButton
                  aria-label="Nächstes Bild"
                  title="Nächstes Bild"
                  disabled={analysis.imageCandidates.length < 2}
                  onClick={() => selectImageCandidate((analysis.selectedImageIndex + 1) % analysis.imageCandidates.length)}
                  size="small"
                >
                  <ArrowForwardIosIcon fontSize="small" />
                </IconButton>
              </Box>
              <Stack spacing={1}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  Bild {analysis.selectedImageIndex + 1} von {Math.max(analysis.imageCandidates.length, 1)}
                  {analysis.imageCandidates[analysis.selectedImageIndex]?.qualityScore
                    ? ` · KI-Qualität ${analysis.imageCandidates[analysis.selectedImageIndex].qualityScore}/5`
                    : ' · keine KI-Bewertung'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Auflösung: {imageDimensions
                    ? `${imageDimensions.width} × ${imageDimensions.height} px (${(imageDimensions.width * imageDimensions.height / 1_000_000).toFixed(1)} MP)`
                    : 'wird ermittelt …'}
                  {analysis.imageCandidates[analysis.selectedImageIndex] &&
                    ` · ${(analysis.imageCandidates[analysis.selectedImageIndex].sizeBytes / 1024).toFixed(0)} KB`}
                </Typography>
                {analysis.imageCandidates[analysis.selectedImageIndex]?.qualityReason && (
                  <Typography variant="body2" color="text.secondary">
                    {analysis.imageCandidates[analysis.selectedImageIndex].qualityReason}
                  </Typography>
                )}
                <Typography component="a" href={analysis.imageCandidates[analysis.selectedImageIndex]?.url || analysis.website} target="_blank" rel="noreferrer" variant="caption" color="primary" sx={{ overflowWrap: 'anywhere' }}>
                  Bildquelle öffnen
                </Typography>
              </Stack>
            </Box>

            {error && <Alert severity="error">{error}</Alert>}
            <Button type="submit" variant="contained" disabled={creating} startIcon={creating ? <CircularProgress size={18} /> : <StorefrontIcon />} sx={{ alignSelf: { sm: 'flex-start' } }}>
              {creating ? 'Demo-Shop wird erstellt …' : 'Demo-Shop erstellen'}
            </Button>
          </Stack>
        </Paper>
      )}

      {error && !analysis && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      {success && <Alert severity={createdDemo?.voucherEmailSent === false && !createdDemo.voucherEmailSkipped ? 'warning' : 'success'} sx={{ mt: 2 }}>{success}</Alert>}
      {createdDemo && (
        <Paper elevation={0} sx={{ mt: 2, p: { xs: 2, md: 3 }, border: '1px solid #dce2e8' }}>
          <Stack spacing={1.5}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>Demo bereit: {createdDemo.companyName}</Typography>
            <Typography variant="body2">Slug: {createdDemo.slug}</Typography>
            {createdDemo.voucherEmailSent && createdDemo.testEmail && createdDemo.voucherAmount !== null && createdDemo.voucherAmount !== undefined
              ? <Typography variant="body2">Testgutschein: {createdDemo.voucherAmount.toFixed(2)} € an {createdDemo.testEmail}</Typography>
              : <Typography variant="body2" color="text.secondary">Kein Testgutschein versendet.</Typography>}
            <Typography variant="body2">Dienstleistungs-Gutscheine: {createdDemo.serviceCount}</Typography>
            {createdDemo.voucherCode && <Typography variant="body2">Democode: {createdDemo.voucherCode}</Typography>}
            {createdDemo.emailError && <Alert severity="warning">{createdDemo.emailError}</Alert>}
            <Box sx={{ borderTop: '1px solid #dce2e8', pt: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>Testgutschein (optional)</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
                <TextField label="Test-E-Mail-Adresse" type="email" required size="small" value={testEmail} onChange={(event) => setTestEmail(event.target.value)} />
                <TextField label="Betrag in €" type="number" required size="small" value={voucherAmount} onChange={(event) => setVoucherAmount(event.target.value)} slotProps={{ htmlInput: { min: 1, max: 500, step: 0.01 } }} />
                <Button onClick={() => void sendTestVoucher()} disabled={resending || !testEmail.trim()} variant="outlined">
                  {resending ? 'Gutschein wird gesendet …' : createdDemo.voucherEmailSent ? 'Testgutschein erneut senden' : 'Testgutschein senden'}
                </Button>
              </Stack>
            </Box>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <Button component={Link} href={createdDemo.checkoutUrl} target="_blank" rel="noreferrer" variant="outlined">Demo-Checkout öffnen</Button>
              <Button onClick={() => void copyCheckoutUrl()} startIcon={<ContentCopyIcon />}>{copied ? 'Link kopiert' : 'Demo-Link kopieren'}</Button>
              <Button onClick={() => void deleteDemo(createdDemo)} disabled={deleting} color="error" variant="outlined" startIcon={deleting ? <CircularProgress size={18} /> : <DeleteIcon />}>
                {deleting ? 'Demo wird gelöscht …' : 'Demo vollständig löschen'}
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}
    </Box>
  );
}