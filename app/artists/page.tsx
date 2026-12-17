import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { artistHref } from '@/lib/featured-artists';
import { getTopArtists, prettyTag } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const PER_PAGE = 60;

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
        description: 'Browse anime animators by number of archived sakuga clips, and watch their best animation cuts.',
        alternates: { canonical: pageHref(page) },
    };
}

export default async function ArtistsPage({ searchParams }: PageProps) {
    const page = await parsePage(searchParams);
    const artists = await getTopArtists(page, PER_PAGE);
    const pageBtn = 'group btn-smooth inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-medium border border-border bg-surface-muted text-foreground hover:border-white/30 hover:bg-white/[0.06]';

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="max-w-[1480px] mx-auto px-5 md:px-10 pt-32 pb-20">
                <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] text-foreground">Animators</h1>
                <p className="text-base md:text-lg text-muted-foreground mt-4 mb-10 max-w-xl">The people behind the cuts, ranked by number of clips in the archive.</p>

                {artists.length === 0 ? (
                    <p className="text-muted-foreground">No animators on this page. <Link href="/artists" className="underline text-foreground">Back to the first page</Link></p>
                ) : (
                    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10">
                        {artists.map(({ name, count }) => (
                            <li key={name} className="border-b border-border">
                                <Link href={artistHref(name)} prefetch={false} className="group flex items-center justify-between gap-4 py-4">
                                    <span className="font-semibold text-base md:text-lg text-foreground truncate group-hover:text-white group-hover:translate-x-1 transition-[transform,color] duration-200">{prettyTag(name)}</span>
                                    <span className="text-sm text-muted-foreground shrink-0">{count.toLocaleString('en-US')} clips</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}

                {(page > 1 || artists.length >= PER_PAGE - 1) && (
                    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-2">
                        {page > 1 && (
                            <Link href={pageHref(page - 1)} prefetch={false} className={pageBtn}>
                                <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden="true" /> Previous
                            </Link>
                        )}
                        <span className="px-3 text-xs font-medium text-muted-foreground">Page {page}</span>
                        {artists.length >= PER_PAGE - 1 && (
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
