import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackLink } from '@/components/back-link';
import { CONTAINER } from '@/components/card-grid';
import { isPlainList, parseListState, TagClips } from '@/components/tag-clips';
import { animeHref, animeName, artistHref } from '@/lib/featured-artists';
import { getFacets, prettyTag, resolveAnime } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const KEYS = ['animator', 'tag'];

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const resolved = await resolveAnime((await params).id);
    if (!resolved) return { title: 'Anime not found', robots: { index: false } };
    const name = animeName(resolved.tag);
    const state = parseListState(await searchParams, KEYS);
    return {
        title: `${name} sakuga: best animation cuts` + (state.page > 1 ? `, page ${state.page}` : ''),
        description: `The best animation cuts from ${name}, with their animators. Watch them frame by frame and next to their key animation.`,
        alternates: { canonical: animeHref(resolved.tag) },
        ...(isPlainList(state) ? {} : { robots: { index: false, follow: true } }),
    };
}

export default async function AnimeSeriesPage({ params, searchParams }: PageProps) {
    const resolved = await resolveAnime((await params).id);
    if (!resolved) notFound();

    const { tag } = resolved;
    const [facets, state] = await Promise.all([getFacets(tag), searchParams.then(p => parseListState(p, KEYS))]);
    // Aucun clip visible : l'étiquette existe, mais Sakugabooru cache ses clips.
    if (facets.animators.length + facets.series.length + facets.techniques.length === 0) notFound();

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <BackLink href="/anime">All anime</BackLink>
                <h1 className="mt-8 mb-10 text-4xl md:text-6xl font-bold tracking-tight text-foreground">{animeName(tag)}</h1>
                <TagClips
                    tag={tag}
                    basePath={animeHref(tag)}
                    state={state}
                    filters={[
                        { key: 'animator', label: 'Animator', items: facets.animators, pageOf: name => ({ href: artistHref(name), label: `All clips by ${prettyTag(name)}` }) },
                        { key: 'tag', label: 'Technique', items: facets.techniques },
                    ]}
                />
            </div>
        </main>
    );
}
