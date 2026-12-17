import type { Metadata } from "next";
import { HomeShowcase } from "@/components/home-showcase";
import { daysAgo, getClips, getTagCount } from "@/lib/sakuga";

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { alternates: { canonical: '/' } };

// La page d'accueil ne montre que les clips tout public.
const SAFE = 'rating:s -production_materials';

const POPULAR_SERIES = [
    { name: 'One Piece', tag: 'one_piece' },
    { name: 'Jujutsu Kaisen', tag: 'jujutsu_kaisen' },
    { name: 'Naruto', tag: 'naruto' },
    { name: 'Chainsaw Man', tag: 'chainsaw_man' },
] as const;

async function getTrending() {
    const week = await getClips(`order:score date:>=${daysAgo(7)} ${SAFE}`, 1, 6, 1800);
    if (week.length >= 3) return { clips: week, period: 'week' as const };
    const month = await getClips(`order:score date:>=${daysAgo(30)} ${SAFE}`, 1, 6, 1800);
    return { clips: month, period: 'month' as const };
}

async function getPopularSeries() {
    const fetchOne = async (item: (typeof POPULAR_SERIES)[number]) => {
        const [clips, count] = await Promise.all([
            getClips(`${item.tag} order:score ${SAFE}`, 1, 1, 3600).catch(() => []),
            getTagCount(item.tag),
        ]);
        return { ...item, count, clip: clips[0] ?? null };
    };

    // Traitement par lots de 2 pour rester sous la limite de 6 connexions sortantes
    // simultanées de Cloudflare Workers lors d'un démarrage à froid.
    const first = await Promise.all(POPULAR_SERIES.slice(0, 2).map(fetchOne));
    const second = await Promise.all(POPULAR_SERIES.slice(2).map(fetchOne));
    return [...first, ...second];
}

export default async function Home() {
    const [hero, trending, series] = await Promise.all([
        getClips(`order:score ${SAFE}`, 1, 10, 3600).catch(() => []),
        getTrending().catch(() => ({ clips: [], period: 'week' as const })),
        getPopularSeries(),
    ]);

    return (
        <HomeShowcase
            hero={hero}
            trending={trending.clips}
            period={trending.period}
            series={series}
        />
    );
}
