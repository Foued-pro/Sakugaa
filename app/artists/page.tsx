import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import artistClips from '@/data/artist-clips.json';
import allArtists from '@/public/artists.json';
import { ArtistSearch } from '@/components/artist-search';
import { CARD_GRID, cardLayout } from '@/components/card-grid';
import { MediaCard } from '@/components/media-card';
import { artistHref } from '@/lib/featured-artists';
import { frameUrl, imageUrl, videoUrl } from '@/lib/proxy';
import { prettyTag } from '@/lib/pretty-tag';

const PER_PAGE = 18;
// Liste triée par nombre de clips, rafraîchie à chaque déploiement.
const ARTISTS = allArtists as [name: string, count: number][];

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
    Math.min(500, Math.max(1, parseInt(String((await searchParams).page ?? '1'), 10) || 1));

const pageHref = (page: number) => page > 1 ? `/artists?page=${page}` : '/artists';

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const page = await parsePage(searchParams);
    return {
        title: page > 1 ? `Animators — Page ${page}` : 'Anime animators and their best sakuga',
        description: 'Browse anime animators by number of sakuga clips, and watch their best animation cuts.',
        alternates: { canonical: pageHref(page) },
    };
}

export default async function ArtistsPage({ searchParams }: PageProps) {
    const page = await parsePage(searchParams);
    const artists = ARTISTS.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    const hasNext = ARTISTS.length > page * PER_PAGE;
    const pageBtn = 'group btn-smooth inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-medium border border-border bg-surface-muted text-foreground hover:border-white/30 hover:bg-white/[0.06]';

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="max-w-[1480px] mx-auto px-5 md:px-10 pt-32 pb-20">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] text-foreground">Animators</h1>
                        <p className="text-base md:text-lg text-muted-foreground mt-4 max-w-xl">The people behind the cuts, each with their top-rated clip.</p>
                    </div>
                    <ArtistSearch />
                </div>

                {artists.length === 0 ? (
                    <p className="text-muted-foreground">No animators on this page. <Link href="/artists" className="underline text-foreground">Back to the first page</Link></p>
                ) : (
                    <div className={CARD_GRID}>
                        {artists.map(([name, count], i) => (
                            <MediaCard
                                key={name}
                                href={artistHref(name)}
                                clip={bestClip(name)}
                                alt={`Best clip by ${prettyTag(name)}`}
                                title={prettyTag(name)}
                                subtitle={`${count.toLocaleString('en-US')} clips`}
                                priority={i < 3}
                                {...cardLayout(i)}
                            />
                        ))}
                    </div>
                )}

                {(page > 1 || hasNext) && (
                    <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-2">
                        {page > 1 && (
                            <Link href={pageHref(page - 1)} prefetch={false} className={pageBtn}>
                                <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden="true" /> Previous
                            </Link>
                        )}
                        <span className="px-3 text-xs font-medium text-muted-foreground">Page {page}</span>
                        {hasNext && (
                            <Link href={pageHref(page + 1)} prefetch={false} className={pageBtn}>
                                Next <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                            </Link>
                        )}
                    </nav>
                )}
            </div>
        </main>
    );
}
