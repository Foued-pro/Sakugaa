import type { Metadata } from "next";
import { HeroSection } from "@/components/hero-section";
import { TrendingSection } from "@/components/trending-section";
import { FeaturedAnimators } from "@/components/featured-animators";
import { FEATURED_ARTISTS } from "@/lib/featured-artists";
import { daysAgo, getClips, getTagCount } from "@/lib/sakuga";

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { alternates: { canonical: '/' } };

// La page d'accueil ne montre que les clips tout public.
const SAFE = 'rating:s -production_materials';

async function getTrending() {
    const week = await getClips(`order:score date:>=${daysAgo(7)} ${SAFE}`, 1, 6, 1800);
    if (week.length >= 3) return { clips: week, period: 'week' as const };
    const month = await getClips(`order:score date:>=${daysAgo(30)} ${SAFE}`, 1, 6, 1800);
    return { clips: month, period: 'month' as const };
}

async function getAnimators() {
    return Promise.all(FEATURED_ARTISTS.map(async (artist) => {
        const [clips, count] = await Promise.all([
            getClips(`${artist.tag} order:score ${SAFE}`, 1, 1, 3600).catch(() => []),
            getTagCount(artist.tag),
        ]);
        return { ...artist, count, clip: clips[0] ?? null };
    }));
}

export default async function Home() {
    const [hero, trending, animators] = await Promise.all([
        getClips(`order:score ${SAFE}`, 1, 10, 3600).catch(() => []),
        getTrending().catch(() => ({ clips: [], period: 'week' as const })),
        getAnimators(),
    ]);

    return (
        <main>
            <HeroSection clips={hero} />
            <TrendingSection clips={trending.clips} period={trending.period} />
            <FeaturedAnimators animators={animators} />
        </main>
    );
}
