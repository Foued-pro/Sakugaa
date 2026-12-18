import type { Metadata } from 'next';
import Link from 'next/link';
import { ArtistSearch } from '@/components/artist-search';
import { CARD_GRID, CONTAINER } from '@/components/card-grid';
import { HoverLink } from '@/components/hover-link';
import { PendingLabel } from '@/components/link-pending';
import { MediaCard } from '@/components/media-card';
import { Pagination } from '@/components/pagination';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { animeHref, animeName, artistHref } from '@/lib/featured-artists';
import { getPopular, HIDDEN_SERIES, PERIODS, type Period } from '@/lib/sakuga';
import { prettyTag } from '@/lib/pretty-tag';

const PER_PAGE = 18;
const MAX_PAGE = 50;

type Kind = 'anime' | 'artist';

const KINDS = {
    anime: { path: '/anime', title: 'Anime', what: 'anime', href: animeHref, name: animeName },
    artist: { path: '/artists', title: 'Animators', what: 'animators', href: artistHref, name: prettyTag },
};

type Params = Promise<{ period?: string | string[]; page?: string | string[] }>;

/** Classement affiché d'abord. En une semaine, trop d'animateurs n'ont qu'un clip, souvent le même. */
const DEFAULT_PERIOD: Record<Kind, Period> = { anime: 'week', artist: 'month' };

export async function parsePopular(kind: Kind, searchParams: Params): Promise<{ period: Period; page: number }> {
    const { period, page } = await searchParams;
    return {
        period: period === 'month' || period === 'week' ? period : DEFAULT_PERIOD[kind],
        page: Math.min(MAX_PAGE, Math.max(1, parseInt(String(page ?? '1'), 10) || 1)),
    };
}

function popularHref(kind: Kind, period: Period, page = 1) {
    const params = new URLSearchParams();
    if (period !== DEFAULT_PERIOD[kind]) params.set('period', period);
    if (page > 1) params.set('page', String(page));
    const query = params.toString();
    return query ? `${KINDS[kind].path}?${query}` : KINDS[kind].path;
}

export function popularMetadata(kind: Kind, period: Period, page: number): Metadata {
    const { what } = KINDS[kind];
    return {
        title: `Popular ${what} this ${period}` + (page > 1 ? `, page ${page}` : ''),
        description: `The ${what} with the best-rated sakuga clips of the ${period}. Search any of them to watch all their animation cuts.`,
        alternates: { canonical: popularHref(kind, period, page) },
        ...(page > 1 || period !== DEFAULT_PERIOD[kind] ? { robots: { index: false, follow: true } } : {}),
    };
}

/** Classement de la semaine ou du mois, avec la recherche pour trouver tous les autres. */
export async function PopularList({ kind, period, page }: { kind: Kind; period: Period; page: number }) {
    const config = KINDS[kind];
    const popular = await getPopular(period).catch(() => ({ series: [], artists: [] }));
    const all = (kind === 'anime' ? popular.series : popular.artists).filter(entry => !HIDDEN_SERIES.has(entry.tag));
    const last = Math.max(1, Math.min(MAX_PAGE, Math.ceil(all.length / PER_PAGE)));
    const shown = all.slice((page - 1) * PER_PAGE, page * PER_PAGE);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] text-foreground">{config.title}</h1>
                        <p className="text-base md:text-lg text-muted-foreground mt-4 max-w-xl">The {config.what} with the best-rated clips this {period}.</p>
                    </div>
                    <div className="flex flex-col items-start lg:items-end gap-4 w-full lg:w-auto">
                        <ArtistSearch kind={kind} />
                        <nav aria-label="Period" className="flex gap-1 p-1 rounded-full border border-border bg-card">
                            {(Object.keys(PERIODS) as Period[]).map(name => (
                                <HoverLink
                                    key={name}
                                    href={popularHref(kind, name)}
                                    aria-current={name === period ? 'page' : undefined}
                                    className={`px-5 py-2 rounded-full text-sm font-medium transition-colors duration-200 ${name === period ? 'bg-[#2C2C38] text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                                >
                                    <PendingLabel>This {name}</PendingLabel>
                                </HoverLink>
                            ))}
                        </nav>
                    </div>
                </div>

                <ReadyFrames clips={shown.map(({ clip }) => clip)} />
                {shown.length === 0 ? (
                    <p className="text-muted-foreground">Nothing here. <Link href={config.path} className="underline text-foreground">Back to the first page</Link></p>
                ) : (
                    <div className={CARD_GRID}>
                        {shown.map(({ tag, clips, clip }, i) => (
                            <MediaCard
                                key={tag}
                                href={config.href(tag)}
                                clip={clip}
                                alt={`Best clip of the ${period}: ${config.name(tag)}`}
                                title={config.name(tag)}
                                subtitle={`${clips} ${clips === 1 ? 'clip' : 'clips'} this ${period}`}
                                priority={i < VISIBLE_CARDS}
                            />
                        ))}
                    </div>
                )}

                <Pagination page={page} hasNext={page < last} href={next => popularHref(kind, period, next)} last={last} />
            </div>
        </main>
    );
}
