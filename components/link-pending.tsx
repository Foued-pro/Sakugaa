"use client";

import { useLinkStatus } from "next/link";

/** Retour visuel immédiat au clic, pendant que le serveur prépare la page. */
export function LinkPending() {
    const { pending } = useLinkStatus();
    if (!pending) return null;
    return (
        <span className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-xs" role="status" aria-label="Loading">
            <span className="w-8 h-8 border-[3px] border-white/25 border-t-white rounded-full animate-spin" />
        </span>
    );
}

/** Même principe pour un lien texte : il clignote doucement jusqu'à l'arrivée de la page. */
export function PendingLabel({ children }: { children: React.ReactNode }) {
    const { pending } = useLinkStatus();
    return <span className={`inline-flex items-center gap-1.5 ${pending ? 'animate-pulse' : ''}`}>{children}</span>;
}
