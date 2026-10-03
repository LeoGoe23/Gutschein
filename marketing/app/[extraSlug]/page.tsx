import type { Metadata } from 'next';
import ExtraCheckoutRoute, { serializeExtraSearch } from '../extra/ExtraCheckoutRoute';
import { loadPublicShopMetadata, publicCheckoutMetadata } from '../checkout/lib/publicShopMetadata';

type RouteProps = {
  params: Promise<{ extraSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: RouteProps): Promise<Metadata> {
  const [{ extraSlug }, search] = await Promise.all([params, searchParams]);
  const shop = await loadPublicShopMetadata(extraSlug, 'extra');
  return publicCheckoutMetadata(
    `${shop.offerTitle} – Gutschein kaufen`,
    `Gutschein für ${shop.offerTitle} bei ${shop.companyName} online kaufen und nach erfolgreicher Zahlung per E-Mail erhalten.`,
    `/${encodeURIComponent(extraSlug)}`,
    search,
  );
}

export default async function RootExtraCheckoutPage({ params, searchParams }: RouteProps) {
  const [{ extraSlug }, query] = await Promise.all([params, searchParams]);
  await loadPublicShopMetadata(extraSlug, 'extra');
  return <ExtraCheckoutRoute extraSlug={extraSlug} returnPath={`/${extraSlug}`} search={serializeExtraSearch(query)} />;
}