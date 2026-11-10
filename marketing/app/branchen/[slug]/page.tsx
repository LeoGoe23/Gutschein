import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findIndustry, industryPages } from '../content';
import IndustryLandingPage from '../IndustryLandingPage';

export function generateStaticParams() {
  return industryPages.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const industry = findIndustry(slug);
  if (!industry) notFound();
  const path = `/branchen/${industry.slug}`;
  return {
    title: industry.title,
    description: industry.description,
    alternates: { canonical: path },
    openGraph: {
      title: industry.title,
      description: industry.description,
      url: path,
      images: [{ url: '/logo.png', alt: 'GutscheinFabrik' }],
    },
    twitter: { card: 'summary', title: industry.title, description: industry.description, images: ['/logo.png'] },
  };
}

export default async function IndustryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const industry = findIndustry(slug);
  if (!industry) notFound();
  return <IndustryLandingPage industry={industry} />;
}
