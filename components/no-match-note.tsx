"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";
import type { placeFor } from "@/lib/pieces";

interface NoMatchNoteProps {
    left: RefObject<ClipPlayerHandle | null>;
    placeAt: (time: number) => ReturnType<typeof placeFor> | null;
}

/** Explique pourquoi la vidéo de droite attend : elle n'a rien pour ce passage. */
export function NoMatchNote({ left, placeAt }: NoMatchNoteProps) {
    const ref = useRef<HTMLParagraphElement>(null);

    useEffect(() => {
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            const a = left.current;
            if (ref.current) ref.current.hidden = !a || !placeAt(a.time())?.held;
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [left, placeAt]);

    return (
        <p ref={ref} hidden className="absolute top-3 right-3 z-10 px-3 py-1 rounded-full bg-black/75 text-xs font-medium text-foreground pointer-events-none">
            Nothing for this part
        </p>
    );
}
