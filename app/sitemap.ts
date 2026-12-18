import type { MetadataRoute } from 'next';
import { animeHref, artistHref } from '@/lib/featured-artists';
import { getClips, getTopArtists, getTopSeries } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const BASE = 'https://sakugaa.com';
const DAY = 86_400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const [artists, series, topPage1, topPage2, recent] = await Promise.all([
        getTopArtists(1, 200).catch(() => []),
        getTopSeries(200).catch(() => []),
        getClips('order:score rating:s', 1, 100, DAY).catch(() => []),
        getClips('order:score rating:s', 2, 100, DAY).catch(() => []),
        getClips('rating:s', 1, 100, DAY).catch(() => []),
    ]);
    const clipIds = new Set([...topPage1, ...topPage2, ...recent].map(c => c.id));

    return [
        { url: BASE, changeFrequency: 'daily', priority: 1 },
        { url: `${BASE}/animations`, changeFrequency: 'daily', priority: 0.9 },
        { url: `${BASE}/trending`, changeFrequency: 'daily', priority: 0.8 },
        { url: `${BASE}/anime`, changeFrequency: 'daily', priority: 0.8 },
        { url: `${BASE}/artists`, changeFrequency: 'weekly', priority: 0.8 },
        { url: `${BASE}/updates`, changeFrequency: 'weekly', priority: 0.4 },
        { url: `${BASE}/about`, changeFrequency: 'yearly', priority: 0.3 },
        { url: `${BASE}/contact`, changeFrequency: 'yearly', priority: 0.3 },
        { url: `${BASE}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
        { url: `${BASE}/legal`, changeFrequency: 'yearly', priority: 0.2 },
        ...artists.map(a => ({ url: BASE + artistHref(a.name), changeFrequency: 'weekly' as const, priority: 0.7 })),
        ...series.map(s => ({ url: BASE + animeHref(s.name), changeFrequency: 'weekly' as const, priority: 0.7 })),
        ...[...clipIds].map(id => ({ url: `${BASE}/clips/${id}`, changeFrequency: 'monthly' as const, priority: 0.6 })),
    ];
}
