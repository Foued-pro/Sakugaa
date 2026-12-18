import type { Piece } from '@/lib/pieces';

/**
 * Calages déjà calculés avec la comparaison du site, et gardés ici : les deux vidéos se lancent
 * tout de suite, sans les télécharger en entier. Clé : fichiers Sakugabooru des deux vidéos.
 */
const KNOWN: Record<string, Piece[]> = {
    // Chainsaw Man Shikaku-hen, 308743 et 313812 (accueil).
    '2ec70cc6dd531a73126b65038ddd19e7 b95f266b0d1f863e43f967653b51ff0c': [
        { from: 2.75275, to: 6.381375, offset: -2.75275 },
        { from: 6.381375, to: 7.340667, offset: -2.585917 },
    ],
    // The End of Evangelion, 301413 et 301383.
    '119489a4c6f0f1a668a2e4c8a1fc3a94 0a7676fade7fb5015288b6ad8ee0446c': [
        { from: 3.044708, to: 7.799458, offset: -1.126125, latest: 6.610771 },
        { from: 10.427083, to: 19.019, offset: -3.75375, earliest: 6.735896 },
        { from: 27.652625, to: 29.821458, offset: -12.429083 },
        { from: 31.990292, to: 33.5335, offset: -14.472792, earliest: 17.580063 },
        { from: 33.5335, to: 33.575208, offset: -14.5145 },
        { from: 33.575208, to: 33.658625, offset: -14.556208 },
        { from: 33.658625, to: 35.744042, offset: -14.597917, latest: 21.083562 },
        { from: 40.331958, to: 47.505792, offset: -19.144125 },
    ],
    // The End of Evangelion, 301413 et 153713.
    '119489a4c6f0f1a668a2e4c8a1fc3a94 9361703441cdebe23be5fb5a55beb40c': [
        { from: 13.26325, to: 15.473792, offset: -10.01 },
        { from: 15.473792, to: 15.849167, offset: -9.884875, earliest: 5.651479 },
        { from: 15.849167, to: 16.349667, offset: -9.676333 },
        { from: 16.349667, to: 18.184833, offset: -9.5095 },
        { from: 28.361667, to: 29.446083, offset: -19.686333 },
        { from: 30.947583, to: 31.573208, offset: -21.146125 },
        { from: 37.328958, to: 39.748042, offset: -25.900875 },
        { from: 42.917875, to: 47.130417, offset: -28.611917 },
    ],
    // The End of Evangelion, 301413 et 39184.
    '119489a4c6f0f1a668a2e4c8a1fc3a94 f258b89754ff57e9ce1e81bcfc0f02fe': [
        { from: 7.841167, to: 9.342667, offset: -7.841167 },
        { from: 12.804458, to: 14.639625, offset: -6.548208 },
        { from: 14.639625, to: 15.473792, offset: -13.096417 },
        { from: 29.821458, to: 30.655625, offset: -25.942583 },
        { from: 30.655625, to: 31.990292, offset: -25.77575 },
    ],
};

const fileOf = (src: string) => src.match(/\/([a-f0-9]{32})\./)?.[1] ?? '';

export const knownPieces = (srcA: string, srcB: string): Piece[] | null => KNOWN[`${fileOf(srcA)} ${fileOf(srcB)}`] ?? null;
