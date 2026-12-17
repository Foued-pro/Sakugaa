import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { BackLink } from '@/components/back-link';
import { ClipGrid } from '@/components/clip-card';
import { artistHref, FEATURED_ARTISTS, slugToTag } from '@/lib/featured-artists';
import { getClips, getTagCount, PAGE_SIZE, prettyTag } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
}

async function resolve(params: PageProps['params']) {
    let slug = (await params).id;
    try { slug = decodeURIComponent(slug); } catch { /* slug déjà décodé */ }
    const tag = slugToTag(slug).replace(/\s+/g, '_');
    const known = FEATURED_ARTISTS.find(a => a.tag === tag);
    return { tag, name: known?.name ?? prettyTag(tag), style: known?.style ?? '' };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { tag, name } = await resolve(params);
    return {
        title: `${name} — best sakuga clips`,
        description: `Watch the best animation cuts by ${name}: top-rated sakuga clips from the Sakugabooru archive.`,
        alternates: { canonical: artistHref(tag) },
    };
}

export default async function ArtistPage({ params }: PageProps) {
    const { tag, name, style } = await resolve(params);
    const [clips, count] = await Promise.all([getClips(`${tag} order:score`, 1, PAGE_SIZE, 3600), getTagCount(tag)]);
    if (clips.length === 0) notFound();

    return (
        <main className="min-h-screen bg-white">
            <div className="max-w-[1500px] mx-auto px-6 md:px-12 pt-28 pb-20">
                <BackLink href="/artists">All animators</BackLink>
                <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mt-8 pb-12 mb-12 border-b border-gray-100">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-[#1a1a1a]">{name}</h1>
                        {style && <p className="text-gray-500 mt-3 text-lg">Known for: <span className="text-[#1a1a1a] font-medium">{style}</span></p>}
                    </div>
                    {count !== null && <p className="text-gray-500">{count.toLocaleString('en-US')} clips archived</p>}
                </div>

                <ClipGrid clips={clips} priorityCount={3} />

                {clips.length >= PAGE_SIZE && (
                    <div className="flex justify-center mt-14">
                        <Link href={`/animations?${new URLSearchParams({ search: tag })}`} prefetch={false} className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#1a1a1a] text-white text-sm font-medium hover:bg-black transition-colors">
                            See all clips <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Link>
                    </div>
                )}
            </div>
        </main>
    );
}
