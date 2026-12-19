"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";
import type { Place } from "@/lib/pieces";

/** Durée minimale pour avoir le temps de lire, en secondes. */
const READABLE = 0.5;

interface NoMatchNoteProps {
    left: RefObject<ClipPlayerHandle | null>;
    placeAt: (time: number) => Place | null;
    /** Vue superposée : la couleur suffit, le mot cacherait l'image. */
    silent: boolean;
    /** Noir et blanc sur ce qui n'existe qu'à gauche. */
    gray: boolean;
}

/**
 * Quand une image de gauche n'a pas d'équivalent, la vidéo de droite attend : on dit pourquoi,
 * et celle de gauche passe en noir et blanc pour qu'on le voie tout de suite.
 */
export function NoMatchNote({ left, placeAt, silent, gray }: NoMatchNoteProps) {
    const ref = useRef<HTMLParagraphElement>(null);

    useEffect(() => {
        let request = 0;
        let video: HTMLVideoElement | undefined;
        const update = () => {
            request = requestAnimationFrame(update);
            const [a, note] = [left.current, ref.current];
            if (!a || !note) return;
            video = a.video;
            const place = placeAt(a.time());
            // Pendant la lecture, un mot affiché le temps d'une image ne ferait que clignoter.
            note.hidden = silent || !place?.held || (!video.paused && place.gap < READABLE);
            video.style.filter = gray && place?.held ? 'grayscale(1)' : '';
        };
        request = requestAnimationFrame(update);
        return () => {
            cancelAnimationFrame(request);
            if (video) video.style.filter = '';
        };
    }, [left, placeAt, silent, gray]);

    return <p ref={ref} hidden className="absolute top-3 right-3 z-10 px-3 py-1 rounded-full bg-black/75 text-xs font-medium text-foreground pointer-events-none">Not in this version</p>;
}
