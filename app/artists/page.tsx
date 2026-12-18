import type { Metadata } from 'next';
import Link from 'next/link';
import artistClips from '@/data/artist-clips.json';
import allArtists from '@/public/artists.json';
import { ArtistSearch } from '@/components/artist-search';
import { CARD_GRID, CONTAINER } from '@/components/card-grid';
import { MediaCard } from '@/components/media-card';
import { Pagination } from '@/components/pagination';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { artistHref } from '@/lib/featured-artists';
import { frameUrl, imageUrl, videoUrl } from '@/lib/proxy';
import { prettyTag } from '@/lib/pretty-tag';

const PER_PAGE = 18;
// Liste triée par nombre de clips, rafraîchie à chaque déploiement.
const ARTISTS = allArtists as [name: string, count: number][];
const LAST_PAGE = Math.max(1, Math.ceil(ARTISTS.length / PER_PAGE));

/** Meilleur clip de l'animateur, généré par scripts/fetch-artist-clips.ts. */
function bestClip(name: string) {
    const md5 = (artistClips as Record<string, string>)[name];
    if (!md5) return null;
    const file = `https://www.sakugabooru.com/data/${md5}.mp4`;
    return { videoSrc: videoUrl(file), frame: frameUrl(file), poster: imageUrl(`https://www.sakugabooru.com/data/preview/${md5}.jpg`) };
}

interface PageProps {
    searchParams: Promise<{ page?: string | string[] }>;
}

const parsePage = async (searchParams: PageProps['searchParams']) =>
    Math.min(LAST_PAGE, Math.max(1, parseInt(String((await searchParams).page ?? '1'), 10) || 1));

const pageHref = (page: number) => page > 1 ? `/artists?page=${page}` : '/artists';

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const page = await parsePage(searchParams);
    return {
        title: page > 1 ? `Animators, page ${page}` : 'Anime animators and their best sakuga',
        description: 'Browse anime animators by number of sakuga clips, and watch their best animation cuts.',
        alternates: { canonical: pageHref(page) },
    };
}

export default async function ArtistsPage({ searchParams }: PageProps) {
    const page = await parsePage(searchParams);
    const artists = ARTISTS.slice((page - 1) * PER_PAGE, page * PER_PAGE)
        .map(([name, count]) => ({ name, count, clip: bestClip(name) }));
    const hasNext = ARTISTS.length > page * PER_PAGE;

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] text-foreground">Animators</h1>
                        <p className="text-base md:text-lg text-muted-foreground mt-4 max-w-xl">The people behind the cuts, each with their top-rated clip.</p>
                    </div>
                    <ArtistSearch />
                </div>

                <ReadyFrames clips={artists.map(({ clip }) => clip)} />
                {artists.length === 0 ? (
                    <p className="text-muted-foreground">No animators on this page. <Link href="/artists" className="underline text-foreground">Back to the first page</Link></p>
                ) : (
                    <div className={CARD_GRID}>
                        {artists.map(({ name, count, clip }, i) => (
                            <MediaCard
                                key={name}
                                href={artistHref(name)}
                                clip={clip}
                                alt={`Best clip by ${prettyTag(name)}`}
                                title={prettyTag(name)}
                                subtitle={`${count.toLocaleString('en-US')} clips`}
                                priority={i < VISIBLE_CARDS}
                            />
                        ))}
                    </div>
                )}

                <Pagination page={page} hasNext={hasNext} href={pageHref} last={LAST_PAGE} />
            </div>
        </main>
    );
}
