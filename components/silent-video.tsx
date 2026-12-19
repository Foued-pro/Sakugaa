"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Même sur un écran à 120 Hz, inutile de redessiner plus souvent. */
const MIN_GAP_MS = 12;

/**
 * Vidéo d'ambiance, sans commandes. L'iPhone peut poser les siennes (pause, ±10 s…) sur n'importe quelle vidéo
 * visible : un canevas posé dessus recopie donc ses images, et cache ces boutons. La vidéo reste visible dessous :
 * l'iPhone peut ne pas fournir les images d'une vidéo transparente, et elle prend le relais si la copie échoue.
 * La place de la vidéo et son lancement reviennent au composant qui l'utilise.
 */
export function SilentVideo({ ref, loop = false }: { ref: RefObject<HTMLVideoElement | null>; loop?: boolean }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const [video, canvas] = [ref.current, canvasRef.current];
        const context = canvas?.getContext('2d');
        if (!video || !canvas || !context) return;
        let request = 0;
        let drawnAt = 0;
        let time = -1;
        const draw = (now: number) => {
            if (video.paused) return;
            request = requestAnimationFrame(draw);
            if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.seeking || video.currentTime === time || now - drawnAt < MIN_GAP_MS) return;
            drawnAt = now;
            time = video.currentTime;
            // Pas plus de points que l'écran n'en montre.
            const width = Math.min(video.videoWidth, Math.round(canvas.clientWidth * window.devicePixelRatio));
            const height = Math.round(width * video.videoHeight / video.videoWidth);
            if (!width || !height) return;
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
            }
            context.drawImage(video, 0, 0, width, height);
            canvas.style.opacity = '1';
        };
        const start = () => {
            video.style.opacity = '1';
            cancelAnimationFrame(request);
            request = requestAnimationFrame(draw);
        };
        video.addEventListener('playing', start);
        if (!video.paused) start();
        return () => {
            video.removeEventListener('playing', start);
            cancelAnimationFrame(request);
        };
    }, [ref]);

    const place = "absolute inset-0 w-full h-full object-cover pointer-events-none opacity-0";
    return (
        <>
            <video ref={ref} muted loop={loop} playsInline preload="auto" disablePictureInPicture disableRemotePlayback tabIndex={-1} aria-hidden="true" className={place} />
            <canvas ref={canvasRef} aria-hidden="true" className={place} />
        </>
    );
}
