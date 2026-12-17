"use client";

import { useEffect, useRef } from "react";

const HOLD_DELAY = 350;
const HOLD_INTERVAL = 125;

interface HoldButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
    /** `repeated` est vrai quand l'appel vient du maintien du bouton. */
    onStep: (repeated: boolean) => void;
}

/** Bouton qui répète son action tant qu'on le garde enfoncé. */
export function HoldButton({ onStep, ...props }: HoldButtonProps) {
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const stop = () => clearTimeout(timer.current);

    useEffect(() => () => clearTimeout(timer.current), []);

    const start = (event: React.PointerEvent) => {
        if (event.button !== 0) return;
        stop();
        onStep(false);
        const repeat = () => {
            onStep(true);
            timer.current = setTimeout(repeat, HOLD_INTERVAL);
        };
        timer.current = setTimeout(repeat, HOLD_DELAY);
    };

    return (
        <button
            {...props}
            type="button"
            onPointerDown={start}
            onPointerUp={stop}
            onPointerLeave={stop}
            onPointerCancel={stop}
            onContextMenu={event => event.preventDefault()}
            // Clic venant du clavier ou d'un lecteur d'écran.
            onClick={event => { if (event.detail === 0) onStep(false); }}
        />
    );
}
