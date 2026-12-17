"use client";

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, WandSparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ClipPlayer, iconButton, SpeedPicker, type ClipPlayerHandle } from "@/components/clip-player";
import { HoldButton } from "@/components/hold-button";
import { caption, Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { findOffset } from "@/lib/align";
import type { ClipVersion } from "@/app/type/sakugabooru";

/** En pause sur la première image : c'est de là qu'on cale les deux côtés. */
const PAUSED_START = { time: 0.02 };
const MIDDLE_OF_FIRST_FRAME = 1001 / 48000;
/** Écart toléré pendant la lecture, en secondes, avant de rattraper en douceur. */
const DRIFT = 0.015;
/** Au-delà, une vidéo a sauté ou s'est arrêtée pour charger : on la replace. */
const JUMP = 0.25;

interface SideProps {
    title: string;
    versions: ClipVersion[];
    selected: ClipVersion;
    onSelect: (version: ClipVersion) => void;
    playerRef: RefObject<ClipPlayerHandle | null>;
}

function Side({ title, versions, selected, onSelect, playerRef }: SideProps) {
    return (
        <section className="min-w-0">
            <h3 className="flex items-baseline gap-2 mb-3 font-bold text-foreground">
                <span className="shrink-0">{title}</span>
                <span className="min-w-0 text-sm font-normal text-muted-foreground truncate">{caption(selected) !== title && caption(selected)}</span>
            </h3>
            <div className={`rounded-2xl overflow-hidden border border-border ${selected.isVideo ? 'bg-black' : ''}`}>
                {selected.isVideo ? (
                    <ClipPlayer
                        key={selected.id}
                        ref={playerRef}
                        clipId={selected.id}
                        src={selected.videoSrc}
                        poster={selected.frame || selected.poster}
                        width={16}
                        height={9}
                        title={`${selected.title}, ${caption(selected)}`}
                        start={PAUSED_START}
                    />
                ) : (
                    <a href={selected.imageSrc} target="_blank" rel="noopener noreferrer" title="Open the full image">
                        <img src={selected.imageSrc} alt={`${selected.title}, ${caption(selected)}`} className="block w-full aspect-video object-contain" />
                    </a>
                )}
            </div>
            {versions.length > 1 && (
                <ul className="flex gap-2 overflow-x-auto mt-3 pb-2">
                    {versions.map(version => (
                        <li key={version.id} className="shrink-0 w-32">
                            <button type="button" aria-pressed={version.id === selected.id} onClick={() => onSelect(version)} className={`w-full ${thumbnailClass(version.id === selected.id)}`}>
                                <Thumbnail version={version} current={version.id === selected.id} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

interface ClipCompareProps {
    left: { title: string; versions: ClipVersion[]; initial: ClipVersion };
    right: { title: string; versions: ClipVersion[]; initial: ClipVersion };
}

/**
 * Deux versions côte à côte. Chaque lecteur garde ses commandes, pour caler les deux
 * côtés sur la même image ; la barre commune les pilote ensuite en gardant ce calage.
 */
export function ClipCompare({ left, right }: ClipCompareProps) {
    const leftRef = useRef<ClipPlayerHandle>(null);
    const rightRef = useRef<ClipPlayerHandle>(null);
    const [leftClip, setLeftClip] = useState(left.initial);
    const [rightClip, setRightClip] = useState(right.initial);
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);

    /** Avance de la vidéo de droite sur celle de gauche, en secondes. */
    const offset = useRef(0);
    const loopRequest = useRef(0);
    const linked = leftClip.isVideo && rightClip.isVideo;

    /** Calage trouvé tout seul pour ces deux vidéos ; offset null quand rien n'est sûr. */
    const [match, setMatch] = useState<{ pair: string; offset: number | null } | null>(null);
    const pair = `${leftClip.videoSrc} ${rightClip.videoSrc}`;
    const found = match?.pair === pair ? match : null;

    const stop = useCallback(() => {
        cancelAnimationFrame(loopRequest.current);
        loopRequest.current = 0;
        setPlaying(false);
    }, []);

    useEffect(() => () => cancelAnimationFrame(loopRequest.current), []);

    const pause = useCallback(() => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b || !loopRequest.current) return;
        stop();
        a.video.pause();
        b.video.pause();
        b.video.playbackRate = a.video.playbackRate;
        // L'utilisateur est en train de déplacer un seul côté : il refait son calage.
        if (a.video.seeking || b.video.seeking) return;
        // Les deux s'arrêtent à quelques millisecondes d'écart : on remet le calage exact.
        const time = a.time();
        a.seek(time);
        if (time + offset.current > 0 && time + offset.current < b.video.duration) b.seek(time + offset.current);
    }, [stop]);

    const play = useCallback(async () => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b || loopRequest.current) return;
        const keepOffset = () => { offset.current = b.time() - a.time(); };
        a.video.pause();
        b.video.pause();
        keepOffset();
        a.setSpeed(speed);
        b.setSpeed(speed);
        try {
            await Promise.all([a.video.play(), b.video.play()]);
        } catch {
            return;
        }
        setPlaying(true);

        let previousA = a.video.currentTime;
        let previousB = b.video.currentTime;
        const follow = () => {
            if (a !== leftRef.current || b !== rightRef.current) return stop();
            // Pause demandée sur un seul côté : l'autre s'arrête aussi.
            if (a.video.paused || b.video.paused) return pause();
            loopRequest.current = requestAnimationFrame(follow);
            if (a.video.seeking || b.video.seeking) return;

            const timeA = a.video.currentTime;
            const timeB = b.video.currentTime;
            const drift = timeB - timeA - offset.current;
            const rate = a.video.playbackRate;
            if (Math.abs(drift) < JUMP) {
                b.video.playbackRate = Math.abs(drift) < DRIFT ? rate : rate * (drift > 0 ? 0.94 : 1.06);
            } else {
                b.video.playbackRate = rate;
                // Une vidéo est revenue en arrière (fin du clip, passage répété) : l'autre la suit.
                // Sinon l'une a pris du retard en chargeant, et c'est celle de devant qui recule.
                const followB = timeB < previousB || (timeA >= previousA && drift < 0);
                const nextA = followB ? timeB - offset.current : timeA;
                const nextB = followB ? timeB : timeA + offset.current;
                // Début commun, si l'une des deux n'a pas d'image à cet endroit.
                const missing = Math.max(0, -nextA, -nextB);
                if (nextA + missing !== timeA) a.video.currentTime = nextA + missing;
                if (nextB + missing !== timeB) b.video.currentTime = nextB + missing;
            }
            previousA = timeA;
            previousB = timeB;
        };
        loopRequest.current = requestAnimationFrame(follow);
    }, [speed, pause, stop]);

    const step = useCallback((direction: 1 | -1, repeated = false) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        if (repeated && (a.video.seeking || b.video.seeking)) return;
        // Au bout d'une des vidéos, on s'arrête : continuer d'un seul côté casserait le calage.
        if (a.canStep(direction) && b.canStep(direction)) {
            a.step(direction);
            b.step(direction);
        }
    }, [pause]);

    const lineUp = useCallback((gap: number) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        const start = MIDDLE_OF_FIRST_FRAME + Math.max(0, -gap);
        a.seek(start);
        b.seek(start + gap);
    }, [pause]);

    useEffect(() => {
        if (!linked) return;
        const controller = new AbortController();
        findOffset(leftClip.videoSrc, rightClip.videoSrc, controller.signal).catch(() => null).then(gap => {
            if (controller.signal.aborted) return;
            setMatch({ pair, offset: gap });
            // Déjà déplacé à la main pendant la recherche : on ne touche à rien, le bouton reste là.
            const untouched = [leftRef.current, rightRef.current].every(player => player && player.time() < 2 * MIDDLE_OF_FIRST_FRAME);
            if (gap !== null && untouched && !loopRequest.current) lineUp(gap);
        });
        return () => controller.abort();
    }, [linked, leftClip.videoSrc, rightClip.videoSrc, pair, lineUp]);

    const restart = () => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        const [timeA, timeB] = [a.time(), b.time()];
        const back = Math.min(timeA, timeB) - PAUSED_START.time;
        a.seek(timeA - back);
        b.seek(timeB - back);
    };

    const changeSpeed = (value: number) => {
        setSpeed(value);
        leftRef.current?.setSpeed(value);
        rightRef.current?.setSpeed(value);
    };

    // Au clavier, les flèches et la barre d'espace pilotent les deux côtés.
    useEffect(() => {
        if (!linked) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            const forward = event.key === 'ArrowRight' || event.key === '.';
            const backward = event.key === 'ArrowLeft' || event.key === ',';
            const space = event.key === ' ' && !(event.target as HTMLElement).closest('button, a');
            if (!forward && !backward && !space) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!space) step(forward ? 1 : -1, event.repeat);
            else if (!event.repeat) void (loopRequest.current ? pause() : play());
        };
        window.addEventListener('keydown', onKey, { capture: true });
        return () => window.removeEventListener('keydown', onKey, { capture: true });
    }, [linked, step, play, pause]);

    const choose = (select: (version: ClipVersion) => void) => (version: ClipVersion) => {
        pause();
        select(version);
    };

    return (
        <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 my-auto">
                <Side title={left.title} versions={left.versions} selected={leftClip} onSelect={choose(setLeftClip)} playerRef={leftRef} />
                <Side title={right.title} versions={right.versions} selected={rightClip} onSelect={choose(setRightClip)} playerRef={rightRef} />
            </div>

            {linked && (
                <div className="sticky bottom-0 z-10 mt-6 flex flex-col items-center gap-2">
                    <p role="status" className="px-3 py-1 rounded-full bg-black/70 text-sm text-center text-muted-foreground">
                        {!found && 'Looking for the matching frames…'}
                        {found && (found.offset === null ? 'No sure match. Line up both sides by hand.' : 'Matching frames found.')}
                    </p>
                    <div role="group" aria-label="Both videos" className="flex items-center gap-1 p-1.5 rounded-full bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
                        <span className="hidden sm:block pl-3 pr-1 text-sm font-semibold text-foreground">Both</span>
                        <HoldButton className={iconButton} onStep={repeated => step(-1, repeated)} aria-label="Previous frame on both" title="Previous frame on both (←)">
                            <ChevronLeft size={22} aria-hidden="true" />
                        </HoldButton>
                        <button
                            type="button"
                            onClick={() => void (playing ? pause() : play())}
                            aria-label={playing ? 'Pause both' : 'Play both'}
                            title="Play or pause both (space)"
                            className="btn-smooth w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-foreground text-background touch-manipulation"
                        >
                            {playing ? <Pause size={18} className="fill-current" aria-hidden="true" /> : <Play size={18} className="fill-current" aria-hidden="true" />}
                        </button>
                        <HoldButton className={iconButton} onStep={repeated => step(1, repeated)} aria-label="Next frame on both" title="Next frame on both (→)">
                            <ChevronRight size={22} aria-hidden="true" />
                        </HoldButton>
                        <SpeedPicker speed={speed} onChange={changeSpeed} className="mx-1" />
                        <button type="button" onClick={restart} className={iconButton} aria-label="Back to the start" title="Back to the start, keeping both sides lined up">
                            <RotateCcw size={18} aria-hidden="true" />
                        </button>
                        {found && found.offset !== null && (
                            <button type="button" onClick={() => lineUp(found.offset ?? 0)} className={iconButton} aria-label="Line up automatically" title="Line up automatically">
                                <WandSparkles size={18} aria-hidden="true" />
                            </button>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
