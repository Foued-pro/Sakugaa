import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import { ClipGrid, clipLabel } from "@/components/clip-card";
import { ClipPreview } from "@/components/clip-preview";
import { HomeSearch } from "@/components/home-search";
import { LinkPending } from "@/components/link-pending";
import { KineticArrow, KineticText, ScrollReveal, TiltLink } from "@/components/motion";
import type { ClipCardData } from "@/app/type/sakugabooru";

export interface SeriesWithClip {
    name: string;
    tag: string;
    count: number | null;
    clip: ClipCardData | null;
}

interface HomeShowcaseProps {
    hero: ClipCardData[];
    trending: ClipCardData[];
    period: "week" | "month";
    series: SeriesWithClip[];
}

export function HomeShowcase({ hero, trending, period, series }: HomeShowcaseProps) {
    const main = hero[0] ?? null;
    const secondary = hero.slice(1, 3);

    return (
        <main>
            <section className="pt-32 pb-9">
                <div className="mx-auto max-w-[1480px] px-5 md:px-10 text-center">
                    <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-foreground max-w-3xl mx-auto leading-[1.08]">
                        <KineticText text="Discover the best anime animation scenes" />
                    </h1>
                    <p
                        className="blur-rise text-sm sm:text-base text-muted-foreground mt-2.5 mb-6 max-w-xl mx-auto"
                        style={{ animationDelay: "180ms" }}
                    >
                        Search 100,000+ clips by anime, animator, or technique
                    </p>
                    <div className="blur-rise" style={{ animationDelay: "260ms" }}>
                        <HomeSearch size="large" centered />
                    </div>
                </div>
            </section>

            {main && (
                <section className="pb-14">
                    <div className="mx-auto max-w-[1480px] px-5 md:px-10">
                        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-4">
                            {main.poster && (
                                <img
                                    src={main.poster}
                                    alt=""
                                    aria-hidden="true"
                                    className="ambilight-pulse pointer-events-none hidden lg:block absolute -inset-x-6 -inset-y-6 -z-10 w-[68%] h-[112%] object-cover blur-[85px] saturate-150 rounded-full"
                                />
                            )}

                            <TiltLink
                                href={`/clips/${main.id}`}
                                prefetch={false}
                                style={{ animationDelay: "140ms" }}
                                className="shutter-reveal lg:col-span-8 group relative aspect-video lg:aspect-auto lg:min-h-[420px] rounded-2xl overflow-hidden bg-card border border-border hover:border-white/30 hover:shadow-[0_24px_50px_-14px_rgba(0,0,0,0.9)] active:scale-[0.99]"
                            >
                                {main.isVideo ? (
                                    <video
                                        src={main.videoSrc}
                                        poster={main.poster}
                                        autoPlay
                                        muted
                                        loop
                                        playsInline
                                        className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                                    />
                                ) : (
                                    <img
                                        src={main.poster}
                                        alt={clipLabel(main)}
                                        className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                                    />
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                                <div className="absolute top-4 left-4 flex items-center gap-2">
                                    <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white/90 text-xs font-medium">
                                        Featured cut
                                    </span>
                                    {main.score > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 text-xs font-bold text-white">
                                            <Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />
                                            {main.score}
                                        </span>
                                    )}
                                </div>
                                <div className="absolute inset-x-0 bottom-0 p-5 md:p-7 flex flex-wrap items-end justify-between gap-4">
                                    <div className="min-w-0">
                                        <h2 className="text-2xl md:text-3xl font-bold text-white truncate">{main.title}</h2>
                                        <p className="text-sm text-white/80 mt-1 truncate">{main.animators || "Sakugabooru Archive"}</p>
                                    </div>
                                    <span className="btn-smooth inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-foreground text-sm font-semibold group-hover:bg-[#282833] group-hover:border-white/35">
                                        Watch cut
                                        <span className="relative inline-flex w-4 h-4 overflow-hidden items-center justify-center">
                                            <ArrowRight className="w-4 h-4 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-4 group-hover:opacity-0" aria-hidden="true" />
                                            <ArrowRight className="w-4 h-4 absolute -translate-x-4 opacity-0 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0 group-hover:opacity-100" aria-hidden="true" />
                                        </span>
                                    </span>
                                </div>
                                <LinkPending />
                            </TiltLink>

                            <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                                {secondary.map((clip, i) => (
                                    <TiltLink
                                        key={clip.id}
                                        href={`/clips/${clip.id}`}
                                        prefetch={false}
                                        data-clip-card
                                        style={{ animationDelay: `${220 + i * 90}ms` }}
                                        className="shutter-reveal group relative aspect-video lg:aspect-auto lg:flex-1 rounded-2xl overflow-hidden bg-card border border-border hover:border-white/30 hover:shadow-[0_20px_42px_-12px_rgba(0,0,0,0.85)] active:scale-[0.985]"
                                    >
                                        <div className="absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
                                            <ClipPreview videoSrc={clip.videoSrc} poster={clip.poster} alt={clipLabel(clip)} priority />
                                        </div>
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent pointer-events-none" />
                                        {clip.score > 0 && (
                                            <span className="absolute top-3 left-3 z-20 flex items-center gap-1 text-xs font-bold text-white bg-black/65 px-2 py-0.5 rounded-full">
                                                <Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />
                                                {clip.score}
                                            </span>
                                        )}
                                        <div className="absolute inset-x-0 bottom-0 z-20 p-4 flex items-end justify-between gap-2 pointer-events-none">
                                            <div className="min-w-0">
                                                <h3 className="text-base font-bold text-white truncate">
                                                    {clip.title}
                                                </h3>
                                                <p className="text-xs text-white/75 truncate">{clip.animators || "Unknown animator"}</p>
                                            </div>
                                            <KineticArrow />
                                        </div>
                                        <LinkPending />
                                    </TiltLink>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>
            )}

            {trending.length > 0 && (
                <section id="trending" className="py-10">
                    <ScrollReveal className="mx-auto max-w-[1480px] px-5 md:px-10">
                        <div className="flex items-end justify-between gap-4 mb-7">
                            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
                                Trending this {period}
                            </h2>
                            <Link href="/animations" prefetch={false} className="group inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                                View all <ArrowRight className="w-4 h-4 transition-transform duration-250 group-hover:translate-x-1" aria-hidden="true" />
                            </Link>
                        </div>
                        <ClipGrid clips={trending} priorityCount={3} />
                    </ScrollReveal>
                </section>
            )}

            <section className="py-10 pb-16">
                <ScrollReveal className="mx-auto max-w-[1480px] px-5 md:px-10">
                    <div className="flex items-end justify-between gap-4 mb-7">
                        <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
                            Popular anime
                        </h2>
                        <Link href="/animations" prefetch={false} className="group inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                            Browse archive <ArrowRight className="w-4 h-4 transition-transform duration-250 group-hover:translate-x-1" aria-hidden="true" />
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 md:gap-6">
                        {series.map((item) => (
                            <TiltLink
                                key={item.tag}
                                href={`/animations?${new URLSearchParams({ search: item.tag })}`}
                                prefetch={false}
                                data-clip-card
                                className="group relative aspect-video rounded-xl overflow-hidden bg-card border border-border hover:border-white/30 hover:shadow-[0_20px_42px_-12px_rgba(0,0,0,0.85)] active:scale-[0.985]"
                            >
                                {item.clip && (
                                    <div className="absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
                                        <ClipPreview
                                            videoSrc={item.clip.videoSrc}
                                            poster={item.clip.poster}
                                            alt={`${item.name} sakuga clips`}
                                        />
                                    </div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />
                                <div className="absolute inset-x-0 bottom-0 z-20 p-4 flex items-end justify-between gap-2 pointer-events-none">
                                    <div className="min-w-0">
                                        <h3 className="font-bold text-white truncate">{item.name}</h3>
                                        {item.count !== null && (
                                            <p className="text-xs text-white/75 mt-0.5">
                                                {item.count.toLocaleString("en-US")} clips
                                            </p>
                                        )}
                                    </div>
                                    <KineticArrow />
                                </div>
                                <LinkPending />
                            </TiltLink>
                        ))}
                    </div>
                </ScrollReveal>
            </section>
        </main>
    );
}
