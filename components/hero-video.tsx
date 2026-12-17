"use client";

import { useEffect, useRef, useState } from "react";
import { shouldSaveData } from "@/components/clip-preview";

/**
 * Clip vedette lancé tout seul, par-dessus sa première image. Il démarre une fois
 * la page chargée, se met en pause hors de l'écran, et ne se lance pas en mode
 * économie de données ou animations réduites.
 */
export function HeroVideo({ src }: { src: string }) {
    const ref = useRef<HTMLVideoElement>(null);
    const [playing, setPlaying] = useState(false);

    useEffect(() => {
        const video = ref.current;
        if (!video || shouldSaveData()) return;

        const observer = new IntersectionObserver(([entry]) => {
            if (!entry?.isIntersecting) return video.pause();
            if (!video.src) video.src = src;
            // Lecture refusée (économie d'énergie) : la première image reste affichée.
            video.play().catch(() => {});
        }, { threshold: 0.25 });

        const start = () => observer.observe(video);
        if (document.readyState === 'complete') start();
        else window.addEventListener('load', start, { once: true });

        return () => {
            window.removeEventListener('load', start);
            observer.disconnect();
            video.pause();
            video.removeAttribute('src');
            video.load();
        };
    }, [src]);

    return (
        <video
            ref={ref}
            muted
            loop
            playsInline
            disablePictureInPicture
            disableRemotePlayback
            tabIndex={-1}
            aria-hidden="true"
            onPlaying={() => setPlaying(true)}
            className={`preview-video absolute inset-0 w-full h-full object-cover pointer-events-none ${playing ? 'opacity-100' : 'opacity-0'}`}
        />
    );
}
