"use client";

import { ArrowLeftRight, ChevronLeft, ChevronRight, Columns2, Layers2, Pause, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { ClipPlayer, iconButton, SpeedPicker, type ClipPlayerHandle } from "@/components/clip-player";
import { LEFT_OF_CUT, moveCut, Reveal, RIGHT_OF_CUT } from "@/components/reveal";
import { SharedTimeline } from "@/components/shared-timeline";
import { HoldButton } from "@/components/hold-button";
import { caption, Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { MatchPreview, MatchProgressBar, showProgress } from "@/components/match-progress";
import { matchClips, unlockVideos, type Match } from "@/lib/align";
import type { ClipVersion } from "@/app/type/sakugabooru";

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
    /** Recherche en cours : le lecteur arrive avec sa vidéo déjà téléchargée et calée. */
    searching: boolean;
    src: string;
    startTime: number;
    /** Vue superposée : les deux côtés occupent la même place, sans titre ni vignettes. */
    stacked: boolean;
    /** Les commandes du lecteur sont remplacées par celles des deux vidéos. */
    bare: boolean;
    /** Partie visible de ce côté, pour celui qui est posé au-dessus. */
    clip?: string | undefined;
}

const PHONE = '(max-width: 1023px)';
const watchPhone = (change: () => void) => {
    const query = window.matchMedia(PHONE);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
};
/** Écran étroit : les deux vidéos sont l'une sous l'autre. */
const usePhone = () => useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);

/** Attend d'avoir de quoi lire : lancer un côté avant l'autre casserait le calage. */
function ready(video: HTMLVideoElement): Promise<void> {
    if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();
    return new Promise(resolve => {
        video.addEventListener('canplay', () => resolve(), { once: true });
        // Safari sur iPhone peut attendre la lecture pour charger : on finit par lancer quand même.
        setTimeout(resolve, 2500);
    });
}

function Side({ title, versions, selected, onSelect, playerRef, searching, src, startTime, stacked, bare, clip }: SideProps) {
    return (
        <section className={`min-w-0 ${stacked ? '[grid-area:1/1]' : ''}`} style={clip ? { clipPath: clip, zIndex: 1 } : undefined}>
            <h3 className={stacked ? 'sr-only' : 'flex items-baseline gap-2 mb-3 font-bold text-foreground'}>
                <span className="shrink-0">{title}</span>
                <span className="min-w-0 text-sm font-normal text-muted-foreground truncate">{caption(selected) !== title && caption(selected)}</span>
            </h3>
            <div className={`rounded-2xl overflow-hidden border border-border ${selected.isVideo || stacked ? 'bg-black' : ''}`}>
                {selected.isVideo && searching ? (
                    <MatchPreview poster={selected.frame || selected.poster} bare={bare} />
                ) : selected.isVideo ? (
                    <ClipPlayer
                        key={src}
                        ref={playerRef}
                        clipId={selected.id}
                        src={src}
                        poster={selected.frame || selected.poster}
                        width={16}
                        height={9}
                        title={`${selected.title}, ${caption(selected)}`}
                        start={{ time: startTime }}
                        bare={bare}
                    />
                ) : (
                    <a href={selected.imageSrc} target="_blank" rel="noopener noreferrer" title="Open the full image">
                        <img src={selected.imageSrc} alt={`${selected.title}, ${caption(selected)}`} className="block w-full aspect-video object-contain" />
                    </a>
                )}
            </div>
            {!stacked && <VersionList versions={versions} selected={selected} onSelect={onSelect} className={bare ? 'hidden lg:flex' : 'flex'} />}
        </section>
    );
}

interface VersionListProps { versions: ClipVersion[]; selected: ClipVersion; onSelect: (version: ClipVersion) => void; className?: string }

/** Les autres versions d'un côté, à choisir. */
function VersionList({ versions, selected, onSelect, className = 'flex' }: VersionListProps) {
    if (versions.length < 2) return null;
    return (
        <ul className={`${className} gap-2 overflow-x-auto mt-3 pb-2`}>
            {versions.map(version => (
                <li key={version.id} className="shrink-0 w-32">
                    <button type="button" aria-pressed={version.id === selected.id} onClick={() => onSelect(version)} className={`w-full ${thumbnailClass(version.id === selected.id)}`}>
                        <Thumbnail version={version} current={version.id === selected.id} />
                    </button>
                </li>
            ))}
        </ul>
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
    const [stacked, setStacked] = useState(false);
    const stageRef = useRef<HTMLDivElement>(null);
    const cutRef = useRef<HTMLInputElement>(null);
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);

    /** Avance de la vidéo de droite sur celle de gauche, en secondes. */
    const offset = useRef(0);
    const loopRequest = useRef(0);
    /** Change à chaque lecture ou pause demandée, pour oublier un départ encore en attente. */
    const attempt = useRef(0);
    const linked = leftClip.isVideo && rightClip.isVideo;

    /** Calage trouvé tout seul pour ces deux vidéos ; offset null quand rien n'est sûr. */
    const [match, setMatch] = useState<({ pair: string } & Match) | null>(null);
    /** Paire bloquée par l'iPhone en attendant un toucher. */
    const [blocked, setBlocked] = useState('');
    const phone = usePhone();
    const rootRef = useRef<HTMLDivElement>(null);
    const pair = `${leftClip.videoSrc} ${rightClip.videoSrc}`;
    const found = match?.pair === pair ? match : null;
    const searching = linked && !found;
    const gap = found?.offset ?? 0;
    const [leftSrc, rightSrc] = found?.sources ?? [leftClip.videoSrc, rightClip.videoSrc];

    const stop = useCallback(() => {
        cancelAnimationFrame(loopRequest.current);
        loopRequest.current = 0;
        setPlaying(false);
    }, []);

    useEffect(() => () => cancelAnimationFrame(loopRequest.current), []);

    const pause = useCallback(() => {
        const [a, b] = [leftRef.current, rightRef.current];
        attempt.current++;
        if (!a || !b || !loopRequest.current) return setPlaying(false);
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
        setPlaying(true);
        const current = ++attempt.current;
        await Promise.all([ready(a.video), ready(b.video)]);
        if (current !== attempt.current) return;
        try {
            await Promise.all([a.video.play(), b.video.play()]);
        } catch {
            a.video.pause();
            b.video.pause();
            return setPlaying(false);
        }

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

    useEffect(() => {
        if (!linked) return;
        const controller = new AbortController();
        const { signal } = controller;
        // Vidéo trop lourde ou indisponible : on lit l'original. L'adresse diffère de celle
        // du lecteur de la page, sinon le navigateur fait attendre le deuxième chargement.
        const originals: Match = { offset: null, sources: [`${leftClip.videoSrc}?compare`, `${rightClip.videoSrc}?compare`] };
        matchClips(leftClip.videoSrc, rightClip.videoSrc, signal, progress => {
            setBlocked(progress.blocked ? pair : '');
            showProgress(rootRef.current, progress);
        })
            .catch(() => originals)
            .then(result => { if (!signal.aborted) setMatch({ pair, ...result }); });
        return () => controller.abort();
    }, [linked, leftClip.videoSrc, rightClip.videoSrc, pair]);

    const restart = () => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        const [timeA, timeB] = [a.time(), b.time()];
        const back = Math.min(timeA, timeB) - MIDDLE_OF_FIRST_FRAME;
        a.seek(timeA - back);
        b.seek(timeB - back);
    };

    const changeSpeed = (value: number) => {
        setSpeed(value);
        leftRef.current?.setSpeed(value);
        rightRef.current?.setSpeed(value);
    };

    /** Montre entièrement l'une des deux versions, puis l'autre. */
    const swap = useCallback(() => {
        const input = cutRef.current;
        if (!input) return;
        const next = Number(input.value) >= 50 ? 0 : 100;
        input.value = String(next);
        moveCut(stageRef.current, next);
    }, []);

    useEffect(() => {
        if (!stacked) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key.toLowerCase() === 'x' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) swap();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [stacked, swap]);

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

    // Sur téléphone, une fois calées, les deux vidéos tiennent sur l'écran : la barre du bas les pilote.
    // Sans calage sûr, chacune garde ses commandes pour le faire à la main.
    const bare = linked && (stacked || (phone && (searching || found?.offset != null)));
    // Une image fixe passe au-dessus : les commandes de la vidéo, dessous, restent entières.
    const leftOnTop = !leftClip.isVideo && rightClip.isVideo;
    const views = [
        { label: 'Side by side', icon: Columns2, value: false },
        { label: 'One screen', icon: Layers2, value: true },
    ];

    return (
        <div ref={rootRef} className="flex-1 flex flex-col">
            <div role="group" aria-label="View" className="self-center flex p-1 mb-6 rounded-full bg-surface-muted border border-border">
                {views.map(({ label, icon: Icon, value }) => (
                    <button key={label} type="button" aria-pressed={stacked === value} onClick={() => { moveCut(stageRef.current, 50); setStacked(value); }} className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold touch-manipulation transition-colors duration-200 ${stacked === value ? 'bg-white/15 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                        <Icon size={16} aria-hidden="true" />
                        {label}
                    </button>
                ))}
            </div>
            <div ref={stageRef} className={stacked ? `grid grid-cols-1 w-full max-w-[min(100%,124vh)] mx-auto mt-auto ${searching ? 'mb-auto' : ''}` : `grid grid-cols-1 lg:grid-cols-2 ${bare ? 'gap-3' : 'gap-6'} my-auto`}>
                <Side title={left.title} versions={left.versions} selected={leftClip} onSelect={choose(setLeftClip)} playerRef={leftRef} searching={searching} src={leftSrc} startTime={MIDDLE_OF_FIRST_FRAME + Math.max(0, -gap)} stacked={stacked} bare={bare} clip={stacked && leftOnTop ? LEFT_OF_CUT : undefined} />
                <Side title={right.title} versions={right.versions} selected={rightClip} onSelect={choose(setRightClip)} playerRef={rightRef} searching={searching} src={rightSrc} startTime={MIDDLE_OF_FIRST_FRAME + Math.max(0, gap)} stacked={stacked} bare={bare} clip={stacked && !leftOnTop ? RIGHT_OF_CUT : undefined} />
                {stacked && !searching && (
                    <div className="relative z-[2] self-start [grid-area:1/1] aspect-video">
                        <Reveal box={stageRef} input={cutRef} left={left.title} right={right.title} />
                    </div>
                )}
            </div>
            {/* Sur téléphone, les versions passent sous les deux vidéos : elles restent collées. */}
            {bare && !stacked && (left.versions.length > 1 || right.versions.length > 1) && (
                <div className="lg:hidden mt-6 space-y-4">
                    {[{ side: left, clip: leftClip, select: setLeftClip }, { side: right, clip: rightClip, select: setRightClip }].map(({ side, clip, select }) => side.versions.length > 1 && (
                        <div key={side.title}>
                            <h3 className="text-sm font-bold text-foreground">Other versions: <span className="font-normal text-muted-foreground">{side.title}</span></h3>
                            <VersionList versions={side.versions} selected={clip} onSelect={choose(select)} />
                        </div>
                    ))}
                </div>
            )}
            {stacked && !searching && (
                <div className="w-full max-w-[min(100%,124vh)] mx-auto mt-3 mb-auto flex items-center gap-4">
                    <div className="flex-1 min-w-0">{linked && <SharedTimeline left={leftRef} right={rightRef} onScrub={pause} />}</div>
                    <button type="button" onClick={swap} title="Switch between both versions (x)" className="btn-smooth shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-foreground text-background hover:bg-white">
                        <ArrowLeftRight size={16} aria-hidden="true" />
                        Switch
                    </button>
                </div>
            )}

            {linked && (
                <div className="sticky bottom-0 z-10 mt-6 flex flex-col items-center gap-2">
                    <p role="status" className={found && found.offset === null ? 'px-3 py-1 rounded-full bg-black/70 text-sm text-center text-muted-foreground' : 'sr-only'}>
                        {found && (found.offset === null ? 'No sure match. Line up both sides by hand.' : 'Matching frames found.')}
                    </p>
                    {!found && blocked === pair ? (
                        <div className="w-full max-w-md px-5 py-4 rounded-2xl bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)] text-center">
                            <button type="button" onClick={() => { unlockVideos(); setBlocked(''); }} className="btn-smooth inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white touch-manipulation">
                                <Play size={16} className="fill-current" aria-hidden="true" />
                                Start comparing
                            </button>
                            <p className="mt-2 text-xs text-muted-foreground">Your phone paused the videos, often because of Low Power Mode.</p>
                        </div>
                    ) : null}
                    {!found ? <div className={blocked === pair ? 'hidden' : 'contents'}><MatchProgressBar key={pair} /></div> : <div role="group" aria-label="Both videos" className="flex items-center gap-1 p-1.5 rounded-full bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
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
                    </div>}
                </div>
            )}
        </div>
    );
}
