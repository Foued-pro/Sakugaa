import { UserRound } from "lucide-react";
import { CARD_GRID, cardLayout } from "@/components/card-grid";
import { MediaCard } from "@/components/media-card";
import type { ClipCardData } from "@/app/type/sakugabooru";

export function clipLabel({ title, animators }: ClipCardData): string {
    return animators && animators !== title ? `${title} — ${animators}` : title;
}

export function ClipCard({ clip, priority = false, large = false, className }: { clip: ClipCardData; priority?: boolean; large?: boolean; className?: string }) {
    return (
        <MediaCard
            href={`/clips/${clip.id}`}
            clip={clip}
            alt={clipLabel(clip)}
            title={clip.title}
            subtitle={clip.animators || 'Unknown animator'}
            score={clip.score}
            priority={priority}
            large={large}
            blurred={clip.explicit}
            {...(className && { className })}
        >
            {clip.explicit && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/35 pointer-events-none group-hover:opacity-0 group-focus-visible:opacity-0 transition-opacity duration-200">
                    <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-black/60">
                        <UserRound className="h-6 w-6 text-foreground" strokeWidth={1.8} aria-hidden="true" />
                        <span className="absolute -bottom-1 -right-1 rounded-full bg-[#262630] border border-white/25 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-foreground">
                            18+
                        </span>
                    </div>
                </div>
            )}
        </MediaCard>
    );
}

export function ClipGrid({ clips, priorityCount = 0, featured = false }: {
    clips: ClipCardData[];
    priorityCount?: number;
    /** Met certaines cartes en grand, pour les longues listes. */
    featured?: boolean;
}) {
    return (
        <div className={CARD_GRID}>
            {clips.map((clip, i) => <ClipCard key={clip.id} clip={clip} priority={i < priorityCount} {...(featured && cardLayout(i))} />)}
        </div>
    );
}

export function ClipGridSkeleton({ count = 9 }: { count?: number }) {
    return (
        <div className={CARD_GRID} role="status" aria-label="Loading clips">
            {Array.from({ length: count }, (_, i) => (
                <div key={i} className={`border border-border bg-card rounded-2xl animate-pulse ${cardLayout(i).className ?? 'aspect-video'}`} />
            ))}
        </div>
    );
}
