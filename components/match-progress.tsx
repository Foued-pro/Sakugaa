import type { MatchProgress } from "@/lib/align";

/**
 * Écrit directement dans la page : la progression change à chaque image lue,
 * bien trop souvent pour redessiner toute la fenêtre avec React.
 */
export function showProgress(root: HTMLElement | null, { percent, read, total, side, picture }: MatchProgress) {
    const panel = root?.querySelector<HTMLElement>('[data-progress]');
    if (!root || !panel) return;
    const rounded = String(Math.floor(percent));
    panel.style.setProperty('--progress', `${percent}%`);
    panel.querySelector('[role="progressbar"]')?.setAttribute('aria-valuenow', rounded);
    const [value, count] = panel.querySelectorAll('[data-value]');
    if (value) value.textContent = `${rounded}%`;
    if (count) count.textContent = total ? `${read} of ${total} frames checked` : 'Loading both videos';

    const canvas = picture && root.querySelectorAll('canvas')[side];
    if (!canvas) return;
    const [fullWidth, fullHeight] = 'videoWidth' in picture ? [picture.videoWidth, picture.videoHeight] : [picture.displayWidth, picture.displayHeight];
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

export function MatchProgressBar() {
    return (
        <div data-progress className="w-full max-w-md px-5 py-3 rounded-2xl bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
            <p className="flex items-baseline justify-between gap-3 text-sm font-semibold text-foreground">
                Matching frames
                <span data-value className="tabular-nums">0%</span>
            </p>
            <div role="progressbar" aria-label="Matching frames" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="h-1.5 my-2 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full rounded-full bg-foreground" style={{ width: 'var(--progress, 0%)' }} />
            </div>
            <p data-value className="text-xs text-muted-foreground tabular-nums truncate">Loading both videos</p>
        </div>
    );
}
