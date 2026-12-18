import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackLink } from '@/components/back-link';
import { CONTAINER } from '@/components/card-grid';
import { isPlainList, parseListState, TagClips } from '@/components/tag-clips';
import { animeHref, animeName, artistHref, FEATURED_ARTISTS } from '@/lib/featured-artists';
import { getFacets, prettyTag, resolveArtist } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const KEYS = ['anime', 'tag'];

function artistDetails(tag: string) {
    const known = FEATURED_ARTISTS.find(a => a.tag === tag);
    return { tag, name: known?.name ?? prettyTag(tag), style: known?.style ?? '' };
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const resolved = await resolveArtist((await params).id);
    if (!resolved) {
        return {
            title: 'Animator not found',
            robots: { index: false },
        };
    }
    const { tag, name } = artistDetails(resolved.tag);
    const state = parseListState(await searchParams, KEYS);
    return {
        title: `${name}: best sakuga clips` + (state.page > 1 ? `, page ${state.page}` : ''),
        description: `Watch the best animation cuts by ${name}: top-rated sakuga clips from Sakugabooru.`,
        alternates: { canonical: artistHref(tag) },
        ...(isPlainList(state) ? {} : { robots: { index: false, follow: true } }),
    };
}

export default async function ArtistPage({ params, searchParams }: PageProps) {
    const resolved = await resolveArtist((await params).id);
    if (!resolved) notFound();

    const { tag, name, style } = artistDetails(resolved.tag);
    const [facets, state] = await Promise.all([getFacets(tag), searchParams.then(p => parseListState(p, KEYS))]);
    if (facets.animators.length + facets.series.length + facets.techniques.length === 0) notFound();

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <BackLink href="/artists">All animators</BackLink>
                <div className="mt-8 mb-10">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground">{name}</h1>
                    {style && <p className="text-muted-foreground mt-3 text-lg">Known for: <span className="text-foreground font-medium">{style}</span></p>}
                </div>
                <TagClips
                    tag={tag}
                    basePath={artistHref(tag)}
                    state={state}
                    filters={[
                        { key: 'anime', label: 'Anime', items: facets.series, nameOf: animeName, pageOf: series => ({ href: animeHref(series), label: `All ${animeName(series)} clips` }) },
                        { key: 'tag', label: 'Technique', items: facets.techniques },
                    ]}
                />
            </div>
        </main>
    );
}
