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
    const button = 'flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold transition-colors';

    return (
        <main className="min-h-screen bg-white">
            <div className="max-w-[1500px] mx-auto px-6 md:px-12 pt-28 md:pt-32 pb-20">
                <h1 className="text-5xl md:text-7xl font-bold tracking-tighter leading-[0.95] text-[#1a1a1a]">Animators</h1>
                <p className="text-lg text-gray-500 mt-5 mb-12 max-w-xl">The people behind the cuts, ranked by number of clips in the archive.</p>

                {artists.length === 0 ? (
                    <p className="text-gray-500">No animators on this page. <Link href="/artists" className="underline">Back to the first page</Link></p>
                ) : (
                    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10">
                        {artists.map(({ name, count }) => (
                            <li key={name} className="border-b border-gray-100">
                                <Link href={artistHref(name)} prefetch={false} className="group flex items-center justify-between gap-4 py-4">
                                    <span className="font-semibold text-lg text-[#1a1a1a] truncate group-hover:text-[#6d28d9] transition-colors">{prettyTag(name)}</span>
                                    <span className="text-sm text-gray-500 shrink-0">{count.toLocaleString('en-US')} clips</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}

                <nav aria-label="Pagination" className="grid grid-cols-3 items-center mt-12">
                    <div>
                        {page > 1 && (
                            <Link href={pageHref(page - 1)} prefetch={false} className={`${button} w-fit border border-gray-200 hover:border-[#1a1a1a]`}>
                                <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Previous
                            </Link>
                        )}
                    </div>
                    <span className="text-center text-gray-500">Page {page}</span>
                    <div className="flex justify-end">
                        {artists.length >= PER_PAGE - 1 && (
                            <Link href={pageHref(page + 1)} prefetch={false} className={`${button} bg-[#1a1a1a] text-white hover:bg-black`}>
                                Next <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </Link>
                        )}
                    </div>
                </nav>
            </div>
        </main>
    );
}
