import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ClipGrid } from "@/components/clip-card";
import type { ClipCardData } from "@/app/type/sakugabooru";

export function TrendingSection({ clips, period }: { clips: ClipCardData[]; period: 'week' | 'month' }) {
    if (clips.length === 0) return null;

    return (
        <section id="trending" className="py-24 bg-white border-t border-gray-100">
            <div className="max-w-[1500px] mx-auto px-6 md:px-12">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-12">
                    <div>
                        <span className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#8b5cf6]">Trending Now</span>
                        <h2 className="text-4xl md:text-5xl font-bold mt-3 text-[#1a1a1a] leading-tight tracking-tight">
                            This {period}&apos;s
                            <br />
                            <span className="font-serif italic font-medium text-gray-400">top clips.</span>
                        </h2>
                    </div>
                    <Link href="/animations" className="group flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-[#1a1a1a] transition-colors">
                        View all
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </Link>
                </div>
                <ClipGrid clips={clips} />
            </div>
        </section>
    );
}
