"use client";

import { useLinkStatus } from "next/link";

/** Retour visuel immédiat au clic, pendant que le serveur prépare la page. */
export function LinkPending() {
    const { pending } = useLinkStatus();
    if (!pending) return null;
    return (
        <span className="absolute inset-0 z-30 flex items-center justify-center bg-white/50" role="status" aria-label="Loading">
            <span className="w-8 h-8 border-[3px] border-white border-t-[#8b5cf6] rounded-full animate-spin" />
        </span>
    );
}
