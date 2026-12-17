import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { clipLabel } from "@/components/clip-card";
import { ClipPreview } from "@/components/clip-preview";
import { LinkPending } from "@/components/link-pending";
import type { ClipCardData } from "@/app/type/sakugabooru";

const STATS = [['100k+', 'clips'], ['2k+', 'animators'], ['作画', 'sakuga']] as const;

export function HeroSection({ clips }: { clips: ClipCardData[] }) {
    return (
        <section className="relative bg-white overflow-hidden">
            <div aria-hidden="true" className="absolute right-0 top-1/2 -translate-y-1/2 text-[22rem] font-bold text-gray-50 leading-none select-none pointer-events-none pr-8 hidden xl:block">
                作画
            </div>

            <div className="relative mx-auto max-w-[1500px] px-6 md:px-12 pt-32 pb-20 md:pt-40 md:pb-24">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-end">
                    <div className="rise">
                        <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#8b5cf6] mb-8">
                            作画 — Sakuga Archive
                        </p>
                        <div className="flex gap-6 items-start">
                            <div className="w-px bg-[#c4b5fd] self-stretch mt-2 hidden lg:block shrink-0" />
                            <h1 className="text-5xl sm:text-6xl md:text-7xl xl:text-[5.5rem] font-bold leading-[0.95] tracking-tight text-[#1a1a1a]">
                                The art of
                                <br />
                                animation
                                <br />
                                <span className="font-serif italic font-medium text-[#c4b5fd]">deserves better.</span>
                            </h1>
                        </div>

                        <div className="flex items-center gap-6 sm:gap-10 mt-12 lg:pl-7">
                            {STATS.map(([value, label], i) => (
                                <div key={label} className={i > 0 ? 'border-l border-gray-200 pl-6 sm:pl-10' : ''}>
                                    <div className="text-2xl font-bold text-[#1a1a1a]">{value}</div>
                                    <div className="text-[11px] text-gray-500 mt-1 tracking-[0.2em] uppercase">{label}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="rise lg:pb-2 flex flex-col justify-end" style={{ animationDelay: '80ms' }}>
                        <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-gray-500 mb-4">What is this</p>
                        <p className="text-lg text-gray-500 leading-relaxed max-w-md">
                            Sakugabooru has catalogued exceptional anime animation for years —
                            the cuts where an animator&apos;s hand becomes unmistakable.
                            The data is excellent. The interface was not. This is the fix.
                        </p>
                        <div className="flex gap-3 mt-8">
                            <Link href="/animations" className="group h-12 px-7 rounded-full bg-[#1a1a1a] text-white text-sm font-medium flex items-center gap-2 hover:bg-black transition-colors">
                                Explore clips
                                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                            </Link>
                            <Link href="/about" className="h-12 px-7 rounded-full border border-gray-200 text-sm font-medium text-gray-600 flex items-center hover:border-gray-400 hover:text-[#1a1a1a] transition-colors">
                                About
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            {clips.length > 0 && (
                <div className="marquee-mask relative w-full overflow-hidden border-t border-gray-100 py-6">
                    <div className="animate-marquee">
                        {/* La liste est doublée pour que le défilement boucle sans coupure. */}
                        {[...clips, ...clips].map((clip, index) => {
                            const isCopy = index >= clips.length;
                            return (
                                <Link
                                    key={`${clip.id}-${index}`}
                                    href={`/clips/${clip.id}`}
                                    prefetch={false}
                                    data-clip-card
                                    aria-hidden={isCopy || undefined}
                                    tabIndex={isCopy ? -1 : undefined}
                                    className="block shrink-0 mr-4 relative w-[260px] md:w-[380px] aspect-video rounded-xl overflow-hidden"
                                >
                                    <ClipPreview videoSrc={clip.videoSrc} poster={clip.poster} alt={clipLabel(clip)} priority={index < 4} />
                                    <LinkPending />
                                </Link>
                            );
                        })}
                    </div>
                </div>
            )}
        </section>
    );
}
