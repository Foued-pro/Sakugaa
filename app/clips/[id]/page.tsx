import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar, Clapperboard, ExternalLink, Star, User } from 'lucide-react';
import { CONTAINER } from '@/components/card-grid';
import { BackLink } from '@/components/back-link';
import { clipLabel, ClipGrid } from '@/components/clip-card';
import { ClipImageViewer } from '@/components/clip-image-viewer';
import { ClipPlayer } from '@/components/clip-player';
import { ClipTags } from '@/components/clip-tags';
import { ClipVersions, CompareButton } from '@/components/clip-versions';
import { Comments } from '@/components/comments';
import { FavoriteButton } from '@/components/favorite-button';
import { ShareButton } from '@/components/share-button';
import { DownloadButton } from '@/components/download-button';
import { prepareFrames } from '@/lib/frames';
import { animeHref, artistHref } from '@/lib/featured-artists';
import { playerLink, readPlayerStart } from '@/lib/player-link';
import { imageUrl } from '@/lib/proxy';
import { getClip, getClips, prettyTag } from '@/lib/sakuga';
import type { ClipCardData, ClipDetail } from '@/app/type/sakugabooru';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function describe(clip: ClipDetail) {
    const techniques = clip.tags
        .filter(t => t.type === 'general' && !['animated', 'presumed'].includes(t.name))
        .slice(0, 5).map(t => t.name.replace(/_/g, ' '));
    const by = clip.animators ? ` animated by ${clip.animators}` : '';
    const features = techniques.length ? ` Features ${techniques.join(', ')}.` : '';
    return `Watch this ${clip.title} sakuga cut${by}.${features}`;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const clip = await getClip((await params).id);
    if (!clip) return { title: 'Clip not found', robots: { index: false } };

    const title = `${clipLabel(clip)} sakuga`;
    const description = describe(clip);
    const url = `/clips/${clip.id}`;
    // Lien vers un instant précis : l'aperçu montre cet instant, et garde l'adresse complète.
    const start = readPlayerStart(await searchParams);
    const moment = start.time ?? start.loop?.from;
    const image = clip.frame ? `${clip.frame}${moment === undefined ? '' : `?t=${moment.toFixed(3)}`}` : clip.poster;
    const ogImages = image ? [{ url: image }] : undefined;
    return {
        title,
        description,
        alternates: { canonical: url },
        openGraph: {
            title,
            description,
            url: playerLink(clip.id, start),
            siteName: 'Sakugaa',
            type: clip.isVideo ? 'video.other' : 'website',
            ...(ogImages && { images: ogImages }),
            // Discord montre la première image de la vidéo s'il en reçoit une : pas celle qu'on partage.
            ...(clip.ext === 'mp4' && moment === undefined && { videos: [{ url: clip.videoSrc, type: 'video/mp4', width: clip.width, height: clip.height }] }),
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            ...(image && { images: [image] }),
        },
    };
}

const formatDate = (timestamp: number) =>
    new Date(timestamp * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const isLink = (source: string) => /^https?:\/\//i.test(source);

export default async function ClipPage({ params, searchParams }: PageProps) {
    const clip = await getClip((await params).id);
    if (!clip) notFound();
    const start = readPlayerStart(await searchParams);

    const artists = clip.tags.filter(t => t.type === 'artist' && t.name !== 'artist_unknown');
    const series = clip.tags.filter(t => t.type === 'copyright');
    const mainSeries = series.find(t => !t.name.endsWith('_series')) ?? series[0];
    const relatedTag = artists[0]?.name ?? series[0]?.name;
    const related = relatedTag
        ? (await getClips(`${relatedTag} order:score`, 1, 12, 3600).catch(() => [])).filter(c => c.id !== clip.id && !clip.versions.some(v => v.id === c.id)).slice(0, 6)
        : [];

    // L'image du lecteur est attendue, celles des clips liés se préparent pendant ce temps.
    prepareFrames([clip.frame, ...clip.versions.map(v => v.frame), ...related.map(c => c.frame)], 1);

    const posterUrl = clip.poster
        ? (clip.poster.startsWith('http') ? clip.poster : `https://sakugaa.com${clip.poster}`)
        : undefined;

    const jsonLd = clip.isVideo && {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: clipLabel(clip),
        description: describe(clip),
        ...(posterUrl && { thumbnailUrl: posterUrl }),
        uploadDate: new Date(clip.createdAt * 1000).toISOString(),
        contentUrl: clip.videoSrc,
    };

    // Seulement ce qu'il faut pour réafficher la carte.
    const card: ClipCardData = {
        id: clip.id, title: clip.title, animators: clip.animators, score: clip.score, isVideo: clip.isVideo,
        videoSrc: clip.videoSrc, frame: clip.frame, poster: clip.poster, explicit: clip.explicit, comparable: clip.versions.length > 1,
    };

    return (
        <main className="min-h-screen bg-background text-foreground">
            {jsonLd && (
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
            )}

            <div className={`${CONTAINER} pt-28 pb-16`}>
                <BackLink href="/animations">Back to collection</BackLink>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-10 mt-6">
                    <div className="lg:col-span-2 space-y-8 min-w-0">
                        <div className="rounded-2xl overflow-hidden bg-black border border-border">
                                {clip.isVideo ? (
                                    <ClipPlayer primary key={clip.id} clipId={clip.id} start={start} src={clip.videoSrc} poster={clip.frame || clip.poster} width={clip.width} height={clip.height} title={clipLabel(clip)} />
                                ) : (
                                    <ClipImageViewer src={clip.imageSrc} fullSrc={imageUrl(clip.fileUrl) || clip.imageSrc} alt={clipLabel(clip)} width={clip.width} height={clip.height} />
                                )}
                        </div>

                        <div className="flex flex-wrap justify-between items-start gap-6">
                            <div className="min-w-0">
                                <h1 className="text-2xl md:text-4xl font-bold tracking-tight text-foreground">{clip.title}</h1>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-sm text-muted-foreground">
                                    {clip.rating === 'e' && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold">
                                            18+
                                        </span>
                                    )}
                                    <span className="flex items-center gap-1.5 font-medium text-foreground">
                                        <Star className="w-4 h-4 text-amber-400 fill-amber-400" aria-hidden="true" />
                                        {clip.score} points
                                    </span>
                                    <span>{clip.width}×{clip.height}</span>
                                    <span>{clip.ext.toUpperCase()}</span>
                                    <span>{(clip.fileSize / 1e6).toFixed(1)} MB</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {clip.versions.length > 0 && <CompareButton />}
                                <FavoriteButton clip={card} />
                                <ShareButton clipId={clip.id} title={clipLabel(clip)} isVideo={clip.isVideo} />
                                <DownloadButton fileUrl={clip.fileUrl} clipId={clip.id} fileSize={clip.fileSize} ext={clip.ext} />
                            </div>
                        </div>

                        {clip.versions.length > 0 && <ClipVersions versions={clip.versions} currentId={clip.id} />}

                        <section aria-label="Tags">
                            <ClipTags tags={clip.tags} />
                        </section>

                        <Comments key={clip.id} clipId={clip.id} />
                    </div>

                    <aside className="bg-card border border-border rounded-2xl p-6 md:p-7 h-fit lg:sticky lg:top-24">
                        <h2 className="text-lg font-bold text-foreground pb-4 mb-6 border-b border-border">Clip details</h2>
                        <dl className="space-y-6">
                            <div className="flex items-start gap-4">
                                <User size={20} className="text-muted-foreground mt-0.5 shrink-0" aria-hidden="true" />
                                <div className="min-w-0">
                                    <dt className="text-sm text-muted-foreground mb-1">{artists.length > 1 ? 'Animators' : 'Animator'}{clip.presumed && ' (presumed)'}</dt>
                                    <dd className="font-semibold text-foreground">
                                        {artists.length === 0 && 'Unknown'}
                                        {artists.map((a, i) => (
                                            <span key={a.name}>
                                                {i > 0 && ', '}
                                                <Link href={artistHref(a.name)} prefetch={false} className="underline decoration-white/30 underline-offset-4 hover:text-white">{prettyTag(a.name)}</Link>
                                            </span>
                                        ))}
                                    </dd>
                                </div>
                            </div>
                            {series.length > 0 && (
                                <div className="flex items-start gap-4">
                                    <Clapperboard size={20} className="text-muted-foreground mt-0.5 shrink-0" aria-hidden="true" />
                                    <div className="min-w-0">
                                        <dt className="text-sm text-muted-foreground mb-1">Series</dt>
                                        <dd className="font-semibold text-foreground">{mainSeries ? <Link href={animeHref(mainSeries.name)} prefetch={false} className="underline decoration-white/30 underline-offset-4 hover:text-white">{clip.title}</Link> : clip.title}{clip.source && !isLink(clip.source) && <span className="font-normal text-muted-foreground"> {clip.source}</span>}</dd>
                                    </div>
                                </div>
                            )}
                            <div className="flex items-start gap-4">
                                <Calendar size={20} className="text-muted-foreground mt-0.5 shrink-0" aria-hidden="true" />
                                <div className="min-w-0">
                                    <dt className="text-sm text-muted-foreground mb-1">Added</dt>
                                    <dd className="font-semibold text-foreground">{formatDate(clip.createdAt)}</dd>
                                    <dd className="text-sm text-muted-foreground truncate">by {clip.uploader}</dd>
                                </div>
                            </div>
                        </dl>
                        <a
                            href={isLink(clip.source) ? clip.source : `https://www.sakugabooru.com/post/show/${clip.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group btn-smooth flex items-center justify-center gap-2 w-full py-3 mt-8 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06]"
                        >
                            <ExternalLink size={16} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                            {isLink(clip.source) ? 'View original source' : 'View on Sakugabooru'}
                        </a>
                    </aside>
                </div>

                {related.length > 0 && relatedTag && (
                    <div className="mt-16">
                        <section>
                            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground mb-7">More from {prettyTag(relatedTag)}</h2>
                            <ClipGrid clips={related} />
                        </section>
                    </div>
                )}
            </div>
        </main>
    );
}
