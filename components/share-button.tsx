"use client";

import { Check, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { track } from "@/lib/track";
import { pagePlayer, playerLink, type PlayerStart } from "@/lib/player-link";

/** Partage sur téléphone, copie du lien ailleurs. « copied » redevient faux tout seul. */
export function useShareLink(clipId: number, title: string) {
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 1800);
        return () => clearTimeout(timer);
    }, [copied]);

    const share = async (moment: PlayerStart) => {
        track('share');
        const url = new URL(playerLink(clipId, moment), window.location.origin).href;
        if (window.matchMedia('(pointer: coarse)').matches && navigator.share) {
            await navigator.share({ title, url }).catch(() => undefined);
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
        } catch {
            window.prompt('Copy this link', url);
        }
    };
    return { copied, share };
}

/** Partage l'image affichée par le lecteur de la page, ou le passage répété. */
export function ShareButton({ clipId, title, isVideo }: { clipId: number; title: string; isVideo: boolean }) {
    const { copied, share } = useShareLink(clipId, title);
    return (
        <button
            type="button"
            onClick={() => void share(pagePlayer.read?.() ?? {})}
            title={isVideo ? 'Copy a link to the frame on screen' : 'Copy the link'}
            className="btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06]"
        >
            {copied ? <Check size={18} aria-hidden="true" /> : <Share2 size={18} aria-hidden="true" />}
            <span role="status">{copied ? 'Link copied' : isVideo ? 'Share frame' : 'Share'}</span>
        </button>
    );
}
