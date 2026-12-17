"use client";

import Link from "next/link";
import { ClipGrid } from "@/components/clip-card";
import { useAccount } from "@/lib/account";
import { useFavorites } from "@/lib/favorites";

/** Dit où les favoris sont gardés, selon que l'on est connecté ou non. */
export function FavoritesNote() {
    const account = useAccount();
    const className = "text-base md:text-lg text-muted-foreground mt-4";
    // Place gardée pendant le chargement : la page ne saute pas.
    if (account === undefined) return <p key="loading" aria-hidden="true" className={className}>&nbsp;</p>;
    if (account) return <p key="account" className={className}>Saved to your account, on all your devices.</p>;
    return <p key="browser" className={className}>Saved in this browser. <Link href="/account" prefetch={false} className="text-foreground underline underline-offset-4">Sign in</Link> to find them on all your devices.</p>;
}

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
