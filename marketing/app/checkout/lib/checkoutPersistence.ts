import {
  addDoc,
  collection,
  doc,
  getDoc,
  increment,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../../firebase';

export async function uploadPDFToStorage(pdfBlob: Blob, fileName: string): Promise<string> {
  const uploadRef = ref(storage, `gutscheine/${fileName}`);
  const snapshot = await uploadBytes(uploadRef, pdfBlob);
  return getDownloadURL(snapshot.ref);
}

export async function saveGutscheinLink(data: {
  gutscheinCode: string;
  downloadURL: string;
  betrag: number;
  empfaengerEmail: string;
  unternehmensname: string;
  slug: string;
  createdAt: string;
  dienstleistung?: string;
  paymentIntentId?: string;
  stripeSessionId?: string;
}) {
  const linkData = {
    gutscheinCode: data.gutscheinCode,
    downloadURL: data.downloadURL,
    betrag: data.betrag,
    empfaengerEmail: data.empfaengerEmail,
    unternehmensname: data.unternehmensname,
    slug: data.slug,
    createdAt: data.createdAt,
    clicks: 0,
    lastAccessed: null,
    ...(data.dienstleistung && { dienstleistung: data.dienstleistung }),
    ...(data.paymentIntentId && { paymentIntentId: data.paymentIntentId }),
    ...(data.stripeSessionId && { stripeSessionId: data.stripeSessionId }),
  };
  const savedLink = await addDoc(collection(db, 'gutscheinLinks'), linkData);
  return savedLink.id;
}

export async function recordGutscheinDownload(linkId: string) {
  await updateDoc(doc(db, 'gutscheinLinks', linkId), {
    clicks: increment(1),
    lastAccessed: new Date().toISOString(),
  });
}

export { recordWebsiteHit } from './recordWebsiteHit';

export async function saveSoldGutscheinToShop(data: {
  gutscheinCode: string;
  betrag: number;
  kaufdatum: string;
  empfaengerEmail: string;
  slug: string;
  provision: number;
}) {
  const soldVoucher = await addDoc(collection(db, 'shops', data.slug, 'verkaufte_gutscheine'), {
    gutscheinCode: data.gutscheinCode,
    betrag: data.betrag,
    kaufdatum: data.kaufdatum,
    empfaengerEmail: data.empfaengerEmail,
    provision: data.provision,
    eingeloest: false,
    eingeloesetAm: null,
  });
  return soldVoucher.id;
}

function sanitizeFieldName(name: string): string {
  return name.replace(/\./g, '_').replace(/\$/g, '').replace(/\[/g, '').replace(/\]/g, '').replace(/\//g, '_').trim();
}

export async function updateUserEinnahmenStats({
  userId,
  betrag,
  dienstleistung,
  isFreierBetrag,
}: {
  userId: string;
  betrag: number;
  dienstleistung?: string;
  isFreierBetrag: boolean;
}) {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const updates: Record<string, ReturnType<typeof increment>> = {
    'Einnahmen.gesamtUmsatz': increment(betrag),
    'Einnahmen.anzahlVerkäufe': increment(1),
    [`Einnahmen.monatlich.${month}.gesamtUmsatz`]: increment(betrag),
    [`Einnahmen.monatlich.${month}.anzahlVerkäufe`]: increment(1),
  };

  if (isFreierBetrag) {
    updates['Einnahmen.freieBetrag.anzahl'] = increment(1);
    updates['Einnahmen.freieBetrag.umsatz'] = increment(betrag);
    updates[`Einnahmen.monatlich.${month}.freieBetrag.anzahl`] = increment(1);
    updates[`Einnahmen.monatlich.${month}.freieBetrag.umsatz`] = increment(betrag);
  } else if (dienstleistung) {
    const safeName = sanitizeFieldName(dienstleistung);
    updates[`Einnahmen.dienstleistungen.${safeName}.anzahl`] = increment(1);
    updates[`Einnahmen.dienstleistungen.${safeName}.umsatz`] = increment(betrag);
    updates[`Einnahmen.monatlich.${month}.dienstleistungen.${safeName}.anzahl`] = increment(1);
    updates[`Einnahmen.monatlich.${month}.dienstleistungen.${safeName}.umsatz`] = increment(betrag);
  }

  await updateDoc(doc(db, 'users', userId), updates);
}

type VoucherStats = {
  gutscheinCode: string;
  betrag: number;
  kaufdatum: string;
  empfaengerEmail: string;
  dienstleistung?: string;
};

function cleanVoucher(voucher: VoucherStats): VoucherStats {
  return Object.fromEntries(Object.entries(voucher).filter(([, value]) => value !== undefined)) as VoucherStats;
}

export async function saveAdminStats(adminId: string, voucher: VoucherStats) {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const day = `${now.getFullYear()}-${String(now.getDate()).padStart(2, '0')}`;
  const statsRef = doc(db, 'admin_stats', adminId);
  const monthRef = doc(collection(statsRef, 'Details'), month);
  const dayRef = doc(collection(monthRef, 'Tage'), day);

  let lastVouchers: VoucherStats[] = [];
  try {
    const statsSnapshot = await getDoc(statsRef);
    if (statsSnapshot.exists()) lastVouchers = statsSnapshot.data().letzteDreiGutscheine || [];
  } catch {}

  await setDoc(statsRef, {
    gesamtUmsatz: increment(voucher.betrag),
    gesamtGutscheine: increment(1),
    letzteDreiGutscheine: [cleanVoucher(voucher), ...lastVouchers.map(cleanVoucher)].slice(0, 3),
  }, { merge: true });
  await setDoc(monthRef, { monatsUmsatz: increment(voucher.betrag), monatsGutscheine: increment(1) }, { merge: true });
  await setDoc(dayRef, { tagesUmsatz: increment(voucher.betrag), tagesGutscheine: increment(1) }, { merge: true });
}