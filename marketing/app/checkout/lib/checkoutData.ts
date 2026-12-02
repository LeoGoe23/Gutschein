import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../firebase';

export interface DienstleistungVariante {
  name: string;
  preis: string;
  beschreibung?: string;
}

export interface Dienstleistung {
  shortDesc: string;
  longDesc: string;
  price?: string;
  reihenfolge: number;
  kategorie?: string;
  varianten?: DienstleistungVariante[];
}

export interface CheckoutData {
  unternehmensname: string;
  bildURL: string;
  gutscheinURL: string;
  dienstleistungen: Dienstleistung[];
  customValue: boolean;
  gutscheinarten: Record<string, unknown>;
  slug: string;
  StripeAccountId: string;
  website: string;
  telefon: string;
  userId: string;
  Provision: number;
  isDemo: boolean;
  designConfig?: {
    betrag: { x: number; y: number; size: number; width?: number; color?: string };
    code: { x: number; y: number; size: number; width?: number; color?: string };
  };
}

export async function loadCheckoutDataBySlug(slug: string): Promise<CheckoutData | null> {
  try {
    const users = await getDocs(query(collection(db, 'users'), where('slug', '==', slug)));
    const userDocument = users.docs[0];
    if (!userDocument) return null;

    const userData = userDocument.data();
    const checkout = userData.Checkout || {};
    const business = userData.Unternehmensdaten || {};
    const gutscheinarten = checkout.Gutscheinarten || {};

    return {
      unternehmensname: checkout.Unternehmensname || business.Unternehmensname || '',
      bildURL: checkout.BildURL || '',
      gutscheinURL: checkout.GutscheinDesignURL || '',
      dienstleistungen: extractDienstleistungen(gutscheinarten),
      customValue: Boolean(checkout.Freibetrag),
      gutscheinarten,
      slug: userData.slug || '',
      StripeAccountId: checkout.StripeAccountId || '',
      website: business.Website || '',
      telefon: business.Telefon || '',
      userId: userDocument.id,
      Provision: Number(userData.Provision) || 0,
      isDemo: userData.isDemo === true,
      designConfig: checkout.DesignConfig || undefined,
    };
  } catch (error) {
    console.error('Fehler beim Laden der Checkout-Daten:', error);
    throw error;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractDienstleistungen(gutscheinarten: Record<string, unknown>): Dienstleistung[] {
  return Object.values(gutscheinarten)
    .filter(isRecord)
    .filter((item) => item.typ === 'dienstleistung')
    .filter((item) => item.aktiv !== false)
    .map((item) => {
      const dienstleistung: Dienstleistung = {
        shortDesc: String(item.name || ''),
        longDesc: String(item.beschreibung || item.name || ''),
        reihenfolge: Number(item.reihenfolge) || 0,
        kategorie: typeof item.kategorie === 'string'
          ? item.kategorie
          : typeof item.category === 'string' ? item.category : undefined,
      };

      const variants = Array.isArray(item.varianten) ? item.varianten.filter(isRecord) : [];
      if (variants.length > 0) {
        dienstleistung.varianten = variants.map((variant) => ({
          name: String(variant.name || ''),
          preis: String(variant.preis ?? ''),
          beschreibung: String(variant.beschreibung || ''),
        }));
      } else {
        dienstleistung.price = String(item.preis ?? '');
      }

      return dienstleistung;
    })
    .sort((left, right) => left.reihenfolge - right.reihenfolge);
}