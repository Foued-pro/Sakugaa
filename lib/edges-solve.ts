import { describeAll, search, type Found } from '@/lib/edges';
import type { Framing, Gray } from '@/lib/framing';
import { locateStill, type StillMatch } from '@/lib/still';

/** Contours de ces images, comparés à ceux de l'autre vidéo (« against ») ou à un dessin fixe (« still »). */
export interface Job { images: Gray[]; framing: Framing; ratio: number; against?: Float32Array[]; still?: Gray }
export interface Answer { features: Float32Array[]; found?: Found | undefined; located?: StillMatch | null | undefined }

export function solve({ images, framing, ratio, against, still }: Job): Answer {
    const features = describeAll(images, framing, ratio);
    return { features, found: against && search(against, features), located: still && locateStill(images, features, still, ratio) };
}
