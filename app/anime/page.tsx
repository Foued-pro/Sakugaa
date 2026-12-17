import type { Metadata } from 'next';
import { CARD_GRID, CONTAINER } from '@/components/card-grid';
import { MediaCard } from '@/components/media-card';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { animeHref } from '@/lib/featured-artists';
import { daysAgo, getTrendingSeries, SAFE_TAGS } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Popular anime right now',
    description: 'The anime with the best-rated sakuga clips of the last 30 days. Pick one to watch all its animation cuts.',
    alternates: { canonical: '/anime' },
};

const MAX_SERIES = 18;

export default async function AnimePage() {
    const series = await getTrendingSeries(`date:>=${daysAgo(30)} ${SAFE_TAGS}`, MAX_SERIES);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Popular anime</h1>
                <p className="text-base md:text-lg text-muted-foreground mt-4 mb-12 max-w-xl">The anime with the best-rated clips of the last 30 days.</p>
                <ReadyFrames clips={series.map(({ clip }) => clip)} />
                <div className={CARD_GRID}>
                    {series.map(({ tag, name, clip }, i) => (
                        <MediaCard
                            key={tag}
                            href={animeHref(tag)}
                            clip={clip}
                            alt={`${name} sakuga clips`}
                            title={name}
                            subtitle={clip.animators ? `Top clip by ${clip.animators}` : 'See all clips'}
                            priority={i < VISIBLE_CARDS}
                        />
                    ))}
                </div>
            </div>
        </main>
    );
}
