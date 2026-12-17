"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";

interface SharedTimelineProps {
    left: RefObject<ClipPlayerHandle | null>;
    right: RefObject<ClipPlayerHandle | null>;
    onScrub: () => void;
}

/** Barre de temps des deux vidéos à la fois, limitée au passage qu'elles ont en commun. */
export function SharedTimeline({ left, right, onScrub }: SharedTimelineProps) {
    const ref = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            const [a, b, slider] = [left.current, right.current, ref.current];
            if (!a || !b || !slider || !a.video.duration || !b.video.duration) return;
            const time = a.time();
            const gap = b.time() - time;
            const from = Math.max(0, -gap);
            const to = Math.min(a.video.duration, b.video.duration - gap);
            slider.min = String(from);
            slider.max = String(to);
            slider.value = String(time);
            slider.style.setProperty('--played', `${to > from ? Math.min(100, Math.max(0, ((time - from) / (to - from)) * 100)) : 0}%`);
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [left, right]);

    return (
        <input
            ref={ref}
            type="range"
            min={0}
            max={1}
            step="any"
            defaultValue={0}
            aria-label="Position in both videos"
            className="frame-slider"
            onInput={event => {
                const [a, b] = [left.current, right.current];
                if (!a || !b) return;
                const time = Number(event.currentTarget.value);
                onScrub();
                const gap = b.time() - a.time();
                a.seek(time);
                b.seek(time + gap);
            }}
        />
    );
}
