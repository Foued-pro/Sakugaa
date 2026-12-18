import type { Metadata } from 'next';
import Link from 'next/link';
import animeClips from '@/data/anime-clips.json';
import allAnime from '@/public/anime.json';
import { ArtistSearch } from '@/components/artist-search';
import { CARD_GRID, CONTAINER } from '@/components/card-grid';
import { MediaCard } from '@/components/media-card';
import { Pagination } from '@/components/pagination';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { animeHref, animeName } from '@/lib/featured-artists';
import { frameUrl, imageUrl, videoUrl } from '@/lib/proxy';
import { HIDDEN_SERIES } from '@/lib/sakuga';

const PER_PAGE = 18;
// Liste triée par nombre de clips, rafraîchie à chaque déploiement.
const ANIME = (allAnime as [name: string, count: number][]).filter(([name]) => !HIDDEN_SERIES.has(name));
const LAST_PAGE = Math.max(1, Math.ceil(ANIME.length / PER_PAGE));

/** Meilleur clip de l'anime, généré par scripts/fetch-anime-clips.ts. */
function bestClip(name: string) {
    const md5 = (animeClips as Record<string, string>)[name];
    if (!md5) return null;
    const file = `https://www.sakugabooru.com/data/${md5}.mp4`;
    return { videoSrc: videoUrl(file), frame: frameUrl(file), poster: imageUrl(`https://www.sakugabooru.com/data/preview/${md5}.jpg`) };
}

interface PageProps {
    searchParams: Promise<{ page?: string | string[] }>;
}

const parsePage = async (searchParams: PageProps['searchParams']) =>
    Math.min(LAST_PAGE, Math.max(1, parseInt(String((await searchParams).page ?? '1'), 10) || 1));

const pageHref = (page: number) => page > 1 ? `/anime?page=${page}` : '/anime';

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const page = await parsePage(searchParams);
    return {
        title: page > 1 ? `Anime, page ${page}` : 'All anime with sakuga clips',
        description: 'Browse every anime with sakuga clips on Sakugabooru, from the most to the least clips, and watch their best animation cuts.',
        alternates: { canonical: pageHref(page) },
    };
}

export default async function AnimePage({ searchParams }: PageProps) {
    const page = await parsePage(searchParams);
    const anime = ANIME.slice((page - 1) * PER_PAGE, page * PER_PAGE)
        .map(([name, count]) => ({ name, count, clip: bestClip(name) }));

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] text-foreground">Anime</h1>
                        <p className="text-base md:text-lg text-muted-foreground mt-4 max-w-xl">Every anime with clips on Sakugabooru, the most animated first.</p>
                    </div>
                    <ArtistSearch kind="anime" />
                </div>

                <ReadyFrames clips={anime.map(({ clip }) => clip)} />
                {anime.length === 0 ? (
                    <p className="text-muted-foreground">No anime on this page. <Link href="/anime" className="underline text-foreground">Back to the first page</Link></p>
                ) : (
                    <div className={CARD_GRID}>
                        {anime.map(({ name, count, clip }, i) => (
                            <MediaCard
                                key={name}
                                href={animeHref(name)}
                                clip={clip}
                                alt={`Best clip from ${animeName(name)}`}
                                title={animeName(name)}
                                subtitle={`${count.toLocaleString('en-US')} clips`}
                                priority={i < VISIBLE_CARDS}
                            />
                        ))}
                    </div>
                )}

                <Pagination page={page} hasNext={page < LAST_PAGE} href={pageHref} last={LAST_PAGE} />
            </div>
        </main>
    );
}
