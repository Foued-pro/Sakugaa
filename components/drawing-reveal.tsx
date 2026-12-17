"use client";

import { MoveHorizontal } from "lucide-react";
import { useRef } from "react";

interface DrawingRevealProps { drawing: string; finished: string; title: string }

const layer = "absolute inset-0 w-full h-full object-cover text-transparent";
const tag = "absolute top-4 rounded-full bg-black/65 px-3 py-0.5 text-xs font-bold text-white pointer-events-none";

/** Le même instant, dessiné puis terminé : on fait glisser la séparation. */
export function DrawingReveal({ drawing, finished, title }: DrawingRevealProps) {
    const box = useRef<HTMLDivElement>(null);
    return (
        <div ref={box} className="group relative aspect-video overflow-hidden rounded-2xl border border-border bg-card" style={{ '--cut': '50%' } as React.CSSProperties}>
            <img src={finished} alt={`${title}, finished animation`} width={1280} height={720} loading="lazy" className={layer} />
            <img src={drawing} alt={`${title}, original drawing`} width={1280} height={720} loading="lazy" className={layer} style={{ clipPath: 'inset(0 calc(100% - var(--cut)) 0 0)' }} />
            <span className={`${tag} left-4`}>Drawing</span>
            <span className={`${tag} right-4`}>Finished</span>
            <div aria-hidden="true" className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white pointer-events-none" style={{ left: 'var(--cut)' }}>
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-full bg-white text-black shadow-lg group-focus-within:ring-4 group-focus-within:ring-white/40">
                    <MoveHorizontal size={20} />
                </span>
            </div>
            <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                defaultValue={50}
                aria-label="Reveal the drawing or the finished animation"
                onInput={event => box.current?.style.setProperty('--cut', `${event.currentTarget.value}%`)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize touch-pan-y"
            />
        </div>
    );
}
