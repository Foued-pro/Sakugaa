import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Columns2, Star } from "lucide-react";
import { ClipPreview } from "@/components/clip-preview";
import { LinkPending } from "@/components/link-pending";
import type { ClipCardData } from "@/app/type/sakugabooru";

interface MediaCardProps {
    href: string;
    clip: Pick<ClipCardData, 'videoSrc' | 'frame' | 'poster'> | null;
    alt: string;
    title: string;
    subtitle: string;
    score?: number;
    comparable?: boolean;
    priority?: boolean;
    className?: string;
    /** Image floutée jusqu'au survol. */
    blurred?: boolean;
    children?: ReactNode;
    /** Bouton posé sur la carte, à côté du lien et non dedans. */
    action?: ReactNode;
}

/** Carte commune à tout le site : clips, animes et animateurs. */
export function MediaCard({ href, clip, alt, title, subtitle, score = 0, comparable = false, priority = false, className = 'aspect-video', blurred = false, children, action }: MediaCardProps) {
    return (
        <div data-clip-card className={`group/card relative ${className}`}>
            <Link
                href={href}
                prefetch={false}
                className="group absolute inset-0 block overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-200 hover:border-white/30"
            >
                {clip && (
                    <div className={`absolute inset-0 transition-[transform,filter] duration-300 ease-out ${blurred ? 'blur-2xl scale-110 group-hover:blur-none group-hover:scale-100 group-focus-visible:blur-none group-focus-visible:scale-100' : 'group-hover:scale-[1.03]'}`}>
                        <ClipPreview videoSrc={clip.videoSrc} frame={clip.frame} poster={clip.poster} alt={alt} priority={priority} />
                    </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent pointer-events-none" />
                <div className="absolute top-4 left-4 z-20 flex gap-2">
                    {score > 0 && <ScoreBadge score={score} />}
                    {comparable && <CompareBadge />}
                </div>
                {children}
                <div className="absolute inset-x-0 bottom-0 z-20 p-5 lg:p-6 flex items-end justify-between gap-3 pointer-events-none">
                    <div className="min-w-0">
                        <h3 className="font-bold text-white text-lg 2xl:text-xl leading-snug truncate">{title}</h3>
                        <p className="text-sm text-white/75 mt-0.5 truncate">{subtitle}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 mb-1 shrink-0 text-white opacity-0 -translate-x-1 transition-[transform,opacity] duration-200 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0" aria-hidden="true" />
                </div>
                <LinkPending />
            </Link>
            {action}
        </div>
    );
}

/** Le clip a une autre version, dessins ou animation terminée, à voir côte à côte. */
export function CompareBadge() {
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-xs font-bold text-white">
            <Columns2 className="w-3 h-3" aria-hidden="true" />
            Compare
        </span>
    );
}

export function ScoreBadge({ score, className = '' }: { score: number; className?: string }) {
    return (
        <span className={`inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-xs font-bold text-white ${className}`}>
            <Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />
            {score}
        </span>
    );
}
