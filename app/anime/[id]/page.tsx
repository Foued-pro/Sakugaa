import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { BackLink } from '@/components/back-link';
import { CONTAINER } from '@/components/card-grid';
import { ClipGrid } from '@/components/clip-card';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { animeHref, animeName, artistHref } from '@/lib/featured-artists';
import { getAnime, PAGE_SIZE, prettyTag, resolveAnime } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const resolved = await resolveAnime((await params).id);
    if (!resolved) return { title: 'Anime not found', robots: { index: false } };
    const name = animeName(resolved.tag);
    return {
        title: `${name} sakuga: best animation cuts`,
        description: `The best animation cuts from ${name}, with their animators. Watch them frame by frame and next to their key animation.`,
        alternates: { canonical: animeHref(resolved.tag) },
    };
}

export default async function AnimeSeriesPage({ params }: PageProps) {
    const resolved = await resolveAnime((await params).id);
    if (!resolved) notFound();

    const { tag, count } = resolved;
    const { clips, animators } = await getAnime(tag);
    if (clips.length === 0) notFound();

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <BackLink href="/anime">All anime</BackLink>
                <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mt-8 pb-10 mb-10 border-b border-border">
                    <div className="min-w-0">
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground">{animeName(tag)}</h1>
                        {animators.length > 0 && (
                            <p className="text-muted-foreground mt-4 max-w-3xl leading-relaxed">
                                Animators:{' '}
                                {animators.map((name, i) => (
                                    <span key={name}>
                                        {i > 0 && ', '}
                                        <Link href={artistHref(name)} prefetch={false} className="text-foreground font-medium underline decoration-white/30 underline-offset-4 hover:decoration-white">{prettyTag(name)}</Link>
                                    </span>
                                ))}
                            </p>
                        )}
                    </div>
                    <p className="text-muted-foreground shrink-0">{count.toLocaleString('en-US')} clips</p>
                </div>

                <ReadyFrames clips={clips} />
                <ClipGrid clips={clips} priorityCount={VISIBLE_CARDS} />

                {clips.length >= PAGE_SIZE && (
                    <div className="flex justify-center mt-14">
                        <Link href={`/animations?${new URLSearchParams({ search: tag })}`} prefetch={false} className="group btn-smooth inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30">
                            See all clips <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                        </Link>
                    </div>
                )}
            </div>
        </main>
    );
}
