import type { Metadata } from "next";
import { cache } from "react";
import { HomeShowcase } from "@/components/home-showcase";
import { daysAgo, getClips, getTagCount, getTrendingSeries, SAFE_TAGS } from "@/lib/sakuga";

export const dynamic = 'force-dynamic';


/** 1 clip vedette, 2 à côté, 6 dans la grille. */
const CLIPS = 9;

const getTrending = cache(async () => {
    const week = await getClips(`order:score date:>=${daysAgo(7)} ${SAFE_TAGS}`, 1, CLIPS, 1800);
    if (week.length >= CLIPS) return { clips: week, period: 'week' as const };
    const month = await getClips(`order:score date:>=${daysAgo(30)} ${SAFE_TAGS}`, 1, CLIPS, 1800);
    return { clips: month, period: 'month' as const };
});

/** L'aperçu du lien montre le clip vedette. */
export async function generateMetadata(): Promise<Metadata> {
    const image = (await getTrending().catch(() => null))?.clips[0]?.frame;
    const title = 'Sakugaa: discover the finest animation moments';
    const description = 'Explore thousands of curated anime sakuga clips and celebrate the art of animation.';
    const images = image ? { images: [{ url: image }] } : {};
    return {
        alternates: { canonical: '/' },
        openGraph: { title, description, url: '/', siteName: 'Sakugaa', type: 'website', locale: 'en_US', ...images },
        twitter: { card: 'summary_large_image', title, description, ...images },
    };
}

async function getSeries() {
    const series = await getTrendingSeries(`date:>=${daysAgo(30)} ${SAFE_TAGS}`, 3);
    return Promise.all(series.map(async item => ({ ...item, count: await getTagCount(item.tag) })));
}

export default async function Home() {
    const [trending, series] = await Promise.all([
        getTrending().catch(() => ({ clips: [], period: 'week' as const })),
        getSeries().catch(() => []),
    ]);
    return <HomeShowcase clips={trending.clips} period={trending.period} series={series} />;
}
