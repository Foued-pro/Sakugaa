"use client";

import { useEffect, useRef, useState } from "react";

const HOVER_DELAY = 120;
const SETTLE_DELAY = 250;

/**
 * Écrans tactiles : pas de survol, on lit donc automatiquement la carte la plus
 * proche du centre de l'écran — une seule à la fois, pour préserver la connexion.
 */
type SetActive = (active: boolean) => void;
const cards = new Map<Element, SetActive>();
const visible = new Set<Element>();
let observer: IntersectionObserver | null = null;
let current: Element | null = null;
let settleTimer: ReturnType<typeof setTimeout> | undefined;

function activateClosest() {
    const middle = window.innerHeight / 2;
    let best: Element | null = null;
    let bestDistance = Infinity;
    for (const element of visible) {
        const rect = element.getBoundingClientRect();
        const distance = Math.abs(rect.top + rect.height / 2 - middle);
        if (distance < bestDistance) {
            best = element;
            bestDistance = distance;
        }
    }
    if (best === current) return;
    if (current) cards.get(current)?.(false);
    current = best;
    if (best) cards.get(best)?.(true);
}

function scheduleActivation() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(activateClosest, SETTLE_DELAY);
}

function hide(element: Element) {
    visible.delete(element);
    if (element === current) current = null;
}

function observeTouch(element: Element, setActive: SetActive) {
    observer ??= new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
            if (isIntersecting) {
                visible.add(target);
            } else {
                hide(target);
                cards.get(target)?.(false);
            }
        }
        scheduleActivation();
    }, { threshold: 0.6 });

    if (cards.size === 0) window.addEventListener('scroll', scheduleActivation, { passive: true });
    cards.set(element, setActive);
    observer.observe(element);

    return () => {
        observer?.unobserve(element);
        cards.delete(element);
        hide(element);
        if (cards.size === 0) window.removeEventListener('scroll', scheduleActivation);
    };
}

function shouldSaveData() {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    return Boolean(connection?.saveData) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function PreviewVideo({ src }: { src: string }) {
    const ref = useRef<HTMLVideoElement>(null);
    const [playing, setPlaying] = useState(false);
    const [blocked, setBlocked] = useState(false);

    useEffect(() => {
        const video = ref.current;
        if (!video) return;
        video.src = src;
        // Économie d'énergie sur iPhone : lecture refusée, on garde la miniature.
        video.play().catch((error: DOMException) => {
            if (error.name === 'NotAllowedError') setBlocked(true);
        });
        return () => {
            // Retirer le src est le seul moyen fiable d'arrêter le téléchargement.
            video.pause();
            video.removeAttribute('src');
            video.load();
        };
    }, [src]);

    if (blocked) return null;

    return (
        <>
            {!playing && <span className="preview-loading" aria-hidden="true" />}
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
                className={`preview-video absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-200 ${playing ? 'opacity-100' : 'opacity-0'}`}
            />
        </>
    );
}

interface ClipPreviewProps {
    /** Vide pour une image fixe. */
    videoSrc: string;
    poster: string;
    alt: string;
    /** Image visible dès l'ouverture de la page : chargée en priorité. */
    priority?: boolean;
}

/**
 * Miniature légère. La vidéo n'existe dans la page (et sur le réseau) que
 * pendant le survol de la carte parente [data-clip-card].
 */
export function ClipPreview({ videoSrc, poster, alt, priority = false }: ClipPreviewProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element || !videoSrc) return;

        if (window.matchMedia('(hover: none)').matches) {
            return shouldSaveData() ? undefined : observeTouch(element, setActive);
        }

        const card = element.closest<HTMLElement>('[data-clip-card]') ?? element;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const start = () => {
            clearTimeout(timer);
            timer = setTimeout(() => setActive(true), HOVER_DELAY);
        };
        const stop = () => {
            clearTimeout(timer);
            setActive(false);
        };
        card.addEventListener('pointerenter', start);
        card.addEventListener('pointerleave', stop);
        card.addEventListener('focusin', start);
        card.addEventListener('focusout', stop);
        return () => {
            clearTimeout(timer);
            card.removeEventListener('pointerenter', start);
            card.removeEventListener('pointerleave', stop);
            card.removeEventListener('focusin', start);
            card.removeEventListener('focusout', stop);
        };
    }, [videoSrc]);

    return (
        <div ref={ref} className="absolute inset-0 bg-gray-100">
            {poster && (
                <img
                    src={poster}
                    alt={alt}
                    width={300}
                    height={169}
                    loading={priority ? 'eager' : 'lazy'}
                    fetchPriority={priority ? 'high' : 'auto'}
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover"
                />
            )}
            {active && <PreviewVideo src={videoSrc} />}
        </div>
    );
}
