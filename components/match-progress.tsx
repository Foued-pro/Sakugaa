import type { RefObject } from "react";
import type { MatchProgress } from "@/lib/align";

const preview = "hidden min-[420px]:block w-24 sm:w-32 aspect-video shrink-0 rounded-lg bg-black";

/**
 * Écrit directement dans la page : la progression change à chaque image lue,
 * bien trop souvent pour redessiner toute la fenêtre avec React.
 */
export function showProgress(panel: HTMLElement | null, { percent, read, total, side, video }: MatchProgress) {
    if (!panel) return;
    const label = `${Math.floor(percent)}%`;
    panel.style.setProperty('--progress', `${percent}%`);
    panel.querySelector('[role="progressbar"]')?.setAttribute('aria-valuenow', String(Math.floor(percent)));
    const [value, count] = panel.querySelectorAll('[data-value]');
    if (value) value.textContent = label;
    if (count) count.textContent = total ? `${read} of ${total} frames checked` : 'Loading both videos';
    const canvas = video && panel.querySelectorAll('canvas')[side];
    if (!canvas) return;
    const scale = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const [width, height] = [video.videoWidth * scale, video.videoHeight * scale];
    canvas.getContext('2d')?.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
}

/** Pendant la recherche : les images comparées défilent de chaque côté de la barre. */
export function MatchProgressPanel({ ref }: { ref: RefObject<HTMLDivElement | null> }) {
    return (
        <div ref={ref} className="flex items-center gap-4 w-full max-w-2xl p-3 rounded-2xl bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
            <canvas width={256} height={144} aria-hidden="true" className={preview} />
            <div className="flex-1 min-w-0">
                <p className="flex items-baseline justify-between gap-3 text-sm font-semibold text-foreground">
                    Matching frames
                    <span data-value className="tabular-nums">0%</span>
                </p>
                <div role="progressbar" aria-label="Matching frames" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="h-1.5 my-2 rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full rounded-full bg-foreground" style={{ width: 'var(--progress, 0%)' }} />
                </div>
                <p data-value className="text-xs text-muted-foreground tabular-nums truncate">Loading both videos</p>
            </div>
            <canvas width={256} height={144} aria-hidden="true" className={preview} />
        </div>
    );
}
