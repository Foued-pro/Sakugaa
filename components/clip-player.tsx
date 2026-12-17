"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const CONTROLS_TIMEOUT = 2000;
const TOUCH_QUERY = '(hover: none)';

function subscribeTouch(onChange: () => void) {
    const query = window.matchMedia(TOUCH_QUERY);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
}

/**
 * Écrans tactiles : iOS laisse ses boutons affichés sur la vidéo, même quand on
 * touche ailleurs. On ne les active donc qu'au toucher, puis on les retire après
 * un court délai ou dès qu'on touche le reste de la page.
 */
function useTouchControls(ref: React.RefObject<HTMLVideoElement | null>) {
    const touch = useSyncExternalStore(subscribeTouch, () => window.matchMedia(TOUCH_QUERY).matches, () => true);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const video = ref.current;
        if (!video || !touch) return;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const hideLater = () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                if (!video.paused && !video.seeking) setOpen(false);
            }, CONTROLS_TIMEOUT);
        };
        const show = () => {
            setOpen(true);
            hideLater();
        };
        const onOutside = (event: PointerEvent) => {
            if (event.target === video) return;
            clearTimeout(timer);
            setOpen(false);
        };
        // Lecture automatique refusée (économie d'énergie) : il faut un bouton lecture.
        const showIfBlocked = () => {
            if (video.paused) setOpen(true);
        };

        const activity = ['pointerdown', 'play', 'seeked', 'volumechange'];
        video.addEventListener('click', show);
        activity.forEach(name => video.addEventListener(name, hideLater));
        document.addEventListener('pointerdown', onOutside);
        video.play().catch(showIfBlocked);
        return () => {
            clearTimeout(timer);
            video.removeEventListener('click', show);
            activity.forEach(name => video.removeEventListener(name, hideLater));
            document.removeEventListener('pointerdown', onOutside);
        };
    }, [ref, touch]);

    return !touch || open;
}

interface ClipPlayerProps {
    src: string;
    poster: string;
    width: number;
    height: number;
    title: string;
}

export function ClipPlayer({ src, poster, width, height, title }: ClipPlayerProps) {
    const ref = useRef<HTMLVideoElement>(null);
    const [failed, setFailed] = useState(false);
    const controls = useTouchControls(ref);

    useEffect(() => {
        // L'erreur peut survenir avant que React ne prenne la main sur la page.
        if (ref.current?.error) setFailed(true);
    }, []);

    if (failed) {
        return (
            <div className="aspect-video w-full flex flex-col items-center justify-center gap-4 text-center text-white p-6">
                <p>This video could not be played here.</p>
                <a href={src} target="_blank" rel="noopener noreferrer" className="underline">Open the file on Sakugabooru</a>
            </div>
        );
    }

    return (
        <video
            ref={ref}
            src={src}
            poster={poster}
            controls={controls}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-label={title}
            onError={() => setFailed(true)}
            style={{ aspectRatio: width && height ? `${width} / ${height}` : '16 / 9' }}
            className="block w-full max-h-[78vh] object-contain"
        />
    );
}
