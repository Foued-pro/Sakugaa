import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar, Clapperboard, Download, ExternalLink, Star, Tag, User } from 'lucide-react';
import { BackLink } from '@/components/back-link';
import { clipLabel, ClipGrid } from '@/components/clip-card';
import { ClipPlayer } from '@/components/clip-player';
import { artistHref } from '@/lib/featured-artists';
import { getClip, getClips, prettyTag } from '@/lib/sakuga';
import type { ClipDetail } from '@/app/type/sakugabooru';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
}

function describe(clip: ClipDetail) {
    const techniques = clip.tags
        .filter(t => t.type === 'general' && !['animated', 'presumed'].includes(t.name))
        .slice(0, 5).map(t => t.name.replace(/_/g, ' '));
    const by = clip.animators ? ` animated by ${clip.animators}` : '';
    const features = techniques.length ? ` Features ${techniques.join(', ')}.` : '';
    return `Watch this ${clip.title} sakuga cut${by}.${features}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const clip = await getClip((await params).id);
    if (!clip) return { title: 'Clip not found', robots: { index: false } };

    const title = `${clipLabel(clip)} sakuga`;
    const description = describe(clip);
    const url = `/clips/${clip.id}`;
    return {
        title,
        description,
        alternates: { canonical: url },
        openGraph: {
            title,
            description,
            url,
            siteName: 'Sakugaa',
            type: clip.isVideo ? 'video.other' : 'website',
            images: [{ url: clip.poster }],
            ...(clip.ext === 'mp4' && { videos: [{ url: clip.videoSrc, type: 'video/mp4', width: clip.width, height: clip.height }] }),
        },
        twitter: { card: 'summary_large_image', title, description, images: [clip.poster] },
    };
}

const formatDate = (timestamp: number) =>
    new Date(timestamp * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const isLink = (source: string) => /^https?:\/\//i.test(source);

export default async function ClipPage({ params }: PageProps) {
    const clip = await getClip((await params).id);
    if (!clip) notFound();

    const artists = clip.tags.filter(t => t.type === 'artist' && t.name !== 'artist_unknown');
    const series = clip.tags.filter(t => t.type === 'copyright');
    const relatedTag = artists[0]?.name ?? series[0]?.name;
    const related = relatedTag
        ? (await getClips(`${relatedTag} order:score`, 1, 7, 3600).catch(() => [])).filter(c => c.id !== clip.id).slice(0, 6)
        : [];

    const jsonLd = clip.isVideo && {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: clipLabel(clip),
        description: describe(clip),
        thumbnailUrl: `https://sakugaa.com${clip.poster}`,
        uploadDate: new Date(clip.createdAt * 1000).toISOString(),
        contentUrl: clip.videoSrc,
    };

    return (
        <main className="min-h-screen bg-white">
            {jsonLd && (
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
            )}

            <div className="max-w-[1500px] mx-auto px-4 sm:px-6 md:px-12 pt-24 md:pt-28 pb-16">
                <BackLink href="/animations">Back to collection</BackLink>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12 mt-6">
                    <div className="lg:col-span-2 space-y-8 min-w-0">
                        <div className="rounded-2xl overflow-hidden bg-[#111]">
                            {clip.isVideo ? (
                                <ClipPlayer src={clip.videoSrc} poster={clip.poster} width={clip.width} height={clip.height} title={clipLabel(clip)} />
                            ) : (
                                <img src={clip.imageSrc} alt={clipLabel(clip)} width={clip.width} height={clip.height} className="block w-full h-auto max-h-[78vh] object-contain" />
                            )}
                        </div>

                        <div className="flex flex-wrap justify-between items-start gap-6">
                            <div className="min-w-0">
                                <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#1a1a1a]">{clip.title}</h1>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-sm text-gray-500">
                                    <span className="flex items-center gap-1.5 font-medium text-[#1a1a1a]">
                                        <Star className="w-4 h-4 text-amber-400 fill-amber-400" aria-hidden="true" />
                                        {clip.score} points
                                    </span>
                                    <span>{clip.width}×{clip.height}</span>
                                    <span>{clip.ext.toUpperCase()}</span>
                                    <span>{(clip.fileSize / 1e6).toFixed(1)} MB</span>
                                </div>
                            </div>
                            <a
                                href={`/api/download?${new URLSearchParams({ url: clip.fileUrl, id: String(clip.id) })}`}
                                className="flex items-center gap-2 px-6 py-3 bg-[#1a1a1a] text-white rounded-full font-medium hover:bg-black transition-colors"
                            >
                                <Download size={18} aria-hidden="true" />
                                Download
                            </a>
                        </div>

                        <section>
                            <h2 className="flex items-center gap-2 text-lg font-bold text-[#1a1a1a] mb-4">
                                <Tag size={18} className="text-[#8b5cf6]" aria-hidden="true" />
                                Tags
                            </h2>
                            <div className="flex flex-wrap gap-2">
                                {clip.tags.map(({ name, type }) => (
                                    <Link
                                        key={name}
                                        href={`/animations?${new URLSearchParams({ search: name })}`}
                                        prefetch={false}
                                        className={`px-4 py-2 border rounded-full text-sm font-medium transition-colors hover:border-[#8b5cf6] hover:text-[#6d28d9] ${
                                            type === 'artist' || type === 'copyright' ? 'bg-[#ede9fe] border-[#ddd6fe] text-[#5b21b6]' : 'bg-gray-50 border-gray-200 text-gray-700'
                                        }`}
                                    >
                                        {name.replace(/_/g, ' ')}
                                    </Link>
                                ))}
                            </div>
                        </section>
                    </div>

                    <aside className="border border-gray-100 rounded-2xl p-6 md:p-8 h-fit lg:sticky lg:top-28">
                        <h2 className="text-lg font-bold text-[#1a1a1a] pb-4 mb-6 border-b border-gray-100">Clip details</h2>
                        <dl className="space-y-6">
                            <div className="flex items-start gap-4">
                                <User size={20} className="text-[#8b5cf6] mt-0.5 shrink-0" aria-hidden="true" />
                                <div className="min-w-0">
                                    <dt className="text-sm text-gray-500 mb-1">{artists.length > 1 ? 'Animators' : 'Animator'}{clip.presumed && ' (presumed)'}</dt>
                                    <dd className="font-semibold text-[#1a1a1a]">
                                        {artists.length === 0 && 'Unknown'}
                                        {artists.map((a, i) => (
                                            <span key={a.name}>
                                                {i > 0 && ', '}
                                                <Link href={artistHref(a.name)} prefetch={false} className="underline decoration-[#c4b5fd] underline-offset-4 hover:text-[#6d28d9]">{prettyTag(a.name)}</Link>
                                            </span>
                                        ))}
                                    </dd>
                                </div>
                            </div>
                            {series.length > 0 && (
                                <div className="flex items-start gap-4">
                                    <Clapperboard size={20} className="text-[#8b5cf6] mt-0.5 shrink-0" aria-hidden="true" />
                                    <div className="min-w-0">
                                        <dt className="text-sm text-gray-500 mb-1">Series</dt>
                                        <dd className="font-semibold text-[#1a1a1a]">{clip.title}{clip.source && !isLink(clip.source) && <span className="font-normal text-gray-500"> {clip.source}</span>}</dd>
                                    </div>
                                </div>
                            )}
                            <div className="flex items-start gap-4">
                                <Calendar size={20} className="text-[#8b5cf6] mt-0.5 shrink-0" aria-hidden="true" />
                                <div className="min-w-0">
                                    <dt className="text-sm text-gray-500 mb-1">Added</dt>
                                    <dd className="font-semibold text-[#1a1a1a]">{formatDate(clip.createdAt)}</dd>
                                    <dd className="text-sm text-gray-500 truncate">by {clip.uploader}</dd>
                                </div>
                            </div>
                        </dl>
                        <a
                            href={isLink(clip.source) ? clip.source : `https://www.sakugabooru.com/post/show/${clip.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-center gap-2 w-full py-3 mt-8 rounded-full text-sm font-medium border border-gray-200 hover:border-[#8b5cf6] text-gray-700 hover:text-[#1a1a1a] transition-colors"
                        >
                            <ExternalLink size={16} aria-hidden="true" />
                            {isLink(clip.source) ? 'View original source' : 'View on Sakugabooru'}
                        </a>
                    </aside>
                </div>

                {related.length > 0 && relatedTag && (
                    <section className="mt-20">
                        <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#1a1a1a] mb-8">More from {prettyTag(relatedTag)}</h2>
                        <ClipGrid clips={related} />
                    </section>
                )}
            </div>
        </main>
    );
}
