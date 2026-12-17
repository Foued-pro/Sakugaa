import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import { ClipPreview } from "@/components/clip-preview";
import { LinkPending } from "@/components/link-pending";
import type { ClipCardData } from "@/app/type/sakugabooru";

export function clipLabel({ title, animators }: ClipCardData): string {
    return animators && animators !== title ? `${title} — ${animators}` : title;
}

export function ClipCard({ clip, priority = false }: { clip: ClipCardData; priority?: boolean }) {
    return (
        <Link
            href={`/clips/${clip.id}`}
            prefetch={false}
            data-clip-card
            className="group block bg-white border border-gray-100 rounded-2xl overflow-hidden hover:border-gray-200 hover:shadow-lg transition-[box-shadow,border-color] duration-200"
        >
            <div className="aspect-video relative overflow-hidden bg-gray-100">
                <ClipPreview videoSrc={clip.videoSrc} poster={clip.poster} alt={clipLabel(clip)} priority={priority} />
                {clip.score > 0 && (
                    <span className="absolute top-3 left-3 z-20 flex items-center gap-1 text-xs font-bold text-white bg-black/60 px-2 py-1 rounded-full">
                        <Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />
                        {clip.score}
                    </span>
                )}
                <span className="absolute bottom-3 right-3 z-20 w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-md opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-[opacity,transform] duration-200 pointer-events-none">
                    <ArrowRight className="w-4 h-4 text-[#1a1a1a]" aria-hidden="true" />
                </span>
                <LinkPending />
            </div>
            <div className="px-4 py-4">
                <h3 className="font-semibold text-[#1a1a1a] text-base leading-tight line-clamp-1 group-hover:text-[#8b5cf6] transition-colors">
                    {clip.title}
                </h3>
                <p className="text-sm text-gray-500 mt-1.5 truncate">{clip.animators || 'Unknown animator'}</p>
            </div>
        </Link>
    );
}

export function ClipGrid({ clips, priorityCount = 0 }: { clips: ClipCardData[]; priorityCount?: number }) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {clips.map((clip, i) => <ClipCard key={clip.id} clip={clip} priority={i < priorityCount} />)}
        </div>
    );
}

export function ClipGridSkeleton({ count = 9 }: { count?: number }) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" role="status" aria-label="Loading clips">
            {Array.from({ length: count }, (_, i) => (
                <div key={i} className="border border-gray-100 rounded-2xl overflow-hidden animate-pulse">
                    <div className="aspect-video bg-gray-100" />
                    <div className="px-4 py-4 space-y-2">
                        <div className="h-4 bg-gray-100 rounded w-3/4" />
                        <div className="h-3.5 bg-gray-100 rounded w-1/2" />
                    </div>
                </div>
            ))}
        </div>
    );
}
