"use client";

import { useRef } from "react";
import { LEFT_OF_CUT, Reveal } from "@/components/reveal";
import { track } from "@/lib/track";

interface DrawingRevealProps { drawing: string; finished: string; title: string }

const layer = "absolute inset-0 w-full h-full object-cover text-transparent";

/** Le même instant, dessiné puis terminé. */
export function DrawingReveal({ drawing, finished, title }: DrawingRevealProps) {
    const box = useRef<HTMLDivElement>(null);
    const moved = useRef(false);
    const onFirstMove = () => {
        if (!moved.current) track('slider');
        moved.current = true;
    };
    return (
        <div ref={box} onInput={onFirstMove} className="relative aspect-video overflow-hidden rounded-2xl border border-border bg-card">
            <img src={finished} alt={`${title}, finished animation`} width={1280} height={720} loading="lazy" className={layer} />
            <img src={drawing} alt={`${title}, original drawing`} width={1280} height={720} loading="lazy" className={layer} style={{ clipPath: LEFT_OF_CUT }} />
            <Reveal box={box} left="Drawing" right="Finished" />
        </div>
    );
}
