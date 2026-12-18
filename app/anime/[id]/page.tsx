import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackLink } from '@/components/back-link';
import { CONTAINER } from '@/components/card-grid';
import { isPlainList, parseListState, TagClips } from '@/components/tag-clips';
import { FullTitle } from '@/components/full-title';
import { animeHref, animeName } from '@/lib/featured-artists';
import { fullTitle } from '@/lib/pretty-tag';
import { getClips, resolveAnime } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const resolved = await resolveAnime((await params).id);
    if (!resolved) return { title: 'Anime not found', robots: { index: false } };
    const name = animeName(resolved.tag);
    const full = fullTitle(resolved.tag);
    const state = parseListState(await searchParams);
    return {
        title: `${name} sakuga: best animation cuts` + (state.page > 1 ? `, page ${state.page}` : ''),
        description: `The best animation cuts from ${name}${full ? ` (${full})` : ''}, with their animators. Watch them frame by frame and next to their key animation.`,
        alternates: { canonical: animeHref(resolved.tag) },
        ...(isPlainList(state) ? {} : { robots: { index: false, follow: true } }),
    };
}

export default async function AnimeSeriesPage({ params, searchParams }: PageProps) {
    const resolved = await resolveAnime((await params).id);
    if (!resolved) notFound();

    const { tag } = resolved;
    const [visible, state] = await Promise.all([getClips(tag, 1, 1, 21_600).catch(() => null), searchParams.then(p => parseListState(p))]);
    // Aucun clip visible : l'étiquette existe, mais Sakugabooru cache ses clips.
    if (visible?.length === 0) notFound();

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <BackLink href="/anime">All anime</BackLink>
                <div className="mt-8">
                    <TagClips tag={tag} title={animeName(tag)} subtitle={<FullTitle tag={tag} />} basePath={animeHref(tag)} state={state} />
                </div>
            </div>
        </main>
    );
}
