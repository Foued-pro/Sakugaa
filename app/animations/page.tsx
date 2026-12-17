import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ClipGrid, ClipGridSkeleton } from '@/components/clip-card';
import { TagSearch } from '@/components/tag-search';
import { daysAgo, getClips, PAGE_SIZE, prettyTag, SAFE_TAGS } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const POPULAR_TAGS = ['yutaka_nakamura', 'production_materials', 'jujutsu_kaisen', 'impact_frames', 'debris'];

interface PageProps {
    searchParams: Promise<{ search?: string | string[]; page?: string | string[]; sort?: string | string[] }>;
}

/** Classement des mieux notés, ouvert depuis l'accueil. */
const RANKINGS = { week: 7, month: 30 } as const;
type Ranking = keyof typeof RANKINGS;

async function parse(searchParams: PageProps['searchParams']) {
    const { search, page, sort } = await searchParams;
    const tags = [...new Set(String(search ?? '').split(/[\s,]+/).filter(Boolean))].slice(0, 6);
    const pageNumber = Math.min(5000, Math.max(1, parseInt(String(page ?? '1'), 10) || 1));
    const ranking: Ranking | undefined = sort === 'week' || sort === 'month' ? sort : undefined;
    return { tags, page: pageNumber, ranking };
}

function listHref(tags: string[], page = 1, ranking?: Ranking) {
    const params = new URLSearchParams();
    if (tags.length) params.set('search', tags.join(' '));
    if (ranking) params.set('sort', ranking);
    if (page > 1) params.set('page', String(page));
    const query = params.toString();
    return query ? `/animations?${query}` : '/animations';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { tags, page, ranking } = await parse(searchParams);
    const subject = tags.map(prettyTag).join(', ');
    const suffix = page > 1 ? ` — Page ${page}` : '';
    const canonicalTags = [...tags].sort();
    return {
        title: (ranking ? `Top sakuga clips this ${ranking}` : subject ? `${subject} sakuga clips` : 'Browse all sakuga clips') + suffix,
        description: subject
            ? `Watch the best ${subject} sakuga: animation cuts from Sakugabooru, with animator credits.`
            : 'Browse thousands of anime sakuga clips by animator, series or technique.',
        alternates: { canonical: listHref(canonicalTags, page, ranking) },
        ...(tags.length > 1 || page > 1 || ranking ? { robots: { index: false, follow: true } } : {}),
    };
}

async function Results({ tags, page, ranking }: { tags: string[]; page: number; ranking: Ranking | undefined }) {
    const filter = ranking ? [...tags, 'order:score', `date:>=${daysAgo(RANKINGS[ranking])}`, SAFE_TAGS] : tags;
    const clips = await getClips(filter.join(' '), page);

    if (clips.length === 0) {
        return (
            <div className="text-center py-24">
                <h2 className="text-2xl font-bold text-foreground mb-2">No clips found</h2>
                <p className="text-muted-foreground mb-8">
                    {page > 1 ? 'You have reached the end of this list.' : 'Try removing a tag, or pick a suggestion while typing.'}
                </p>
                <Link href={page > 1 ? listHref(tags, 1, ranking) : '/animations'} className="btn-smooth inline-flex px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30">
                    {page > 1 ? 'Back to first page' : 'Browse all clips'}
                </Link>
            </div>
        );
    }

    const pageBtn = 'group btn-smooth inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-medium border border-border bg-surface-muted text-foreground hover:border-white/30 hover:bg-white/[0.06]';
    return (
        <>
            <ClipGrid clips={clips} priorityCount={3} featured />
            {(page > 1 || clips.length >= PAGE_SIZE) && (
                <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-2">
                    {page > 1 && (
                        <Link href={listHref(tags, page - 1, ranking)} rel="prev" prefetch={false} className={pageBtn}>
                            <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden="true" />
                            Previous
                        </Link>
                    )}
                    <span className="px-3 text-xs font-medium text-muted-foreground">Page {page}</span>
                    {clips.length >= PAGE_SIZE && (
                        <Link href={listHref(tags, page + 1, ranking)} rel="next" prefetch={false} className={pageBtn}>
                            Next
                            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                        </Link>
                    )}
                </nav>
            )}
        </>
    );
}

export default async function AnimationsPage({ searchParams }: PageProps) {
    const { tags, page, ranking } = await parse(searchParams);
    const subject = tags.map(prettyTag).join(', ');

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-12">
                <div className="max-w-[1480px] mx-auto px-5 md:px-10">
                    <div className="flex flex-col lg:flex-row items-start lg:items-end justify-between gap-6 mb-8">
                        <div>
                            <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">
                                {ranking ? `${subject || 'Top clips'} this ${ranking}` : subject || 'Explore clips'}
                            </h1>
                        </div>
                        <TagSearch tags={tags} />
                    </div>

                    <div className="flex flex-wrap gap-2.5 items-center mt-1">
                        <span className="text-xs font-medium text-muted-foreground mr-1">Popular:</span>
                        {POPULAR_TAGS.map(tag => {
                            const active = tags.includes(tag);
                            return (
                                <Link
                                    key={tag}
                                    href={listHref(active ? tags.filter(t => t !== tag) : [...tags, tag])}
                                    prefetch={false}
                                    className={`btn-smooth text-xs px-3.5 py-1.5 rounded-full font-medium border ${
                                        active
                                            ? 'bg-[#2A2A35] text-foreground border-white/25'
                                            : 'bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground'
                                    }`}
                                >
                                    {prettyTag(tag)}
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className="px-5 md:px-10 pb-16 max-w-[1480px] mx-auto min-h-[60vh]">
                <Suspense key={listHref(tags, page, ranking)} fallback={<ClipGridSkeleton />}>
                    <Results tags={tags} page={page} ranking={ranking} />
                </Suspense>
            </div>
        </main>
    );
}
