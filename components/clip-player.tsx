"use client";

import { ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { HoldButton } from "@/components/hold-button";
import { DEFAULT_FRAME_DURATION, refineFrameDuration } from "@/lib/frame-rate";

const SPEEDS = [1, 0.5, 0.25, 0.1];
const SAMPLES = 48;

const iconButton = "btn-smooth w-10 h-10 shrink-0 flex items-center justify-center rounded-full text-foreground hover:bg-white/10 touch-manipulation select-none";

interface ClipPlayerProps {
    src: string;
    poster: string;
    width: number;
    height: number;
    title: string;
}

/**
 * Lecteur pensé pour étudier l'animation : image par image, ralenti et barre de
 * temps précise. La cadence est mesurée pendant la lecture, car le fichier vient
 * d'un autre site et ne peut pas être analysé ici.
 */
export function ClipPlayer({ src, poster, width, height, title }: ClipPlayerProps) {
    const boxRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const sliderRef = useRef<HTMLInputElement>(null);
    const counterRef = useRef<HTMLSpanElement>(null);

    const duration = useRef(DEFAULT_FRAME_DURATION);
    /** Début de l'image affichée. */
    const shown = useRef(0);
    /** Milieu de l'image visée en pause : viser le milieu évite de tomber sur la voisine. */
    const target = useRef<number | null>(null);
    const queued = useRef<number | null>(null);
    const resume = useRef(false);

    const [failed, setFailed] = useState(false);
    const [playing, setPlaying] = useState(true);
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
    }, []);

    const seek = useCallback((time: number) => {
        const video = videoRef.current;
        if (!video) return;
        target.current = time;
        paint(time - duration.current / 2);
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
        const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
        if (document.fullscreenElement) void document.exitFullscreen();
        else if (box?.requestFullscreen) box.requestFullscreen().catch(() => undefined);
        else video?.webkitEnterFullscreen?.(); // iPhone : seule la vidéo peut passer en plein écran
    }, []);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        // Ces événements ont pu survenir avant que React ne prenne la main sur la page.
        if (video.error) setFailed(true);

        const gaps: number[] = [];
        let previous: number | null = null;
        let frameRequest = 0;
        const precise = 'requestVideoFrameCallback' in video;

        const onFrame: VideoFrameRequestCallback = (_, { mediaTime }) => {
            if (!video.paused && previous !== null) {
                const gap = mediaTime - previous;
                if (gap > 0.005 && gap < 0.2) {
                    gaps.push(gap);
                    if (gaps.length > SAMPLES) gaps.shift();
                    if (gaps.length >= 12) duration.current = refineFrameDuration(duration.current, gaps);
                }
            }
            previous = video.paused ? null : mediaTime;
            shown.current = mediaTime;
            if (!video.paused) {
                paint(mediaTime);
            } else if (!video.seeking && queued.current === null) {
                // Recale la visée sur l'image réellement affichée, sauf si elle est tenue plus longtemps.
                const middle = mediaTime + duration.current / 2;
                if (target.current === null || Math.abs(target.current - middle) < duration.current * 0.6) target.current = middle;
            }
            frameRequest = video.requestVideoFrameCallback(onFrame);
        };
        const onTime = () => {
            if (precise && shown.current) return;
            if (!video.paused) shown.current = Math.floor(video.currentTime / duration.current) * duration.current;
            paint(shown.current);
        };
        const onPlay = () => {
            target.current = null;
            queued.current = null;
            previous = null;
            setPlaying(true);
        };
        const onPause = () => setPlaying(false);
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
        video.play().catch(() => setPlaying(!video.paused));

        return () => {
            video.removeEventListener('play', onPlay);
            video.removeEventListener('pause', onPause);
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('timeupdate', onTime);
            video.removeEventListener('loadedmetadata', onTime);
            document.removeEventListener('fullscreenchange', onFullscreen);
            if (precise) video.cancelVideoFrameCallback(frameRequest);
        };
    }, [paint]);

    useEffect(() => {
        if (videoRef.current) videoRef.current.playbackRate = speed;
    }, [speed]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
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

    if (failed) {
        return (
            <div className="aspect-video w-full flex flex-col items-center justify-center gap-4 text-center text-white p-6">
                <p>This video could not be played here.</p>
                <a href={src} target="_blank" rel="noopener noreferrer" className="underline">Open the file on Sakugabooru</a>
            </div>
        );
    }

    return (
        <div ref={boxRef} className={`flex flex-col bg-black ${fullscreen ? 'h-full' : ''}`}>
            <video
                ref={videoRef}
                src={src}
                poster={poster}
                autoPlay
                muted={muted}
                loop
                playsInline
                preload="auto"
                aria-label={title}
                onClick={togglePlay}
                onError={() => setFailed(true)}
                style={fullscreen ? undefined : { aspectRatio: width && height ? `${width} / ${height}` : '16 / 9' }}
                className={`block w-full object-contain cursor-pointer ${fullscreen ? 'flex-1 min-h-0' : 'max-h-[72vh]'}`}
            />

            <div className="shrink-0 bg-card border-t border-border px-3 sm:px-4 pt-3 pb-3">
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
                        <span className="hidden sm:inline">Frame </span><span ref={counterRef} className="tabular-nums text-foreground">1</span>
                    </p>

                    <div role="group" aria-label="Playback speed" className="order-last sm:order-none w-full sm:w-auto sm:ml-auto flex p-1 rounded-full bg-surface-muted border border-border">
                        {SPEEDS.map(value => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={speed === value}
                                onClick={() => setSpeed(value)}
                                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-full text-xs font-semibold tabular-nums touch-manipulation transition-colors duration-200 ${
                                    speed === value ? 'bg-white/15 text-foreground' : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                {value}×
                            </button>
                        ))}
                    </div>

                    <button type="button" className={`${iconButton} ml-auto sm:ml-1`} onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Mute'}>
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
