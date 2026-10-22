import type { Metadata } from 'next';
import Script from 'next/script';
import CheckoutExperience from './CheckoutExperience';
import { loadPublicShopMetadata, publicCheckoutMetadata } from '../lib/publicShopMetadata';

type CheckoutRouteProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: CheckoutRouteProps): Promise<Metadata> {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const shop = await loadPublicShopMetadata(slug, 'shop');
  return publicCheckoutMetadata(
    `Gutschein für ${shop.companyName} kaufen`,
    `Gutscheine für ${shop.companyName} online kaufen und nach erfolgreicher Zahlung als PDF per E-Mail erhalten.`,
    `/checkout/${encodeURIComponent(slug)}`,
    search,
    shop.isDemo,
  );
}

export default async function CheckoutRoute({ params, searchParams }: CheckoutRouteProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const shop = await loadPublicShopMetadata(slug, 'shop');
  const serializedSearch = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) value.forEach((entry) => serializedSearch.append(key, entry));
    else if (value !== undefined) serializedSearch.set(key, value);
  }

  return (
    <>
      {!shop.isDemo && <Script src="https://js.stripe.com/v3/" strategy="afterInteractive" />}
      <CheckoutExperience slug={slug} search={serializedSearch.toString()} />
    </>
  );
}