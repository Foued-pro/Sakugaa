"use client";

import { Heart } from "lucide-react";
import { toggleFavorite, useIsFavorite } from "@/lib/favorites";
import type { ClipCardData } from "@/app/type/sakugabooru";

const heart = (saved: boolean) => saved ? 'fill-rose-500 text-rose-500' : '';

/** Cœur posé sur une carte : toujours visible au doigt, au survol avec une souris. */
export function CardFavorite({ clip }: { clip: ClipCardData }) {
    const saved = useIsFavorite(clip.id);
    return (
        <button
            type="button"
            aria-pressed={saved}
            aria-label={`Favorite: ${clip.title}`}
            title={saved ? 'Remove from favorites' : 'Add to favorites'}
            onClick={() => toggleFavorite(clip)}
            className={`btn-smooth absolute top-2 right-2 z-30 w-11 h-11 flex items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85 touch-manipulation ${saved ? '' : '[@media(hover:hover)]:opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100'}`}
        >
            <Heart size={20} className={heart(saved)} aria-hidden="true" />
        </button>
    );
}

export function FavoriteButton({ clip }: { clip: ClipCardData }) {
    const saved = useIsFavorite(clip.id);
    return (
        <button
            type="button"
            aria-pressed={saved}
            onClick={() => toggleFavorite(clip)}
            className="btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06] touch-manipulation"
        >
            <Heart size={18} className={heart(saved)} aria-hidden="true" />
            Favorite
        </button>
    );
}
