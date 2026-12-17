import type { Metadata } from "next";
import { HomeShowcase } from "@/components/home-showcase";
import { daysAgo, getClips, getTagCount, getTrendingSeries } from "@/lib/sakuga";

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { alternates: { canonical: '/' } };

// La page d'accueil ne montre que les clips tout public.
const SAFE = 'rating:s -production_materials';
/** 1 clip vedette, 2 à côté, 6 dans la grille. */
const CLIPS = 9;

async function getTrending() {
    const week = await getClips(`order:score date:>=${daysAgo(7)} ${SAFE}`, 1, CLIPS, 1800);
    if (week.length >= CLIPS) return { clips: week, period: 'week' as const };
    const month = await getClips(`order:score date:>=${daysAgo(30)} ${SAFE}`, 1, CLIPS, 1800);
    return { clips: month, period: 'month' as const };
}

async function getSeries() {
    const series = await getTrendingSeries(`date:>=${daysAgo(30)} ${SAFE}`, 4);
    return Promise.all(series.map(async item => ({ ...item, count: await getTagCount(item.tag) })));
}

export default async function Home() {
    const [trending, series] = await Promise.all([
        getTrending().catch(() => ({ clips: [], period: 'week' as const })),
        getSeries().catch(() => []),
    ]);
    return <HomeShowcase clips={trending.clips} period={trending.period} series={series} />;
}
