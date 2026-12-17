import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { BackLink } from '@/components/back-link';
import { CONTAINER } from '@/components/card-grid';
import { ClipGrid } from '@/components/clip-card';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { artistHref, FEATURED_ARTISTS } from '@/lib/featured-artists';
import { getClips, PAGE_SIZE, prettyTag, resolveArtist } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
}

function artistDetails(tag: string) {
    const known = FEATURED_ARTISTS.find(a => a.tag === tag);
    return { tag, name: known?.name ?? prettyTag(tag), style: known?.style ?? '' };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const resolved = await resolveArtist((await params).id);
    if (!resolved) {
        return {
            title: 'Animator not found',
            robots: { index: false },
        };
    }
    const { tag, name } = artistDetails(resolved.tag);
    return {
        title: `${name} — best sakuga clips`,
        description: `Watch the best animation cuts by ${name}: top-rated sakuga clips from Sakugabooru.`,
        alternates: { canonical: artistHref(tag) },
    };
}

export default async function ArtistPage({ params }: PageProps) {
    const resolved = await resolveArtist((await params).id);
    if (!resolved) notFound();

    const { tag, name, style } = artistDetails(resolved.tag);
    const clips = await getClips(`${tag} order:score`, 1, PAGE_SIZE, 3600);
    if (clips.length === 0) notFound();

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <BackLink href="/artists">All animators</BackLink>
                <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mt-8 pb-10 mb-10 border-b border-border">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground">{name}</h1>
                        {style && <p className="text-muted-foreground mt-3 text-lg">Known for: <span className="text-foreground font-medium">{style}</span></p>}
                    </div>
                    <p className="text-muted-foreground">{resolved.count.toLocaleString('en-US')} clips</p>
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
