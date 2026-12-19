"use client";

import { ArrowLeftRight, ChevronLeft, ChevronRight, Columns2, Layers2, Pause, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from "react";
import { ClipPlayer, iconButton, SpeedPicker, type ClipPlayerHandle } from "@/components/clip-player";
import { LEFT_OF_CUT, moveCut, Reveal, RIGHT_OF_CUT } from "@/components/reveal";
import { SharedTimeline } from "@/components/shared-timeline";
import { HoldButton } from "@/components/hold-button";
import { caption, Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { NoMatchNote } from "@/components/no-match-note";
import { MatchOpinion } from "@/components/match-opinion";
import { MatchPreview, MatchProgressBar, showProgress } from "@/components/match-progress";
import { matchClips, matchStill, unlockVideos, type FoundStill, type Match } from "@/lib/align";
import { useAccount } from "@/lib/account";
import { pairKey, recordOf, type MatchRecord } from "@/lib/match-record";
import { shareMatch, storedMatch } from "@/lib/match-store";
import { followRate, hasExtra, paceTo, placeFor, RESEEK, runOf, watchDelay } from "@/lib/pieces";
import type { FrameReader } from "@/lib/frame-reader";
import { openPair, type PairFrames } from "@/lib/pair-frames";
import type { ClipVersion } from "@/app/type/sakugabooru";

const FRAME = 1001 / 24000;
const MIDDLE_OF_FIRST_FRAME = FRAME / 2;
/** Écart toléré pendant la lecture, en secondes, avant de rattraper en douceur. */
const DRIFT = 0.006;
/** Au-delà, une vidéo a sauté ou s'est arrêtée pour charger : on la replace. */
const JUMP = 0.25;
/** Images prêtes avant de lancer, ou de reprendre après une attente. */
const READY = 6;
/** En pause : images préparées de chaque côté de celle affichée. */
const STILL_AHEAD = 8;
const STILL_BEHIND = 3;
/** Image pas encore prête : après ce délai, on montre celle du navigateur en attendant. */
const STILL_WAIT_MS = 150;
/** Vidéos trop lentes à arriver : on lance avec les lecteurs du navigateur, en attendant les nôtres. */
const MAX_WAIT_MS = 1500;
/** Plus d'une image d'écart avec le calage trouvé : quelqu'un a déplacé un côté à la main. */
const BY_HAND = 0.06;

const GRAY_KEY = 'sakugaa:compare-gray';
/** Choix gardé d'une visite à l'autre ; noir et blanc au départ. */
function readGray() {
    try { return localStorage.getItem(GRAY_KEY) !== 'off'; } catch { return true; }
}

interface SideProps {
    title: string;
    versions: ClipVersion[];
    selected: ClipVersion;
    /** À lire comme une vidéo, sinon c'est une image. */
    playable: boolean;
    onSelect: (version: ClipVersion) => void;
    playerRef: RefObject<ClipPlayerHandle | null>;
    /** Recherche en cours : le lecteur arrive avec sa vidéo déjà téléchargée et calée. */
    searching: boolean;
    src: string;
    startTime: number;
    fps?: number | undefined;
    /** Vue superposée : les deux côtés occupent la même place, sans titre ni vignettes. */
    stacked: boolean;
    /** Les commandes du lecteur sont remplacées par celles des deux vidéos. */
    bare: boolean;
    /** Partie visible de ce côté, pour celui qui est posé au-dessus. */
    clip?: string | undefined;
    /** Place d'un dessin fixe pour qu'il tombe exactement sur l'image de la vidéo. */
    fit?: CSSProperties | undefined;
    /** Petit mot posé sur la vidéo. */
    note?: ReactNode;
}

const SCREEN = 16 / 9;
/** Agrandit la feuille pour que sa partie filmée remplisse l'image de la vidéo. */
function fitStill({ framing, ratio, sheet }: FoundStill): CSSProperties | undefined {
    if (!framing) return undefined;
    const width = Math.min(1, ratio / SCREEN) / framing.zoom * 100;
    const height = width * SCREEN / sheet;
    return { position: 'absolute', maxWidth: 'none', width: `${width}%`, height: `${height}%`, left: `${50 - (0.5 + framing.dx) * width}%`, top: `${50 - (0.5 + framing.dy) * height}%` };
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

function Side({ title, versions, selected, playable, onSelect, playerRef, searching, src, startTime, fps, stacked, bare, clip, fit, note }: SideProps) {
    return (
        <section className={`min-w-0 ${stacked ? '[grid-area:1/1]' : ''}`} style={clip ? { clipPath: clip, zIndex: 1 } : undefined}>
            <h3 className={stacked ? 'sr-only' : 'flex items-baseline gap-2 mb-3 font-bold text-foreground'}>
                <span className="shrink-0">{title}</span>
                <span className="min-w-0 text-sm font-normal text-muted-foreground truncate">{caption(selected) !== title && caption(selected)}</span>
            </h3>
            <div className={`relative rounded-2xl overflow-hidden border border-border ${playable || stacked ? 'bg-black' : ''}`}>
                {playable && searching ? (
                    <MatchPreview poster={selected.frame || selected.poster} bare={bare} />
                ) : playable ? (
                    <ClipPlayer
                        key={src}
                        ref={playerRef}
                        clipId={selected.id}
                        src={src}
                        poster={selected.frame || selected.poster}
                        width={16}
                        height={9}
                        title={`${selected.title}, ${caption(selected)}`}
                        start={{ time: startTime, ...(fps && { fps }) }}
                        bare={bare}
                    />
                ) : (
                    <a href={selected.imageSrc} target="_blank" rel="noopener noreferrer" title="Open the full image" className="relative block aspect-video overflow-hidden">
                        <img src={selected.imageSrc} alt={`${selected.title}, ${caption(selected)}`} className="block w-full aspect-video object-contain" style={stacked ? fit : undefined} />
                    </a>
                )}
                {note}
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
    /** La lecture suit le calage trouvé, qui peut changer d'un plan à l'autre. */
    const following = useRef(false);
    const loopRequest = useRef(0);
    /** Change à chaque lecture ou pause demandée, pour oublier un départ encore en attente. */
    const attempt = useRef(0);
    /** Images des deux vidéos, que l'on affiche nous-mêmes par paires pendant la lecture. */
    const frames = useRef<Promise<PairFrames | null>>(Promise.resolve(null));
    /** Les images affichées sont les nôtres : celles des lecteurs ne comptent plus. */
    const paired = useRef(false);
    const delays = useRef<ReturnType<typeof watchDelay>[]>([]);

    /** Calage trouvé tout seul pour ces deux vidéos ; pieces null quand rien n'est sûr. */
    const [match, setMatch] = useState<({ pair: string } & Match) | null>(null);
    /** Paire bloquée par l'iPhone en attendant un toucher. */
    const [blocked, setBlocked] = useState('');
    const phone = usePhone();
    const rootRef = useRef<HTMLDivElement>(null);
    const pair = `${leftClip.movingSrc} ${rightClip.movingSrc}`;
    /** Paire avec un GIF que ce navigateur ne sait pas lire comme une vidéo : il reste une image. */
    const [unreadable, setUnreadable] = useState('');
    const linked = Boolean(leftClip.movingSrc && rightClip.movingSrc) && unreadable !== pair;
    /** Une vidéo d'un côté, un dessin fixe de l'autre. */
    const withStill = Boolean(leftClip.movingSrc) !== Boolean(rightClip.movingSrc);
    const stillPair = `${leftClip.id} ${rightClip.id}`;
    const [stillMatch, setStillMatch] = useState<{ pair: string; result: FoundStill | null } | null>(null);
    const stillFound = withStill && stillMatch?.pair === stillPair ? stillMatch : null;
    const still = stillFound?.result ?? null;
    const fit = still ? fitStill(still) : undefined;
    const isPlayable = (clip: ClipVersion) => clip.isVideo || linked || (withStill && Boolean(clip.movingSrc) && Boolean(!stillFound || still));
    const found: Match | null = match?.pair === pair ? match : null;
    const searching = (linked && !found) || (withStill && !stillFound);
    const pieces = found?.pieces ?? null;
    // Premier moment où les deux vidéos montrent la même chose.
    const startA = pieces ? Math.max(0, pieces[0]!.from, -pieces[0]!.offset) : 0;
    const startB = pieces ? startA + pieces[0]!.offset : 0;
    const [leftSrc, rightSrc] = found?.sources ?? [leftClip, rightClip].map(clip => (clip.movingSrc && still?.source) || clip.movingSrc) as [string, string];
    const startTime = (start: number) => still?.time ?? MIDDLE_OF_FIRST_FRAME + start;

    const [gray, setGray] = useState(() => readGray());
    const changeGray = (value: boolean) => {
        setGray(value);
        try { localStorage.setItem(GRAY_KEY, value ? 'on' : 'off'); } catch { /* Stockage refusé : le choix vaut pour cette fois. */ }
    };

    const stop = useCallback(() => {
        cancelAnimationFrame(loopRequest.current);
        delays.current.splice(0).forEach(delay => delay.stop());
        loopRequest.current = 0;
        paired.current = false;
        leftRef.current?.release();
        rightRef.current?.release();
        setPlaying(false);
    }, []);

    useEffect(() => () => cancelAnimationFrame(loopRequest.current), []);

    /** Place de la vidéo de droite d'après le calage trouvé ; null si un côté a été déplacé à la main. */
    const placeAt = useCallback((time: number) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!pieces || !a || !b) return null;
        if (loopRequest.current && following.current) return placeFor(pieces, time);
        if (Math.abs(placeFor(pieces, a.time()).time - b.time()) > BY_HAND) return null;
        return placeFor(pieces, time);
    }, [pieces]);

    const pause = useCallback(() => {
        const [a, b] = [leftRef.current, rightRef.current];
        attempt.current++;
        if (!a || !b || !loopRequest.current) return setPlaying(false);
        if (paired.current) {
            // La paire affichée est la bonne : chaque lecteur va sur la sienne, sauf celui que l'on déplace à la main.
            const [timeA, timeB] = [a.time(), b.time()];
            a.video.pause();
            b.video.pause();
            if (a.video.playbackRate === 0) a.video.playbackRate = b.video.playbackRate;
            if (!a.video.seeking) a.seek(timeA);
            if (!b.video.seeking) b.seek(timeB);
            return stop();
        }
        stop();
        a.video.pause();
        b.video.pause();
        b.video.playbackRate = a.video.playbackRate;
        // L'utilisateur est en train de déplacer un seul côté : il refait son calage.
        if (a.video.seeking || b.video.seeking) return;
        // Les deux s'arrêtent à quelques millisecondes d'écart : on remet le calage exact.
        const time = a.time();
        const other = following.current && pieces ? placeFor(pieces, time).time : time + offset.current;
        a.seek(time);
        if (other > 0 && other < b.video.duration) b.seek(other);
    }, [stop, pieces]);

    /** Relance la lecture depuis elle-même, avec les lecteurs du navigateur. */
    const [again, setAgain] = useState(0);
    const play = useCallback(async () => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b || loopRequest.current) return;
        a.video.pause();
        b.video.pause();
        a.setSpeed(speed);
        b.setSpeed(speed);
        setPlaying(true);
        const current = ++attempt.current;
        await Promise.all([ready(a.video), ready(b.video)]);
        if (current !== attempt.current) return;
        // Seulement maintenant : avant d'être chargées, les vidéos ne sont pas encore placées à leur départ.
        const place = placeAt(a.time());
        following.current = place !== null;
        offset.current = place?.offset ?? b.time() - a.time();

        /** Images des deux vidéos ; null tant qu'elles ne sont pas ouvertes, ou si ce navigateur ne peut pas. */
        let films: PairFrames | null = null;
        let opened = false;
        void frames.current.then(result => { films = result; opened = true; });
        const shift = offset.current;
        const otherOf = (time: number) => (following.current && pieces ? placeFor(pieces, time).time : time + shift);
        /** Où reprendre quand l'une des deux est finie. */
        const back = following.current ? startA + MIDDLE_OF_FIRST_FRAME : Math.max(0, -shift) + MIDDLE_OF_FIRST_FRAME;
        const fits = (filmA: FrameReader, order: number) => {
            const time = filmA.middle(order);
            const other = otherOf(time);
            return (!following.current || time >= startA) && other >= 0 && other < b.video.duration;
        };
        /** Prépare les paires suivantes, et dit combien sont déjà prêtes à la suite. */
        const prepare = ([filmA, filmB]: PairFrames, from: number): number => {
            const lefts: number[] = [];
            const rights = new Set<number>();
            const region = a.region();
            const last = region ? filmA.at(region.to) : filmA.count - 1;
            let count = 0;
            let complete = true;
            for (let order = from; lefts.length < filmA.ahead && rights.size < filmB.ahead;) {
                const other = filmB.at(otherOf(filmA.middle(order)));
                lefts.push(order);
                rights.add(other);
                complete &&= Boolean(filmA.get(order) && filmB.get(other));
                if (complete) count++;
                order = order < last && fits(filmA, order + 1) ? order + 1 : filmA.at(region ? region.from : back);
                if (order === from) break;
            }
            filmA.want(lefts);
            filmB.want([...rights]);
            // Passage plus court que l'avance demandée : il est entièrement prêt.
            return complete ? Infinity : count;
        };
        const orderNow = (filmA: FrameReader) => filmA.at(a.video.paused ? a.time() : a.video.currentTime);
        // Son ou passage répété demandé à droite : seuls les lecteurs du navigateur savent le faire.
        const possible = () => films !== null && !films.some(film => film.failed()) && b.video.muted && !b.region();
        const prepared = () => possible() && prepare(films!, orderNow(films![0])) >= READY;

        const showPairs = () => {
            const [filmA, filmB] = films!;
            paired.current = true;
            let rate = a.video.playbackRate || speed;
            let waiting = false;
            let shown = -1;
            /** La vidéo de droite a fini le déplacement qu'on lui avait demandé : le suivant vient de l'utilisateur. */
            let settled = false;
            const show = () => {
                if (a !== leftRef.current || b !== rightRef.current) return stop();
                settled ||= !b.video.seeking;
                // Pause, ou déplacement à la main d'un seul côté : les deux s'arrêtent.
                if (a.video.paused || !b.video.paused || (settled && b.video.seeking)) return pause();
                if (!possible()) {
                    pause();
                    return setAgain(count => count + 1);
                }
                loopRequest.current = requestAnimationFrame(show);
                if (a.video.seeking) return;
                const order = orderNow(filmA);
                if (!fits(filmA, order)) {
                    a.video.currentTime = back;
                    return;
                }
                const count = prepare(films!, order);
                const other = filmB.at(otherOf(filmA.middle(order)));
                const [image, drawing] = [filmA.get(order), filmB.get(other)];
                // Toujours les deux en même temps : s'il en manque une, la paire d'avant reste affichée.
                if (image && drawing && order !== shown) {
                    a.present(image, filmA.middle(order));
                    b.present(drawing, filmB.middle(other));
                    a.screen.dispatchEvent(new Event('paired'));
                    shown = order;
                }
                if (a.video.playbackRate) rate = a.video.playbackRate;
                if (!count) waiting = true;
                else if (count >= READY) waiting = false;
                a.video.playbackRate = waiting ? 0 : rate;
                b.video.playbackRate = rate;
            };
            show();
        };

        const began = performance.now();
        while (!prepared() && performance.now() - began < MAX_WAIT_MS && !(opened && !possible())) {
            await new Promise(resolve => setTimeout(resolve, 15));
            if (current !== attempt.current) return;
        }
        if (prepared()) {
            try {
                await a.video.play();
            } catch {
                return setPlaying(false);
            }
            if (current !== attempt.current) return a.video.pause();
            return showPairs();
        }

        try {
            await Promise.all([a.video.play(), b.video.play()]);
        } catch {
            a.video.pause();
            b.video.pause();
            return setPlaying(false);
        }

        let previousA = a.video.currentTime;
        let previousB = b.video.currentTime;
        let waiting = false;
        let target = place?.time ?? 0;
        delays.current.forEach(delay => delay.stop());
        const [delayA, delayB] = delays.current = [watchDelay(a.video), watchDelay(b.video)];
        const follow = () => {
            if (a !== leftRef.current || b !== rightRef.current) return stop();
            // Pause demandée sur un seul côté : l'autre s'arrête aussi.
            if (a.video.paused || b.video.paused) return pause();
            loopRequest.current = requestAnimationFrame(follow);
            if (a.video.seeking || b.video.seeking) return;
            // Nos images viennent d'arriver : on prend le relais sans interrompre la lecture.
            if (prepared()) {
                cancelAnimationFrame(loopRequest.current);
                delays.current.splice(0).forEach(delay => delay.stop());
                b.video.pause();
                b.video.playbackRate = a.video.playbackRate;
                return showPairs();
            }

            const timeA = a.video.currentTime;
            const timeB = b.video.currentTime;
            // Lecture ralentie (onglet chargé) : on peut ne voir le retour au début qu'un peu plus tard.
            const wrapped = timeB < previousB && !waiting && (timeB < JUMP || (previousB > b.video.duration - 2 && timeB < 2));
            // Les dessins ne sont pas toujours dans l'ordre : leur fin n'est pas forcément celle de l'animation.
            const restarted = wrapped && (!pieces || timeA >= pieces.at(-1)!.from);
            if (following.current && pieces) {
                // Fin d'une des vidéos, ou moment d'avant le début commun : les deux y retournent ensemble.
                if (restarted || timeA < startA - JUMP) {
                    waiting = false;
                    b.video.playbackRate = a.video.playbackRate;
                    offset.current = startB - startA;
                    previousA = startA + MIDDLE_OF_FIRST_FRAME;
                    previousB = startB + MIDDLE_OF_FIRST_FRAME;
                    a.video.currentTime = previousA;
                    b.video.currentTime = previousB;
                    return;
                }
                const place = placeFor(pieces, timeA);
                // Autre plan, ou dessins loin de là où la vidéo s'est arrêtée : on la replace. Sinon elle suit en douceur.
                const jumped = Math.abs(place.time - target - Math.max(0, timeA - previousA)) > RESEEK;
                const far = Math.abs(timeB - place.time) > RESEEK;
                target = place.time;
                offset.current = place.offset;
                if (wrapped || (far && (jumped || waiting || place.held))) {
                    b.video.currentTime = place.time;
                    previousA = timeA;
                    previousB = place.time;
                    waiting = place.held;
                    return;
                }
                waiting = place.held;
            }
            const drift = timeB - timeA - offset.current;
            const rate = a.video.playbackRate;
            if (Math.abs(drift) < JUMP) {
                b.video.playbackRate = following.current && pieces
                    ? paceTo(pieces, timeA - delayA!.value, timeB - delayB!.value, rate)
                    : followRate(rate, Math.abs(drift) < DRIFT ? 0 : drift);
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
    }, [speed, pause, stop, pieces, placeAt, startA, startB]);

    const replayed = useRef(0);
    useEffect(() => {
        if (again === replayed.current) return;
        replayed.current = again;
        void play();
    }, [again, play]);

    const step = useCallback((direction: 1 | -1, repeated = false) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        if (repeated && (a.video.seeking || b.video.seeking)) return;
        // Au bout d'une des vidéos, on s'arrête : continuer d'un seul côté casserait le calage.
        if (!a.canStep(direction)) return;
        const place = placeAt(a.time() + direction * FRAME);
        if (place) {
            if (place.time <= 0 || place.time >= b.video.duration) return;
            a.step(direction);
            // D'après la vraie cadence de la vidéo, qui n'est pas toujours de 24 images par seconde.
            b.seek(placeFor(pieces!, a.time()).time);
        } else if (b.canStep(direction)) {
            a.step(direction);
            b.step(direction);
        }
    }, [pause, placeAt, pieces]);

    useEffect(() => {
        if (!linked) return;
        const controller = new AbortController();
        const { signal } = controller;
        // Vidéo trop lourde ou indisponible : on lit l'original. L'adresse diffère de celle
        // du lecteur de la page, sinon le navigateur fait attendre le deuxième chargement.
        const originals: Match = { pieces: null, sources: [`${leftClip.movingSrc}?compare`, `${rightClip.movingSrc}?compare`] };
        const key = pairKey(leftClip.movingSrc, rightClip.movingSrc);
        const search = async (): Promise<Match> => {
            const stored = await storedMatch(key, [leftClip.movingSrc, rightClip.movingSrc]);
            signal.throwIfAborted();
            if (stored && 'pieces' in stored) return { ...originals, pieces: stored.pieces, fps: stored.fps };
            const result = await matchClips(leftClip.movingSrc, rightClip.movingSrc, signal, progress => {
                setBlocked(progress.blocked ? pair : '');
                showProgress(rootRef.current, progress);
            });
            if (!signal.aborted) shareMatch(key, [leftClip.id, rightClip.id], recordOf(result.pieces, result.fps));
            return result;
        };
        search()
            .catch(() => (leftClip.isVideo && rightClip.isVideo ? originals : null))
            .then(result => {
                if (signal.aborted) return;
                if (result) setMatch({ pair, ...result });
                else setUnreadable(pair);
            });
        return () => controller.abort();
    }, [linked, leftClip, rightClip, pair]);

    const sources = found?.sources;
    useEffect(() => {
        if (!sources) return;
        const controller = new AbortController();
        const opening = openPair(sources, [leftClip.movingSrc, rightClip.movingSrc], controller.signal);
        frames.current = opening;

        // En pause aussi, on montre nos images : sur certains fichiers, le lecteur du navigateur en saute.
        let request = 0;
        void opening.then(films => {
            if (!films || controller.signal.aborted) return;
            let wanted = '';
            const sides = films.map(() => ({ shown: -1, since: 0 }));
            const still = () => {
                request = requestAnimationFrame(still);
                const players = [leftRef.current, rightRef.current];
                const [a, b] = players;
                if (!a || !b) return;
                if (paired.current) {
                    wanted = '';
                    for (const side of sides) side.shown = -1;
                    return;
                }
                const orders = films.map((film, index) => film.at(players[index]!.time()));
                const resting = !loopRequest.current && a.video.paused && b.video.paused;
                const key = orders.join(':');
                if (resting && key !== wanted) {
                    wanted = key;
                    const [filmA, filmB] = films;
                    const around = [...Array.from({ length: STILL_AHEAD + 1 }, (_, i) => i), ...Array.from({ length: STILL_BEHIND }, (_, i) => -i - 1)]
                        .map(shift => orders[0]! + shift).filter(order => order >= 0 && order < filmA.count);
                    const gap = b.time() - a.time();
                    filmA.want(around);
                    filmB.want([...new Set([orders[1]!, ...around.map(order => filmB.at(placeAt(filmA.middle(order))?.time ?? filmA.middle(order) + gap))])]);
                }
                let changed = false;
                films.forEach((film, index) => {
                    const [side, player, order] = [sides[index]!, players[index]!, orders[index]!];
                    const image = player.video.paused && !loopRequest.current && !film.failed() ? film.get(order) : undefined;
                    if (image) {
                        side.since = 0;
                        if (side.shown === order) return;
                        player.cover(image);
                        side.shown = order;
                        changed = true;
                    } else if (side.shown >= 0) {
                        side.since ||= performance.now();
                        if (player.video.paused && performance.now() - side.since < STILL_WAIT_MS) return;
                        player.cover(null);
                        side.shown = -1;
                        side.since = 0;
                    }
                });
                if (changed) a.screen.dispatchEvent(new Event('paired'));
            };
            still();
        });
        return () => {
            cancelAnimationFrame(request);
            controller.abort();
            void opening.then(films => films?.forEach(film => film.close()));
            frames.current = Promise.resolve(null);
        };
    }, [sources, leftClip, rightClip, placeAt]);

    useEffect(() => {
        if (!withStill) return;
        const controller = new AbortController();
        const { signal } = controller;
        const [moving, drawing] = leftClip.movingSrc ? [leftClip, rightClip] : [rightClip, leftClip];
        const key = pairKey(moving.movingSrc, drawing.imageSrc);
        const search = async (): Promise<FoundStill> => {
            const stored = await storedMatch(key, [moving.movingSrc, drawing.imageSrc]);
            signal.throwIfAborted();
            if (stored && 'still' in stored) return { ...stored.still, source: `${moving.movingSrc}?compare` };
            const result = await matchStill(moving.movingSrc, drawing.imageSrc, signal, progress => {
                setBlocked(progress.blocked ? pair : '');
                showProgress(rootRef.current, progress);
            });
            if (!signal.aborted) shareMatch(key, [moving.id, drawing.id], { still: result });
            return result;
        };
        search()
            .catch(() => null)
            .then(result => { if (!signal.aborted) setStillMatch({ pair: stillPair, result }); });
        return () => controller.abort();
    }, [withStill, leftClip, rightClip, pair, stillPair]);

    const showStill = () => {
        const player = leftRef.current ?? rightRef.current;
        if (!player || !still || still.time === null) return;
        player.video.pause();
        player.seek(still.time);
    };

    const admin = useAccount()?.admin;
    const [first, second] = withStill && !leftClip.movingSrc ? [rightClip, leftClip] : [leftClip, rightClip];
    const storeKey = pairKey(first.movingSrc, withStill ? second.imageSrc : second.movingSrc);
    /** Calage fait à la main : pour toute la vidéo, ou seulement pour le passage affiché. */
    const handMade = (whole: boolean): MatchRecord | null => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (withStill) {
            const player = a ?? b;
            return still && player ? { still: { ...still, time: player.time(), sure: true } } : null;
        }
        if (!a || !b) return null;
        const offset = b.time() - a.time();
        if (whole || !pieces) return recordOf([{ from: Math.max(0, -offset), to: a.video.duration, offset }], found?.fps);
        const at = Math.max(0, pieces.findLastIndex(piece => piece.from <= a.time()));
        const [from, to] = runOf(pieces, at);
        const moved = offset - placeFor(pieces, a.time()).offset;
        return recordOf(pieces.map((piece, index) => (index >= from && index <= to ? { from: piece.from, to: piece.to, offset: piece.offset + moved, ...(piece.rate !== undefined && { rate: piece.rate }) } : piece)), found?.fps);
    };
    const shown = withStill ? still?.time != null : pieces !== null;
    const opinion = storeKey && !searching && (shown || (admin && (linked || still))) && (
        <MatchOpinion
            key={storeKey}
            pair={storeKey}
            clips={[first.id, second.id]}
            question={withStill ? 'Is this the right frame?' : 'Do both sides line up?'}
            asked={shown}
            passages={pieces !== null && runOf(pieces, 0)[1] < pieces.length - 1}
            handMade={admin ? handMade : undefined}
        />
    );

    const restart = () => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        const [timeA, timeB] = [a.time(), b.time()];
        // Calage trouvé : on revient toujours au premier plan commun, même si un côté a été déplacé.
        if (pieces) {
            a.seek(startA + MIDDLE_OF_FIRST_FRAME);
            b.seek(startB + MIDDLE_OF_FIRST_FRAME);
            return;
        }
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
    const bare = linked && (stacked || (phone && (searching || pieces !== null)));
    // Une image fixe passe au-dessus : les commandes de la vidéo, dessous, restent entières.
    const leftOnTop = !isPlayable(leftClip) && isPlayable(rightClip);
    const views = [
        { label: 'Side by side', icon: Columns2, value: false },
        { label: 'One screen', icon: Layers2, value: true },
    ];

    return (
        <div ref={rootRef} className="flex-1 flex flex-col">
            <div className="self-center flex flex-wrap items-center justify-center gap-x-5 gap-y-3 mb-6">
            <div role="group" aria-label="View" className="flex p-1 rounded-full bg-surface-muted border border-border">
                {views.map(({ label, icon: Icon, value }) => (
                    <button key={label} type="button" aria-pressed={stacked === value} onClick={() => { moveCut(stageRef.current, 50); setStacked(value); }} className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold touch-manipulation transition-colors duration-200 ${stacked === value ? 'bg-white/15 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                        <Icon size={16} aria-hidden="true" />
                        {label}
                    </button>
                ))}
            </div>
            {pieces && hasExtra(pieces) && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground cursor-pointer touch-manipulation">
                    <input type="checkbox" checked={gray} onChange={event => changeGray(event.target.checked)} className="w-4 h-4 accent-white" />
                    Black and white when there is no drawing
                </label>
            )}
            </div>
            <div ref={stageRef} className={stacked ? `grid grid-cols-1 w-full max-w-[min(100%,124vh)] mx-auto mt-auto ${searching ? 'mb-auto' : ''}` : `grid grid-cols-1 lg:grid-cols-2 ${bare ? 'gap-3' : 'gap-6'} my-auto`}>
                <Side title={left.title} versions={left.versions} selected={leftClip} playable={isPlayable(leftClip)} onSelect={choose(setLeftClip)} playerRef={leftRef} searching={searching} src={leftSrc} fps={found?.fps?.[0]} startTime={startTime(startA)} fit={fit} stacked={stacked} bare={bare} clip={stacked && leftOnTop ? LEFT_OF_CUT : undefined} />
                <Side title={right.title} versions={right.versions} selected={rightClip} playable={isPlayable(rightClip)} onSelect={choose(setRightClip)} playerRef={rightRef} searching={searching} src={rightSrc} fps={found?.fps?.[1]} startTime={startTime(startB)} fit={fit} stacked={stacked} bare={bare} clip={stacked && !leftOnTop ? RIGHT_OF_CUT : undefined} note={pieces && pieces.length > 1 && <NoMatchNote left={leftRef} placeAt={placeAt} silent={stacked} gray={gray} />} />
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
                    <div className="flex-1 min-w-0">{linked && <SharedTimeline left={leftRef} right={rightRef} onScrub={pause} pieces={pieces} placeAt={placeAt} />}</div>
                    <button type="button" onClick={swap} title="Switch between both versions (x)" className="btn-smooth shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-foreground text-background hover:bg-white">
                        <ArrowLeftRight size={16} aria-hidden="true" />
                        Switch
                    </button>
                </div>
            )}

            {!linked && (!withStill || stillFound) && (
                <div className="sticky bottom-0 z-10 mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                    <p role="status" className="px-3 py-1 rounded-full bg-black/70 text-sm text-center text-muted-foreground">
                        {still?.time != null ? (still.sure ? 'This is the matching frame.' : 'This is the closest frame we found. If it isn\'t the right one, move the video by hand.')
                            : leftClip.movingSrc && rightClip.movingSrc ? 'Your browser can\'t line up this GIF with the video.'
                                : withStill ? 'We couldn\'t find this drawing in the video.' : 'Both are still images, so there is nothing to play.'}
                    </p>
                    {still?.time != null && (
                        <button type="button" onClick={showStill} className="btn-smooth inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/15 bg-surface-muted text-sm font-semibold text-foreground hover:border-white/35 touch-manipulation">
                            <RotateCcw size={16} aria-hidden="true" />
                            Back to this frame
                        </button>
                    )}
                    {opinion}
                </div>
            )}

            {(linked || searching) && (
                <div className="sticky bottom-0 z-10 mt-6 flex flex-col items-center gap-2">
                    <p role="status" className={found && found.pieces === null ? 'px-3 py-1 rounded-full bg-black/70 text-sm text-center text-muted-foreground' : 'sr-only'}>
                        {found && (found.pieces === null ? 'No sure match. Line up both sides by hand.' : 'Matching frames found.')}
                    </p>
                    {searching && blocked === pair ? (
                        <div className="w-full max-w-md px-5 py-4 rounded-2xl bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)] text-center">
                            <button type="button" onClick={() => { unlockVideos(); setBlocked(''); }} className="btn-smooth inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white touch-manipulation">
                                <Play size={16} className="fill-current" aria-hidden="true" />
                                Start comparing
                            </button>
                            <p className="mt-2 text-xs text-muted-foreground">Your phone paused the videos, often because of Low Power Mode.</p>
                        </div>
                    ) : null}
                    {searching ? <div className={blocked === pair ? 'hidden' : 'contents'}><MatchProgressBar key={`${pair} ${stillPair}`} /></div> : <div role="group" aria-label="Both videos" className="flex items-center gap-1 p-1.5 rounded-full bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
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
                        <button type="button" onClick={restart} className={iconButton} aria-label="Back to the start" title="Back to the start, with both sides lined up">
                            <RotateCcw size={18} aria-hidden="true" />
                        </button>
                    </div>}
                    {opinion}
                </div>
            )}
        </div>
    );
}
