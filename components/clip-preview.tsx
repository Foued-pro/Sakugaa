"use client";

import { useEffect, useRef, useState } from "react";

const HOVER_DELAY = 120;
const SETTLE_DELAY = 250;
const MAX_FRAME_WIDTH = 1280;
const MAX_CONCURRENT_FRAMES = 4;
const FRAME_TIMEOUT_MS = 5000;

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

type FrameJob = {
    src: string;
    cancelled: boolean;
    onFrame: (source: HTMLCanvasElement) => void;
};

const renderedFrames = new Map<string, HTMLCanvasElement>();
const frameQueue: FrameJob[] = [];
let activeFrameJobs = 0;

function extractVideoFrame(src: string): Promise<HTMLCanvasElement | null> {
    return new Promise((resolve) => {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';

        let done = false;
        let seekTimer: ReturnType<typeof setTimeout> | undefined;
        const cleanup = (result: HTMLCanvasElement | null) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            clearTimeout(seekTimer);
            video.onloadeddata = null;
            video.onseeked = null;
            video.onerror = null;
            video.pause();
            video.removeAttribute('src');
            video.load();
            resolve(result);
        };

        const draw = () => {
            const vw = video.videoWidth;
            const vh = video.videoHeight;
            if (!vw || !vh) return cleanup(null);
            const scale = Math.min(1, MAX_FRAME_WIDTH / vw);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(vw * scale);
            canvas.height = Math.round(vh * scale);
            const ctx = canvas.getContext('2d');
            if (!ctx) return cleanup(null);
            try {
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                cleanup(canvas);
            } catch {
                cleanup(null);
            }
        };

        const timer = setTimeout(() => cleanup(null), FRAME_TIMEOUT_MS);
        video.onerror = () => cleanup(null);
        video.onloadeddata = () => {
            if (Number.isFinite(video.duration) && video.duration > 0.25) {
                seekTimer = setTimeout(draw, 500);
                video.onseeked = () => {
                    clearTimeout(seekTimer);
                    draw();
                };
                video.currentTime = 0.1;
            } else {
                draw();
            }
        };
        video.src = src;
    });
}

function pumpFrameQueue() {
    while (activeFrameJobs < MAX_CONCURRENT_FRAMES && frameQueue.length > 0) {
        const job = frameQueue.shift()!;
        if (job.cancelled) continue;
        const cached = renderedFrames.get(job.src);
        if (cached) {
            job.onFrame(cached);
            continue;
        }
        activeFrameJobs++;
        extractVideoFrame(job.src)
            .then((offscreen) => {
                if (offscreen) {
                    if (renderedFrames.size >= 60) {
                        const oldest = renderedFrames.keys().next().value;
                        if (oldest) renderedFrames.delete(oldest);
                    }
                    renderedFrames.set(job.src, offscreen);
                    if (!job.cancelled) job.onFrame(offscreen);
                }
            })
            .finally(() => {
                activeFrameJobs--;
                pumpFrameQueue();
            });
    }
}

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
 * Miniature légère avec extraction HD de la première frame pour les cartes visibles.
 * La vidéo animée n'existe dans la page que pendant le survol de la carte parente.
 */
export function ClipPreview({ videoSrc, poster, alt, priority = false }: ClipPreviewProps) {
    const ref = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [active, setActive] = useState(false);
    const [hdReady, setHdReady] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element || !videoSrc || shouldSaveData()) return;

        let job: FrameJob | null = null;
        const paintFrame = (source: HTMLCanvasElement) => {
            const target = canvasRef.current;
            if (!target) return;
            target.width = source.width;
            target.height = source.height;
            const ctx = target.getContext('2d');
            if (!ctx) return;
            try {
                ctx.drawImage(source, 0, 0);
                setHdReady(true);
            } catch {
                // Canvas indisponible
            }
        };

        const frameObserver = new IntersectionObserver((entries) => {
            if (!entries.some(e => e.isIntersecting)) return;
            frameObserver.disconnect();
            const cached = renderedFrames.get(videoSrc);
            if (cached) {
                paintFrame(cached);
                return;
            }
            job = { src: videoSrc, cancelled: false, onFrame: paintFrame };
            frameQueue.push(job);
            pumpFrameQueue();
        }, { rootMargin: '300px' });

        frameObserver.observe(element);
        return () => {
            frameObserver.disconnect();
            if (job) job.cancelled = true;
        };
    }, [videoSrc]);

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
                    width={640}
                    height={360}
                    loading={priority ? 'eager' : 'lazy'}
                    fetchPriority={priority ? 'high' : 'auto'}
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover"
                />
            )}
            <canvas
                ref={canvasRef}
                aria-hidden="true"
                className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300 ${hdReady ? 'opacity-100' : 'opacity-0'}`}
            />
            {active && <PreviewVideo src={videoSrc} />}
        </div>
    );
}
