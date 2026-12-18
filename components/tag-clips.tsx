import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { ClipGrid } from '@/components/clip-card';
import { PendingLabel } from '@/components/link-pending';
import { Pagination } from '@/components/pagination';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { TagSearch } from '@/components/tag-search';
import { getClipCount, getClips, PAGE_SIZE, prettyTag, type Facet } from '@/lib/sakuga';

/** Ce que l'adresse demande : page, tri, étiquettes cherchées et un choix par filtre. */
export interface ListState {
    page: number;
    sort: 'best' | 'new';
    tags: string[];
    picks: Record<string, string>;
}

export interface FilterRow {
    /** Nom du paramètre dans l'adresse (anime). */
    key: string;
    label: string;
    items: Facet[];
    /** Lien vers la page dédiée de l'élément choisi, s'il en a une. */
    pageOf?: (name: string) => { href: string; label: string };
    /** Nom affiché d'un élément. */
    nameOf?: (name: string) => string;
}

type Params = Record<string, string | string[] | undefined>;

const SHOWN = 12;
const MAX_PAGE = 5000;
// Sakugabooru accepte 6 étiquettes par recherche : la page, le filtre, le tri, et trois cherchées.
const MAX_TAGS = 3;
// Ni exclusion, ni joker : seulement des étiquettes. Les deux-points sont permis (« re:_zero… »),
// sauf pour les opérateurs de recherche (« rating:e », « order:… »).
const PLAIN_TAG = /^[^\s~*\-][^\s*]{0,99}$/;
const OPERATOR = /^(order|rating|date|score|user|id|md5|source|width|height|parent|pool|vote|fav|mpixels|filesize|ext|filetype|status|approver|holds|sub|limit|deleted|duration|tagcount|gentags|arttags|copytags):/;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

export function parseListState(params: Params, keys: string[]): ListState {
    const page = Math.min(MAX_PAGE, Math.max(1, parseInt(one(params.page), 10) || 1));
    const tags = [...new Set(one(params.tags).toLowerCase().split(/[\s,]+/).filter(tag => PLAIN_TAG.test(tag) && !OPERATOR.test(tag)))].slice(0, MAX_TAGS);
    const picks: Record<string, string> = {};
    for (const key of keys) {
        const value = one(params[key]).trim().toLowerCase();
        if (value && value.length <= 100) picks[key] = value;
    }
    return { page, sort: one(params.sort) === 'new' ? 'new' : 'best', tags, picks };
}

/** Une page filtrée, triée autrement ou au-delà de la première n'est pas à indexer. */
export function isPlainList(state: ListState): boolean {
    return state.page === 1 && state.sort === 'best' && state.tags.length === 0 && Object.keys(state.picks).length === 0;
}

function query(state: Omit<ListState, 'page'> & { page?: number }, withTags = true): Record<string, string> {
    const params: Record<string, string> = { ...state.picks };
    if (withTags && state.tags.length) params.tags = state.tags.join(' ');
    if (state.sort === 'new') params.sort = 'new';
    if (state.page && state.page > 1) params.page = String(state.page);
    return params;
}

export function listHref(basePath: string, state: ListState): string {
    const search = new URLSearchParams(query(state)).toString();
    return search ? `${basePath}?${search}` : basePath;
}

const CHIP = 'btn-smooth inline-flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-full font-medium border';
const CHIP_ON = `${CHIP} bg-white text-black border-white`;
const CHIP_OFF = `${CHIP} bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground`;

export async function TagClips({ tag, title, subtitle, basePath, state, filters = [], withAnime = false }: {
    tag: string;
    title: React.ReactNode;
    subtitle?: React.ReactNode;
    basePath: string;
    state: ListState;
    filters?: FilterRow[];
    /** La recherche propose aussi les anime (page d'un animateur). */
    withAnime?: boolean;
}) {
    // Seuls les choix proposés sont acceptés dans les filtres.
    const picks: Record<string, string> = {};
    for (const row of filters) {
        const pick = state.picks[row.key];
        if (pick && row.items.some(item => item.name === pick)) picks[row.key] = pick;
    }
    const current: ListState = { ...state, picks };
    const narrowed = [tag, ...Object.values(picks), ...state.tags];
    const filtered = narrowed.length > 1;

    const [clips, total] = await Promise.all([
        getClips([...narrowed, state.sort === 'best' ? 'order:score' : ''].filter(Boolean).join(' '), state.page, PAGE_SIZE, 3600).catch(() => []),
        getClipCount(narrowed.join(' ')),
    ]);
    const last = total === null ? undefined : Math.max(1, Math.min(MAX_PAGE, Math.ceil(total / PAGE_SIZE)));
    const go = (change: Partial<ListState>) => listHref(basePath, { ...current, page: 1, ...change });
    const chip = (row: FilterRow, item: Facet) => {
        const active = item.name === picks[row.key];
        const rest = { ...picks };
        if (active) delete rest[row.key];
        else rest[row.key] = item.name;
        return (
            <Link key={item.name} href={go({ picks: rest })} prefetch={false} scroll={false} aria-pressed={active} className={active ? CHIP_ON : CHIP_OFF}>
                <PendingLabel>{(row.nameOf ?? prettyTag)(item.name)}{active && <X className="w-3 h-3" aria-label="Remove filter" />}</PendingLabel>
            </Link>
        );
    };

    return (
        <>
            <div className="flex flex-col lg:flex-row items-start lg:items-end justify-between gap-6 mb-8">
                <div className="min-w-0">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] text-foreground">{title}</h1>
                    {subtitle}
                </div>
                <TagSearch
                    tags={state.tags}
                    basePath={basePath}
                    param="tags"
                    keep={query({ ...current, page: 1 }, false)}
                    withoutAnime={!withAnime}
                    own={tag}
                    placeholder={withAnime ? 'Search a tag or anime...' : 'Search a tag: car, fire, impact frames...'}
                />
            </div>

            <div className="space-y-4 mb-10">
                {filters.filter(row => row.items.length > 0).map(row => {
                    const pick = picks[row.key];
                    const shown = row.items.slice(0, SHOWN);
                    if (pick && !shown.some(item => item.name === pick)) shown.push({ name: pick, count: 0 });
                    const more = row.items.filter(item => !shown.includes(item));
                    const own = pick && row.pageOf ? row.pageOf(pick) : null;
                    return (
                        <div key={row.key} className="sm:flex gap-4">
                            <p className="w-16 shrink-0 mb-2 sm:mb-0 sm:pt-1.5 text-sm text-muted-foreground">{row.label}</p>
                            <div className="flex flex-wrap items-center gap-2">
                                {shown.map(item => chip(row, item))}
                                {more.length > 0 && (
                                    <details className="group/more contents">
                                        <summary className={`${CHIP_OFF} cursor-pointer list-none group-open/more:hidden`}>+{more.length} more</summary>
                                        {more.map(item => chip(row, item))}
                                    </details>
                                )}
                                {own && (
                                    <Link href={own.href} prefetch={false} className="group inline-flex items-center gap-1 text-xs font-medium text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white ml-1">
                                        {own.label} <ArrowRight className="w-3 h-3 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                                    </Link>
                                )}
                            </div>
                        </div>
                    );
                })}

                <div className="sm:flex items-center gap-4">
                    <p className="w-16 shrink-0 mb-2 sm:mb-0 text-sm text-muted-foreground">Sort</p>
                    <div className="flex flex-wrap items-center gap-2">
                        {(['best', 'new'] as const).map(sort => (
                            <Link key={sort} href={go({ sort })} prefetch={false} scroll={false} aria-pressed={state.sort === sort} className={state.sort === sort ? CHIP_ON : CHIP_OFF}>
                                <PendingLabel>{sort === 'best' ? 'Best' : 'Newest'}</PendingLabel>
                            </Link>
                        ))}
                        {total !== null && (
                            <span className="ml-2 text-sm text-muted-foreground">{total.toLocaleString('en-US')} {total === 1 ? 'clip' : 'clips'}</span>
                        )}
                    </div>
                </div>
            </div>

            {clips.length === 0 ? (
                <div className="text-center py-24">
                    <h2 className="text-2xl font-bold text-foreground mb-2">No clips found</h2>
                    <p className="text-muted-foreground mb-8">{state.page > 1 && !filtered ? 'You have reached the end of this list.' : 'Try removing a tag or a filter.'}</p>
                    <Link href={filtered ? basePath : go({})} className="btn-smooth inline-flex px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30">
                        {filtered ? 'Clear filters' : 'Back to first page'}
                    </Link>
                </div>
            ) : (
                <>
                    <ReadyFrames clips={clips} />
                    <ClipGrid clips={clips} priorityCount={VISIBLE_CARDS} />
                    <Pagination page={state.page} hasNext={clips.length >= PAGE_SIZE && (last === undefined || state.page < last)} href={page => listHref(basePath, { ...current, page })} last={last} />
                </>
            )}
        </>
    );
}
