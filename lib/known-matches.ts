import type { Piece } from '@/lib/pieces';

/**
 * Calages déjà calculés avec la comparaison du site, et gardés ici : les deux vidéos se lancent
 * tout de suite, sans les télécharger en entier. Clé : fichiers Sakugabooru des deux vidéos.
 */
const KNOWN: Record<string, Piece[]> = {
    // Chainsaw Man Shikaku-hen, 308743 et 313812 (accueil).
    '2ec70cc6dd531a73126b65038ddd19e7 b95f266b0d1f863e43f967653b51ff0c': [
        { from: 2.75275, to: 5.588917, offset: -2.752771 },
        { from: 5.588917, to: 5.672333, offset: -2.698292, rate: 0.249754 },
        { from: 5.672333, to: 6.214542, offset: -2.755688 },
        { from: 6.214542, to: 6.381375, offset: -2.714562 },
        { from: 6.381375, to: 6.464792, offset: -2.646999, rate: 1.748235 },
        { from: 6.464792, to: 6.631625, offset: -2.589812 },
        { from: 6.631625, to: 6.75675, offset: -2.631645 },
        { from: 6.75675, to: 6.840167, offset: -2.657792, rate: 0.249751 },
        { from: 6.840167, to: 7.007, offset: -2.715187 },
    ],
};

const fileOf = (src: string) => src.match(/\/([a-f0-9]{32})\./)?.[1] ?? '';

export const knownPieces = (srcA: string, srcB: string): Piece[] | null => KNOWN[`${fileOf(srcA)} ${fileOf(srcB)}`] ?? null;
