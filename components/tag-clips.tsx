import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { ClipGrid } from '@/components/clip-card';
import { PendingLabel } from '@/components/link-pending';
import { Pagination } from '@/components/pagination';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { getClipCount, getClips, PAGE_SIZE, prettyTag, type Facet } from '@/lib/sakuga';

/** Ce que l'adresse demande : page, tri, et un choix par filtre. */
export interface ListState {
    page: number;
    sort: 'best' | 'new';
    picks: Record<string, string>;
}

export interface FilterRow {
    /** Nom du paramètre dans l'adresse (animator, anime, tag). */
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

export function parseListState(params: Params, keys: string[]): ListState {
    const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';
    const page = Math.min(MAX_PAGE, Math.max(1, parseInt(one(params.page), 10) || 1));
    const picks: Record<string, string> = {};
    for (const key of keys) {
        const value = one(params[key]).trim().toLowerCase();
        if (value && value.length <= 100) picks[key] = value;
    }
    return { page, sort: one(params.sort) === 'new' ? 'new' : 'best', picks };
}

/** Une page filtrée, triée autrement ou au-delà de la première n'est pas à indexer. */
export function isPlainList(state: ListState): boolean {
    return state.page === 1 && state.sort === 'best' && Object.keys(state.picks).length === 0;
}

export function listHref(basePath: string, state: ListState): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(state.picks)) params.set(key, value);
    if (state.sort === 'new') params.set('sort', 'new');
    if (state.page > 1) params.set('page', String(state.page));
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
}

const CHIP = 'btn-smooth inline-flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-full font-medium border';
const CHIP_ON = `${CHIP} bg-white text-black border-white`;
const CHIP_OFF = `${CHIP} bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground`;

export async function TagClips({ tag, basePath, state, filters }: { tag: string; basePath: string; state: ListState; filters: FilterRow[] }) {
    // Seuls les choix proposés sont acceptés : rien d'autre n'arrive dans la recherche Sakugabooru.
    const picks: Record<string, string> = {};
    for (const row of filters) {
        const pick = state.picks[row.key];
        if (pick && row.items.some(item => item.name === pick)) picks[row.key] = pick;
    }
    const current: ListState = { ...state, picks };
    const filtered = Object.keys(picks).length > 0;

    const search = [tag, ...Object.values(picks), state.sort === 'best' ? 'order:score' : ''].filter(Boolean).join(' ');
    const [clips, total] = await Promise.all([
        getClips(search, state.page, PAGE_SIZE, 3600).catch(() => []),
        getClipCount([tag, ...Object.values(picks)].join(' ')),
    ]);
    const last = total === null ? undefined : Math.max(1, Math.min(MAX_PAGE, Math.ceil(total / PAGE_SIZE)));
    const go = (change: Partial<ListState>) => listHref(basePath, { ...current, page: 1, ...change });

    return (
        <>
            <div className="space-y-4 mb-10">
                {filters.filter(row => row.items.length > 0).map(row => {
                    const pick = picks[row.key];
                    const shown = row.items.slice(0, SHOWN);
                    if (pick && !shown.some(item => item.name === pick)) shown.push({ name: pick, count: 0 });
                    const name = row.nameOf ?? prettyTag;
                    const own = pick && row.pageOf ? row.pageOf(pick) : null;
                    return (
                        <div key={row.key} className="sm:flex gap-4">
                            <p className="w-24 shrink-0 mb-2 sm:mb-0 sm:pt-1.5 text-sm text-muted-foreground">{row.label}</p>
                            <div className="flex flex-wrap items-center gap-2">
                                {shown.map(item => {
                                    const active = item.name === pick;
                                    const rest = { ...picks };
                                    if (active) delete rest[row.key];
                                    else rest[row.key] = item.name;
                                    return (
                                        <Link key={item.name} href={go({ picks: rest })} prefetch={false} scroll={false} aria-pressed={active} className={active ? CHIP_ON : CHIP_OFF}>
                                            <PendingLabel>{name(item.name)}{active && <X className="w-3 h-3" aria-label="Remove filter" />}</PendingLabel>
                                        </Link>
                                    );
                                })}
                                {own && (
                                    <Link href={own.href} prefetch={false} className="group inline-flex items-center gap-1 text-xs font-medium text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white ml-1">
                                        {own.label} <ArrowRight className="w-3 h-3 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                                    </Link>
                                )}
                            </div>
                        </div>
                    );
                })}

                <div className="sm:flex items-center gap-4 pt-2">
                    <p className="w-24 shrink-0 mb-2 sm:mb-0 text-sm text-muted-foreground">Sort</p>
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
                    <p className="text-muted-foreground mb-8">{state.page > 1 ? 'You have reached the end of this list.' : 'Try removing a filter.'}</p>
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
