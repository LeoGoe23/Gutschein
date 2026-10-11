import type { MetadataRoute } from 'next';

const BASE_URL = 'https://gutscheinery.de';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: BASE_URL, changeFrequency: 'weekly', priority: 1 },
    { url: `${BASE_URL}/blog`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/blog/mehr-umsatz-mit-gutscheinen`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE_URL}/gutscheine-erklaert`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE_URL}/kontakt`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE_URL}/app-info`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE_URL}/agb`, changeFrequency: 'yearly', priority: 0.1 },
    { url: `${BASE_URL}/datenschutz`, changeFrequency: 'yearly', priority: 0.1 },
    { url: `${BASE_URL}/impressum`, changeFrequency: 'yearly', priority: 0.1 },
  ];
}