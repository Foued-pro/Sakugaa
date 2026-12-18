import type { Metadata } from 'next';
import { CONTAINER } from '@/components/card-grid';
import { ClipGrid } from '@/components/clip-card';
import { HoverLink } from '@/components/hover-link';
import { PendingLabel } from '@/components/link-pending';
import { Pagination } from '@/components/pagination';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { daysAgo, getClipCount, getClips, PAGE_SIZE, SAFE_TAGS } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const PERIODS = { week: 7, month: 30 } as const;
type Period = keyof typeof PERIODS;
const MAX_PAGE = 100;

interface PageProps {
    searchParams: Promise<{ period?: string | string[]; page?: string | string[] }>;
}

async function parse(searchParams: PageProps['searchParams']): Promise<{ period: Period; page: number }> {
    const { period, page } = await searchParams;
    return {
        period: period === 'month' ? 'month' : 'week',
        page: Math.min(MAX_PAGE, Math.max(1, parseInt(String(page ?? '1'), 10) || 1)),
    };
}

function trendingHref(period: Period, page = 1) {
    const params = new URLSearchParams();
    if (period === 'month') params.set('period', period);
    if (page > 1) params.set('page', String(page));
    const query = params.toString();
    return query ? `/trending?${query}` : '/trending';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { period, page } = await parse(searchParams);
    return {
        title: `Top sakuga clips this ${period}${page > 1 ? `, page ${page}` : ''}`,
        description: `The best-rated anime animation clips of the ${period}, with animator credits.`,
        alternates: { canonical: trendingHref(period, page) },
        ...(page > 1 && { robots: { index: false, follow: true } }),
    };
}

async function Results({ period, page }: { period: Period; page: number }) {
    const tags = `date:>=${daysAgo(PERIODS[period])} ${SAFE_TAGS}`;
    const [clips, total] = await Promise.all([getClips(`order:score ${tags}`, page, PAGE_SIZE, 1800), getClipCount(tags)]);
    const last = total === null ? undefined : Math.max(1, Math.min(MAX_PAGE, Math.ceil(total / PAGE_SIZE)));
    return (
        <>
            <ReadyFrames clips={clips} />
            {clips.length > 0
                ? <ClipGrid clips={clips} priorityCount={VISIBLE_CARDS} />
                : <p className="py-24 text-center text-muted-foreground">No more clips for this {period}.</p>}
            <Pagination page={page} hasNext={clips.length >= PAGE_SIZE && page < (last ?? MAX_PAGE)} href={next => trendingHref(period, next)} last={last} />
        </>
    );
}

export default async function TrendingPage({ searchParams }: PageProps) {
    const { period, page } = await parse(searchParams);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Trending</h1>
                        <p className="text-base md:text-lg text-muted-foreground mt-4">The best-rated clips of the {period}.</p>
                    </div>
                    <nav aria-label="Period" className="flex gap-1 p-1 self-start sm:self-auto rounded-full border border-border bg-card">
                        {(Object.keys(PERIODS) as Period[]).map(name => (
                            <HoverLink
                                key={name}
                                href={trendingHref(name)}
                                aria-current={name === period ? 'page' : undefined}
                                className={`px-5 py-2 rounded-full text-sm font-medium transition-colors duration-200 ${name === period ? 'bg-[#2C2C38] text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                            >
                                <PendingLabel>This {name}</PendingLabel>
                            </HoverLink>
                        ))}
                    </nav>
                </div>
                <Results period={period} page={page} />
            </div>
        </main>
    );
}
