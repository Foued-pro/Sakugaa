import { ClipImage } from "@/components/clip-image";
import type { ClipVersion } from "@/app/type/sakugabooru";

/** Légende courte : l'étape pour un dessin, l'animateur pour une animation terminée. */
export const caption = (version: ClipVersion) => version.stage ?? (version.animators || 'Finished animation');

export const thumbnailClass = (current: boolean) =>
    `relative block aspect-video shrink-0 overflow-hidden rounded-xl border bg-card transition-colors duration-200 ${current ? 'border-white' : 'border-border hover:border-white/40'}`;

export function Thumbnail({ version, current }: { version: ClipVersion; current: boolean }) {
    return (
        <>
            <span className={`absolute inset-0 ${version.explicit && !current ? 'blur-xl scale-110' : ''}`}>
                <ClipImage frame={version.frame} poster={version.poster} alt="" />
            </span>
            <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
            <span className="absolute inset-x-3 bottom-2.5 text-left text-xs font-semibold text-white truncate">{caption(version)}</span>
        </>
    );
}
