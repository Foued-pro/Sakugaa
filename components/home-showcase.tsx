import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { CARD_GRID, CONTAINER } from "@/components/card-grid";
import { ClipCard, ClipGrid, clipLabel } from "@/components/clip-card";
import { ClipImage } from "@/components/clip-image";
import { CompareDemo } from "@/components/compare-demo";
import { HeroVideo } from "@/components/hero-video";
import { HomeSearch } from "@/components/home-search";
import { LinkPending, PendingLabel } from "@/components/link-pending";
import { CompareBadge, MediaCard, ScoreBadge } from "@/components/media-card";
import { ReadyFrames } from "@/components/ready-frames";
import { animeHref } from "@/lib/featured-artists";
import type { ClipCardData } from "@/app/type/sakugabooru";
import type { TrendingSeries } from "@/lib/sakuga";

interface HomeShowcaseProps {
    clips: ClipCardData[];
    period: "week" | "month";
    series: (TrendingSeries & { count: number | null })[];
}

function Section({ id, title, link, children }: { id?: string; title: string; link: { label: string; href: string }; children: ReactNode }) {
    return (
        <section id={id} className="pb-20 lg:pb-24">
            <div className={CONTAINER}>
                <div className="flex items-end justify-between gap-4 mb-8">
                    <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">{title}</h2>
                    <Link href={link.href} prefetch={false} className="group inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                        <PendingLabel>{link.label} <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" /></PendingLabel>
                    </Link>
                </div>
                {children}
            </div>
        </section>
    );
}

function FeaturedClip({ clip, period }: { clip: ClipCardData; period: string }) {
    return (
        <Link
            href={`/clips/${clip.id}`}
            prefetch={false}
            className="group relative block lg:col-span-2 lg:row-span-2 aspect-video lg:aspect-auto overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-200 hover:border-white/30"
        >
            <ClipImage frame={clip.frame} poster={clip.poster} alt={clipLabel(clip)} priority />
            {clip.isVideo && <HeroVideo src={clip.videoSrc} />}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
            <div className="absolute top-4 left-4 flex items-center gap-2">
                <span className="rounded-full bg-black/65 px-3 py-0.5 text-xs font-bold text-white">Top clip this {period}</span>
                {clip.score > 0 && <ScoreBadge score={clip.score} />}
                {clip.comparable && <CompareBadge />}
            </div>
            <div className="absolute inset-x-0 bottom-0 p-4 md:p-7 flex items-end justify-between gap-4">
                <div className="min-w-0">
                    <h2 className="text-xl md:text-3xl font-bold text-white truncate">{clip.title}</h2>
                    <p className="text-sm text-white/80 mt-1 truncate">{clip.animators || "Unknown animator"}</p>
                </div>
                <span className="hidden sm:inline-flex shrink-0 items-center gap-2 rounded-full border border-white/20 bg-black/65 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 group-hover:border-white/40 group-hover:bg-black/85">
                    Watch clip
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
            </div>
            <LinkPending />
        </Link>
    );
}

const DATA = 'https://www.sakugabooru.com/data';
/** Plan choisi à la main, court et léger. Son calage est dans lib/known-matches.ts. */
const COMPARISON = {
    href: '/clips/308743?compare=1',
    title: 'Chainsaw Man Shikaku-hen',
    animators: 'Daniel Kim, Sota Shigetsugu',
    left: { label: 'Finished animation', src: `${DATA}/2ec70cc6dd531a73126b65038ddd19e7.mp4`, poster: '/api/frame/2ec70cc6dd531a73126b65038ddd19e7.mp4?t=2.774' },
    right: { label: 'Drawings', src: `${DATA}/b95f266b0d1f863e43f967653b51ff0c.mp4`, poster: '/api/frame/b95f266b0d1f863e43f967653b51ff0c.mp4?t=0.021' },
};

function CompareShowcase() {
    return (
        <section aria-labelledby="compare-title" className="pb-20 lg:pb-24">
            <div className={CONTAINER}>
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
                    <div className="max-w-2xl">
                        <h2 id="compare-title" className="text-2xl md:text-4xl font-bold tracking-tight text-foreground">See the drawings behind the animation</h2>
                        <p className="mt-3 text-muted-foreground leading-relaxed">
                            Some clips come with the original drawings. Sakugaa finds the matching frames
                            for you, then plays both versions side by side, frame by frame.
                        </p>
                    </div>
                    <Link href={COMPARISON.href} prefetch={false} className="group btn-smooth shrink-0 self-start lg:self-auto inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">
                        <PendingLabel>Compare this clip <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" /></PendingLabel>
                    </Link>
                </div>
                <CompareDemo href={COMPARISON.href} title={COMPARISON.title} left={COMPARISON.left} right={COMPARISON.right} />
                <p className="mt-4 text-sm text-muted-foreground">{COMPARISON.title}, {COMPARISON.animators}</p>
            </div>
        </section>
    );
}

export function HomeShowcase({ clips, period, series }: HomeShowcaseProps) {
    const featured = clips.find(c => c.isVideo) ?? clips[0];
    const others = clips.filter(c => c !== featured);
    const quickTags = [
        ...series.filter(({ name }) => name.length <= 24).slice(0, 3).map(({ name, tag }) => ({ label: name, tag })),
        { label: "Yutaka Nakamura", tag: "yutaka_nakamura" },
        { label: "Impact Frames", tag: "impact_frames" },
    ];

    return (
        <main>
            <ReadyFrames clips={[featured ?? null, ...others.slice(0, 2), ...series.map(({ clip }) => clip), ...others.slice(2)]} />
            <section className="pt-32 pb-9">
                <div className={`${CONTAINER} text-center`}>
                    <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-foreground max-w-3xl mx-auto leading-[1.08]">
                        Discover the best anime animation scenes
                    </h1>
                    <p className="text-sm sm:text-base text-muted-foreground mt-2.5 mb-6 max-w-xl mx-auto">
                        Search 100,000+ clips by anime, animator, or technique
                    </p>
                    <HomeSearch size="large" centered quickTags={quickTags} />
                </div>
            </section>

            {featured && (
                <section className="pb-20 lg:pb-24">
                    <div className={`${CONTAINER} grid grid-cols-1 lg:grid-cols-3 lg:grid-rows-2 gap-6 lg:gap-8 2xl:gap-12 lg:h-[clamp(440px,70vh,860px)]`}>
                        <FeaturedClip clip={featured} period={period} />
                        {others.slice(0, 2).map(clip => (
                            <ClipCard key={clip.id} clip={clip} priority className="aspect-video lg:aspect-auto" />
                        ))}
                    </div>
                </section>
            )}

            <CompareShowcase />

            {series.length > 0 && (
                <Section title="Popular anime right now" link={{ label: "More anime", href: "/anime" }}>
                    <div className={CARD_GRID}>
                        {series.map(({ tag, name, clip, count }) => (
                            <MediaCard
                                key={tag}
                                href={animeHref(tag)}
                                clip={clip}
                                alt={`${name} sakuga clips`}
                                title={name}
                                priority
                                subtitle={count === null ? 'Browse clips' : `${count.toLocaleString("en-US")} clips`}
                            />
                        ))}
                    </div>
                </Section>
            )}

            {others.length > 2 && (
                <Section id="trending" title={`Trending this ${period}`} link={{ label: "Full ranking", href: period === "month" ? "/trending?period=month" : "/trending" }}>
                    <ClipGrid clips={others.slice(2)} priorityCount={3} />
                </Section>
            )}
        </main>
    );
}
