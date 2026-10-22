import 'server-only';
import type { Metadata } from 'next';
import { cache } from 'react';
import { getApps, initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore, limit, query, where } from 'firebase/firestore/lite';
import { notFound } from 'next/navigation';
import { unstable_cache } from 'next/cache';
import type { ExtraCheckoutData } from '../../extra/ExtraCheckoutExperience';

type SearchParams = Record<string, string | string[] | undefined>;

const loadCachedPublicShopMetadata = unstable_cache(async (slug: string, kind: 'shop' | 'extra') => {
  const app = getApps().find((candidate) => candidate.name === 'public-shop-metadata') || initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  }, 'public-shop-metadata');
  const field = kind === 'extra' ? 'Checkout.ExtraOffer.slug' : 'slug';
  const snapshot = await getDocs(query(collection(getFirestore(app), 'users'), where(field, '==', slug), limit(1)));
  const shop = snapshot.docs[0]?.data();
  if (!shop || (kind === 'extra' && !shop.Checkout?.ExtraOffer?.enabled)) return null;
  const companyName = String(shop.Checkout?.Unternehmensname || shop.Unternehmensdaten?.Unternehmensname || 'Gutscheinery');
  const offer = shop.Checkout?.ExtraOffer;
  const extraData: ExtraCheckoutData | null = kind === 'extra' ? {
    userId: snapshot.docs[0].id,
    unternehmensname: companyName,
    slug: String(shop.slug || ''),
    website: String(shop.Unternehmensdaten?.Website || ''),
    bildURL: String(shop.Checkout?.BildURL || ''),
    gutscheinURL: String(shop.Checkout?.GutscheinDesignURL || ''),
    StripeAccountId: String(shop.Checkout?.StripeAccountId || ''),
    Provision: Number(shop.Provision) || 0,
    extraOffer: {
      enabled: Boolean(offer?.enabled),
      slug: String(offer?.slug || ''),
      pageTitle: String(offer?.pageTitle || ''),
      introText: String(offer?.introText || ''),
      longDescription: String(offer?.longDescription || ''),
      imageURL: String(offer?.imageURL || ''),
      imageURL2: String(offer?.imageURL2 || ''),
      imageURL3: String(offer?.imageURL3 || ''),
      externalLink: String(offer?.externalLink || ''),
      externalLinkLabel: String(offer?.externalLinkLabel || ''),
      voucherType: offer?.voucherType === 'dienstleistung' ? 'dienstleistung' : 'wert',
      voucherTitle: String(offer?.voucherTitle || ''),
      voucherDescription: String(offer?.voucherDescription || ''),
      voucherAmount: Number(offer?.voucherAmount) || 0,
    },
  } : null;
  return {
    companyName,
    isDemo: shop.isDemo === true,
    offerTitle: String(offer?.pageTitle || offer?.voucherTitle || companyName),
    extraData,
  };
}, ['public-shop-metadata', process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || ''], { revalidate: 30 });

export const loadPublicShopMetadata = cache(async (slug: string, kind: 'shop' | 'extra') => {
  const shop = await loadCachedPublicShopMetadata(slug, kind);
  if (!shop) notFound();
  return shop;
});

export function publicCheckoutMetadata(title: string, description: string, canonical: string, search: SearchParams, isDemo = false): Metadata {
  const paymentResult = ['success', 'payment_intent', 'payment_intent_client_secret', 'redirect_status'].some((key) => search[key] !== undefined);
  return {
    title,
    description,
    alternates: { canonical },
    ...((paymentResult || isDemo) && { robots: { index: false, follow: true } }),
    openGraph: {
      type: 'website',
      locale: 'de_DE',
      siteName: 'Gutscheinery',
      title,
      description,
      url: canonical,
      images: [{ url: '/logo.png', alt: 'Gutscheinery' }],
    },
    twitter: { card: 'summary', title, description, images: ['/logo.png'] },
  };
}