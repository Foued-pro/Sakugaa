import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTAINER } from '@/components/card-grid';
import { ClipGrid } from '@/components/clip-card';
import { PendingLabel } from '@/components/link-pending';
import { Pagination } from '@/components/pagination';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { SeasonBar } from '@/components/season-bar';
import { TagSearch } from '@/components/tag-search';
import { TrackEmpty } from '@/components/page-views';
import { FullTitle } from '@/components/full-title';
import { EmptySearch } from '@/components/empty-search';
import { animeHref, artistHref } from '@/lib/featured-artists';
import { isSeasonTag, seasonOf } from '@/lib/season';
import { getClipCount, getClips, PAGE_SIZE, prettyTag, resolveAnime, resolveArtist } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const POPULAR_TAGS = ['yutaka_nakamura', 'jujutsu_kaisen', 'impact_frames', 'debris'];
const POPULAR_ANIME = 'jujutsu_kaisen';
/** Étiquette de Sakugabooru pour les dessins : genga, layouts, storyboards… */
const DRAWINGS = 'production_materials';

interface PageProps {
    searchParams: Promise<{ search?: string | string[]; page?: string | string[] }>;
}

async function parse(searchParams: PageProps['searchParams']) {
    const { search, page } = await searchParams;
    const tags = [...new Set(String(search ?? '').split(/[\s,]+/).filter(Boolean))].slice(0, 6);
    const pageNumber = Math.min(5000, Math.max(1, parseInt(String(page ?? '1'), 10) || 1));
    return { tags, page: pageNumber };
}

/** « fighting -cgi » → « Fighting, without Cgi » */
function describeTags(tags: string[]): string {
    const kept = tags.filter(t => !t.startsWith('-')).map(prettyTag).join(', ');
    const dropped = tags.filter(t => t.startsWith('-')).map(t => prettyTag(t.slice(1))).join(', ');
    return [kept, dropped && `without ${dropped}`].filter(Boolean).join(', ');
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
    const subject = describeTags(tags);
    const suffix = page > 1 ? `, page ${page}` : '';
    const canonicalTags = [...tags].sort();
    // Un seul animateur ou un seul anime : sa page est la version que Google doit retenir.
    const single = tags.length === 1 && page === 1 ? tags[0]! : null;
    const artist = single ? await resolveArtist(single).catch(() => null) : null;
    const anime = single && !artist ? await resolveAnime(single).catch(() => null) : null;
    const own = artist ? artistHref(artist.tag) : anime ? animeHref(anime.tag) : null;
    return {
        title: (subject ? `${subject} sakuga clips` : 'Browse all sakuga clips') + suffix,
        description: subject
            ? `Watch the best ${subject} sakuga: animation cuts from Sakugabooru, with animator credits.`
            : 'Browse thousands of anime sakuga clips by animator, series or technique.',
        alternates: { canonical: own ?? listHref(canonicalTags, page) },
        ...(tags.length > 1 || page > 1 ? { robots: { index: false, follow: true } } : {}),
    };
}

async function Results({ tags, page, anime }: { tags: string[]; page: number; anime: string[] }) {
    const [clips, total] = await Promise.all([getClips(tags.join(' '), page), getClipCount(tags.join(' '))]);
    const last = total === null ? undefined : Math.max(1, Math.min(5000, Math.ceil(total / PAGE_SIZE)));

    if (clips.length === 0) {
        const season = tags.find(isSeasonTag);
        const wanted = tags.filter(tag => !tag.startsWith('-') && !isSeasonTag(tag));
        return (
            <div className="text-center py-24">
                {page === 1 && (anime.length > 1 ? <TrackEmpty query={tags.join(' ')} /> : <EmptySearch query={tags.join(' ')} />)}
                <h2 className="text-2xl font-bold text-foreground mb-2">No clips found</h2>
                <p className="text-muted-foreground mb-8">
                    {page > 1 ? 'You have reached the end of this list.'
                        : season && anime.length === 1 ? `Sakugabooru doesn't say which clips are from season ${seasonOf(season)}. You can see them all together:`
                        : anime.length > 1 ? 'A clip belongs to one anime only. Pick one:'
                            : wanted.length > 1 ? 'No clip has all of these at once. Try one:'
                                : 'Try another spelling, or pick a suggestion while typing.'}
                </p>
                {page === 1 && (wanted.length > 1 || season) && (
                    <div className="mb-8 flex flex-wrap justify-center gap-2.5">
                        {(anime.length > 1 ? anime : wanted).map(tag => (
                            <Link key={tag} href={listHref([tag])} prefetch={false} className="btn-smooth text-sm px-4 py-2 rounded-full font-medium border bg-card text-foreground border-border hover:border-white/30">
                                <PendingLabel>{prettyTag(tag)}</PendingLabel>
                            </Link>
                        ))}
                    </div>
                )}
                <Link href={page > 1 ? listHref(tags) : '/animations'} className="btn-smooth inline-flex px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30">
                    {page > 1 ? 'Back to first page' : 'Browse all clips'}
                </Link>
            </div>
        );
    }

    return (
        <>
            <ReadyFrames clips={clips} />
            <ClipGrid clips={clips} priorityCount={VISIBLE_CARDS} />
            <Pagination page={page} hasNext={clips.length >= PAGE_SIZE && page < (last ?? 5000)} href={next => listHref(tags, next)} last={last} />
        </>
    );
}

export default async function AnimationsPage({ searchParams }: PageProps) {
    const { tags, page } = await parse(searchParams);
    const subject = describeTags(tags);
    const found = await Promise.all(tags.map(tag => tag.startsWith('-') ? null : resolveAnime(tag).catch(() => null)));
    const anime = tags.filter((_, i) => found[i]);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-12">
                <div className={CONTAINER}>
                    <div className="flex flex-col lg:flex-row items-start lg:items-end justify-between gap-6 mb-8">
                        <div>
                            <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">
                                {subject || 'Explore clips'}
                            </h1>
                            {anime.length === 1 && <FullTitle tag={anime[0]!} />}
                        </div>
                        <TagSearch tags={tags} hint={<>Add a season to an anime: <span className="text-foreground">attack on titan s2</span></>} />
                    </div>

                    {anime.length === 1 && (
                        <div className="mb-5">
                            <SeasonBar tag={anime[0]!} tags={tags} href={part => listHref([...part.split(' '), ...tags.filter(t => t !== anime[0] && !isSeasonTag(t))])} />
                        </div>
                    )}

                    <div className="flex flex-wrap gap-2.5 items-center mt-1">
                        <Link
                            href={listHref(tags.includes(DRAWINGS) ? tags.filter(t => t !== DRAWINGS) : [...tags.filter(t => t !== `-${DRAWINGS}`), DRAWINGS])}
                            prefetch={false}
                            aria-pressed={tags.includes(DRAWINGS)}
                            className={`btn-smooth text-xs px-3.5 py-1.5 rounded-full font-medium border ${
                                tags.includes(DRAWINGS)
                                    ? 'bg-white text-black border-white'
                                    : 'bg-card text-foreground border-border hover:border-white/30'
                            }`}
                        >
                            <PendingLabel>Drawings only</PendingLabel>
                        </Link>
                        <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
                        <span className="text-xs font-medium text-muted-foreground mr-1">Popular:</span>
                        {POPULAR_TAGS.map(tag => {
                            const active = tags.includes(tag);
                            // Un clip n'appartient qu'à un seul anime : celui-ci remplace l'autre.
                            const others = tag === POPULAR_ANIME ? tags.filter(t => !anime.includes(t)) : tags;
                            return (
                                <Link
                                    key={tag}
                                    href={listHref(active ? tags.filter(t => t !== tag) : [...others, tag])}
                                    prefetch={false}
                                    className={`btn-smooth text-xs px-3.5 py-1.5 rounded-full font-medium border ${
                                        active
                                            ? 'bg-[#2A2A35] text-foreground border-white/25'
                                            : 'bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground'
                                    }`}
                                >
                                    <PendingLabel>{prettyTag(tag)}</PendingLabel>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className={`${CONTAINER} pb-20 min-h-[60vh]`}>
                <Results tags={tags} page={page} anime={anime} />
            </div>
        </main>
    );
}
