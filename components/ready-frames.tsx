import { ImagesReady } from "@/components/images-ready";
import { prepareFrames } from "@/lib/frames";
import type { ClipCardData } from "@/app/type/sakugabooru";

/** Nombre de cartes visibles à l'ouverture sur un grand écran. */
export const VISIBLE_CARDS = 9;

/** À placer avant une liste de cartes : elles s'affichent avec leur image, jamais vides. */
export async function ReadyFrames({ clips }: { clips: (Pick<ClipCardData, 'frame' | 'poster'> | null)[] }) {
    await prepareFrames(clips.map(clip => clip?.frame ?? ''), VISIBLE_CARDS);
    const sources = clips.slice(0, VISIBLE_CARDS).map(clip => clip?.frame || clip?.poster || '').filter(Boolean);
    return <ImagesReady key={sources.join()} sources={sources} />;
}
