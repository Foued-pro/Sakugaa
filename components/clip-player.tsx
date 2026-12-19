"use client";

import { ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play, Repeat, Share2, Check, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { HoldButton } from "@/components/hold-button";
import { useShareLink } from "@/components/share-button";
import { pagePlayer, type PlayerStart } from "@/lib/player-link";
import { DEFAULT_FRAME_DURATION, refineFrameDuration } from "@/lib/frame-rate";

const SPEEDS = [1, 0.5, 0.25, 0.1];
const SAMPLES = 48;
/** Un chargement raté l'est souvent pour un instant : on réessaie avant de le dire. */
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 800;
/** Au-delà, la vidéo reprend sa place même si elle n'est pas arrivée au bon endroit. */
const RELEASE_MS = 1500;
/** Passage proposé au départ : au moins une seconde, et assez large pour saisir les poignées. */
const loopLength = (total: number) => Math.max(1, total * 0.1);

/** Les raccourcis clavier ne pilotent qu'un lecteur à la fois : le dernier touché. */
let keyboardOwner: HTMLElement | null = null;

export const iconButton = "btn-smooth w-10 h-10 shrink-0 flex items-center justify-center rounded-full text-foreground hover:bg-white/10 touch-manipulation select-none";

/** Commandes données à la vue côte à côte. */
export interface ClipPlayerHandle {
    video: HTMLVideoElement;
    /** Milieu de l'image affichée, en secondes. */
    time(): number;
    seek(time: number): void;
    step(direction: 1 | -1): void;
    canStep(direction: 1 | -1): boolean;
    setSpeed(speed: number): void;
    /** Passage répété, s'il y en a un. */
    region(): Region | null;
    /** Montre cette image à la place de la vidéo, jusqu'à « release ». */
    present(image: ImageBitmap, middle: number): void;
    /** En pause : pose cette image sur la vidéo, sans rien changer d'autre ; null pour l'enlever. */
    cover(image: ImageBitmap | null): void;
    /** Rend la place à la vidéo, dès qu'elle est arrivée au bon endroit. */
    release(): void;
    /** Ce qu'on voit : la vidéo, et l'image posée dessus. */
    screen: HTMLElement;
}

interface ClipPlayerProps {
    ref?: Ref<ClipPlayerHandle>;
    clipId: number;
    src: string;
    poster: string;
    width: number;
    height: number;
    title: string;
    start?: PlayerStart;
    /** Lecteur principal de la page : son bouton de partage est à côté de Download. */
    primary?: boolean;
    /** Sans commandes : la vue superposée a les siennes. */
    bare?: boolean;
}

export type Region = { from: number; to: number };

/**
 * Instant de l'image dans le clip. Quand la vidéo reboucle, Firefox continue de
 * compter (5,9 s sur un clip de 5,6 s) : on retire les tours déjà joués.
 */
function withinClip(mediaTime: number, video: HTMLVideoElement): number {
    if (!(mediaTime >= video.duration)) return mediaTime;
    const turns = Math.round((mediaTime - video.currentTime) / video.duration);
    return Math.max(0, mediaTime - turns * video.duration);
}

export function SpeedPicker({ speed, onChange, className = '' }: { speed: number; onChange: (speed: number) => void; className?: string }) {
    return (
        <div role="group" aria-label="Playback speed" className={`flex p-1 rounded-full bg-surface-muted border border-border ${className}`}>
            {SPEEDS.map(value => (
                <button
                    key={value}
                    type="button"
                    aria-pressed={speed === value}
                    onClick={() => onChange(value)}
                    className={`flex-1 px-2 @2xl:px-3 py-1.5 rounded-full text-xs font-semibold tabular-nums touch-manipulation transition-colors duration-200 ${
                        speed === value ? 'bg-white/15 text-foreground' : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                    {value}×
                </button>
            ))}
        </div>
    );
}

/**
 * Lecteur pensé pour étudier l'animation : image par image, ralenti et barre de
 * temps précise. La cadence est mesurée pendant la lecture, car le fichier vient
 * d'un autre site et ne peut pas être analysé ici.
 */
export function ClipPlayer({ ref, clipId, src, poster, width, height, title, start, primary = false, bare = false }: ClipPlayerProps) {
    const boxRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const screenRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    /** Milieu de l'image posée sur la vidéo ; null quand c'est la vidéo qu'on voit. */
    const presented = useRef<number | null>(null);
    const covered = useRef(false);
    const sliderRef = useRef<HTMLInputElement>(null);
    const counterRef = useRef<HTMLSpanElement>(null);
    const regionRef = useRef<HTMLDivElement>(null);
    const loopStartRef = useRef<HTMLInputElement>(null);
    const loopEndRef = useRef<HTMLInputElement>(null);

    const duration = useRef(start?.fps ? 1 / start.fps : DEFAULT_FRAME_DURATION);
    /** Passage répété : milieu de sa première et de sa dernière image. */
    const loop = useRef<Region | null>(start?.loop ?? null);
    const startTime = start?.time;
    /** Début de l'image affichée. */
    const shown = useRef(0);
    /** Milieu de l'image visée en pause : viser le milieu évite de tomber sur la voisine. */
    const target = useRef<number | null>(null);
    const queued = useRef<number | null>(null);
    const resume = useRef(false);

    /** Lecture voulue : un chargement raté met la vidéo en pause sans prévenir. */
    const wanted = useRef(startTime === undefined);
    const retries = useRef(0);
    const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const [failed, setFailed] = useState(false);
    const [playing, setPlaying] = useState(startTime === undefined);
    const [looping, setLooping] = useState(Boolean(start?.loop));
    const { copied, share } = useShareLink(clipId, title);
    const [muted, setMuted] = useState(true);
    const [speed, setSpeed] = useState(1);
    const [fullscreen, setFullscreen] = useState(false);

    const paint = useCallback((time: number) => {
        const video = videoRef.current;
        const slider = sliderRef.current;
        if (!video || !slider || !Number.isFinite(video.duration)) return;
        const total = Math.max(1, Math.round(video.duration / duration.current));
        const frame = Math.min(total, Math.max(1, Math.round(time / duration.current) + 1));
        slider.max = String(total);
        slider.value = String(frame);
        slider.style.setProperty('--played', `${total > 1 ? ((frame - 1) / (total - 1)) * 100 : 0}%`);
        slider.setAttribute('aria-valuetext', `Frame ${frame} of ${total}`);
        if (counterRef.current) counterRef.current.textContent = `${frame} / ${total}`;

        const region = loop.current;
        if (!region || !regionRef.current || !loopStartRef.current || !loopEndRef.current) return;
        const toFrame = (value: number) => Math.min(total, Math.floor(value / duration.current) + 1);
        for (const [input, value, name] of [[loopStartRef.current, region.from, '--from'], [loopEndRef.current, region.to, '--to']] as const) {
            input.max = String(total);
            input.value = String(toFrame(value));
            regionRef.current.style.setProperty(name, String(total > 1 ? (toFrame(value) - 1) / (total - 1) : 0));
        }
    }, []);

    const seek = useCallback((time: number) => {
        const video = videoRef.current;
        if (!video) return;
        target.current = time;
        paint(time - duration.current / 2);
        // Safari sur iPhone n'affiche aucune image d'une vidéo jamais lancée : on la lance un
        // instant, sans le son, pendant le toucher qui a demandé le déplacement.
        if (!video.played.length && video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && video.paused) {
            const muted = video.muted;
            video.muted = true;
            void video.play().then(() => {
                video.pause();
                video.muted = muted;
                // Le lancement a effacé la visée : on la remet, puis on y va.
                target.current = time;
                paint(time - duration.current / 2);
                video.currentTime = time;
            }, () => { video.muted = muted; });
            return;
        }
        // Un seul déplacement à la fois : le dernier demandé part dès que possible.
        if (video.seeking) queued.current = time;
        else video.currentTime = time;
    }, [paint]);

    const step = useCallback((direction: 1 | -1, repeated = false) => {
        const video = videoRef.current;
        if (!video || !Number.isFinite(video.duration)) return;
        // Touche ou bouton maintenu : on attend que l'image précédente soit affichée.
        if (repeated && video.seeking) return;
        video.pause();
        const length = duration.current;
        const from = target.current ?? shown.current + length / 2;
        let next = from + direction * length;
        if (next < 0) next = video.duration - length / 2;
        else if (next >= video.duration) next = length / 2;
        seek(next);
    }, [seek]);

    const togglePlay = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) video.play().catch(() => setPlaying(false));
        else video.pause();
    }, []);

    const toggleFullscreen = useCallback(() => {
        const box = boxRef.current;
        if (document.fullscreenElement) void document.exitFullscreen();
        else if (box?.requestFullscreen && !fullscreen) box.requestFullscreen().catch(() => setFullscreen(true));
        // iPhone : seul le lecteur de Safari a droit au plein écran, sans image par image.
        // On étend donc le nôtre à toute la page.
        else setFullscreen(!fullscreen);
    }, [fullscreen]);

    useEffect(() => {
        const box = boxRef.current;
        if (!box || !fullscreen || document.fullscreenElement) return;
        const root = document.documentElement;
        const overflow = root.style.overflow;
        root.style.overflow = 'hidden';
        // « popover » place le lecteur au-dessus de tout, même depuis la fenêtre Compare.
        if (box.showPopover) {
            box.setAttribute('popover', 'manual');
            box.showPopover();
        }
        return () => {
            root.style.overflow = overflow;
            box.removeAttribute('popover');
        };
    }, [fullscreen]);

    /** Recharge la vidéo là où elle en était. */
    const reload = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        clearTimeout(retryTimer.current);
        setFailed(false);
        const moment = target.current ?? shown.current;
        const { playbackRate } = video;
        video.addEventListener('loadedmetadata', () => {
            video.playbackRate = playbackRate;
            if (moment <= 0) return;
            if (!wanted.current) {
                video.pause();
                seek(moment);
            } else {
                video.currentTime = moment;
                video.play().catch(() => undefined);
            }
        }, { once: true });
        // Adresse différente : le navigateur ne ressort pas le chargement raté de son cache.
        if (src.startsWith('blob:')) video.load();
        else video.src = `${src}${src.includes('?') ? '&' : '?'}retry=${Date.now()}`;
    }, [seek, src]);

    const onFailure = useCallback(() => {
        clearTimeout(retryTimer.current);
        if (retries.current >= MAX_RETRIES) return setFailed(true);
        retries.current++;
        retryTimer.current = setTimeout(reload, RETRY_DELAY_MS * retries.current);
    }, [reload]);

    useEffect(() => {
        // L'erreur a pu survenir avant que React ne prenne la main sur la page.
        if (videoRef.current?.error) onFailure();
        return () => clearTimeout(retryTimer.current);
    }, [onFailure]);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        let loopTimer: ReturnType<typeof setTimeout> | undefined;
        const backToLoop = () => {
            if (loop.current && !video.paused && !video.seeking) video.currentTime = loop.current.from;
        };
        const followLoop = (time: number) => {
            const region = loop.current;
            if (!region || video.seeking) return;
            clearTimeout(loopTimer);
            const length = duration.current;
            const remaining = region.to + length * 0.3 - time;
            if (video.currentTime < region.from - length || remaining <= 0) backToLoop();
            // Retour programmé à l'avance : il tombe juste même si l'affichage saute des images.
            else if (video.playbackRate > 0) loopTimer = setTimeout(backToLoop, (remaining * 1000) / video.playbackRate);
        };

        const gaps: number[] = [];
        let previous: number | null = null;
        let frameRequest = 0;
        const precise = 'requestVideoFrameCallback' in video;

        const onFrame: VideoFrameRequestCallback = (_, metadata) => {
            const mediaTime = withinClip(metadata.mediaTime, video);
            if (!video.paused && previous !== null) {
                const gap = mediaTime - previous;
                if (gap > 0.005 && gap < 0.2) {
                    gaps.push(gap);
                    if (gaps.length > SAMPLES) gaps.shift();
                    if (gaps.length >= 12) duration.current = refineFrameDuration(duration.current, gaps);
                }
            }
            previous = video.paused ? null : mediaTime;
            if (presented.current === null) shown.current = mediaTime;
            if (!video.paused) {
                if (presented.current === null) paint(mediaTime);
                followLoop(mediaTime);
            } else if (!video.seeking && queued.current === null && presented.current === null) {
                // Recale la visée sur l'image réellement affichée, sauf si elle est tenue plus longtemps.
                const middle = mediaTime + duration.current / 2;
                if (target.current === null || Math.abs(target.current - middle) < duration.current * 0.6) target.current = middle;
            }
            frameRequest = video.requestVideoFrameCallback(onFrame);
        };
        const onTime = () => {
            if (presented.current !== null || (precise && shown.current)) return;
            if (!video.paused) {
                shown.current = Math.floor(video.currentTime / duration.current) * duration.current;
                followLoop(shown.current);
            }
            paint(target.current === null ? shown.current : target.current - duration.current / 2);
        };
        const onPlay = () => {
            target.current = null;
            queued.current = null;
            previous = null;
            wanted.current = true;
            setPlaying(true);
        };
        const onPause = () => {
            wanted.current = false;
            setPlaying(false);
        };
        const onSeeked = () => {
            if (queued.current === null) return;
            const time = queued.current;
            queued.current = null;
            video.currentTime = time;
        };
        const onFullscreen = () => setFullscreen(document.fullscreenElement === boxRef.current);

        video.addEventListener('play', onPlay);
        video.addEventListener('pause', onPause);
        video.addEventListener('seeked', onSeeked);
        video.addEventListener('timeupdate', onTime);
        video.addEventListener('loadedmetadata', onTime);
        document.addEventListener('fullscreenchange', onFullscreen);
        if (precise) frameRequest = video.requestVideoFrameCallback(onFrame);
        // Lecture automatique refusée (économie d'énergie) : le bouton lecture prend le relais.
        if (startTime === undefined) video.play().catch(() => setPlaying(!video.paused));
        else if (video.readyState >= 1) seek(startTime);
        else video.addEventListener('loadedmetadata', () => seek(startTime), { once: true });

        return () => {
            clearTimeout(loopTimer);
            video.removeEventListener('play', onPlay);
            video.removeEventListener('pause', onPause);
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('timeupdate', onTime);
            video.removeEventListener('loadedmetadata', onTime);
            document.removeEventListener('fullscreenchange', onFullscreen);
            if (precise) video.cancelVideoFrameCallback(frameRequest);
        };
    }, [paint, seek, startTime]);

    // Les poignées viennent d'apparaître : on les place.
    useEffect(() => { if (looping) paint(shown.current); }, [looping, paint]);

    useEffect(() => {
        if (videoRef.current) videoRef.current.playbackRate = speed;
    }, [speed]);

    const draw = useCallback((image: ImageBitmap) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        if (canvas.width !== image.width || canvas.height !== image.height) {
            canvas.width = image.width;
            canvas.height = image.height;
        }
        canvas.getContext('2d', { alpha: false })?.drawImage(image, 0, 0);
        canvas.hidden = false;
    }, []);

    const cover = useCallback((image: ImageBitmap | null) => {
        if (presented.current !== null) return;
        covered.current = image !== null;
        if (image) draw(image);
        else if (canvasRef.current) canvasRef.current.hidden = true;
    }, [draw]);

    const present = useCallback((image: ImageBitmap, middle: number) => {
        draw(image);
        if (presented.current === null) setPlaying(true);
        covered.current = false;
        presented.current = middle;
        target.current = null;
        shown.current = middle - duration.current / 2;
        paint(shown.current);
    }, [draw, paint]);

    const release = useCallback(() => {
        const [video, canvas] = [videoRef.current, canvasRef.current];
        if (!video || !canvas || presented.current === null) return;
        presented.current = null;
        setPlaying(!video.paused);
        // L'image posée reste le temps que la vidéo, dessous, montre la même.
        const hide = () => requestAnimationFrame(() => requestAnimationFrame(() => {
            clearTimeout(timer);
            if (presented.current === null && !covered.current) canvas.hidden = true;
        }));
        const timer = setTimeout(hide, RELEASE_MS);
        if (video.seeking) video.addEventListener('seeked', hide, { once: true }); else hide();
    }, []);

    const currentTime = useCallback(() => presented.current ?? target.current ?? shown.current + duration.current / 2, []);

    useImperativeHandle(ref, () => ({
        video: videoRef.current!,
        time: currentTime,
        seek,
        step,
        canStep(direction) {
            const next = currentTime() + direction * duration.current;
            return next > 0 && next < (videoRef.current?.duration ?? 0);
        },
        setSpeed,
        region: () => loop.current,
        present,
        cover,
        release,
        screen: screenRef.current!,
    }), [currentTime, seek, step, present, cover, release]);

    const toggleLoop = () => {
        const video = videoRef.current;
        if (!video || !Number.isFinite(video.duration)) return;
        if (loop.current) {
            loop.current = null;
            setLooping(false);
            return;
        }
        const last = video.duration - duration.current / 2;
        const length = loopLength(video.duration);
        const from = Math.max(duration.current / 2, Math.min(currentTime(), last - length));
        loop.current = { from, to: Math.min(from + length, last) };
        setLooping(true);
        video.play().catch(() => undefined);
    };

    const moveLoop = (edge: keyof Region, frame: number) => {
        const region = loop.current;
        if (!region) return;
        const time = (frame - 0.5) * duration.current;
        const value = edge === 'from' ? Math.min(time, region.to - duration.current) : Math.max(time, region.from + duration.current);
        loop.current = { ...region, [edge]: value };
        videoRef.current?.pause();
        seek(value);
    };

    /** Ce qui est à l'écran, pour le lien de partage. */
    const readMoment = useCallback((): PlayerStart => ({
        ...((videoRef.current?.paused || !loop.current) && { time: currentTime() }),
        ...(loop.current && { loop: loop.current }),
        ...(Math.abs(duration.current - DEFAULT_FRAME_DURATION) > 0.0001 && { fps: 1 / duration.current }),
    }), [currentTime]);

    useEffect(() => {
        if (!primary) return;
        pagePlayer.read = readMoment;
        return () => { if (pagePlayer.read === readMoment) pagePlayer.read = null; };
    }, [primary, readMoment]);

    useEffect(() => {
        const box = boxRef.current;
        const previous = keyboardOwner;
        keyboardOwner = box;
        return () => { if (keyboardOwner === box) keyboardOwner = previous?.isConnected ? previous : null; };
    }, []);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (keyboardOwner !== boxRef.current && keyboardOwner?.isConnected) return;
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            const element = event.target as HTMLElement;
            if (element.matches('input:not([type=range]), textarea, select, [contenteditable]')) return;

            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === ',' || event.key === '.') {
                event.preventDefault();
                step(event.key === 'ArrowRight' || event.key === '.' ? 1 : -1, event.repeat);
            } else if (event.key === ' ' && !element.closest('button, a')) {
                event.preventDefault();
                if (!event.repeat) togglePlay();
            } else if (event.key === 'f' && !event.repeat) {
                toggleFullscreen();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [step, togglePlay, toggleFullscreen]);

    return (
        <div ref={boxRef} onPointerDown={event => { keyboardOwner = event.currentTarget; }} className={`@container flex flex-col bg-black ${fullscreen ? 'fixed inset-0 z-[100] m-0 p-0 border-0 w-full h-dvh max-w-none max-h-none overflow-hidden text-foreground touch-pinch-zoom' : ''}`}>
            <div ref={screenRef} className={`relative ${fullscreen ? 'flex-1 min-h-0' : ''}`}>
            <video
                ref={videoRef}
                src={src}
                poster={poster}
                autoPlay={startTime === undefined}
                muted={muted}
                loop
                playsInline
                disablePictureInPicture
                disableRemotePlayback
                controls={false}
                preload="auto"
                aria-label={title}
                onClick={togglePlay}
                onError={onFailure}
                style={fullscreen ? undefined : { aspectRatio: width && height ? `${width} / ${height}` : '16 / 9' }}
                className={`block w-full object-contain cursor-pointer ${fullscreen ? 'h-full' : 'max-h-[72vh]'}`}
            />
            <canvas ref={canvasRef} hidden aria-hidden="true" className="absolute inset-0 w-full h-full object-contain bg-black pointer-events-none" />
            </div>

            {failed && (
                <div role="alert" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 p-4 text-sm text-white">
                    <p>This video could not be loaded.</p>
                    <button type="button" onClick={() => { retries.current = 0; reload(); }} className="btn-smooth px-5 py-2 rounded-full bg-foreground text-background font-semibold hover:bg-white">Try again</button>
                    <a href={src} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Open the file</a>
                </div>
            )}

            <div className={`shrink-0 bg-card border-t border-border px-3 sm:px-4 pt-3 pb-3 ${bare ? 'hidden' : ''}`}>
                <div className="relative">
                    <input
                        ref={sliderRef}
                        type="range"
                        min={1}
                        max={1}
                        step={1}
                        defaultValue={1}
                        aria-label="Frame"
                        className="frame-slider"
                        onPointerDown={() => {
                            resume.current = !videoRef.current?.paused;
                            videoRef.current?.pause();
                        }}
                        onPointerUp={() => { if (resume.current) videoRef.current?.play().catch(() => undefined); resume.current = false; }}
                        onPointerCancel={() => { resume.current = false; }}
                        onChange={event => {
                            videoRef.current?.pause();
                            seek((Number(event.target.value) - 0.5) * duration.current);
                        }}
                    />
                    {looping && (
                        <div ref={regionRef} className="loop-region">
                            {(['from', 'to'] as const).map(edge => (
                                <input
                                    key={edge}
                                    ref={edge === 'from' ? loopStartRef : loopEndRef}
                                    type="range"
                                    min={1}
                                    defaultValue={1}
                                    aria-label={edge === 'from' ? 'Loop start' : 'Loop end'}
                                    onChange={event => moveLoop(edge, Number(event.target.value))}
                                    onPointerUp={() => videoRef.current?.play().catch(() => undefined)}
                                />
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-x-1 gap-y-2 mt-2">
                    <HoldButton className={iconButton} onStep={repeated => step(-1, repeated)} aria-label="Previous frame" title="Previous frame (←)">
                        <ChevronLeft size={22} aria-hidden="true" />
                    </HoldButton>
                    <button type="button" className={iconButton} onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (space)">
                        {playing ? <Pause size={18} className="fill-current" aria-hidden="true" /> : <Play size={18} className="fill-current" aria-hidden="true" />}
                    </button>
                    <HoldButton className={iconButton} onStep={repeated => step(1, repeated)} aria-label="Next frame" title="Next frame (→)">
                        <ChevronRight size={22} aria-hidden="true" />
                    </HoldButton>

                    <p className="ml-2 text-sm text-muted-foreground whitespace-nowrap">
                        <span className="hidden @2xl:inline">Frame </span><span ref={counterRef} className="tabular-nums text-foreground">1</span>
                    </p>

                    <div className="order-last @2xl:order-none w-full @2xl:w-auto @2xl:ml-auto flex items-center gap-1">
                        <SpeedPicker speed={speed} onChange={setSpeed} className="flex-1" />
                        <button
                            type="button"
                            className={`${iconButton} ${looping ? 'bg-white/15' : ''}`}
                            onClick={toggleLoop}
                            aria-pressed={looping}
                            aria-label="Loop a section"
                            title={looping ? 'Stop looping' : 'Loop a section'}
                        >
                            <Repeat size={18} aria-hidden="true" />
                        </button>
                        {!primary && <button type="button" className={`${iconButton} relative`} onClick={() => void share(readMoment())} aria-label="Share this frame" title={looping ? 'Share this loop' : 'Share this frame'}>
                            {copied ? <Check size={18} aria-hidden="true" /> : <Share2 size={18} aria-hidden="true" />}
                            <span role="status" className={copied ? 'absolute bottom-full right-0 mb-2 px-3 py-1.5 rounded-full bg-foreground text-background text-xs font-semibold whitespace-nowrap' : 'sr-only'}>
                                {copied && 'Link copied'}
                            </span>
                        </button>}
                    </div>

                    <button type="button" className={`${iconButton} ml-auto @2xl:ml-0`} onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Mute'}>
                        {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                    </button>
                    <button type="button" className={iconButton} onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} title="Full screen (f)">
                        {fullscreen ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
                    </button>
                </div>
            </div>
        </div>
    );
}
