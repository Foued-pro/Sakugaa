import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { ClipGrid, ClipGridSkeleton } from '@/components/clip-card';
import { TagSearch } from '@/components/tag-search';
import { getClips, PAGE_SIZE, prettyTag } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const POPULAR_TAGS = ['yutaka_nakamura', 'production_materials', 'jujutsu_kaisen', 'impact_frames', 'debris'];

interface PageProps {
    searchParams: Promise<{ search?: string | string[]; page?: string | string[] }>;
}

async function parse(searchParams: PageProps['searchParams']) {
    const { search, page } = await searchParams;
    const tags = [...new Set(String(search ?? '').split(/[\s,]+/).filter(Boolean))].slice(0, 6);
    const pageNumber = Math.min(5000, Math.max(1, parseInt(String(page ?? '1'), 10) || 1));
    return { tags, page: pageNumber };
}

function listHref(tags: string[], page = 1) {
    const params = new URLSearchParams();
    if (tags.length) params.set('search', tags.join(' '));
    if (page > 1) params.set('page', String(page));
    const query = params.toString();
    return query ? `/animations?${query}` : '/animations';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { tags, page } = await parse(searchParams);
    const subject = tags.map(prettyTag).join(', ');
    const suffix = page > 1 ? ` — Page ${page}` : '';
    return {
        title: (subject ? `${subject} sakuga clips` : 'Browse all sakuga clips') + suffix,
        description: subject
            ? `Watch the best ${subject} sakuga: animation cuts from the Sakugabooru archive, with animator credits.`
            : 'Browse thousands of anime sakuga clips by animator, series or technique.',
        alternates: { canonical: listHref(tags, page) },
    };
}

async function Results({ tags, page }: { tags: string[]; page: number }) {
    const clips = await getClips(tags.join(' '), page);

    if (clips.length === 0) {
        return (
            <div className="text-center py-24">
                <h2 className="text-2xl font-bold text-[#1a1a1a] mb-2">No clips found</h2>
                <p className="text-gray-500 mb-8">
                    {page > 1 ? 'You have reached the end of this list.' : 'Try removing a tag, or pick a suggestion while typing.'}
                </p>
                <Link href={page > 1 ? listHref(tags) : '/animations'} className="inline-flex px-7 py-3.5 rounded-full bg-[#1a1a1a] text-white text-sm font-medium hover:bg-black transition-colors">
                    {page > 1 ? 'Back to first page' : 'Browse all clips'}
                </Link>
            </div>
        );
    }

    const button = 'flex items-center gap-3 px-5 md:px-8 py-3.5 rounded-full font-bold text-sm md:text-base transition-colors';
    return (
        <>
            <ClipGrid clips={clips} priorityCount={3} />
            <nav aria-label="Pagination" className="grid grid-cols-3 items-center mt-16 pt-10 border-t border-gray-100">
                <div>
                    {page > 1 && (
                        <Link href={listHref(tags, page - 1)} rel="prev" prefetch={false} className={`${button} w-fit border border-gray-200 hover:border-[#1a1a1a]`}>
                            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                            Previous
                        </Link>
                    )}
                </div>
                <span className="text-center text-gray-500 text-base">Page {page}</span>
                <div className="flex justify-end">
                    {clips.length >= PAGE_SIZE && (
                        <Link href={listHref(tags, page + 1)} rel="next" prefetch={false} className={`${button} bg-[#1a1a1a] text-white hover:bg-black`}>
                            Next
                            <ArrowRight className="w-5 h-5" aria-hidden="true" />
                        </Link>
                    )}
                </div>
            </nav>
        </>
    );
}

export default async function AnimationsPage({ searchParams }: PageProps) {
    const { tags, page } = await parse(searchParams);

    return (
        <main className="min-h-screen bg-white text-[#1a1a1a]">
            <div className="pt-28 md:pt-32 pb-12 px-6 md:px-12 border-b border-gray-100">
                <div className="max-w-[1500px] mx-auto">
                    <div className="flex flex-col lg:flex-row items-start lg:items-end justify-between gap-8 mb-8">
                        <div>
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gray-100 text-xs font-bold uppercase tracking-widest text-gray-500 mb-4">
                                <Sparkles className="w-3 h-3 text-[#8b5cf6]" aria-hidden="true" />
                                Sakuga Archive
                            </div>
                            <h1 className="text-5xl md:text-7xl font-bold tracking-tighter leading-[0.95]">
                                {tags.length > 0 ? tags.map(prettyTag).join(', ') : <>Explore <br /><span className="text-gray-400">Collection.</span></>}
                            </h1>
                        </div>
                        <TagSearch tags={tags} />
                    </div>

                    <div className="flex flex-wrap gap-2 md:gap-3 items-center">
                        <span className="text-sm font-bold text-gray-500 mr-2">Popular:</span>
                        {POPULAR_TAGS.map(tag => {
                            const active = tags.includes(tag);
                            return (
                                <Link
                                    key={tag}
                                    href={listHref(active ? tags.filter(t => t !== tag) : [...tags, tag])}
                                    prefetch={false}
                                    className={`text-sm px-4 md:px-5 py-2 rounded-full transition-colors font-medium border ${
                                        active
                                            ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                                            : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400 hover:text-[#1a1a1a]'
                                    }`}
                                >
                                    {prettyTag(tag)}
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className="px-6 md:px-12 py-12 max-w-[1500px] mx-auto min-h-[60vh]">
                <Suspense key={listHref(tags, page)} fallback={<ClipGridSkeleton />}>
                    <Results tags={tags} page={page} />
                </Suspense>
            </div>
        </main>
    );
}
