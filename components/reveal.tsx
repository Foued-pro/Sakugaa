"use client";

import { MoveHorizontal } from "lucide-react";
import type { RefObject } from "react";

const tag = "absolute top-4 rounded-full bg-black/65 px-3 py-0.5 text-xs font-bold text-white";

/** Partie visible de chaque côté de la séparation, placée à « --cut ». */
export const LEFT_OF_CUT = 'inset(0 calc(100% - var(--cut, 50%)) 0 0)';
export const RIGHT_OF_CUT = 'inset(0 0 0 var(--cut, 50%))';

interface RevealProps {
    /** Élément qui contient les deux images superposées : il porte la variable « --cut ». */
    box: RefObject<HTMLElement | null>;
    input?: RefObject<HTMLInputElement | null>;
    left: string;
    right: string;
}

export function moveCut(box: HTMLElement | null, percent: number) {
    box?.style.setProperty('--cut', `${percent}%`);
}

/** Séparation à faire glisser, posée par-dessus deux images superposées. */
export function Reveal({ box, input, left, right }: RevealProps) {
    return (
        <div className="group absolute inset-0">
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ clipPath: LEFT_OF_CUT }}><span className={`${tag} left-4`}>{left}</span></div>
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ clipPath: RIGHT_OF_CUT }}><span className={`${tag} right-4`}>{right}</span></div>
            <div aria-hidden="true" className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white pointer-events-none" style={{ left: 'var(--cut, 50%)' }}>
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-full bg-white text-black shadow-lg group-focus-within:ring-4 group-focus-within:ring-white/40">
                    <MoveHorizontal size={20} />
                </span>
            </div>
            <input
                ref={input}
                type="range"
                min={0}
                max={100}
                step={0.5}
                defaultValue={50}
                aria-label={`Reveal: ${left} or ${right}`}
                onInput={event => moveCut(box.current, Number(event.currentTarget.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize touch-pan-y"
            />
        </div>
    );
}
