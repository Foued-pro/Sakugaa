import Link from "next/link";
import { ArrowRight, Star, UserRound } from "lucide-react";
import { ClipPreview } from "@/components/clip-preview";
import { LinkPending } from "@/components/link-pending";
import type { ClipCardData } from "@/app/type/sakugabooru";

export function clipLabel({ title, animators }: ClipCardData): string {
    return animators && animators !== title ? `${title} — ${animators}` : title;
}

function ClipCard({ clip, priority = false, index = 0 }: { clip: ClipCardData; priority?: boolean; index?: number }) {
    return (
        <Link
            href={`/clips/${clip.id}`}
            prefetch={false}
            data-clip-card
            style={{ animationDelay: `${Math.min(index, 11) * 35}ms` }}
            className="card-rise group relative block aspect-video rounded-2xl overflow-hidden bg-card border border-border transition-[transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-white/30 hover:shadow-[0_18px_38px_-12px_rgba(0,0,0,0.8)] active:translate-y-0 active:scale-[0.985]"
        >
            <div className={clip.explicit ? 'absolute inset-0 blur-2xl scale-110 group-hover:blur-none group-hover:scale-100 group-focus-visible:blur-none group-focus-visible:scale-100 transition-[filter,transform] duration-300' : 'absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]'}>
                <ClipPreview videoSrc={clip.videoSrc} poster={clip.poster} alt={clipLabel(clip)} priority={priority} />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent pointer-events-none" />
            {clip.score > 0 && (
                <span className="absolute top-3 left-3 z-20 flex items-center gap-1 text-xs font-bold text-foreground bg-black/65 backdrop-blur-xs border border-white/10 px-2.5 py-0.5 rounded-full">
                    <Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />
                    {clip.score}
                </span>
            )}
            {clip.explicit && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/35 pointer-events-none opacity-100 group-hover:opacity-0 group-focus-visible:opacity-0 transition-opacity duration-250">
                    <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-black/45 backdrop-blur-md shadow-lg">
                        <UserRound className="h-6 w-6 text-foreground" strokeWidth={1.8} aria-hidden="true" />
                        <span className="absolute -bottom-1 -right-1 rounded-full bg-[#262630] border border-white/25 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-foreground shadow-sm">
                            18+
                        </span>
                    </div>
                </div>
            )}
            <div className="absolute inset-x-0 bottom-0 z-20 p-4 flex items-end justify-between gap-3 pointer-events-none">
                <div className="min-w-0">
                    <h3 className="font-bold text-foreground text-base leading-snug truncate">
                        {clip.title}
                    </h3>
                    <p className="text-xs text-white/70 mt-0.5 truncate">{clip.animators || 'Unknown animator'}</p>
                </div>
                <span className="w-8 h-8 rounded-full bg-black/70 backdrop-blur-md border border-white/15 flex items-center justify-center shrink-0 opacity-0 translate-y-1.5 scale-90 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 group-focus-visible:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:scale-100 transition-[opacity,transform] duration-200">
                    <ArrowRight className="w-4 h-4 text-foreground" aria-hidden="true" />
                </span>
            </div>
            <LinkPending />
        </Link>
    );
}

export function ClipGrid({ clips, priorityCount = 0 }: { clips: ClipCardData[]; priorityCount?: number }) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-7 lg:gap-8">
            {clips.map((clip, i) => <ClipCard key={clip.id} clip={clip} priority={i < priorityCount} index={i} />)}
        </div>
    );
}

export function ClipGridSkeleton({ count = 9 }: { count?: number }) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-7 lg:gap-8" role="status" aria-label="Loading clips">
            {Array.from({ length: count }, (_, i) => (
                <div key={i} className="aspect-video border border-border bg-card rounded-2xl animate-pulse" />
            ))}
        </div>
    );
}
