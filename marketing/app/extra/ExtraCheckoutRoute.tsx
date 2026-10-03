import ExtraCheckoutExperience from './ExtraCheckoutExperience';
import { loadPublicShopMetadata } from '../checkout/lib/publicShopMetadata';
import { notFound } from 'next/navigation';

export function serializeExtraSearch(query: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) value.forEach((entry) => params.append(key, entry));
    else if (value !== undefined) params.set(key, value);
  }
  return params.toString();
}

export default async function ExtraCheckoutRoute({ extraSlug, returnPath, search }: { extraSlug: string; returnPath: string; search: string }) {
  const { extraData } = await loadPublicShopMetadata(extraSlug, 'extra');
  if (!extraData) notFound();
  return <ExtraCheckoutExperience key={extraSlug} extraSlug={extraSlug} returnPath={returnPath} search={search} initialData={extraData} />;
}