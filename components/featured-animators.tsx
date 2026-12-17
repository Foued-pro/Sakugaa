import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ClipPreview } from "@/components/clip-preview";
import { LinkPending } from "@/components/link-pending";
import type { FeaturedArtist } from "@/lib/featured-artists";
import type { ClipCardData } from "@/app/type/sakugabooru";

export interface AnimatorWithClip extends FeaturedArtist {
    count: number | null;
    clip: ClipCardData | null;
}

export function FeaturedAnimators({ animators }: { animators: AnimatorWithClip[] }) {
    return (
        <section className="py-24 bg-white border-t border-gray-100">
            <div className="max-w-[1500px] mx-auto px-6 md:px-12">
                <div className="flex justify-between items-end mb-12">
                    <div>
                        <span className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#8b5cf6]">Featured Artists</span>
                        <h2 className="text-4xl md:text-5xl font-bold mt-3 text-[#1a1a1a] leading-tight tracking-tight">
                            The artists
                            <br />
                            <span className="font-serif italic font-medium text-gray-400">behind the craft.</span>
                        </h2>
                    </div>
                    <Link href="/artists" className="group flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-[#1a1a1a] transition-colors">
                        Browse all
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </Link>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                    {animators.map((animator) => (
                        <Link
                            key={animator.slug}
                            href={`/artists/${animator.slug}`}
                            prefetch={false}
                            data-clip-card
                            className="group flex flex-col md:flex-row md:h-[260px] overflow-hidden rounded-2xl bg-white border border-gray-100 hover:border-gray-200 hover:shadow-lg transition-[box-shadow,border-color] duration-200"
                        >
                            <div className="w-full md:w-2/5 h-[200px] md:h-full relative overflow-hidden bg-gray-100 shrink-0">
                                {animator.clip && (
                                    <ClipPreview videoSrc={animator.clip.videoSrc} poster={animator.clip.poster} alt={`Animation by ${animator.name}`} />
                                )}
                                <LinkPending />
                            </div>
                            <div className="flex-1 p-6 md:p-8 flex flex-col justify-between">
                                <div>
                                    <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#8b5cf6] mb-3">Animator Spotlight</p>
                                    <h3 className="text-2xl md:text-3xl font-bold text-[#1a1a1a] leading-tight group-hover:text-[#8b5cf6] transition-colors">
                                        {animator.name}
                                    </h3>
                                    <p className="text-sm text-gray-500 mt-2">{animator.style}</p>
                                </div>
                                <div className="flex items-center justify-between pt-6 border-t border-gray-100 mt-6">
                                    <div>
                                        {animator.count !== null && (
                                            <>
                                                <div className="text-xl font-bold text-[#1a1a1a]">{animator.count}</div>
                                                <div className="text-[11px] text-gray-500 uppercase tracking-[0.2em] mt-0.5">clips archived</div>
                                            </>
                                        )}
                                    </div>
                                    <span className="w-10 h-10 rounded-full flex items-center justify-center text-white bg-[#1a1a1a] -rotate-45 group-hover:rotate-0 group-hover:bg-[#8b5cf6] transition-[transform,rotate,background-color] duration-200">
                                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                                    </span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    );
}
