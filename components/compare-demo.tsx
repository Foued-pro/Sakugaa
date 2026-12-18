"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { shouldSaveData } from "@/components/clip-preview";
import { LinkPending } from "@/components/link-pending";
import { knownPieces } from "@/lib/known-matches";
import { catchUp, placeFor, RESEEK } from "@/lib/pieces";

const HALF_FRAME = 1001 / 48000;
/** Écart sans importance, en secondes. */
const DRIFT = 0.004;

interface DemoSide { label: string; src: string; /** Image montrée en attendant. */ poster: string }
interface CompareDemoProps { href: string; title: string; left: DemoSide; right: DemoSide }

const loaded = (video: HTMLVideoElement) => video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;

/** Les deux versions d'un même plan, lancées ensemble et toujours sur la même image. */
export function CompareDemo({ href, title, left, right }: CompareDemoProps) {
    const boxRef = useRef<HTMLAnchorElement>(null);
    const leftRef = useRef<HTMLVideoElement>(null);
    const rightRef = useRef<HTMLVideoElement>(null);
    const [shown, setShown] = useState(false);

    useEffect(() => {
        const [box, a, b] = [boxRef.current, leftRef.current, rightRef.current];
        const pieces = knownPieces(left.src, right.src);
        const [piece, last] = [pieces?.[0], pieces?.at(-1)];
        if (!box || !a || !b || !pieces || !piece || !last || shouldSaveData()) return;
        const start = piece.from + HALF_FRAME;
        let request = 0;
        let visible = false;

        const restart = () => {
            a.currentTime = start;
            b.currentTime = start + piece.offset;
        };
        const halt = () => { a.pause(); b.pause(); };
        const follow = () => {
            request = requestAnimationFrame(follow);
            if (a.seeking || b.seeking) return;
            // L'une charge encore : l'autre l'attend, sinon elles ne montreraient plus la même image.
            if (!loaded(a) || !loaded(b)) {
                if (!a.ended && !b.ended) return halt();
            }
            if (a.ended || b.ended || a.currentTime >= last.to - 2 * HALF_FRAME || a.currentTime < piece.from) return restart();
            if (a.paused || b.paused) {
                // Lecture refusée (économie d'énergie) : la première image reste affichée.
                Promise.all([a.play(), b.play()]).then(() => setShown(true), () => cancelAnimationFrame(request));
                return;
            }
            const { time } = placeFor(pieces, a.currentTime);
            const drift = b.currentTime - time;
            if (Math.abs(drift) > RESEEK) b.currentTime = time;
            else b.playbackRate = Math.abs(drift) < DRIFT ? 1 : catchUp(1, drift);
        };
        const update = () => {
            cancelAnimationFrame(request);
            if (visible) request = requestAnimationFrame(follow); else halt();
        };

        // Chargées un peu avant d'arriver à l'écran, lancées quand on les voit.
        const loading = new IntersectionObserver(([entry]) => {
            if (!entry?.isIntersecting || a.src) return;
            a.src = left.src;
            b.src = right.src;
            a.addEventListener('loadedmetadata', () => { a.currentTime = start; }, { once: true });
            b.addEventListener('loadedmetadata', () => { b.currentTime = start + piece.offset; }, { once: true });
        }, { rootMargin: '600px 0px' });
        const watching = new IntersectionObserver(([entry]) => {
            visible = Boolean(entry?.isIntersecting);
            update();
        }, { threshold: 0.25 });
        const begin = () => { loading.observe(box); watching.observe(box); };
        if (document.readyState === 'complete') begin();
        else window.addEventListener('load', begin, { once: true });

        return () => {
            window.removeEventListener('load', begin);
            loading.disconnect();
            watching.disconnect();
            cancelAnimationFrame(request);
            for (const video of [a, b]) {
                video.pause();
                video.removeAttribute('src');
                video.load();
            }
        };
    }, [left.src, right.src]);

    return (
        <Link ref={boxRef} href={href} prefetch={false} aria-label={`Compare ${title} with its drawings`} className="group relative grid grid-cols-1 sm:grid-cols-2 gap-3 lg:gap-6">
            {[{ side: left, ref: leftRef }, { side: right, ref: rightRef }].map(({ side, ref }) => (
                <span key={side.label} className="relative block aspect-video overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-200 group-hover:border-white/30">
                    <img src={side.poster} alt={`${title}, ${side.label.toLowerCase()}`} width={1280} height={720} loading="lazy" className="absolute inset-0 w-full h-full object-cover text-transparent" />
                    <video
                        ref={ref}
                        muted
                        playsInline
                        preload="auto"
                        disablePictureInPicture
                        disableRemotePlayback
                        tabIndex={-1}
                        aria-hidden="true"
                        className={`preview-video absolute inset-0 w-full h-full object-cover pointer-events-none ${shown ? 'opacity-100' : 'opacity-0'}`}
                    />
                    <span className="absolute top-4 left-4 rounded-full bg-black/65 px-3 py-0.5 text-xs font-bold text-white">{side.label}</span>
                </span>
            ))}
            <LinkPending />
        </Link>
    );
}
