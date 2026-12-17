"use client";

import Link from "next/link";
import { ClipGrid } from "@/components/clip-card";
import { useFavorites } from "@/lib/favorites";

export function FavoritesList() {
    const clips = useFavorites();
    if (!clips) return null;
    if (!clips.length) {
        return (
            <div className="py-24 flex flex-col items-center gap-6 text-center">
                <p className="text-muted-foreground">No favorites yet. Tap the heart on a clip to keep it here.</p>
                <Link href="/trending" prefetch={false} className="btn-smooth px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">
                    See trending clips
                </Link>
            </div>
        );
    }
    return <ClipGrid clips={clips} />;
}
