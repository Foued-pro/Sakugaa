// 24, 30 et 60 sont volontairement absents : la mesure ne les distingue pas de leurs
// voisins (23,976 etc.), bien plus courants, et l'écart n'est que de 0,1 %.
const COMMON_RATES = [24000 / 1001, 25, 30000 / 1001, 48, 50, 60000 / 1001];

/** Durée d'une image la plus courante dans l'anime (23,976 images par seconde). */
export const DEFAULT_FRAME_DURATION = 1001 / 24000;

/**
 * Affine la durée d'une image à partir des écarts mesurés pendant la lecture.
 * Elle ne peut que diminuer : un onglet caché ou un appareil lent saute des images,
 * ce qui allonge les écarts, mais rien ne peut les rendre plus courts qu'en vrai.
 */
export function refineFrameDuration(current: number, gaps: number[]): number {
    const sorted = [...gaps].sort((a, b) => a - b);
    const base = sorted[Math.floor(sorted.length / 4)] ?? current;
    const regular = sorted.filter(gap => Math.abs(gap - base) < base * 0.15);
    const average = regular.reduce((sum, gap) => sum + gap, 0) / regular.length;
    const match = COMMON_RATES.find(rate => Math.abs(1 / rate - average) < average * 0.015);
    return match ? Math.min(current, 1 / match) : current;
}
