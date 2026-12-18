"use client";

import { useEffect, useRef } from "react";
import type { MatchProgress } from "@/lib/align";

const megabytes = (bytes: number) => Math.round(bytes / 1e6);

/**
 * Écrit directement dans la page : la progression change à chaque image lue,
 * bien trop souvent pour redessiner toute la fenêtre avec React.
 */
export function showProgress(root: HTMLElement | null, { percent, received, size, read, total, side, picture, single }: MatchProgress) {
    const panel = root?.querySelector<HTMLElement>('[data-progress]');
    if (!root || !panel) return;
    panel.dataset.progress = String(percent);
    const step = panel.querySelector('[data-step]');
    if (step) {
        const loading = single ? 'Loading the video' : 'Loading both videos';
        step.textContent = size && received < size ? `${loading}, ${megabytes(received)} of ${megabytes(size)} MB`
            : total && read >= total ? single ? 'Finding the matching frame' : 'Finding the same shots'
            : total ? `${read} of ${total} frames checked`
                : received ? `${loading}, ${megabytes(received)} MB` : single ? 'Opening the video' : 'Opening both videos';
    }

    const canvas = picture && root.querySelectorAll('canvas')[side];
    if (!canvas) return;
    const [fullWidth, fullHeight] = 'videoWidth' in picture ? [picture.videoWidth, picture.videoHeight] : 'naturalWidth' in picture ? [picture.naturalWidth, picture.naturalHeight] : [picture.displayWidth, picture.displayHeight];
    const scale = Math.min(canvas.width / fullWidth, canvas.height / fullHeight);
    const [width, height] = [fullWidth * scale, fullHeight * scale];
    canvas.getContext('2d')?.drawImage(picture, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
}

/** À la place du lecteur pendant la recherche : les images comparées y défilent. */
export function MatchPreview({ poster, bare }: { poster: string; bare: boolean }) {
    return (
        <div aria-hidden="true" className="relative">
            <img src={poster} alt="" className="block w-full aspect-video object-contain" />
            <canvas width={854} height={480} className="absolute inset-x-0 top-0 w-full aspect-video" />
            {!bare && <div className="h-32 sm:h-[5.25rem]" />}
        </div>
    );
}

/** Avance prise sur la vraie progression quand elle tarde, pour montrer que rien n'est bloqué. */
const MAX_LEAD = 14;
const LEAD_SECONDS = 5;
const CATCH_UP_SECONDS = 0.35;

/** La barre glisse vers la vraie progression, sans jamais s'arrêter net ni reculer. */
export function MatchProgressBar() {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let request = 0;
        let shown = 0;
        let target = 0;
        let previous = performance.now();
        let since = previous;
        const update = (now: number) => {
            request = requestAnimationFrame(update);
            const panel = ref.current;
            if (!panel) return;
            const real = Number(panel.dataset.progress) || 0;
            if (real > target) { target = real; since = now; }
            const lead = Math.min(MAX_LEAD, (99 - target) * 0.6) * (1 - Math.exp(-(now - since) / 1000 / LEAD_SECONDS));
            const gap = target + lead - shown;
            if (gap > 0) shown += gap * (1 - Math.exp(-(now - previous) / 1000 / CATCH_UP_SECONDS));
            previous = now;
            const rounded = String(Math.floor(shown));
            panel.style.setProperty('--progress', `${shown}%`);
            panel.querySelector('[role="progressbar"]')?.setAttribute('aria-valuenow', rounded);
            const value = panel.querySelector('[data-value]');
            if (value) value.textContent = `${rounded}%`;
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, []);

    return (
        <div ref={ref} data-progress="0" className="w-full max-w-md px-5 py-3 rounded-2xl bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
            <p className="flex items-baseline justify-between gap-3 text-sm font-semibold text-foreground">
                Matching frames
                <span data-value className="tabular-nums">0%</span>
            </p>
            <div role="progressbar" aria-label="Matching frames" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="h-1.5 my-2 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full rounded-full bg-foreground" style={{ width: 'var(--progress, 0%)' }} />
            </div>
            <p data-step className="text-xs text-muted-foreground tabular-nums truncate">Opening</p>
        </div>
    );
}
