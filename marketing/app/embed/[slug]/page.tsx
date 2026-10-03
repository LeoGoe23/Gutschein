import type { Metadata } from 'next';
import EmbedExperience from '../EmbedExperience';

type EmbedPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = {
  title: { absolute: 'Gutschein kaufen | Gutscheinery' },
  robots: { index: false, follow: false },
};

export default async function EmbedPage({ params, searchParams }: EmbedPageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const serializedSearch = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) value.forEach((entry) => serializedSearch.append(key, entry));
    else if (value !== undefined) serializedSearch.set(key, value);
  }

  return <EmbedExperience slug={slug} search={serializedSearch.toString()} />;
}